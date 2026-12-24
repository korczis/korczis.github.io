// The New Year card (Pour féliciter): what scripts/build-pf.mjs writes and scripts/build-og.mjs draws.
// Everything on it is derived. The year follows the date the data was measured, never the clock of the
// machine: from the month data/pf.toml names it wishes the coming year, else the running one, so --check
// is the same everywhere. Every firework is one live project of data/projects.toml, coloured by its
// category, so a new project adds a firework. The digits of the year are strokes on the lattice of the
// site's glyphs, not a font, so they look the same on every renderer. The art is flat (few colours, no
// gradient): it survives the palette the PNGs are quantised to.
//   season(at, conf)              { year, from, until }: the year wished and the days the landing shows it
//   fireworks(projects, keys)     one firework per live project: { repo, name, category, colour, ... }
//   art({ format, lang, ... })    the SVG of one format (FORMATS), in one language
//   cardArt({ ... })              the right side of the page's Open Graph card
//   build({ root, ... })          write (or check) the pages, the art, the embeds and data/pf.json
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const INK = {
  sky: '#0b1026', band: '#141b3d', haze: '#1f2a5c', city: '#070a18', window: '#fbbf24', star: '#c7d2fe',
  dial: '#fef3c7', rim: '#f59e0b', tick: '#92400e', coat: '#111827', fold: '#334155', shirt: '#f9fafb', skin: '#f2c6a0',
  shade: '#d69e74', hair: '#94a3b8', red: '#dc2626', silver: '#cbd5e1', text: '#f9fafb', muted: '#a5b4fc',
};
// One colour per category of data/projects.toml, in its order; more categories start over.
export const BURSTS = ['#60a5fa', '#34d399', '#f472b6', '#fbbf24', '#a78bfa', '#fb7185', '#22d3ee', '#f97316'];

// The formats a greeting is shared in: the drawing's own size and the pixels it is rendered at.
export const FORMATS = {
  wide: { w: 1200, h: 630, scale: 2 },
  square: { w: 1080, h: 1080, scale: 2 },
  story: { w: 1080, h: 1920, scale: 2 },
  wallpaper: { w: 1920, h: 1080, scale: 2 },
};

