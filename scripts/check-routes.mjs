#!/usr/bin/env node
// Tests of the route derivation and its judgement (scripts/routes.mjs, rule project.every-route-tested)
// on scratch builds: the routes of a sitemap, the pages it leaves out and the not-found page in every
// language; what GitHub Pages answers for an address; a page the browser saw with every defect the
// suite must refuse (status, h1, main, overflow, a dead picture, a console error, each missing head
// tag, a card that is no PNG of this site, shared or not answering, canonical, og:url, robots, JSON-LD,
// hreflang without its answer); the counts the site shows; the gate refusing a route without its test,
// a test of no route, a missing 404.html and stale counts; and the real Playwright listing of a build.
//
// usage: node scripts/check-routes.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, routes-lib) runs it under node --test with line coverage of
// scripts/routes.mjs at 100 %.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import {
  CARRIED, DATA, HEAD_TAGS, MISSING, answer, cardOwners, compare, counts, headOf, headsOf, judgeMoved, judgePage, listTests, main, ownCards,
  pngSize, render, routesOf, sitemapOf, titlesOf,
} from './routes.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const BASE = 'https://example.test/';
const LANGS = ['en', 'cs'];
const png = (width, height) => {
  const b = Buffer.alloc(33);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]).copy(b);
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
};
const page = ({ path, lang = 'en', image = `${BASE}og${path.replace(/\/$/, '').replace(/\//g, '-') || '-home'}.png`, robots = 'index, follow', alternates = {}, pad = '' }) => `<!doctype html>
<html lang="${lang}"><head><title>${path}</title>${pad}<meta name="robots" content="${robots}">
<link rel="canonical" href="${BASE}${path.slice(1)}">
${Object.entries(alternates).map(([l, h]) => `<link rel="alternate" hreflang="${l}" href="${h}">`).join('\n')}
<meta property="og:image" content="${image}"><meta name="twitter:image" content="${image}">
</head><body><h1>${path}</h1><main></main></body></html>`;

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'routes-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const sitemap = (...paths) => `<?xml version="1.0"?><urlset>${paths.map((p) => `<url><loc>${BASE}${p.slice(1)}</loc></url>`).join('')}</urlset>`;

// A build of four pages: the landing and a page in two languages, a tag outside the sitemap, a 404.
function build(extra = {}) {
  const pair = { en: `${BASE}a/`, cs: `${BASE}cs/a/`, 'x-default': `${BASE}a/` };
  return tree({
    'sitemap.xml': sitemap('/', '/a/', '/cs/a/'),
    'index.html': page({ path: '/', alternates: { en: BASE, 'x-default': BASE } }),
    'a/index.html': page({ path: '/a/', alternates: pair }),
    'cs/a/index.html': page({ path: '/cs/a/', lang: 'cs', alternates: pair }),
    'tags/one/index.html': page({ path: '/tags/one/', robots: 'noindex, follow' }),
    '404.html': page({ path: '/404/', image: `${BASE}og-home.png`, robots: 'noindex, follow' }),
    'og-home.png': png(1200, 630),
    'og-a.png': png(1200, 630),
    'og-cs-a.png': png(1200, 630),
    'og-tags-one.png': png(1200, 630),
    'css/app.css': 'body{}',
    ...extra,
  });
}

test('the routes of a build: its sitemap, the pages it leaves out, the not-found page in every language', () => {
  const site = build();
  const { base, routes } = routesOf(site, LANGS);
  assert.equal(base, BASE);
  assert.deepEqual(routes.map((r) => [r.title, r.kind, r.lang]), [
    ['/', 'indexable', 'en'], ['/a/', 'indexable', 'en'], ['/cs/a/', 'indexable', 'cs'], ['/tags/one/', 'noindex', 'en'],
    [`/${MISSING}`, 'not-found', 'en'], [`/cs/${MISSING}`, 'not-found', 'cs'],
  ]);
  assert.equal(routes[2].url, `${BASE}cs/a/`);
  rmSync(join(site, '404.html'));
  assert.equal(routesOf(site, LANGS).routes.filter((r) => r.kind === 'not-found').length, 0);
  assert.equal(routesOf(site).routes.length, 4, 'the languages default to zola.toml');
  rmSync(site, { recursive: true });
});

