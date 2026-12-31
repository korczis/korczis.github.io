// One browser test per route of the built site, derived from the build when the suite is collected.
// Rule project.every-route-tested; owner order of 2026-12-19, verbatim: "kazda stranka, route by mela
// mit playwright test a to by melo byt enforced a documented". The routes (scripts/routes.mjs) are:
// every page of sitemap.xml, every built page the sitemap leaves out, every address that moved to
// another home (data/moved.toml), and the not-found page in every language. A test is named by its route's path and fails with every finding of that route at once:
//   - the status (200, or 404 for the not-found page), exactly one rendered h1 and one main landmark,
//     the language of the route on <html>;
//   - no console or page error and no failed request to this site;
//   - every picture loads: each rendered one scrolled into view and read (naturalWidth above 0), each
//     unrendered one loaded on the side;
//   - nothing wider than the phone (390 px): neither the document nor the pane the page scrolls in;
//   - the head a link preview reads (scripts/routes.mjs judgePage): canonical and og:url name the route,
//     the card is a PNG of this site that answers, 1200x630, named by no other page, hreflang pairs
//     answer each other, JSON-LD parses.
// A second viewport, axe and the interactions stay in the audit (scripts/audit-ui.mjs); this suite is
// the quick floor every route stands on. scripts/routes.mjs --check (gate routes) refuses a route
// without its test; the suite runs in CI on the build it deploys, and on production after the deploy.
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { foreignFailure } from '../../scripts/lib/noise.mjs';
import { CARRIED, ROOT, answer, cardOwners, headsOf, judgeMoved, judgePage, routesOf } from '../../scripts/routes.mjs';
import { CONTEXT } from './playwright.config.mjs';

const SITE = resolve(ROOT, process.env.SITE_DIR || 'public');
const { base, routes } = routesOf(SITE);
const heads = headsOf(SITE, routes);
const home = routes.find((r) => r.path === '/');
const context = { base, heads, owners: cardOwners(routes, heads), home: { lang: home?.lang }, lost: `${base}og/404.png` };
// Production when BASE_URL is set: the same routes, asked of the network.
const LIVE = process.env.BASE_URL ? process.env.BASE_URL.replace(/\/?$/, '/') : null;
const served = (route) => (LIVE ? LIVE + route.path.slice(1) : route.url);
const ORIGIN = new URL(LIVE ?? base).origin;

// Against production the pages of a worker share one context, so its cache keeps the stylesheet, the
// scripts and the fonts: a run downloads each page once, not every file of every page (GitHub Pages
// counts the bandwidth). Other hosts are refused by the resolver (playwright.config.mjs).
const it = LIVE ? test.extend({
  shared: [async ({ browser }, use) => {
    const shared = await browser.newContext(CONTEXT);
    await use(shared);
    await shared.close();
  }, { scope: 'worker' }],
  page: async ({ shared }, use) => {
    const page = await shared.newPage();
    await use(page);
    await page.close();
  },
}) : test;

// Here the build answers at the address it was built for, from disk, as GitHub Pages answers it; every
// other host is refused, so a run never depends on the network.
const answered = (r) => {
  const url = r.request().url();
  if (!url.startsWith(base)) return r.abort('blockedbyclient');
  const a = answer(SITE, base, url);
  return a.location ? r.fulfill({ status: a.status, headers: { location: a.location } }) : r.fulfill({ status: a.status, path: a.path });
};
if (!LIVE) test.beforeEach(({ context: browser }) => browser.route(() => true, answered));