const n = (x) => Number(x.toFixed(1));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
// A seeded generator: the same seed draws the same sky.
function seeded(seed) {
  let state = hash(seed);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

export function season(at, { month, until_month: untilMonth, until_day: untilDay }) {
  const date = new Date(at);
  const coming = date.getUTCMonth() + 1 >= month;
  const year = date.getUTCFullYear() + (coming ? 1 : 0);
  const two = (x) => String(x).padStart(2, '0');
  return { year, from: `${year - 1}-${two(month)}-01`, until: `${year}-${two(untilMonth)}-${two(untilDay)}` };
}

export function fireworks(projects, categories) {
  return projects.filter((p) => p.url).map((p) => ({
    repo: p.repo, name: p.name, category: p.category, url: p.url,
    colour: BURSTS[Math.max(0, categories.indexOf(p.category)) % BURSTS.length],
  }));
}

// Digits as strokes on a 2x4 lattice (x 0..2, y 0..4).
const DIGITS = {
  0: 'M0 0H2V4H0Z', 1: 'M.4 .8L1.4 0V4', 2: 'M0 0H2V2H0V4H2', 3: 'M0 0H2V4H0M.5 2H2', 4: 'M0 0V2H2M2 0V4',
  5: 'M2 0H0V2H2V4H0', 6: 'M2 0H0V4H2V2H0', 7: 'M0 0H2L.8 4', 8: 'M0 0H2V4H0ZM0 2H2', 9: 'M2 2H0V0H2V4H0',
};
// The year in strokes: x, y its top left corner, size its height.
function digits(year, x, y, size, colour) {
  const unit = size / 4;
  const step = unit * 2.95;
  return [...String(year)].map((d, i) => `<path transform="translate(${n(x + i * step)} ${n(y)}) scale(${n(unit)})" d="${DIGITS[d]}" `
    + `fill="none" stroke="${colour}" stroke-width=".52" stroke-linecap="round" stroke-linejoin="round"/>`).join('');
}
export const digitsWidth = (size) => (size / 4) * (2.95 * 3 + 2);

// One firework: rays with a spark at each end and a second ring between them; a plain one, small on the
// Open Graph card with its byte budget, has only the rays.
function burst({ x, y, r, colour, seed, plain = false }) {
  const random = seeded(seed);
  const rays = 10 + Math.floor(random() * 5);
  const turn = random() * Math.PI;
  const lines = [];
  const dots = [];
  for (let i = 0; i < rays; i += 1) {
    const a = turn + (i / rays) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    lines.push(`M${n(x + c * r * 0.3)} ${n(y + s * r * 0.3)}L${n(x + c * r * 0.82)} ${n(y + s * r * 0.82)}`);
    dots.push(`<circle cx="${n(x + c * r)}" cy="${n(y + s * r)}" r="${n(r * 0.055)}"/>`);
    if (plain) continue;
    const b = a + Math.PI / rays;
    dots.push(`<circle cx="${n(x + Math.cos(b) * r * 0.6)}" cy="${n(y + Math.sin(b) * r * 0.6)}" r="${n(r * 0.035)}"/>`);
  }
  return `<g fill="${colour}"><path d="${lines.join('')}" fill="none" stroke="${colour}" stroke-width="${n(Math.max(1.5, r * 0.035))}" stroke-linecap="round"/>${dots.join('')}</g>`;
}

// The clock at ten sharp and, before it, the majordomus with his tray: r the dial's radius, (x, y)
// its centre. His head is the hub of the hands.
function majordomus(x, y, r) {
  const ticks = Array.from({ length: 12 }, (_v, i) => {
    const a = (i / 12) * Math.PI * 2;
    const inner = i % 3 === 0 ? 0.8 : 0.86;
    return `M${n(Math.sin(a) * 200 * inner)} ${n(-Math.cos(a) * 200 * inner)}L${n(Math.sin(a) * 186)} ${n(-Math.cos(a) * 186)}`;
  }).join('');
  const c = INK;
  return `<g transform="translate(${n(x)} ${n(y)}) scale(${(r / 200).toFixed(3)})" stroke-linejoin="round" stroke-linecap="round">
<circle r="200" fill="${c.dial}" stroke="${c.rim}" stroke-width="14"/>
<path d="${ticks}" stroke="${c.tick}" stroke-width="8"/>
<path d="M0 0V-150" stroke="${c.coat}" stroke-width="9"/><path d="M0 0L-92 -53" stroke="${c.coat}" stroke-width="15"/>
<path d="M-104 262C-108 150 -84 92 -36 74H36C84 92 108 150 104 262Z" fill="${c.coat}"/>
<path d="M-132 150L-84 120L-60 262H-104Z" fill="${c.coat}"/>
<path d="M-30 72L0 200L30 72Z" fill="${c.shirt}"/>
<path d="M-32 72L-62 112L-40 122L-2 214L-8 262M32 72L62 112L40 122L2 214L8 262" fill="none" stroke="${c.fold}" stroke-width="4"/>
<circle cx="0" cy="136" r="4" fill="${c.coat}"/><circle cx="0" cy="162" r="4" fill="${c.coat}"/>
<path d="M-15 44H15V80L0 94L-15 80Z" fill="${c.shade}"/>
<path d="M-28 78L0 90L28 78L26 106L0 94L-26 106Z" fill="${c.red}"/>
<path d="M-45 -26C-45 -64 45 -64 45 -26V14C45 46 20 62 0 62C-20 62 -45 46 -45 14Z" fill="${c.skin}"/>
<path d="M-47 0C-58 -44 -34 -70 4 -68C44 -68 56 -38 47 0C44 -16 40 -30 32 -40C6 -32 -20 -34 -34 -42C-40 -28 -44 -14 -47 0Z" fill="${c.hair}"/>
<path d="M-47 2c-9-4-11 14 0 18M47 2c9-4 11 14 0 18" fill="${c.shade}" stroke="${c.shade}" stroke-width="4"/>
<path d="M-31 -17L-9 -13" stroke="${c.fold}" stroke-width="5"/><path d="M9 -18Q20 -27 32 -20" stroke="${c.fold}" stroke-width="5" fill="none"/>
<path d="M-29 -3H-9" stroke="${c.coat}" stroke-width="4"/><circle cx="-16" cy="1" r="4" fill="${c.coat}"/>
<circle cx="20" cy="0" r="14" fill="${c.shirt}" stroke="${c.rim}" stroke-width="4"/><path d="M9 -4H31" stroke="${c.coat}" stroke-width="4"/><circle cx="24" cy="1" r="4" fill="${c.coat}"/>
<path d="M32 9C46 40 40 70 34 104" fill="none" stroke="${c.rim}" stroke-width="2.5"/>
<path d="M1 0L-4 20H5" fill="none" stroke="${c.shade}" stroke-width="4"/>
<path d="M0 30C-10 22 -26 28 -34 20C-32 38 -10 40 0 33C10 40 32 38 34 20C26 28 10 22 0 30Z" fill="${c.hair}"/>
<path d="M-9 46H9" stroke="${c.shade}" stroke-width="4"/>
<path d="M-84 128C-120 158 -140 162 -150 116" fill="none" stroke="${c.coat}" stroke-width="42"/>
<path d="M-150 116L-151 104" stroke="${c.shirt}" stroke-width="36" stroke-linecap="butt"/>
<path d="M-172 92C-168 106 -134 106 -130 92Z" fill="${c.shirt}"/>
<path d="M-226 82H-76C-84 96 -218 96 -226 82Z" fill="${c.silver}" stroke="${c.fold}" stroke-width="3"/>
<path d="M-192 80H-164M-178 80V46M-196 8H-160C-160 34 -166 46 -178 46C-190 46 -196 34 -196 8Z" fill="${c.shirt}" stroke="${c.fold}" stroke-width="3"/>
<path d="M-193 22H-163C-164 36 -169 43 -178 43C-187 43 -192 36 -193 22Z" fill="${c.window}"/>
<path d="M-136 80H-108M-122 80V46M-140 8H-104C-104 34 -110 46 -122 46C-134 46 -140 34 -140 8Z" fill="${c.shirt}" stroke="${c.fold}" stroke-width="3"/>
<path d="M-137 22H-107C-108 36 -113 43 -122 43C-131 43 -136 36 -137 22Z" fill="${c.window}"/>
<path d="M84 128C120 170 112 214 60 214" fill="none" stroke="${c.coat}" stroke-width="42"/><path d="M84 146C104 176 98 196 66 197" fill="none" stroke="${c.fold}" stroke-width="3"/>
<path d="M58 196L20 198L20 232L58 232Z" fill="${c.shirt}"/>
<path d="M16 204H44V300L30 290L16 300Z" fill="${c.shirt}" stroke="${c.silver}" stroke-width="3"/>
</g>`;
}

// A row of houses along the bottom, with some windows still lit.
function city(w, h, top, seed) {
  const random = seeded(seed);
  const walls = [];
  const lit = [];
  const unit = Math.max(40, w / 26);
  for (let x = -10; x < w;) {
    const bw = unit * (0.8 + random() * 0.9);
    const bh = (h - top) * (0.45 + random() * 0.55);
    const y = h - bh;
    walls.push(random() < 0.3 ? `M${n(x)} ${h}V${n(y)}L${n(x + bw / 2)} ${n(y - unit * 0.5)}L${n(x + bw)} ${n(y)}V${h}Z` : `M${n(x)} ${h}V${n(y)}H${n(x + bw)}V${h}Z`);
    for (let wy = y + 14; wy < h - 14; wy += 24) {
      for (let wx = x + 11; wx < x + bw - 14; wx += 19) if (random() < 0.28) lit.push(`M${n(wx)} ${n(wy)}h7v10h-7z`);
    }
    x += bw + 3;
  }
  return `<path d="${walls.join('')}" fill="${INK.city}"/><path d="${lit.join('')}" fill="${INK.window}"/>`;
}

// Stars over a box from its left edge, none in the areas of `keep`: one would read as an accent.
function stars({ x, w, h }, count, seed, keep) {
  const random = seeded(seed);
  const all = Array.from({ length: count }, () => ({ x: x + random() * w, y: random() * h, r: 0.8 + random() * 1.6 }));
  return `<g fill="${INK.star}">${all.filter((s) => keep.every(([kx, ky, kr]) => Math.hypot(s.x - kx, s.y - ky) > kr))
    .map((s) => `<circle cx="${n(s.x)}" cy="${n(s.y)}" r="${n(s.r)}"/>`).join('')}</g>`;
}

// Bursts spread over a box by the golden angle, clear of the areas in `keep` ([x, y, radius]): each
// takes, of many seeded places, the one furthest from everything already there.
export function spread(list, { x, y, w, h, r }, keep = []) {
  const placed = keep.map(([kx, ky, kr]) => ({ x: kx, y: ky, r: kr }));
  return list.map((f, i) => {
    const random = seeded(`${f.repo}:${i}`);
    const size = r * (0.65 + random() * 0.6);
    let best = null;
    for (let k = 0; k < 60; k += 1) {
      const at = { x: x + random() * w, y: y + random() * h, r: size };
      at.free = Math.min(...placed.map((p) => Math.hypot(p.x - at.x, p.y - at.y) - p.r - size), w);
      if (!best || at.free > best.free) best = at;
    }
    placed.push(best);
    return { ...f, x: best.x, y: best.y, r: size, seed: f.repo };
  });
}

const FONT = 'Inter, Helvetica Neue, Helvetica, Arial, sans-serif';
const lines = (list, x, y, size, step, { colour, weight = 400, anchor = 'start' }) => list
  .map((l, i) => `<text x="${n(x)}" y="${n(y + i * step)}" font-size="${size}" font-weight="${weight}" text-anchor="${anchor}" fill="${colour}">${esc(l)}</text>`).join('');

export function art({ format, year, words, list, address, lang }) {
  const { w, h } = FORMATS[format];
  const tall = h >= w;
  const k = tall ? w / 1080 : w / 1200;
  const dial = tall ? { x: w * 0.56, y: h - 330 * k, r: 250 * k } : { x: w - 265 * k, y: h - 255 * k, r: 190 * k };
  const size = (tall ? 230 : 150) * k;
  const left = tall ? (w - digitsWidth(size)) / 2 : 70 * k;
  const top = format === 'story' ? 330 : format === 'square' ? 84 : h * 0.24;
  const at = tall ? w / 2 : 70 * k;
  const anchor = tall ? 'middle' : 'start';
  const under = top + size + (tall ? 84 : 72) * k;
  const step = 54 * k;
  // The text keeps its place: no burst starts behind it.
  const keep = [[dial.x, dial.y, dial.r * 1.12]];
  for (let i = 0; i <= 6; i += 1) keep.push([left + (digitsWidth(size) * i) / 6, top + size / 2, size * 0.62], [at + (tall ? (i - 3) * 110 * k : i * 85 * k), under + step / 2, step * 1.3]);
  const sky = spread(list, { x: 40, y: 40, w: w - 80, h: h * (format === 'story' ? 0.68 : 0.74) - 40, r: (format === 'story' ? 74 : 46) * k }, keep);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xml:lang="${lang}" role="img" aria-label="${esc(words.title)}">
<rect width="${w}" height="${h}" fill="${INK.sky}"/>
<circle cx="${n(dial.x)}" cy="${n(dial.y)}" r="${n(dial.r * 2.3)}" fill="${INK.band}"/><circle cx="${n(dial.x)}" cy="${n(dial.y)}" r="${n(dial.r * 1.5)}" fill="${INK.haze}"/>
${stars({ x: 0, w, h: h * 0.8 }, tall ? 130 : 90, `stars:${year}`, keep)}
${sky.map(burst).join('\n')}
${city(w, h, h - (tall ? 210 : 120) * k, `city:${year}`)}
${majordomus(dial.x, dial.y, dial.r)}
<g font-family="${FONT}">
${lines([words.eyebrow], at, top - 34 * k, n(26 * k), 0, { colour: INK.muted, weight: 700, anchor })}
${digits(year, left, top, size, INK.dial)}
${lines(words.lines, at, under, n(40 * k), step, { colour: INK.text, weight: 800, anchor })}
</g>
<g font-family="${FONT}"><rect x="0" y="${n(h - 50 * k)}" width="${w}" height="${n(50 * k)}" fill="${INK.city}"/>${lines([`Sig Nihl · ${address}`], tall ? w / 2 : 70 * k, h - 18 * k, n(22 * k), 0, { colour: INK.star, weight: 600, anchor })}</g>
</svg>
`;
}

// The right side of the Open Graph card (scripts/build-og.mjs draws the left one: the owner, the
// address, the title and the description), 1200x630, right of x 820.
export function cardArt({ list, year }) {
  const dial = { x: 1010, y: 428, r: 158 };
  const keep = [[dial.x, dial.y, dial.r * 1.05]];
  const sky = spread(list, { x: 850, y: 40, w: 320, h: 210, r: 30 }, keep).map((f) => ({ ...f, plain: true }));
  return `<circle cx="${dial.x}" cy="${dial.y}" r="190" fill="${INK.haze}"/>${stars({ x: 830, w: 360, h: 420 }, 16, `stars:${year}`, keep)}${sky.map(burst).join('')}${majordomus(dial.x, dial.y, dial.r)}`;
}

// --- what is written -----------------------------------------------------------------------------
export const MARK = '# generated by scripts/build-pf.mjs from data/pf.toml; do not edit';
export const COLOURS = 64;
const sha = (data) => createHash('sha256').update(data).digest('hex').slice(0, 16);
const q = (s) => JSON.stringify(s);

// An SVG as a PNG of the given width, on a palette (rsvg-convert, pngquant: the tools and packages of
// scripts/build-og.mjs, which the scheduled refresh installs).
export function render(svg, file, width, run = execFileSync) {
  run('rsvg-convert', ['--width', String(width), '--output', file], { input: svg });
  run('pngquant', ['--speed', '1', '--strip', '--nofs', '--force', '--output', file, String(COLOURS), file]);
}

export const pngSize = (bytes) => ({ width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) });

// Writes every file of the card under root, or with check returns what is missing, stale or
// orphaned. A picture is rendered again only when its SVG changed, is missing or is not the recorded
// PNG: renderers on other machines have other fonts, and an unchanged picture must not churn.
export function build({ root, conf, projects, categories, at, languages, base, check = false, draw = render }) {
  const isDefault = (lang) => lang === languages[0];
  const suffix = (lang) => (isDefault(lang) ? '' : `.${lang}`);
  const pick = (o, key, lang) => (isDefault(lang) ? o[key] : o[`${key}_${lang}`]);
  const { year, from, until } = season(at, conf);
  const say = (o, key, lang) => pick(o, key, lang).replaceAll('{year}', year);
  const list = fireworks(projects, categories);
  const findings = [];
  const write = (rel, text) => {
    const file = join(root, rel);
    if (existsSync(file) && readFileSync(file, 'utf8') === text) return;
    if (check) { findings.push(`${rel} is ${existsSync(file) ? 'stale' : 'missing'}`); return; }
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  const manifestFile = join(root, 'data/pf.json');
  const stored = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, 'utf8')).pictures : {};
  const pictures = {};
  const wanted = new Set();
  for (const lang of languages) {
    const path = `${isDefault(lang) ? '' : `${lang}/`}pf`;
    const url = `${base}/${path}/`;
    const alt = say(conf.art, 'alt', lang);
    write(`content/pf${suffix(lang)}.md`, `+++
${MARK}
title = ${q(say(conf, 'title', lang))}
description = ${q(say(conf, 'description', lang))}
template = "pf.html"
path = ${q(path)}

[extra]
article_title = ${q(say(conf, 'article_title', lang))}
terms = ["majordomus", "ai-agent", "open-graph", "png"]
seo_title = ${q(say(conf, 'seo_title', lang))}
og_title = ${q(say(conf, 'og_title', lang))}
og_description = ${q(say(conf, 'og_description', lang))}
og_image = "og/${isDefault(lang) ? '' : `${lang}-`}pf.png"
schema = "page"
keywords = ${q(pick(conf, 'keywords', lang))}
[[extra.viz]]
id = "sky"
kind = "fireworks"
source = "catalogue.live"
title = "pf_sky_title"
lead = "pf_sky_lead"
span = 3
height = "lg"
tone = "night"
+++
${pick(conf.body, 'text', lang).trim()}
`);
    const words = { title: say(conf, 'title', lang), eyebrow: pick(conf.art, 'eyebrow', lang), lines: pick(conf.art, 'lines', lang) };
    pictures[lang] = {};
    for (const [format, { w, h, scale }] of Object.entries(FORMATS)) {
      const rel = `static/pf/${format}-${lang}.png`;
      const file = join(root, rel);
      const svg = art({ format, year, words, list, address: url.replace(/^https?:\/\//, ''), lang });
      const known = stored[lang]?.[format];
      const same = known?.svg === sha(svg) && existsSync(file) && known.png === sha(readFileSync(file));
      wanted.add(`${format}-${lang}.png`);
      if (check) {
        if (!same) findings.push(`${rel} is missing or not the picture its drawing gives`);
        pictures[lang][format] = known;
        continue;
      }
      if (!same) {
        mkdirSync(dirname(file), { recursive: true });
        draw(svg, file, w * scale);
      }
      const bytes = readFileSync(file);
      pictures[lang][format] = { path: rel.replace(/^static\//, ''), ...pngSize(bytes), bytes: bytes.length, drawn: { width: w, height: h }, svg: sha(svg), png: sha(bytes) };
    }
    // The embed: the wide drawing itself, as an SVG that fills its frame and leads to the page; it
    // frames on any site, stays sharp at any size and loads no script.
    const wide = FORMATS.wide;
    const image = `${base}/pf/wide-${lang}.png`;
    wanted.add(`embed-${lang}.svg`).add(`oembed-${lang}.json`);
    const drawing = art({ format: 'wide', year, words: { ...words, title: alt }, list, address: url.replace(/^https?:\/\//, ''), lang });
    write(`static/pf/embed-${lang}.svg`, drawing.replace(`width="${wide.w}" height="${wide.h}"`, 'width="100%" height="100%"')
      .replace('>\n', `>\n<a href="${url}" target="_top">\n`).replace(/<\/svg>\n$/, '</a>\n</svg>\n'));
    write(`static/pf/oembed-${lang}.json`, `${JSON.stringify({
      version: '1.0', type: 'rich', title: words.title, author_name: 'Sig Nihl', author_url: url, provider_name: new URL(base).host, provider_url: `${base}/`,
      thumbnail_url: image, thumbnail_width: wide.w * wide.scale, thumbnail_height: wide.h * wide.scale, width: 600, height: 315,
      html: `<iframe src="${base}/pf/embed-${lang}.svg" width="600" height="315" title="${esc(words.title)}" style="border:0;max-width:100%" loading="lazy"></iframe>`,
    }, null, 1)}\n`);
  }
  const dir = join(root, 'static/pf');
  for (const name of existsSync(dir) ? readdirSync(dir) : []) {
    if (wanted.has(name) || name === 'README.md') continue;
    if (check) findings.push(`static/pf/${name} is no picture or embed of the card`);
    else unlinkSync(join(dir, name));
  }
  write('data/pf.json', `${JSON.stringify({ schema: 'korczis-hub-pf/v1', year, from, until, fireworks: list, pictures }, null, 1)}\n`);
  return { year, findings, pictures: Object.keys(FORMATS).length * languages.length, fireworks: list.length };
}
