#!/usr/bin/env node
// Every route of the built site, derived for the browser suite in tests/e2e. Rule
// project.every-route-tested. The routes are the pages of the built sitemap (indexable), the built
// pages the sitemap leaves out (kept out of the index, such as a tag of one project), the addresses
// that moved to another home (data/moved.toml: each page left behind, and one address below each that
// nobody listed) and the not-found page in every language (Pages answers 404.html for any missing address, and the site
// shows its Czech twin under /cs/). The suite opens
// each route in a real browser as a test of its own, named by its path; this file derives the list
// both read, what GitHub Pages answers for an address of the build (the suite serves the build so),
// what each built head says (the suite's cross-page checks: a card no other page uses, hreflang
// answered both ways) and the counts the site shows (data/routes.json).
//
// usage: node scripts/routes.mjs [--site <dir>]            every route with its kind and language
//        node scripts/routes.mjs --check [--site <dir>]    the gate: playwright test --list holds exactly
//          one test per route (none missing, none twice, none for an address the build does not have),
//          the build has its 404.html, and data/routes.json counts this build
//        node scripts/routes.mjs --write [--site <dir>]    write data/routes.json from the build
// --site defaults to SITE_DIR, else public/ (npm run build). The gate routes-lib runs
// scripts/check-routes.mjs with line coverage of this file at 100 %.
import { spawnSync } from 'node:child_process';
import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';
import { isDefault, languages, readToml } from './lib/derive.mjs';
import { pagesOf } from './lib/moved.mjs';

const SELF = fileURLToPath(import.meta.url);
export const ROOT = join(dirname(SELF), '..');
export const DATA = 'data/routes.json';
// The address the not-found test asks for, under every language's prefix: no build has it.
export const MISSING = 'this-page-does-not-exist/';
const CLI = join(ROOT, 'node_modules/@playwright/test/cli.js');

const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

// The sitemap of a build: its home address (the shortest <loc>; every other page is under it) and
// the path of every page it lists, from that home ('/', '/about/', '/cs/about/').
export function sitemapOf(site) {
  const file = join(site, 'sitemap.xml');
  if (!existsSync(file)) throw new Error(`${file} does not exist: run npm run build first`);
  const locs = [...readFileSync(file, 'utf8').matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => decode(m[1]));
  if (!locs.length) throw new Error(`${file} lists no page`);
  const base = locs.reduce((a, b) => (b.length < a.length ? b : a)).replace(/\/?$/, '/');
  const outside = locs.find((loc) => !loc.startsWith(base));
  if (outside) throw new Error(`${file} lists ${outside}, outside its home ${base}`);
  return { base, paths: locs.map((loc) => `/${loc.slice(base.length)}`) };
}

// Every directory of the build with an index.html, as a path ('/', '/tags/java/').
function builtPages(site) {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.isDirectory()) walk(join(dir, e.name));
      else if (e.name === 'index.html') out.push(`/${relative(site, dir).split(sep).join('/')}/`.replace(/^\/\/$/, '/'));
    }
  };
  walk(site);
  return out.sort();
}

// The routes of a build: { base, routes: [{ title, path, url, kind, lang }] }, kind one of
// indexable, noindex, moved, moved-unlisted and not-found; the title is the path, so a route is found
// by its address. An address that moved carries `to`, where it leads. A page counts as moved only when
// data/moved.toml lists it. Beside each moved place stands an address that only looks like it
// ("/weapon-<missing>/" is not below "/weapon/"): it must stay a plain not-found page.
export function routesOf(site, langs = languages(), moved = readToml('data/moved.toml').moved) {
  const { base, paths } = sitemapOf(site);
  const others = langs.filter((l) => !isDefault(l));
  const langOf = (path) => others.find((l) => path.startsWith(`/${l}/`)) ?? langs.find(isDefault);
  const listed = new Set(paths);
  const built = builtPages(site);
  const left = new Map(pagesOf(moved, langs).map((p) => [p.path, p]));
  const places = moved.filter((e) => built.some((p) => left.has(p) && p.startsWith(e.from)));
  const lost = existsSync(join(site, '404.html'));
  const routes = [
    ...paths.map((path) => ({ path, kind: 'indexable' })),
    ...built.filter((p) => !listed.has(p) && !left.has(p)).map((path) => ({ path, kind: 'noindex' })),
    ...built.filter((p) => !listed.has(p) && left.has(p)).map((path) => ({ ...left.get(path), kind: 'moved' })),
    ...(lost ? places.flatMap((e) => [
      { path: e.from + MISSING, to: e.to + MISSING, kind: 'moved-unlisted' },
      { path: `${e.from.slice(0, -1)}-${MISSING}`, kind: 'not-found' },
    ]) : []),
    ...(lost ? langs.map((l) => ({ path: `/${isDefault(l) ? '' : `${l}/`}${MISSING}`, kind: 'not-found' })) : []),
  ];
  return { base, routes: routes.map((r) => ({ title: r.path, ...r, url: base + r.path.slice(1), lang: r.lang ?? langOf(r.path) })) };
}

