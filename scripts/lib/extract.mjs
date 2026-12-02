// What a reader-mode extractor keeps of a built page (rule project.bot-discoverability): the main
// text in document order, as Mozilla Readability, Trafilatura and Jina Reader keep it, read from
// the HTML this site generates (well-formed, so a tokenizer suffices; no DOM, no dependency).
//
// Kept: the text of <main> (the <body> when there is none), one block per heading, paragraph,
// list item, term, definition, summary, table cell and quote, each with its links. Dropped, as
// those extractors drop them: comments, <script>, <style>, <noscript>, <template>, <svg>,
// <nav>, <footer>, <aside>, form controls and buttons, and every element a reader treats as
// invisible from its markup alone (the hidden attribute, aria-hidden="true", style display:none).
// No stylesheet is applied: a class that hides text is invisible to these extractors too, which
// is why the browser audit checks visibility separately (scripts/audit-ui.mjs).
//
// extract(html)  -> [{ tag, text, md }]   text plain, md with its links as [text](href)
// plainText(blocks) -> the text a summariser reads, one block per line
// toMarkdown(blocks, source) -> the markdown twin (scripts/build-twins.mjs)

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'nav', 'footer', 'aside', 'head',
  'button', 'input', 'select', 'textarea', 'iframe', 'object', 'embed']);
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const BLOCK = new Set(['address', 'article', 'blockquote', 'dd', 'details', 'div', 'dl', 'dt', 'figcaption', 'figure',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'li', 'main', 'ol', 'p', 'pre', 'section', 'summary', 'table',
  'tbody', 'td', 'th', 'thead', 'tr', 'ul', 'caption']);
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', middot: '·' };

export const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, e) => {
  if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
  return ENTITIES[e.toLowerCase()] ?? all;
});
// Whitespace as a reader collapses it; a non-breaking space (static/js/typography.js) is a space.
export const norm = (s) => (s ?? '').replace(/[\s  ]+/g, ' ').trim();

const attr = (attrs, name) => {
  const m = attrs.match(new RegExp(`(?:^|\\s)${name}(?:\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+)))?`, 'i'));
  return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : null;
};
const invisible = (attrs) => attr(attrs, 'hidden') !== null || attr(attrs, 'aria-hidden') === 'true'
  || /display\s*:\s*none/i.test(attr(attrs, 'style') ?? '');

export function extract(html) {
  const main = html.match(/<main\b[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html;
  const source = main.replace(/<!--[\s\S]*?-->/g, '');
  const blocks = [];
  const stack = []; // open elements: { tag, skip }
  let text = '';
  let md = '';
  let tag = 'p';
  const links = []; // open <a>: { at, mdAt, href }
  const flush = () => {
    const t = norm(text);
    if (t) blocks.push({ tag, text: t, md: norm(md) });
    text = '';
    md = '';
  };
  const blockTag = () => [...stack].reverse().find((e) => BLOCK.has(e.tag) && e.tag !== 'div' && e.tag !== 'section'
    && e.tag !== 'article' && e.tag !== 'main' && e.tag !== 'header')?.tag ?? 'p';
  const skipping = () => stack.some((e) => e.skip);
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>|([^<]+)|(<)/g;
  for (const m of source.matchAll(re)) {
    const [, close, rawName, attrs = '', chars, lone] = m;
    if (chars !== undefined || lone !== undefined) {
      if (!skipping()) {
        const s = decode(chars ?? lone);
        text += s;
        md += s;
      }
      continue;
    }
    const name = rawName.toLowerCase();
    if (!close) {
      if (VOID.has(name) || attrs.trim().endsWith('/')) {
        if (name === 'br' && !skipping()) { text += ' '; md += ' '; }
        continue;
      }
      const skip = SKIP.has(name) || invisible(attrs);
      if (BLOCK.has(name) && !skipping()) flush();
      stack.push({ tag: name, skip });
      if (BLOCK.has(name)) tag = blockTag();
      if (name === 'a' && !skipping()) links.push({ mdAt: md.length, href: attr(attrs, 'href') });
      continue;
    }
    // A closing tag closes the nearest open element of its name (the generated HTML is balanced).
    let i = stack.length - 1;
    while (i >= 0 && stack[i].tag !== name) i -= 1;
    if (i < 0) continue;
    const wasSkipping = skipping();
    if (name === 'a' && !wasSkipping) {
      const l = links.pop();
      if (l) {
        const label = norm(md.slice(l.mdAt));
        md = `${md.slice(0, l.mdAt)}${label && l.href ? `[${label}](${l.href})` : label}`;
      }
    }
    stack.length = i;
    if (BLOCK.has(name) && !wasSkipping) {
      flush();
      tag = blockTag();
    }
  }
  flush();
  return blocks;
}

export const plainText = (blocks) => blocks.map((b) => b.text).join('\n');

const PREFIX = { h1: '# ', h2: '## ', h3: '### ', h4: '#### ', h5: '##### ', h6: '###### ', li: '- ', blockquote: '> ' };
export function toMarkdown(blocks, sourceUrl) {
  const out = [];
  let prev = '';
  for (const b of blocks) {
    let line = b.md;
    if (b.tag === 'dt' || b.tag === 'summary' || b.tag === 'th') line = `**${line}**`;
    else if (PREFIX[b.tag]) line = `${PREFIX[b.tag]}${line}`;
    const tight = (b.tag === 'li' && prev === 'li') || (b.tag === 'dd' && prev === 'dt') || (b.tag === 'td' && (prev === 'td' || prev === 'th'));
    out.push(tight ? '\n' : out.length ? '\n\n' : '', line);
    prev = b.tag;
  }
  if (sourceUrl) out.push(`\n\n---\n\nSource: ${sourceUrl}`);
  return `${out.join('')}\n`;
}
