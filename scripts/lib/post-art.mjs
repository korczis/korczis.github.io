// The picture of a blog post, derived from the post's own text (rule project.blog-pictures): what
// the post shows is what its picture shows. The first of these the text holds is drawn:
//   flow     its first ```mermaid flowchart, laid out by scripts/lib/flowchart.mjs
//   bars     its first table with a column of numbers, each value drawn to scale and printed
//   pairs    its first table of words, each row a term and what it leads to
//   code     its first other code block, line by line
//   outline  its sections, each as long as its share of the words
// so a post never needs a picture made for it, an edited post gets a new one, and two posts share
// one only when they share their text. Pure: a text goes in, a figure or an SVG fragment comes out.
//
//   figureOf(body, { lang, title, intro })   -> { kind, title, ... }   the figure as data; intro names
//                                        the words before the first heading
//   accentOf(topic)                    -> a colour, the same for every post of one topic
//   draw(figure, box, accent)          -> an SVG fragment inside box { x, y, w, h }
//   describe(figure)                   -> { kind, title, n, items }   the facts of its alt text
//   cover(figure, { accent, lang, title }) -> the whole picture, an SVG of COVER's size
import { escape, measure, wrap } from './card-text.mjs';
import { layout, parse } from './flowchart.mjs';

export const COVER = { width: 1200, height: 630, pad: 56 };
export const INK = { page: '#111827', panel: '#1f2937', edge: '#4b5563', ink: '#f9fafb', muted: '#9ca3af', soft: '#d1d5db' };
const TOPICS = ['#f59e0b', '#34d399', '#60a5fa', '#a78bfa', '#fb7185', '#22d3ee', '#f97316', '#a3e635'];
const SANS = 'Inter, Helvetica Neue, Helvetica, Arial, sans-serif';
// No face with ligatures: one would redraw the characters of an expression as another sign.
const MONO = 'Menlo, DejaVu Sans Mono, monospace';
const MONO_ADVANCE = 0.62; // of the font size, the widest of the faces above
const LAYERS = 9; // the longest flowchart taken before a shorter one of the same post
const ROWS = 8; // the most rows of a table, or sections, one picture shows

export const accentOf = (topic) => TOPICS[[...String(topic)].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261) % TOPICS.length];