// What GitHub Pages answers for an address under base, from the built site: the file, a directory's
// index.html, a redirect to the directory's address with its slash, or 404.html with 404.
export function answer(site, base, href) {
  const url = new URL(href);
  const missing = { status: 404, path: join(site, '404.html') };
  let rel;
  try {
    rel = decodeURIComponent(url.pathname.slice(new URL(base).pathname.length));
  } catch {
    return missing;
  }
  const file = resolve(site, rel);
  if (file !== resolve(site) && !file.startsWith(resolve(site) + sep)) return missing;
  if (rel === '' || rel.endsWith('/')) return existsSync(join(file, 'index.html')) ? { status: 200, path: join(file, 'index.html') } : missing;
  if (existsSync(file) && statSync(file).isFile()) return { status: 200, path: file };
  if (existsSync(join(file, 'index.html'))) return { status: 301, location: `${url.origin}${url.pathname}/${url.search}` };
  return missing;
}

// The head of an HTML file, read without the rest (a page is up to a megabyte, its head a few kB).
function readHead(file) {
  const fd = openSync(file, 'r');
  try {
    let text = '';
    const buffer = Buffer.alloc(65536);
    for (let at = 0; !text.includes('</head>');) {
      const n = readSync(fd, buffer, 0, buffer.length, at);
      if (!n) break;
      text += buffer.subarray(0, n).toString('utf8');
      at += n;
    }
    return text;
  } finally {
    closeSync(fd);
  }
}

