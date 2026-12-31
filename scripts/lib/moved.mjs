// Addresses that moved to another home (data/moved.toml): what the file must say, the page left at
// each listed address, and where an address leads. scripts/build-moved.mjs writes the pages into the
// built site, scripts/routes.mjs makes a browser test of each.

const escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Every defect of the entries of data/moved.toml.
export function problems(entries) {
  const out = [];
  const froms = new Set();
  for (const e of entries) {
    const at = `data/moved.toml ${e.from}`;
    if (!/^\/([\w.-]+\/)+$/.test(e.from ?? '')) out.push(`${at}: from is no path of this host with "/" at both ends`);
    if (!/^https:\/\/[^/?#]+\/([^?#]+\/)?$/.test(e.to ?? '')) out.push(`${at}: to ${e.to} is no https address ending in "/"`);
    for (const key of ['reason', 'source']) if (!e[key]?.trim()) out.push(`${at}: no ${key}`);
    if (froms.has(e.from)) out.push(`${at}: listed twice`);
    froms.add(e.from);
    if (!e.pages?.length) out.push(`${at}: no pages`);
    const seen = new Set();
    for (const p of e.pages ?? []) {
      if (!/^([\w.-]+\/)*$/.test(p) || /(^|\/)\.\.?\//.test(p)) out.push(`${at}: ${JSON.stringify(p)} is no page below it`);
      if (seen.has(p)) out.push(`${at}: ${JSON.stringify(p)} is listed twice`);
      seen.add(p);
    }
  }
  return out;
}

// The language of an old address: the first part of its path, or of its path below `from`, that names
// one of the site's languages; the default (the first) otherwise.
const langOf = (from, page, langs) => [from.split('/')[1], page.split('/')[0]].find((part) => langs.slice(1).includes(part)) ?? langs[0];

// Every page to leave behind: { path, to, lang }.
export const pagesOf = (entries, langs) => entries.flatMap((e) => e.pages.map((p) => ({ path: e.from + p, to: e.to + p, lang: langOf(e.from, p, langs) })));

// The page left at an old address. The script keeps the query and the fragment. The refresh stands in
// <noscript>, so only a reader or a crawler without scripts follows it: beside the script it would be
// a second navigation that drops both.
export function pageOf({ to, lang }, text) {
  const href = escape(to);
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light dark">
  <title>${escape(text.title)}</title>
  <link rel="canonical" href="${href}">
  <script>location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')} + location.search + location.hash);</script>
  <noscript><meta http-equiv="refresh" content="0; url=${href}"></noscript>
</head>
<body>
  <main>
    <h1>${escape(text.title)}</h1>
    <p>${escape(text.lead)} <a href="${href}">${href}</a>.</p>
  </main>
</body>
</html>
`;
}