// Markdown to the words a reader sees.
export const plain = (s) => s
  .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
  .replace(/\{\{.*?\}\}/g, '')
  .replace(/\\([\\`*_{}[\]()#+.!|-])/g, '\u0001$1')
  .replace(/(?<!\u0001)[`*]/g, '')
  .replace(/\u0001/g, '')
  .replace(/\s+/g, ' ')
  .trim();

// A cell that is one number, with a sign and a unit at most: { value, text }, else null.
export function number(cell, lang = 'en') {
  const m = cell.match(/^([+\-−]?)\s?(\d[\d\s\u00a0.,]*?)(\s?[^\s\d.,]{1,12})?$/u);
  if (!m) return null;
  const digits = m[2].replace(/[\s\u00a0]/g, '');
  const value = Number(lang === 'en' ? digits.replace(/,(?=\d{3}(?:\D|$))/g, '') : digits.replace(',', '.'));
  return Number.isFinite(value) ? { value: m[1] && m[1] !== '+' ? -value : value, text: cell } : null;
}

// The body as blocks: fenced code, tables, headings and the words between them.
function blocks(body) {
  const out = { fences: [], tables: [], sections: [{ title: '', words: 0 }] };
  let fence = null;
  let table = null;
  for (const line of body.split('\n')) {
    const mark = line.match(/^(`{3,}|~{3,})\s*([\w-]*)/);
    if (fence) {
      if (mark && line.trim() === fence.mark) fence = null;
      else fence.lines.push(line);
      continue;
    }
    if (mark) {
      fence = { mark: mark[1], info: mark[2], lines: [], section: out.sections.at(-1).title };
      out.fences.push(fence);
      continue;
    }
    if (/^\s*\|.*\|\s*$/.test(line)) {
      if (!table) out.tables.push(table = []);
      table.push(line.trim().slice(1, -1).split(/(?<!\\)\|/).map(plain));
      continue;
    }
    table = null;
    const heading = line.match(/^##\s+(.+)$/);
    if (heading) out.sections.push({ title: plain(heading[1]), words: 0 });
    else out.sections.at(-1).words += plain(line).split(' ').filter(Boolean).length;
  }
  return out;
}

function flow({ lines }) {
  const text = lines.filter((l) => !/^\s*%%/.test(l)).join('\n').trim();
  let graph;
  try {
    graph = parse(text);
  } catch {
    return null; // scripts/check-blog.mjs names the defect; the next source is drawn meanwhile
  }
  if (!graph.nodes.length) return null;
  const title = lines.map((l) => l.match(/^\s*%%\s*title:\s*(.+)$/)?.[1]).find(Boolean) ?? '';
  return { kind: 'flow', title, graph };
}

function table(rows, lang) {
  const [head, rule, ...body] = rows;
  if (!rule?.every((c) => /^:?-+:?$/.test(c)) || !body.length || head.length < 2) return null;
  const shown = body.slice(0, ROWS);
  const series = head.slice(1).map((name, i) => ({ name, values: shown.map((r) => number(r[i + 1] ?? '', lang)) }))
    .filter((s) => s.values.every(Boolean));
  if (series.length && shown.length > 1) {
    return { kind: 'bars', title: series.map((s) => s.name).join(' / '), labels: shown.map((r) => (/^[\d\s,.]+$/.test(r[0]) ? `${head[0]} ${r[0]}`.trim() : r[0])), series };
  }
  return { kind: 'pairs', title: `${head[0] || head[1]}${head[0] ? ` → ${head.slice(1).join(' · ')}` : ''}`, rows: shown.map((r) => [r[0], r.slice(1).filter(Boolean).join(' · ')]) };
}

export function figureOf(body, { lang = 'en', title = '', intro = title } = {}) {
  const { fences, tables, sections } = blocks(body);
  // The first flowchart short enough to read at a glance, else the first.
  const flows = fences.filter((f) => f.info === 'mermaid').map(flow).filter(Boolean);
  if (flows.length) return flows.find((f) => layout(f.graph).layers <= LAYERS) ?? flows[0];
  const read = tables.map((rows) => table(rows, lang)).filter(Boolean);
  const chosen = read.find((t) => t.kind === 'bars') ?? read[0];
  if (chosen) return chosen;
  const code = fences.find((f) => !['mermaid', 'viz'].includes(f.info) && f.lines.some((l) => l.trim()));
  if (code) return { kind: 'code', title: code.section || title, lines: code.lines.map((l) => l.replace(/\t/g, '  ').trimEnd()) };
  const named = sections.filter((s) => s.title || s.words).map((s) => ({ ...s, title: s.title || intro }));
  return { kind: 'outline', title, sections: (named.length ? named : [{ title: intro, words: 0 }]).slice(0, ROWS + 1) };
}

export function describe(figure) {
  const items = {
    flow: () => figure.graph.nodes.map((n) => plain(n.label)),
    bars: () => figure.labels.map((l, i) => `${l}: ${figure.series.map((s) => s.values[i].text).join(' / ')}`),
    pairs: () => figure.rows.map(([a, b]) => `${a}: ${b}`),
    code: () => figure.lines.filter((l) => l.trim()),
    outline: () => figure.sections.map((s) => s.title),
  }[figure.kind]();
  return { kind: figure.kind, title: figure.title, n: items.length, items };
}

const f1 = (n) => Number(n.toFixed(1));
const type = (x, y, size, fill, s, more = '') => `<text x="${f1(x)}" y="${f1(y)}" font-size="${size}" fill="${fill}"${more}>${escape(s)}</text>`;

// The largest size at which a text fits width x height, and its lines. Below the smallest size the
// text ends at a word with an ellipsis.
function fit(text, { width, height, sizes, weight = 600 }) {
  let best;
  for (const size of sizes) {
    const step = size * 1.22;
    const maxLines = Math.max(1, Math.floor(height / step));
    best = { ...wrap(text, { size, weight, width, maxLines }), size, step };
    best.whole = !best.cut && best.lines.every((l) => measure(l, size, weight) <= width) && best.lines.length * step <= height + 1;
    if (best.whole) break;
  }
  return best;
}
const paragraph = (t, x, top, fill, more = '') => t.lines.map((l, i) => type(x, top + t.size * 0.86 + i * t.step, t.size, fill, l, more)).join('');

function shapeSvg(shape, x, y, w, h, accent, first) {
  const paint = `fill="${INK.panel}" stroke="${first ? accent : INK.edge}" stroke-width="${first ? 3 : 2}"`;
  if (shape === 'diamond' || shape === 'hexagon') {
    const d = Math.min(h / 2, w * 0.12);
    return `<path d="M${f1(x + d)} ${f1(y)}H${f1(x + w - d)}L${f1(x + w)} ${f1(y + h / 2)}L${f1(x + w - d)} ${f1(y + h)}H${f1(x + d)}L${f1(x)} ${f1(y + h / 2)}Z" fill="${INK.panel}" stroke="${accent}" stroke-width="3" stroke-linejoin="round"/>`;
  }
  const r = ['round', 'stadium', 'circle'].includes(shape) ? h / 2 : 8;
  return `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" rx="${f1(Math.min(r, 28))}" ${paint}/>`;
}

function drawFlow({ graph }, box, accent) {
  const placed = layout(graph);
  const across = box.w > box.h; // the layers run along the longer side of the box
  const along = across ? box.w : box.h;
  const wide = across ? box.h : box.w;
  const cellL = along / placed.layers;
  const cellS = wide / placed.breadth;
  const cw = across ? cellL : cellS;
  const ch = across ? cellS : cellL;
  const labelled = graph.edges.some((e) => e.label);
  const w = Math.min(cw * (across ? (labelled ? 0.64 : 0.74) : 0.9), 300);
  const h = Math.min(ch * (across ? 0.76 : labelled ? 0.58 : 0.66), 150);
  const at = new Map(placed.nodes.map((n) => {
    const l = (n.layer + 0.5) * cellL;
    const s = wide / 2 + n.slot * cellS;
    return [n.id, { x: box.x + (across ? l : s), y: box.y + (across ? s : l), layer: n.layer }];
  }));
  const half = across ? w / 2 : h / 2;
  // One size of type for the whole diagram: the largest at which every label fits its node.
  const inset = (n) => (['diamond', 'hexagon'].includes(n.shape) ? Math.min(h / 2, w * 0.12) + 2 : across ? 10 : 5);
  const set = (n, sizes) => fit(plain(n.label) || n.id, { width: w - 2 * inset(n), height: h - 4, sizes });
  // A label is never cut: where one would be, the diagram is drawn as its shape alone.
  const fitted = graph.nodes.map((n) => set(n, [28, 26, 24, 22, 20, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9]));
  const nodeSize = Math.min(...fitted.map((t) => t.size));
  const named = fitted.every((t) => !t.cut && t.whole);
  const edges = graph.edges.filter((e) => e.from !== e.to).map((e) => {
    const [a, b] = [at.get(e.from), at.get(e.to)];
    const span = b.layer - a.layer;
    const point = (p, side) => (across ? [p.x + side * half, p.y] : [p.x, p.y + side * half]);
    // A step to the next layer runs straight across the gap; a longer one, or one that goes back,
    // bows out sideways, so it passes beside the nodes between and not behind them.
    const [p, q] = span > 0 ? [point(a, 1), point(b, -1)] : [point(a, -1), point(b, 1)];
    const bow = span === 1 ? 0 : cellS * 0.5 * (span > 0 ? 1 : -1);
    const lean = span > 0 ? Math.min(cellL * 0.5, 60) : -Math.min(cellL * 0.5, 60);
    const c = across ? [p[0] + lean, p[1] + bow, q[0] - lean, q[1] + bow] : [p[0] + bow, p[1] + lean, q[0] + bow, q[1] - lean];
    const line = `<path d="M${p.map(f1).join(' ')}C${c.map(f1).join(' ')} ${q.map(f1).join(' ')}" fill="none" stroke="${accent}" stroke-width="2.5"${e.line === 'dotted' ? ' stroke-dasharray="6 6"' : ''} stroke-linecap="round"/>`;
    const s = Math.sign(lean) * 9;
    const head = !e.arrow ? '' : across
      ? `<path d="M${f1(q[0])} ${f1(q[1])}l${-s} -6v12z" fill="${accent}"/>`
      : `<path d="M${f1(q[0])} ${f1(q[1])}l-6 ${-s}h12z" fill="${accent}"/>`;
    const text = plain(e.label);
    const size = across ? 17 : 13;
    // The words of a branch, where they fit between the nodes; the page's own diagram has them all.
    if (!text || !named || measure(text, size, 600) + 10 > (across ? (Math.abs(span) * cellL) - w - 12 : cellS / 2)) return line + head;
    const mid = [(p[0] + 3 * c[0] + 3 * c[2] + q[0]) / 8, (p[1] + 3 * c[1] + 3 * c[3] + q[1]) / 8];
    const tw = measure(text, size, 600) + 10;
    return `${line}${head}<rect x="${f1(mid[0] - tw / 2)}" y="${f1(mid[1] - size * 0.7)}" width="${f1(tw)}" height="${f1(size * 1.4)}" rx="4" fill="${INK.page}"/>`
      + type(mid[0], mid[1] + size * 0.35, size, INK.soft, text, ' text-anchor="middle" font-weight="600"');
  }).join('');
  const nodes = graph.nodes.map((n, i) => {
    const { x, y } = at.get(n.id);
    const t = set(n, [nodeSize]);
    return shapeSvg(n.shape, x - w / 2, y - h / 2, w, h, accent, i === 0)
      + (!named ? '' : paragraph(t, x, y - (t.lines.length * t.step) / 2 + t.size * 0.1, INK.ink, ' text-anchor="middle" font-weight="600"'));
  }).join('');
  return edges + nodes;
}

function drawBars({ labels, series }, box, accent) {
  const peaks = series.map((s) => Math.max(...s.values.map((v) => Math.abs(v.value))) || 1);
  // One scale for every series, unless they measure things of another order: then each has its own.
  const shared = Math.max(...peaks) / Math.min(...peaks) < 8;
  const scale = (i) => (shared ? Math.max(...peaks) : peaks[i]);
  const below = series.some((s) => s.values.some((v) => v.value < 0));
  const above = series.some((s) => s.values.some((v) => v.value > 0));
  const fills = [accent, INK.muted, INK.edge];
  const stacked = box.w < 600; // a narrow box names its series one under another
  const legend = series.length < 2 ? 0 : stacked ? series.length * 19 + 8 : 34;
  const row = (box.h - legend) / labels.length;
  const size = Math.max(12, Math.min(24, Math.round(row * 0.26)));
  const bar = Math.min(box.w > box.h ? 64 : 40, (row - size * 1.5) / series.length - 4);
  const valueSize = Math.max(12, Math.min(22, Math.round(bar)));
  const room = Math.max(...series.flatMap((s) => s.values.map((v) => measure(v.text, valueSize, 700)))) + 14;
  const span = (box.w - room) / (below && above ? 2 : 1);
  const zero = box.x + (below ? span : 0);
  const out = [];
  if (legend) {
    const each = stacked ? box.w : box.w / series.length;
    series.forEach((s, i) => {
      const [x, y] = [box.x + (stacked ? 0 : i * each), box.y + (stacked ? i * 19 : 0)];
      const t = fit(s.name, { width: each - 26, height: 24, sizes: [18, 16, 14, 13, 12, 11, 10, 9] });
      out.push(`<rect x="${f1(x)}" y="${f1(y)}" width="12" height="12" rx="3" fill="${fills[i % fills.length]}"/>`, type(x + 18, y + 11, t.size, INK.soft, t.lines[0]));
    });
  }
  const labelSize = Math.min(...labels.map((l) => fit(l, { width: box.w, height: 30, sizes: [size, 22, 20, 18, 16, 14, 13, 12, 11, 10].filter((n) => n <= size) }).size));
  labels.forEach((label, r) => {
    const top = box.y + legend + r * row;
    out.push(paragraph(fit(label, { width: box.w, height: labelSize * 1.3, sizes: [labelSize] }), box.x, top, INK.soft));
    if (below) out.push(`<path d="M${f1(zero)} ${f1(top + size * 1.4 - 4)}V${f1(top + row - 4)}" stroke="${INK.edge}" stroke-width="2"/>`);
    series.forEach((s, i) => {
      const v = s.values[r];
      const y = top + size * 1.4 + i * (bar + 4);
      const length = Math.max(2, (Math.abs(v.value) / scale(i)) * span);
      const x = v.value < 0 ? zero - length : zero;
      out.push(`<rect x="${f1(x)}" y="${f1(y)}" width="${f1(length)}" height="${f1(bar)}" rx="${f1(Math.min(5, bar / 3))}" fill="${fills[i % fills.length]}"/>`,
        type((v.value < 0 ? zero : zero + length) + 8, y + bar / 2 + valueSize * 0.35, valueSize, INK.ink, v.text, ' font-weight="700"'));
    });
  });
  return out.join('');
}

function drawPairs({ rows }, box, accent) {
  const row = box.h / rows.length;
  const split = box.w > 600;
  const sizes = split ? [28, 26, 24, 22, 20, 18, 16, 14] : [18, 17, 16, 15, 14, 13, 12, 11];
  return rows.map(([a, b], i) => {
    const y = box.y + i * row;
    const mark = `<rect x="${f1(box.x)}" y="${f1(y + 4)}" width="5" height="${f1(row - 14)}" rx="2.5" fill="${accent}"/>`;
    if (split) {
      const w = box.w / 2 - 50;
      const [l, r] = [[a, 700], [b, 400]].map(([s, weight]) => fit(s, { width: w, height: row - 14, sizes, weight }));
      const mid = (t) => y + (row - 6 - t.lines.length * t.step) / 2;
      return `${mark}${paragraph(l, box.x + 24, mid(l), INK.ink, ' font-weight="700"')}`
        + `<path d="M${f1(box.x + box.w / 2 - 14)} ${f1(y + row / 2 - 3)}h36m-10-8 10 8-10 8" fill="none" stroke="${accent}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`
        + paragraph(r, box.x + box.w / 2 + 50, mid(r), INK.soft);
    }
    const l = fit(a, { width: box.w - 18, height: (row - 14) * 0.5, sizes, weight: 700 });
    const r = fit(b, { width: box.w - 18, height: row - 14 - l.lines.length * l.step, sizes: sizes.slice(2), weight: 400 });
    return `${mark}${paragraph(l, box.x + 18, y + 4, INK.ink, ' font-weight="700"')}${paragraph(r, box.x + 18, y + 6 + l.lines.length * l.step, INK.soft)}`;
  }).join('');
}

function drawCode({ lines }, box, accent) {
  const first = lines.findIndex((l) => l.trim());
  const kept = lines.slice(first);
  while (!kept.at(-1).trim()) kept.pop(); // a figure of kind code holds a line with text
  // A line or two is a quotation: as large as its longest word allows, broken between words.
  const longest = Math.max(...kept.flatMap((l) => (kept.length > 2 ? [l] : l.split(' '))).map((l) => l.length + (kept.length > 2 ? 0 : 2)), 1);
  const size = Math.max(12, Math.min(kept.length > 2 ? 30 : 64, Math.floor(box.w / (longest * MONO_ADVANCE)), Math.floor(box.h / (kept.length * 1.5))));
  const step = size * 1.5;
  const room = Math.floor(box.w / (size * MONO_ADVANCE));
  // A line longer than the box goes on under itself, indented: code is never cut short on its right.
  const set = kept.flatMap((l) => {
    const parts = [];
    for (let rest = l, lead = ''; ; lead = '  ') {
      const end = room - lead.length;
      if (rest.length <= end) { parts.push(lead + rest); return parts; }
      const space = rest.lastIndexOf(' ', end);
      const at = space > end / 2 ? space : end;
      parts.push(lead + rest.slice(0, at));
      rest = rest.slice(at).trimStart();
    }
  }).slice(0, Math.max(1, Math.floor(box.h / step)));
  const top = box.y + Math.max(0, (box.h - set.length * step) / 2);
  return set.map((l, i) => {
    const comment = /^\s*(#|\/\/|--|;|%)/.test(l);
    return type(box.x, top + size + i * step, size, comment ? INK.muted : i ? INK.soft : accent, l, ` font-family="${MONO}" xml:space="preserve"`);
  }).join('');
}

function drawOutline({ sections }, box, accent) {
  const most = Math.max(1, ...sections.map((s) => s.words));
  const row = box.h / sections.length;
  const bar = Math.min(18, row * 0.2);
  const set = (s, sizes) => fit(s.title, { width: box.w, height: row - bar - 8, sizes });
  const size = Math.min(...sections.map((s) => set(s, [28, 26, 24, 22, 20, 18, 17, 16, 15, 14, 13, 12, 11]).size));
  return sections.map((s, i) => {
    const y = box.y + i * row;
    const t = set(s, [size]);
    const top = y + t.lines.length * t.step + 4;
    return paragraph(t, box.x, y, INK.ink, ' font-weight="600"')
      + `<rect x="${f1(box.x)}" y="${f1(top)}" width="${f1(box.w)}" height="${f1(bar)}" rx="${f1(bar / 2)}" fill="${INK.panel}"/>`
      + `<rect x="${f1(box.x)}" y="${f1(top)}" width="${f1(Math.max(bar, (s.words / most) * box.w))}" height="${f1(bar)}" rx="${f1(bar / 2)}" fill="${accent}" opacity="${i % 2 ? 0.7 : 1}"/>`;
  }).join('');
}

const DRAW = { flow: drawFlow, bars: drawBars, pairs: drawPairs, code: drawCode, outline: drawOutline };
export const draw = (figure, box, accent) => DRAW[figure.kind](figure, box, accent);

// The picture a page shows: the figure alone, wide, under its own title. The post's title stands
// beside the picture on every page, so the picture does not repeat it.
export function cover(figure, { accent, lang, title }) {
  const { width: W, height: H, pad } = COVER;
  const head = figure.kind === 'outline' ? '' : figure.title;
  const top = head ? pad + 50 : pad;
  const box = { x: pad, y: top, w: W - 2 * pad, h: H - top - pad };
  const caption = head ? fit(head, { width: W - 2 * pad, height: 32, sizes: [26, 24, 22, 20, 18, 16], weight: 600 }) : null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" xml:lang="${lang}"><title>${escape(title)}</title>`
    + `<rect width="${W}" height="${H}" fill="${INK.page}"/><rect width="8" height="${H}" fill="${accent}"/><g font-family="${SANS}">`
    + `${caption ? paragraph(caption, pad, pad - 14, INK.muted, ' font-weight="600"') : ''}${draw(figure, box, accent)}</g></svg>\n`;
}