// What a built head says, read without a parser: og:image, robots, canonical and the hreflang
// alternates ({ lang: href }).
export function headOf(html) {
  const end = html.indexOf('</head>');
  const tags = [...(end === -1 ? html : html.slice(0, end)).matchAll(/<(?:meta|link)\b[^>]*>/g)].map((m) => m[0]);
  const attr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`));
    return m ? decode(m[1]) : null;
  };
  const meta = (key) => tags.find((t) => attr(t, 'property') === key || attr(t, 'name') === key);
  return {
    image: attr(meta('og:image') ?? '', 'content'),
    robots: attr(meta('robots') ?? '', 'content'),
    canonical: attr(tags.find((t) => attr(t, 'rel') === 'canonical') ?? '', 'href'),
    alternates: Object.fromEntries(tags.filter((t) => attr(t, 'rel') === 'alternate' && attr(t, 'hreflang'))
      .map((t) => [attr(t, 'hreflang'), attr(t, 'href')])),
  };
}

// Whether a route is a page of this site: not the shared 404.html, and not an address that moved.
export const isPage = (route) => ['indexable', 'noindex'].includes(route.kind);

// The built head of every page route (the not-found routes share 404.html), by path.
export function headsOf(site, routes) {
  return Object.fromEntries(routes.filter(isPage).map((r) => [r.path, headOf(readHead(join(site, r.path, 'index.html')))]));
}

// Width and height of a PNG from its IHDR chunk, or null for anything else.
export function pngSize(bytes) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!bytes || bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

// How many pages name each og:image (the not-found routes share 404.html and are left out).
export function cardOwners(routes, heads) {
  const owners = new Map();
  for (const r of routes.filter(isPage)) owners.set(heads[r.path].image, (owners.get(heads[r.path].image) ?? 0) + 1);
  return owners;
}

// The pages whose og:image no other page names and is a PNG of 1200x630 the build serves.
export function ownCards(site, base, routes, heads) {
  const pages = routes.filter(isPage);
  const owners = cardOwners(routes, heads);
  return pages.filter((r) => {
    const image = heads[r.path].image;
    if (!image?.startsWith(base) || owners.get(image) !== 1) return false;
    const file = join(site, image.slice(base.length));
    if (!existsSync(file)) return false;
    const size = pngSize(readFileSync(file).subarray(0, 24));
    return size?.width === 1200 && size.height === 630;
  }).map((r) => r.path);
}

// Every tag a page's head must carry, whatever its kind: a link preview needs all of them.
export const HEAD_TAGS = ['description', 'robots', 'og:title', 'og:description', 'og:url', 'og:type', 'og:site_name',
  'og:locale', 'og:image', 'og:image:alt', 'og:image:type', 'og:image:width', 'og:image:height', 'twitter:card',
  'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt', 'twitter:label1', 'twitter:data1', 'theme-color'];
const CARD = { width: 1200, height: 630 };

// The findings of one route as the browser saw it. tests/e2e/routes.spec.mjs gathers `seen`:
//   status     the HTTP status of the document          h1, main   rendered h1 and main landmarks
//   overflow   document width minus the viewport's       lang       <html lang> after the scripts ran
//   head       { title, metas: { key: [content] }, canonical: [href], alternates: { lang: href },
//              jsonld: [text] }, read from the live document
//   card       the og:image as the page fetched it: { status, type, width, height }, the size null
//              when the bytes are no PNG
//   pictures   every picture that did not load        errors   console and page errors, failed
//              requests to this site
// `heads` is what every built head says (headsOf), `owners` how many pages name each card
// (cardOwners), `home` the landing's { lang }, `lost` the not-found page's card: GitHub Pages answers
// every missing address with the one 404.html, so its head (its card, its og:locale) is the default
// language's in every language; its text and <html lang> follow the address (site.js localise404).
export function judgePage(seen, route, { base, heads, owners, home, lost }) {
  const f = [];
  const want = route.kind === 'not-found' ? 404 : 200;
  if (seen.status !== want) f.push(`HTTP ${seen.status ?? 'no answer'}, not ${want}`);
  if (seen.h1 !== 1) f.push(`${seen.h1} rendered h1 elements, not one`);
  if (seen.main !== 1) f.push(`${seen.main} main landmarks, not one`);
  if (seen.overflow > 0) f.push(`${seen.overflow} px wider than the phone viewport`);
  if (seen.lang !== route.lang) f.push(`<html lang="${seen.lang}">, not ${route.lang}`);
  f.push(...seen.pictures.map((p) => `the picture ${p} does not load`), ...seen.errors);
  const { head } = seen;
  const one = (key) => (head.metas[key] ?? [])[0] ?? '';
  if (!head.title.trim()) f.push('no <title>');
  for (const key of HEAD_TAGS) if (!one(key).trim()) f.push(`no ${key}`);
  const locale = route.kind === 'not-found' ? home.lang : route.lang;
  if (one('og:locale') && !one('og:locale').startsWith(`${locale}_`)) f.push(`og:locale ${one('og:locale')} is not of ${locale}`);
  if (one('twitter:card') && one('twitter:card') !== 'summary_large_image') f.push(`twitter:card ${one('twitter:card')}, not summary_large_image`);
  const image = one('og:image');
  if (one('twitter:image') !== image) f.push(`twitter:image ${one('twitter:image')} is not the og:image ${image}`);
  if (one('og:image:type') !== 'image/png' || one('og:image:width') !== String(CARD.width) || one('og:image:height') !== String(CARD.height)) {
    f.push(`og:image is declared ${one('og:image:type')} ${one('og:image:width')}x${one('og:image:height')}, not image/png ${CARD.width}x${CARD.height}`);
  }
  if (image && (!image.startsWith(base) || !image.split(/[?#]/)[0].endsWith('.png'))) f.push(`og:image ${image} is not a PNG of this site`);
  // Every picture states its own size and words: Open Graph hangs them on the og:image before them.
  const pictures = (head.metas['og:image'] ?? []).length;
  for (const key of ['type', 'width', 'height', 'alt']) {
    const n = (head.metas[`og:image:${key}`] ?? []).length;
    if (n !== pictures) f.push(`${pictures} og:image but ${n} og:image:${key}`);
  }
  const { card } = seen;
  if (image && (card.status !== 200 || card.type !== 'image/png' || card.width !== CARD.width || card.height !== CARD.height)) {
    f.push(`og:image ${image} answers ${card.status} ${card.type} ${card.width ?? 'no PNG'}x${card.height ?? ''}, not 200 image/png ${CARD.width}x${CARD.height}`);
  }
  // What the browser was served is the build the routes come from (production: the deployed artifact),
  // so the cross-page checks below, read from the build, judge the served page.
  const built = route.kind === 'not-found' ? null : heads[route.path];
  if (built && image !== built.image) f.push(`og:image ${image} is not the built page's ${built.image}: the page served is not this build`);
  const robots = one('robots');
  if (route.kind === 'not-found') {
    if (image !== lost) f.push(`og:image ${image} is not the not-found page's card ${lost}`);
  } else if (owners.get(image) !== 1) {
    f.push(owners.get(image) ? `og:image ${image} is not this page's own: ${owners.get(image) - 1} other page(s) name it too` : `og:image ${image} is no card of this build`);
  }
  if (route.kind !== 'indexable') {
    if (!/\bnoindex\b/.test(robots)) f.push(`robots "${robots}" lets a page outside the sitemap into the index`);
    if (route.kind === 'noindex' && one('og:url') !== route.url) f.push(`og:url ${one('og:url')} is not ${route.url}`);
    return f;
  }
  if (/\bnoindex\b/.test(robots)) f.push(`robots "${robots}" keeps a page of the sitemap out of the index`);
  if (head.canonical.length !== 1 || head.canonical[0] !== route.url) f.push(`canonical ${head.canonical.join(' ') || 'none'}, not ${route.url}`);
  if (one('og:url') !== route.url) f.push(`og:url ${one('og:url')} is not ${route.url}`);
  if (!head.jsonld.length) f.push('no JSON-LD');
  for (const text of head.jsonld) {
    try {
      JSON.parse(text);
    } catch (error) {
      f.push(`JSON-LD does not parse: ${error.message}`);
    }
  }
  if (head.alternates[route.lang] !== route.url) f.push(`hreflang ${route.lang} names ${head.alternates[route.lang] ?? 'nothing'}, not this page`);
  for (const [lang, href] of Object.entries(head.alternates)) {
    if (lang === route.lang) continue;
    const twin = href.startsWith(base) ? heads[`/${href.slice(base.length)}`] : null;
    if (!twin) f.push(`hreflang ${lang} names ${href}, no page of this build`);
    else if (lang !== 'x-default' && twin.alternates[route.lang] !== route.url) f.push(`hreflang ${lang} names ${href}, which does not name this page back`);
  }
  return f;
}