test('a sitemap that is missing, empty or lists an address outside its home is refused', () => {
  const site = tree({ 'x.txt': '' });
  assert.throws(() => sitemapOf(site), /sitemap\.xml does not exist: run npm run build first/);
  writeFileSync(join(site, 'sitemap.xml'), '<urlset></urlset>');
  assert.throws(() => sitemapOf(site), /lists no page/);
  writeFileSync(join(site, 'sitemap.xml'), `<urlset><url><loc>${BASE}</loc></url><url><loc>https://elsewhere.test/x/</loc></url></urlset>`);
  assert.throws(() => sitemapOf(site), /lists https:\/\/elsewhere\.test\/x\/, outside its home https:\/\/example\.test\//);
  writeFileSync(join(site, 'sitemap.xml'), `<urlset><url><loc>${BASE}a/?x=1&amp;y=2</loc></url><url><loc> ${BASE} </loc></url></urlset>`);
  assert.deepEqual(sitemapOf(site), { base: BASE, paths: ['/a/?x=1&y=2', '/'] });
  rmSync(site, { recursive: true });
});

test('an address is answered as GitHub Pages answers it', () => {
  const site = build();
  assert.deepEqual(answer(site, BASE, BASE), { status: 200, path: join(site, 'index.html') });
  assert.deepEqual(answer(site, BASE, `${BASE}a/`), { status: 200, path: join(site, 'a/index.html') });
  assert.deepEqual(answer(site, BASE, `${BASE}css/app.css?h=1`), { status: 200, path: join(site, 'css/app.css') });
  assert.deepEqual(answer(site, BASE, `${BASE}a?x=1`), { status: 301, location: `${BASE.slice(0, -1)}/a/?x=1` });
  const missing = { status: 404, path: join(site, '404.html') };
  assert.deepEqual(answer(site, BASE, `${BASE}gone/`), missing);
  assert.deepEqual(answer(site, BASE, `${BASE}gone.png`), missing);
  assert.deepEqual(answer(site, BASE, `${BASE}%E0%A4%A`), missing);
  assert.deepEqual(answer(site, BASE, `${BASE}..%2F..%2Fetc%2Fhosts`), missing);
  rmSync(site, { recursive: true });
});

test('a head is read without the body, also past the first read and from a file that never closes it', () => {
  const pad = `<meta name="x" content="${'p'.repeat(70000)}">`;
  const site = build({ 'b/index.html': page({ path: '/b/', pad }), 'c/index.html': '<html><head><meta property="og:image" content="x.png">' });
  const routes = [{ path: '/b/', kind: 'indexable' }, { path: '/c/', kind: 'noindex' }, { path: `/${MISSING}`, kind: 'not-found' }];
  const heads = headsOf(site, routes);
  assert.deepEqual(Object.keys(heads), ['/b/', '/c/']);
  assert.equal(heads['/b/'].image, `${BASE}og-b.png`);
  assert.equal(heads['/b/'].canonical, `${BASE}b/`);
  assert.equal(heads['/c/'].image, 'x.png');
  assert.deepEqual(headOf('<head><link rel="alternate" hreflang="cs" href="/cs/?a=1&amp;b=2"><meta name="robots" content="noindex"></head><meta property="og:image" content="late.png">'),
    { image: null, robots: 'noindex', canonical: null, alternates: { cs: '/cs/?a=1&b=2' } });
  rmSync(site, { recursive: true });
});

test('a card of its own: a PNG of 1200x630 this build serves that no other page names', () => {
  assert.deepEqual(pngSize(png(1200, 630)), { width: 1200, height: 630 });
  assert.equal(pngSize(Buffer.from('GIF89a')), null);
  assert.equal(pngSize(null), null);
  const site = build({ 'og-small.png': png(600, 315) });
  const routes = [
    { path: '/a/', kind: 'indexable' }, { path: '/b/', kind: 'indexable' }, { path: '/c/', kind: 'indexable' },
    { path: '/d/', kind: 'indexable' }, { path: '/e/', kind: 'indexable' }, { path: '/f/', kind: 'indexable' }, { path: '/404/', kind: 'not-found' },
  ];
  const heads = {
    '/a/': { image: `${BASE}og-a.png` }, '/b/': { image: `${BASE}og-home.png` }, '/c/': { image: `${BASE}og-home.png` },
    '/d/': { image: 'https://elsewhere.test/og-d.png' }, '/e/': { image: `${BASE}og-gone.png` }, '/f/': { image: `${BASE}og-small.png` },
  };
  assert.deepEqual([...cardOwners(routes, heads)].find(([image]) => image.endsWith('og-home.png')), [`${BASE}og-home.png`, 2]);
  assert.deepEqual(ownCards(site, BASE, routes, heads), ['/a/']);
  rmSync(site, { recursive: true });
});

// What the browser saw of a page with nothing wrong, for a route of the given kind.
const URL_A = `${BASE}a/`;
const URL_CS = `${BASE}cs/a/`;
const HOME = `${BASE}og-home.png`;
const LOST = `${BASE}og/404.png`;
const healthy = (over = {}) => ({
  status: 200, h1: 1, main: 1, overflow: 0, lang: 'en', pictures: [], errors: [],
  head: {
    title: 'A page',
    metas: Object.fromEntries(HEAD_TAGS.map((k) => [k, ['set']])),
    canonical: [URL_A], alternates: { en: URL_A, cs: URL_CS, 'x-default': URL_A }, jsonld: ['{"@type":"WebPage"}'],
  },
  card: { status: 200, type: 'image/png', width: 1200, height: 630 },
  ...over,
});
const metas = (image, over = {}) => ({
  ...Object.fromEntries(HEAD_TAGS.map((k) => [k, ['set']])),
  'og:locale': ['en_GB'], 'twitter:card': ['summary_large_image'], 'og:image': [image], 'twitter:image': [image],
  'og:image:type': ['image/png'], 'og:image:width': ['1200'], 'og:image:height': ['630'], 'og:url': [URL_A], robots: ['index, follow'], ...over,
});
const CONTEXT = {
  base: BASE,
  heads: {
    '/a/': { image: `${BASE}og-a.png`, alternates: { en: URL_A, cs: URL_CS } },
    '/cs/a/': { image: `${BASE}og-cs-a.png`, alternates: { en: URL_A, cs: URL_CS } },
    '/b/': { image: `${BASE}og-b.png`, alternates: { en: `${BASE}b/` } },
    '/tags/one/': { image: `${BASE}og-tags-one.png`, alternates: {} },
  },
  owners: new Map([[`${BASE}og-a.png`, 1], [`${BASE}og-cs-a.png`, 1], [`${BASE}og-b.png`, 1], [`${BASE}og-tags-one.png`, 1], [HOME, 2]]),
  home: { lang: 'en' }, lost: LOST,
};
const A = { path: '/a/', url: URL_A, kind: 'indexable', lang: 'en' };

test('a healthy page of every kind passes', () => {
  const seen = healthy();
  seen.head.metas = metas(`${BASE}og-a.png`);
  assert.deepEqual(judgePage(seen, A, CONTEXT), []);
  const tag = healthy({ head: { ...seen.head, canonical: [], alternates: {}, jsonld: [], metas: metas(`${BASE}og-tags-one.png`, { robots: ['noindex, follow'], 'og:url': [`${BASE}tags/one/`] }) } });
  assert.deepEqual(judgePage(tag, { path: '/tags/one/', url: `${BASE}tags/one/`, kind: 'noindex', lang: 'en' }, CONTEXT), []);
  const missing = healthy({ status: 404, lang: 'cs', head: { ...tag.head, metas: metas(LOST, { robots: ['noindex, follow'] }) } });
  assert.deepEqual(judgePage(missing, { path: `/cs/${MISSING}`, url: `${BASE}cs/${MISSING}`, kind: 'not-found', lang: 'cs' }, CONTEXT), []);
});

test('every defect of an indexable page is named', () => {
  const seen = healthy({
    status: undefined, h1: 2, main: 0, overflow: 14, lang: 'cs', pictures: ['https://example.test/og/gone.png'], errors: ['console: boom'],
    card: { status: 404, type: 'text/html', width: null, height: null },
  });
  seen.head = {
    title: ' ',
    metas: metas('https://elsewhere.test/a.webp', {
      description: [''], 'og:locale': ['cs_CZ'], 'twitter:card': ['summary'], 'twitter:image': [`${BASE}og-other.png`],
      'og:image:type': ['image/webp'], 'og:image:width': ['600'], robots: ['noindex'], 'og:url': [`${BASE}b/`],
    }),
    canonical: [URL_A, `${BASE}b/`],
    alternates: { en: `${BASE}b/`, cs: `${BASE}cs/gone/`, de: 'https://elsewhere.test/de/a/', fr: `${BASE}b/` },
    jsonld: ['{"@type":'],
  };
  const findings = judgePage(seen, A, CONTEXT);
  const want = [
    'HTTP no answer, not 200', '2 rendered h1 elements, not one', '0 main landmarks, not one', '14 px wider than the phone viewport',
    '<html lang="cs">, not en', 'the picture https://example.test/og/gone.png does not load', 'console: boom', 'no <title>', 'no description',
    'og:locale cs_CZ is not of en', 'twitter:card summary, not summary_large_image',
    'twitter:image https://example.test/og-other.png is not the og:image https://elsewhere.test/a.webp',
    'og:image is declared image/webp 600x630, not image/png 1200x630', 'og:image https://elsewhere.test/a.webp is not a PNG of this site',
    'og:image https://elsewhere.test/a.webp answers 404 text/html no PNGx, not 200 image/png 1200x630',
    'og:image https://elsewhere.test/a.webp is not the built page\'s https://example.test/og-a.png: the page served is not this build',
    'og:image https://elsewhere.test/a.webp is no card of this build',
    'robots "noindex" keeps a page of the sitemap out of the index',
    'canonical https://example.test/a/ https://example.test/b/, not https://example.test/a/',
    'og:url https://example.test/b/ is not https://example.test/a/',
    'hreflang en names https://example.test/b/, not this page',
    'hreflang cs names https://example.test/cs/gone/, no page of this build',
    'hreflang de names https://elsewhere.test/de/a/, no page of this build',
    'hreflang fr names https://example.test/b/, which does not name this page back',
  ];
  for (const w of want) assert.ok(findings.includes(w), `missing: ${w}\n${findings.join('\n')}`);
  assert.ok(findings.some((f) => f.startsWith('JSON-LD does not parse: ')), findings.join('\n'));
  // A second picture that states no size of its own.
  const two = healthy();
  two.head.metas = metas(`${BASE}og-a.png`, { 'og:image': [`${BASE}og-a.png`, `${BASE}og-a-1x1.png`], 'og:image:alt': ['a', 'b'] });
  assert.deepEqual(judgePage(two, A, CONTEXT), ['type', 'width', 'height'].map((k) => `2 og:image but 1 og:image:${k}`));
  const bare = healthy({ head: { title: 'x', metas: {}, canonical: [], alternates: {}, jsonld: [] } });
  const none = judgePage(bare, A, CONTEXT);
  for (const w of ['no og:image', 'no JSON-LD', 'canonical none, not https://example.test/a/', 'hreflang en names nothing, not this page']) assert.ok(none.includes(w), `missing: ${w}\n${none.join('\n')}`);
});

test('a page outside the sitemap and the not-found page are judged for what they are', () => {
  const tag = { path: '/tags/one/', url: `${BASE}tags/one/`, kind: 'noindex', lang: 'en' };
  const shared = healthy({ head: { title: 't', metas: metas(HOME, { robots: ['index, follow'], 'og:url': [BASE] }), canonical: [], alternates: {}, jsonld: [] } });
  assert.deepEqual(judgePage(shared, tag, CONTEXT), [
    `og:image ${HOME} is not the built page's ${BASE}og-tags-one.png: the page served is not this build`,
    `og:image ${HOME} is not this page's own: 1 other page(s) name it too`,
    'robots "index, follow" lets a page outside the sitemap into the index',
    `og:url ${BASE} is not ${BASE}tags/one/`,
  ]);
  const missing = { path: `/${MISSING}`, url: `${BASE}${MISSING}`, kind: 'not-found', lang: 'en' };
  const wrong = healthy({ status: 200, head: { title: 't', metas: metas(`${BASE}og-a.png`, { 'og:locale': ['cs_CZ'] }), canonical: [], alternates: {}, jsonld: [] } });
  assert.deepEqual(judgePage(wrong, missing, CONTEXT), [
    'HTTP 200, not 404', 'og:locale cs_CZ is not of en', `og:image ${BASE}og-a.png is not the not-found page's card ${LOST}`,
    'robots "index, follow" lets a page outside the sitemap into the index',
  ]);
});

test('an address that moved is a route of its own kind, one below it is led on, one that only looks like it is not', () => {
  const site = build({ 'old/index.html': 'moved', 'old/cs/a/index.html': 'moved' });
  const moved = [
    { from: '/old/', to: 'https://new.test/', pages: ['', 'cs/a/', 'not-built/'] },
    { from: '/elsewhere/', to: 'https://new.test/e/', pages: [''] },
  ];
  const { base, routes } = routesOf(site, LANGS, moved);
  assert.deepEqual(routes.filter((r) => /old/.test(r.path)).map((r) => [r.path, r.kind, r.lang, r.to]), [
    ['/old/', 'moved', 'en', 'https://new.test/'], ['/old/cs/a/', 'moved', 'cs', 'https://new.test/cs/a/'],
    [`/old/${MISSING}`, 'moved-unlisted', 'en', `https://new.test/${MISSING}`], [`/old-${MISSING}`, 'not-found', 'en', undefined],
  ]);
  assert.ok(!routes.some((r) => r.path.startsWith('/elsewhere')), 'a place this build left no page at has no route');
  const c = counts(site, base, routes, headsOf(site, routes));
  assert.deepEqual([c.routes, c.pages, c.cards, c.kinds.moved], [10, 4, 4, 2], 'a moved address is no page of the site');
  rmSync(join(site, '404.html'));
  assert.deepEqual([...new Set(routesOf(site, LANGS, moved).routes.map((r) => r.kind))], ['indexable', 'noindex', 'moved']);
  rmSync(site, { recursive: true });
});

test('a moved address that drops the query, leads elsewhere or nowhere is named', () => {
  const to = 'https://new.test/a/';
  assert.deepEqual(judgeMoved({ status: 200, landed: to + CARRIED, plain: to }, { kind: 'moved', to }), []);
  assert.deepEqual(judgeMoved({ status: 404, landed: to + CARRIED, plain: null }, { kind: 'moved-unlisted', to }), []);
  assert.deepEqual(judgeMoved({ landed: to, plain: `${BASE}old/a/` }, { kind: 'moved', to }), [
    'HTTP no answer, not 200', `leads to ${to}, not ${to}${CARRIED}`, `without scripts leads to ${BASE}old/a/, not ${to}`,
  ]);
});

test('the counts the site shows, without a date', () => {
  const site = build();
  const { base, routes } = routesOf(site, LANGS);
  const c = counts(site, base, routes, headsOf(site, routes));
  assert.deepEqual({ ...c, source: undefined }, {
    schema: 'korczis-hub-routes/v1', source: undefined, routes: 6, pages: 4, cards: 4,
    kinds: { indexable: 3, 'not-found': 2, noindex: 1 }, languages: { cs: 2, en: 4 },
  });
  assert.equal(render(c), `${JSON.stringify(c, null, 2)}\n`);
  rmSync(site, { recursive: true });
});

test('the tests Playwright lists are compared with the routes, one each', () => {
  const report = { suites: [{ specs: [{ title: '/' }], suites: [{ specs: [{ title: '/a/' }, { title: '/a/' }], suites: [{ specs: [{ title: '/old/' }] }] }] }, {}] };
  const titles = titlesOf(report);
  assert.deepEqual(titles, ['/', '/a/', '/a/', '/old/']);
  assert.deepEqual(titlesOf({}), []);
  const routes = [{ title: '/', kind: 'indexable', lang: 'en' }, { title: '/a/', kind: 'indexable', lang: 'en' }, { title: '/cs/', kind: 'indexable', lang: 'cs' }];
  assert.deepEqual(compare(titles, routes), ['/cs/ (indexable, cs) has no browser test', '/a/ has 2 browser tests, not one', 'the browser test /old/ opens no route of this build']);
  // The listing runs without this process's coverage directory, and with the build it is given.
  const saved = process.env.NODE_V8_COVERAGE;
  process.env.NODE_V8_COVERAGE = '/coverage';
  let seenEnv;
  assert.deepEqual(listTests('/site', (cmd, args, opts) => { seenEnv = opts.env; return { status: 0, stdout: JSON.stringify(report) }; }), titles);
  if (saved === undefined) delete process.env.NODE_V8_COVERAGE; else process.env.NODE_V8_COVERAGE = saved;
  assert.equal(seenEnv.NODE_V8_COVERAGE, '');
  assert.equal(seenEnv.SITE_DIR, '/site');
  assert.throws(() => listTests('/site', () => ({ status: 1, stdout: '', stderr: 'line 1\nError: no tests found' })), /playwright test --list exited 1: line 1 \| Error: no tests found/);
});

test('the test runner and the browser come from one Playwright version, held together in dependabot', () => {
  const { devDependencies: d, dependencies } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const of = (name) => ({ ...dependencies, ...d })[name];
  assert.equal(of('@playwright/test'), of('playwright-core'));
  const bot = readFileSync(new URL('../.github/dependabot.yml', import.meta.url), 'utf8');
  for (const name of ['playwright-core', "'@playwright/test'"]) assert.ok(bot.includes(`dependency-name: ${name}\n        update-types: ['version-update:semver-minor'`), name);
});

test('the suite lists exactly the routes of the build it is given (playwright test --list)', () => {
  const site = build();
  const titles = listTests(site);
  assert.deepEqual([...titles].sort(), routesOf(site).routes.map((r) => r.title).sort());
  rmSync(site, { recursive: true });
});

test('the command: list, write, check, and the refusals', () => {
  const root = tree({ 'data/.keep': '' });
  const site = build();
  const all = () => routesOf(site, LANGS).routes.map((r) => r.title);
  const run = (argv, list = all) => main(argv, { root, list: () => list(), langs: LANGS });
  assert.equal(run(['--site', site]), 0);
  assert.equal(run(['--check', '--site', site]), 1, 'no counts written yet');
  assert.equal(run(['--write', '--site', site]), 0);
  assert.equal(JSON.parse(readFileSync(join(root, DATA), 'utf8')).routes, 6);
  assert.equal(run(['--check', '--site', site]), 0);
  assert.equal(run(['--check', '--site', site], () => all().slice(1)), 1, 'a route without its test');
  rmSync(join(site, '404.html'));
  assert.equal(run(['--check', '--site', site], () => routesOf(site, LANGS).routes.map((r) => r.title)), 1, 'no 404.html, and the counts moved');
  assert.equal(run(['--site', join(root, 'nothing')]), 1);
  process.env.SITE_DIR = site;
  assert.equal(run([]), 0, 'SITE_DIR names the build');
  delete process.env.SITE_DIR;
  rmSync(root, { recursive: true });
  rmSync(site, { recursive: true });
});