// What the page holds once loaded: its shape, its head, its pictures.
async function look(page) {
  const shape = await page.evaluate(() => {
    const metas = {};
    for (const m of document.head.querySelectorAll('meta[property], meta[name]')) {
      const key = m.getAttribute('property') || m.getAttribute('name');
      (metas[key] ??= []).push(m.getAttribute('content') ?? '');
    }
    // The page scrolls in a pane of the admin shell, not in the document: a pane around <main> that
    // scrolls sideways is overflow a reader sees as much as the document's own.
    const panes = [];
    for (let e = document.querySelector('main')?.parentElement; e && e !== document.body; e = e.parentElement) {
      if (/auto|scroll/.test(getComputedStyle(e).overflowX)) panes.push(e.scrollWidth - e.clientWidth);
    }
    return {
      h1: [...document.querySelectorAll('h1')].filter((e) => e.checkVisibility()).length,
      main: [...document.querySelectorAll('main, [role="main"]')].filter((e) => e.checkVisibility()).length,
      overflow: Math.max(document.documentElement.scrollWidth - window.innerWidth, ...panes),
      lang: document.documentElement.lang,
      head: {
        title: document.title,
        metas,
        canonical: [...document.head.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
        alternates: Object.fromEntries([...document.head.querySelectorAll('link[rel="alternate"][hreflang]')]
          .map((l) => [l.getAttribute('hreflang'), l.getAttribute('href')])),
        jsonld: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
      },
    };
  });
  const pictures = await page.evaluate(async () => {
    const settle = (img) => new Promise((done) => {
      if (img.complete) return done();
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, 15000);
    });
    const dead = [];
    for (const img of document.images) {
      const src = img.currentSrc || img.src;
      if (img.checkVisibility() && img.getBoundingClientRect().width > 0) {
        img.scrollIntoView({ block: 'center' });
        await settle(img);
        if (!img.naturalWidth) dead.push(src || `${img.outerHTML.slice(0, 80)} (no address)`);
      } else {
        const probe = new Image();
        probe.src = src;
        await probe.decode().catch(() => {});
        if (!probe.naturalWidth) dead.push(`${src || img.outerHTML.slice(0, 80)} (not shown here)`);
      }
    }
    window.scrollTo(0, 0);
    return dead;
  });
  const image = shape.head.metas['og:image']?.[0];
  const card = await page.evaluate(async (src) => {
    if (!src) return {};
    try {
      // GitHub Pages answers 502, 503 or 504 now and then: the card is asked again twice, after a pause.
      let r;
      for (let attempt = 0; attempt < 3; attempt += 1) {
        r = await fetch(src, { cache: 'no-store' });
        if (![502, 503, 504].includes(r.status)) break;
        await new Promise((done) => setTimeout(done, 1500 * (attempt + 1)));
      }
      const bytes = new Uint8Array(await r.arrayBuffer());
      const png = bytes.length >= 24 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b);
      const view = new DataView(bytes.buffer);
      return { status: r.status, type: (r.headers.get('content-type') || '').split(';')[0], width: png ? view.getUint32(16) : null, height: png ? view.getUint32(20) : null };
    } catch (error) {
      return { status: 0, type: String(error), width: null, height: null };
    }
  }, image);
  return { ...shape, pictures, card };
}

// An address that moved: opened with a query and a fragment, by a reader with scripts and by one
// without. The new home answers from here, so the test judges this site and never waits for another.
async function follow(page, start, to) {
  if (!to.startsWith(base)) await page.route((u) => u.href.startsWith(new URL('/', to).href), (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>there</title>' }));
  const response = await page.goto(start, { waitUntil: 'commit' });
  const wanted = LIVE && to.startsWith(base) ? LIVE + to.slice(base.length) : to;
  await page.waitForURL((u) => u.href.startsWith(wanted), { timeout: 15_000 }).catch(() => {});
  return { status: response?.status(), landed: page.url() };
}
for (const route of routes.filter((r) => r.to)) {
  it(route.title, async ({ page, browser }) => {
    const { status, landed } = await follow(page, served(route) + CARRIED, route.to);
    let plain = null;
    if (route.kind === 'moved') {
      const bare = await browser.newContext({ ...CONTEXT, javaScriptEnabled: false });
      if (!LIVE) await bare.route((u) => u.href.startsWith(base), answered);
      plain = (await follow(await bare.newPage(), served(route), route.to)).landed;
      await bare.close();
    }
    const findings = judgeMoved({ status, landed, plain }, route);
    expect(findings, `${served(route)}\n  ${findings.join('\n  ')}`).toEqual([]);
  });
}

for (const route of routes.filter((r) => !r.to)) {
  it(route.title, async ({ page }) => {
    const url = served(route);
    const errors = [];
    const own = (u) => u.startsWith(ORIGIN) && !(route.kind === 'not-found' && u === url);
    page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const at = m.location()?.url ?? '';
      // Another host refused (all are, here) is the browser's echo, not a defect; the not-found
      // page's own 404 is what it is for.
      if (foreignFailure(m.text(), at, ORIGIN) || (/^Failed to load resource/.test(m.text()) && !own(at))) return;
      errors.push(`console: ${m.text().slice(0, 200)}`);
    });
    page.on('response', (r) => { if (r.status() >= 400 && own(r.url())) errors.push(`${r.status()} ${r.url()}`); });
    page.on('requestfailed', (r) => { if (own(r.url())) errors.push(`request failed: ${r.url()} ${r.failure()?.errorText ?? ''}`); });
    // GitHub Pages answers 502, 503 or 504 now and then: such a load is retried twice, as the audit does.
    let response;
    for (let attempt = 0; ; attempt += 1) {
      response = await page.goto(url, { waitUntil: 'load' });
      if (![502, 503, 504].includes(response?.status()) || attempt >= 2) break;
      errors.length = 0;
      await page.waitForTimeout(2000 * (attempt + 1));
    }
    const seen = { status: response?.status(), errors, ...(await look(page)) };
    const findings = judgePage(seen, route, context);
    expect(findings, `${url}\n  ${findings.join('\n  ')}`).toEqual([]);
  });
}