// The query and the fragment every moved address is opened with: the new address must carry both.
export const CARRIED = '?q=a%20b&n=1#part-2';

// The findings of an address that moved, as the browser saw it: `status` of the old address, `landed`
// the address a reader with scripts ended on, `plain` the one a reader without scripts did (null for an
// address nobody listed: only a script can lead that one on).
export function judgeMoved(seen, route) {
  const f = [];
  const want = route.kind === 'moved' ? 200 : 404;
  if (seen.status !== want) f.push(`HTTP ${seen.status ?? 'no answer'}, not ${want}`);
  if (seen.landed !== route.to + CARRIED) f.push(`leads to ${seen.landed}, not ${route.to}${CARRIED}`);
  if (route.kind === 'moved' && seen.plain !== route.to) f.push(`without scripts leads to ${seen.plain}, not ${route.to}`);
  return f;
}

// The counts the site shows (data/routes.json): no date, so the file changes only when they do.
export function counts(site, base, routes, heads) {
  const tally = (key) => Object.fromEntries([...new Set(routes.map((r) => r[key]))].sort().map((k) => [k, routes.filter((r) => r[key] === k).length]));
  return {
    schema: 'korczis-hub-routes/v1',
    source: 'node scripts/routes.mjs --write, from the built sitemap, the pages it leaves out, the addresses that moved and 404.html',
    routes: routes.length,
    pages: routes.filter(isPage).length,
    cards: ownCards(site, base, routes, heads).length,
    kinds: tally('kind'),
    languages: tally('lang'),
  };
}

// The test titles of playwright test --list --reporter=json: one per spec, whatever its projects.
export function titlesOf(report) {
  const out = [];
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) out.push(spec.title);
    for (const child of suite.suites ?? []) walk(child);
  };
  for (const suite of report.suites ?? []) walk(suite);
  return out;
}

// The titles of the suite's tests over a build, as Playwright lists them (no browser is started).
// Playwright loads this file through its own transform (73 KB of code for an 18 KB file, measured):
// a V8 coverage it wrote would be read against the file on disk and mark run lines as unrun, so
// the listing runs with NODE_V8_COVERAGE empty. Empty, not left out: Node copies the variable into
// a child's environment that does not name it. check-routes.mjs runs every line of this file.
export function listTests(site, run = spawnSync) {
  const r = run(process.execPath, [CLI, 'test', '--list', '--reporter=json', '-c', 'tests/e2e'],
    { cwd: ROOT, env: { ...process.env, NODE_V8_COVERAGE: '', SITE_DIR: site }, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(`playwright test --list exited ${r.status}: ${`${r.stderr}${r.stdout}`.trim().split('\n').slice(-5).join(' | ')}`);
  return titlesOf(JSON.parse(r.stdout));
}

// Every route without its test, every route with more than one, every test of no route.
export function compare(titles, routes) {
  const want = new Set(routes.map((r) => r.title));
  const seen = new Map();
  for (const t of titles) seen.set(t, (seen.get(t) ?? 0) + 1);
  return [
    ...routes.filter((r) => !seen.has(r.title)).map((r) => `${r.title} (${r.kind}, ${r.lang}) has no browser test`),
    ...[...seen].filter(([t, n]) => n > 1 && want.has(t)).map(([t, n]) => `${t} has ${n} browser tests, not one`),
    ...[...seen.keys()].filter((t) => !want.has(t)).map((t) => `the browser test ${t} opens no route of this build`),
  ];
}

export const render = (c) => `${JSON.stringify(c, null, 2)}\n`;

export function main(argv, { root = ROOT, list = listTests, langs = languages() } = {}) {
  const opts = cliArgs({ '--check': true, '--write': true, '--site': '<dir>' }, { argv, file: SELF });
  const site = resolve(root, opts.site || process.env.SITE_DIR || 'public');
  let derived;
  try {
    derived = routesOf(site, langs);
  } catch (error) {
    console.error(`✗ routes: ${error.message}`);
    return 1;
  }
  const { base, routes } = derived;
  const heads = headsOf(site, routes);
  const c = counts(site, base, routes, heads);
  const summary = `${c.routes} routes (${Object.entries(c.kinds).map(([k, n]) => `${n} ${k}`).join(', ')}; ${Object.entries(c.languages).map(([k, n]) => `${k} ${n}`).join(', ')}), ${c.cards} of ${c.pages} pages with a card of their own`;
  const file = join(root, DATA);
  if (opts.write) {
    writeFileSync(file, render(c));
    console.log(`routes: wrote ${DATA}: ${summary}`);
    return 0;
  }
  if (!opts.check) {
    for (const r of routes) console.log(`${r.kind.padEnd(14)} ${r.lang} ${r.path}`);
    console.log(`routes: ${summary}`);
    return 0;
  }
  const findings = [];
  if (!routes.some((r) => r.kind === 'not-found')) findings.push(`${site}/404.html does not exist: a missing address would answer nothing a reader can use`);
  findings.push(...compare(list(site), routes));
  if (!existsSync(file) || readFileSync(file, 'utf8') !== render(c)) findings.push(`${DATA} does not count this build: run node scripts/routes.mjs --write, then build again`);
  for (const f of findings) console.error(`✗ routes: ${f}`);
  console.log(`routes: ${summary}; ${findings.length ? `${findings.length} findings, FAIL` : 'each route has its own browser test, PASS'}`);
  return findings.length ? 1 : 0;
}

if (process.argv[1] === SELF) process.exitCode = main(process.argv.slice(2));
