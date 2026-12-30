#!/usr/bin/env node
// UI gate (rule project.ui-quality-gate). For every page, at 375 and 1440 px in the light and the
// dark theme: axe-core WCAG 2.2 AA violations, console and network errors, horizontal overflow,
// cumulative layout shift, and every visual reaching data-viz-state="ready" once scrolled into
// view. At 320, 768, 1024 and 1920 px: overflow and errors only. At the phone widths over
// half of a page's text is at least 16 px. Then every internal link the
// pages rendered must resolve to a built file, every link with a fragment to an element with that
// id in the page it names, and on a page of another language than the default (/cs/) every
// internal page link stays in that language. While data/cv.toml [hire] available is true, the
// home's first viewport (375x667 and 1440x900, both themes, every language) shows the h1 and a
// /hire/ link, the topbar's Hire me is at least 24x24 px, and the proof band precedes the visuals
// (check name home-first-viewport). The architecture of a work page (check name flow, static/js/viz/
// flow.js) lists every part of its dossier's flowchart and answers every gesture of its model.
// A long README on a work page is folded to about a screen at 390 and 1440 px, and its button, a
// link into it and the Tab key open it, paper gets all of it without the fade and the button, and a
// short one has no button (check name readme).
// The pointer on the charts answers (check name frames): the home graph's tooltips name a latest
// repository and both ends of an edge, the quality ratchet's names every metric and its point opens
// the commit it was measured on.
// /production/ in every language holds one row per live project of data/production.json, each with
// both verdicts under their translated labels, and a click on a check that ran opens its run (check
// name production).
// /hire/'s text as a reader-mode extractor keeps it leads with the h1, the lead, the availability
// and the proof, and nothing in its <main> is unrendered (check name hire-reader). Any finding
// exits 1.
//
// The pages are derived, never named: one page per template and language, read from the built
// site's sitemap.xml, each URL's template inferred from the content front matter that renders it
// (template, the section's page_template, Zola's defaults; taxonomies; 404.html). The audit fails
// when a template in templates/ has no page in some language, or a URL maps to no template.
// Every list twin of every visual on those pages is opened and each of its links resolved.
//
// usage: BASE_URL=http://127.0.0.1:<port>/ SITE_DIR=<built site> node scripts/audit-ui.mjs
//          [--json <file>] [--shots <dir>] [--only <regexp on the page name>]
//        SITE_DIR=<built site> node scripts/audit-ui.mjs --pages   the derived pages and their
//          coverage, without a browser
//        --coverage <file>   also records V8's block coverage of the site's own scripts (static/js,
//          not vendor/) on every page the audit opens, from before its first byte, and writes the
//          lines that ran and never ran for scripts/coverage.mjs (rule project.new-code-tested)
//        AUDIT_POOL=<n>   page walks (the list, frame and per-page checks) run on n workers at once,
//          each in its own context, reported in page order (default 3, 1 = sequential;
//          scripts/lib/pool.mjs): sequential, they took 36 of the audit's 38 minutes in CI
// scripts/verify-all.sh builds, serves and calls this; CI does the same. One browser launch.
import { pooled as poolRun, poolSize } from './lib/pool.mjs';
import { foreignFailure } from './lib/noise.mjs';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { neighbours, parse as parseFlowchart, trace } from './lib/flowchart.mjs';
import { lines, paint } from './lib/v8lines.mjs';
import { hireLead } from './lib/hire.mjs';
import { t } from './lib/derive.mjs';

// Flags first: --help or a typo must answer before a browser is looked for.
const opts = cliArgs({ '--json': '<file>', '--shots': '<dir>', '--only': '<regexp>', '--pages': true, '--coverage': '<file>' });
const require = createRequire(import.meta.url);

const BASE = (process.env.BASE_URL || 'http://127.0.0.1:1111/').replace(/\/?$/, '/');
const SITE_DIR = process.env.SITE_DIR || 'public';
const JSON_OUT = opts.json;
const SHOTS = opts.shots;
const ONLY = opts.only ? new RegExp(opts.only) : null;
const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const FULL_RUNS = [[375, 'light'], [375, 'dark'], [1440, 'light'], [1440, 'dark']];
const LAYOUT_WIDTHS = [320, 768, 1024, 1920];
const CLS_LIMIT = 0.1;
// Under the sm breakpoint (styles/app.css) over half of a page's text is at least this large. The
// median character is measured, not the most common size: 12, 13 and 14 px together can be most of
// a page while 16 px is still its most common size.
const PHONE_WIDTH = 640;
const PHONE_TEXT = 16;
// And a control standing on its own is at least this wide and high (half a pixel of rounding allowed).
const TAP = 44;
const ROOT = new URL('..', import.meta.url).pathname;
const CONFIG = parse(readFileSync(join(ROOT, 'zola.toml'), 'utf8'));
const DEFAULT_LANG = CONFIG.default_language || 'en';
const LANGS = [DEFAULT_LANG, ...Object.keys(CONFIG.languages ?? {})];
const OTHER_LANGS = LANGS.slice(1);

// --- the pages: one per template and language, derived ------------------------------------------
// Kinds: '' (home), '<dir>/' (a section, or a top-level page), '<dir>/*' (a page of a section).
function derivePages() {
  const findings = [];
  const kinds = new Map(); // `${lang} ${kind}` -> template
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
  const files = walk(join(ROOT, 'content')).filter((f) => f.endsWith('.md'));
  const front = (file) => {
    const m = readFileSync(file, 'utf8').match(/^\+\+\+\n([\s\S]*?)\n\+\+\+/);
    return m ? parse(m[1]) : {};
  };
  const langOf = (file) => file.match(/\.([a-z]{2})\.md$/)?.[1] ?? DEFAULT_LANG;
  const sections = new Map(); // `${lang} ${dir}` -> front matter
  for (const file of files.filter((f) => /\/_index(\.[a-z]{2})?\.md$/.test(f))) {
    const dir = relative(join(ROOT, 'content'), join(file, '..'));
    sections.set(`${langOf(file)} ${dir}`, front(file));
  }
  const pageTemplate = (lang, dir) => {
    for (let d = dir; ; d = d.includes('/') ? d.slice(0, d.lastIndexOf('/')) : '') {
      const t = sections.get(`${lang} ${d}`)?.page_template;
      if (t) return t;
      if (d === '') return 'page.html';
    }
  };
  for (const file of files) {
    const lang = langOf(file);
    const dir = relative(join(ROOT, 'content'), join(file, '..'));
    const fm = front(file);
    const section = /\/_index(\.[a-z]{2})?\.md$/.test(file);
    const stem = file.split('/').pop().replace(/(\.[a-z]{2})?\.md$/, '');
    // A page with its own `path` (front matter) is served there, its language prefix aside.
    const own = !section && fm.path ? fm.path.replace(new RegExp(`^${lang}/`), '').replace(/\/?$/, '/') : null;
    const kind = own ?? (section ? (dir ? `${dir}/` : '') : (dir ? `${dir}/*` : `${stem}/`));
    const template = fm.template ?? (section ? (dir ? 'section.html' : 'index.html') : pageTemplate(lang, dir));
    const key = `${lang} ${kind}`;
    if (kinds.has(key) && kinds.get(key) !== template) findings.push(`${kind} (${lang}) is rendered by both ${kinds.get(key)} and ${template}; the audit samples one per kind`);
    kinds.set(key, template);
  }
  for (const lang of LANGS) {
    const taxonomies = (lang === DEFAULT_LANG ? CONFIG.taxonomies : CONFIG.languages?.[lang]?.taxonomies) ?? [];
    for (const { name } of taxonomies) {
      kinds.set(`${lang} ${name}/`, existsSync(join(ROOT, `templates/${name}/list.html`)) ? `${name}/list.html` : 'taxonomy_list.html');
      kinds.set(`${lang} ${name}/*`, existsSync(join(ROOT, `templates/${name}/single.html`)) ? `${name}/single.html` : 'taxonomy_single.html');
    }
  }
  // The built URLs, in sitemap order, relative to the configured base path.
  const basePath = new URL(CONFIG.base_url.replace(/\/?$/, '/')).pathname;
  const urls = [...readFileSync(join(SITE_DIR, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, loc]) => decodeURIComponent(new URL(loc).pathname))
    .map((path) => (path.startsWith(basePath) ? path.slice(basePath.length) : path.replace(/^\//, '')));
  const pages = [];
  const seen = new Set();
  for (const rel of urls) {
    let segs = rel.split('/').filter(Boolean);
    const lang = OTHER_LANGS.includes(segs[0]) ? segs[0] : DEFAULT_LANG;
    if (lang !== DEFAULT_LANG) segs = segs.slice(1);
    const template = segs.length === 0 ? kinds.get(`${lang} `)
      : kinds.get(`${lang} ${segs.join('/')}/`) ?? kinds.get(`${lang} ${segs.slice(0, -1).join('/')}/*`);
    if (!template) { findings.push(`/${rel}: no content file or taxonomy tells which template renders it`); continue; }
    if (seen.has(`${template} ${lang}`)) continue;
    seen.add(`${template} ${lang}`);
    const stem = template.replace(/\.html$/, '').replace(/\//g, '-');
    pages.push([lang === DEFAULT_LANG ? stem : `${lang}-${stem}`, rel, template, lang]);
  }
  // Zola renders 404.html once, for every language (its texts follow the visitor's language).
  if (existsSync(join(SITE_DIR, '404.html'))) { pages.push(['404', '404.html', '404.html', '*']); seen.add('404.html *'); }
  // Coverage: every page template in templates/ (not the base layout, macros or partials), in
  // every language (404.html once).
  const templates = readdirSync(join(ROOT, 'templates'), { withFileTypes: true })
    .flatMap((e) => (e.isDirectory() && e.name !== 'partials'
      ? readdirSync(join(ROOT, 'templates', e.name)).map((f) => `${e.name}/${f}`) : [e.name]))
    .filter((t) => t.endsWith('.html') && !['base.html', 'components.html'].includes(t) && !t.startsWith('partials'));
  for (const t of templates) {
    for (const lang of t === '404.html' ? ['*'] : LANGS) {
      if (!seen.has(`${t} ${lang}`)) findings.push(`template ${t} has no page in language ${lang} in ${SITE_DIR}/sitemap.xml: the audit would not see it`);
    }
  }
  return { pages, findings, templates };
}

const DERIVED = derivePages();
const PAGES = DERIVED.pages.map(([name, rel]) => [name, rel]);
// Workers per page walk (AUDIT_POOL, 1 = sequential; scripts/lib/pool.mjs). Each worker has its
// own context, so storage and the address never cross between workers.
const POOL = poolSize();
const pooled = (items, fn, open) => poolRun(items, (item, held) => fn(item, held.page), { size: POOL, open });
if (opts.pages) {
  for (const [name, rel, template, lang] of DERIVED.pages) console.log(`${name.padEnd(28)} ${lang.padEnd(3)} ${template.padEnd(22)} /${rel}`);
  for (const f of DERIVED.findings) console.log(`FAIL ${f}`);
  console.log(`pages: ${DERIVED.pages.length} pages cover ${DERIVED.templates.length} templates x ${LANGS.length} languages, ${DERIVED.findings.length} findings`);
  process.exit(DERIVED.findings.length ? 1 : 0);
}
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright-core');
const AXE = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

// The controls a thumb would miss, one line per kind with its count. What the finger really hits is
// measured: a checkbox or a radio by its label, a link stretched over its card (an absolute ::after)
// by the card. Not judged: a link inside a sentence, whose line sets its height (WCAG 2.5.8 exempts
// it), the skip link, which only the keyboard shows, and marks drawn inside an SVG visual.
// The page measures every control and the sizes are judged here, so a clean page runs each line too.
async function smallTargets(page) {
  const controls = await page.evaluate(() => {
    const text = (el) => el.textContent.replace(/\s+/g, ' ').trim();
    const found = [];
    for (const el of document.querySelectorAll('a[href], button, summary, select, input:not([type="hidden"])')) {
      if (el.closest('svg') || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const style = getComputedStyle(el);
      const stretched = getComputedStyle(el, '::after').position === 'absolute' && style.position === 'static';
      const target = (/^(checkbox|radio)$/.test(el.type) && el.labels[0]) || (stretched && el.offsetParent) || el;
      const r = target.getBoundingClientRect();
      if (style.clipPath !== 'none' || r.width <= 1 || r.height <= 1 || r.right <= 0 || r.left >= innerWidth) continue;
      let block = el.parentElement;
      while (getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
      if (style.display === 'inline' && text(block).length > text(el).length + 3) continue;
      const tag = el.tagName.toLowerCase();
      const at = `${el.parentElement.tagName.toLowerCase()}.${el.parentElement.className}`;
      found.push({ kind: `${tag}.${el.className} ${at}`, tag, at, name: (el.getAttribute('aria-label') || text(el)).slice(0, 30), width: r.width, height: r.height });
    }
    return found;
  });
  const kinds = new Map();
  for (const c of controls.filter((x) => x.width < TAP - 0.5 || x.height < TAP - 0.5)) kinds.set(c.kind, [...(kinds.get(c.kind) ?? []), c]);
  return [...kinds.values()].sort((a, b) => b.length - a.length)
    .map(([c, ...same]) => `${same.length + 1}x ${c.tag} "${c.name}" ${Math.round(c.width)}x${Math.round(c.height)} in ${c.at}`.slice(0, 140));
}

async function measure(browser, name, rel, width, scheme, full) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    colorScheme: scheme,
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();
  const origin = new URL(BASE).origin;
  const errors = [];
  let bytes = 0;
  page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // A failed request to another origin (the live pulse asking api.github.com, rate-limited from a
    // shared runner) is the browser's echo of a response the network rule below already excuses:
    // the visual falls back to its snapshot and says so. Our own scripts' errors still count.
    if (foreignFailure(m.text(), m.location()?.url ?? '', origin)) return;
    errors.push(`console: ${m.text().slice(0, 200)}`);
  });
  page.on('response', (r) => {
    // The live Majordomus card may fail offline; the card then says "Snapshot". Not a finding.
    if (r.status() >= 400 && r.url().startsWith(origin)) errors.push(`${r.status()} ${r.url()}`);
    bytes += Number(r.headers()['content-length'] || 0);
  });
  await page.addInitScript(() => {
    window.__cls = 0;
    window.__shifts = [];
    const describe = (n) => (n && n.tagName ? n.tagName.toLowerCase() + (n.id ? `#${n.id}` : '') : '?');
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.hadRecentInput) continue;
          window.__cls += entry.value;
          window.__shifts.push({ value: entry.value, nodes: (entry.sources || []).map((s) => describe(s.node)) });
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
  });
  const expectStatus = rel === '404.html' ? [200, 404] : [200];
  // A 502, 503 or 504 for the page itself is the host failing, not the site: GitHub Pages answers one
  // now and then during the production verify. Such a load is retried twice with a pause, each retry
  // printed, and only the last attempt's findings count. Any other status fails at once.
  let response;
  for (let attempt = 0; ; attempt += 1) {
    response = await page.goto(BASE + rel, { waitUntil: 'networkidle', timeout: 90000 });
    const status = response ? response.status() : 0;
    if (![502, 503, 504].includes(status) || attempt >= 2) break;
    console.log(`retry /${rel} (${name}, ${width}/${scheme}): HTTP ${status} from the host, attempt ${attempt + 2} of 3`);
    errors.length = 0;
    bytes = 0;
    await page.waitForTimeout(2000 * (attempt + 1));
  }
  if (!response || !expectStatus.includes(response.status())) errors.push(`HTTP ${response && response.status()}`);
  await page.waitForTimeout(500);
  const before = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    cls: Math.round(window.__cls * 1000) / 1000,
    shifts: window.__shifts.sort((a, b) => b.value - a.value).slice(0, 3)
      .map((s) => `${Math.round(s.value * 1000) / 1000} ${s.nodes.slice(0, 3).join(', ')}`),
  }));

  const text = width < PHONE_WIDTH ? await page.evaluate(() => {
    const sizes = new Map();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const length = walker.currentNode.data.trim().length;
      const el = walker.currentNode.parentElement;
      if (!length || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.getBoundingClientRect().width <= 1) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      sizes.set(size, (sizes.get(size) ?? 0) + length);
    }
    const half = [...sizes.values()].reduce((a, b) => a + b, 0) / 2;
    let seen = 0;
    return [...sizes].sort((a, b) => a[0] - b[0]).find(([, length]) => (seen += length) >= half)?.[0] ?? null;
  }) : null;

  let vizFailures = [];
  if (full) {
    // Scroll through the page so every lazy visual mounts, then require each to be ready. Every
    // position is drawn before the next: on a slow machine a timer alone passed several of them
    // within one frame, and a visual no frame had shown never mounted.
    await page.evaluate(async () => {
      for (let y = 0; y <= document.body.scrollHeight; y += 400) {
        window.scrollTo(0, y);
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 60)));
      }
    });
    try {
      await page.waitForFunction(
        // Ready and visibly drawn: a visual whose drawing surface is 0 px high counts as broken.
        () => [...document.querySelectorAll('[data-viz]')].every((b) => b.dataset.vizState === 'ready'
          && [...b.querySelectorAll('canvas, svg')].some((c) => c.getBoundingClientRect().height > 0)),
        null,
        { timeout: 20000 },
      );
    } catch {
      vizFailures = await page.evaluate(() => [...document.querySelectorAll('[data-viz]')]
        .filter((b) => b.dataset.vizState !== 'ready'
          || ![...b.querySelectorAll('canvas, svg')].some((c) => c.getBoundingClientRect().height > 0))
        .map((b) => `visual ${b.dataset.viz} is ${b.dataset.vizState === 'ready' ? 'ready but draws nothing (0 px)' : b.dataset.vizState || 'not mounted'}`));
    }
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(200);
  }

  const hrefs = full
    // The fourth field: an in-page anchor whose target exists in the rendered page (content a
    // script rendered, such as the live README of a work page, has ids the built file cannot hold).
    ? await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => {
      const u = new URL(a.href);
      const here = u.origin === location.origin && u.pathname === location.pathname && u.hash.length > 1;
      return [a.getAttribute('href'), a.href, a.hreflang, here && Boolean(document.getElementById(decodeURIComponent(u.hash.slice(1))))];
    }))
    : [];
  let axe = [];
  if (full) {
    await page.addScriptTag({ content: AXE });
    axe = await page.evaluate(async (tags) => {
      const result = await window.axe.run(document, { runOnly: { type: 'tag', values: tags } });
      // axe judges SVG text by the CSS colour and the box's background, never by the fill and the
      // shape it is drawn on; inside a visual those verdicts are noise, and the svg text check below
      // measures them instead. Everything else axe reports stands.
      const svgText = (n) => n.target.length === 1 && document.querySelector(n.target[0])?.closest('[data-viz] svg') && /^(?:text|tspan)$/.test(document.querySelector(n.target[0]).tagName);
      for (const v of result.violations) if (v.id === 'color-contrast') v.nodes = v.nodes.filter((n) => !svgText(n));
      return result.violations.filter((v) => v.nodes.length).map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        targets: v.nodes.slice(0, 3).map((n) => n.target.join(' ')),
      }));
    }, TAGS);
    // axe judges SVG text against the box's CSS background, never against the fill, gradient or
    // halo it is drawn on, so a label on a bubble is not judged at all. This measures what axe
    // cannot: every visible <text> of a visual, its fill against the shape under its centre (every
    // stop of a gradient, translucent fills composited over the box), or against its own halo stroke
    // when it has one. WCAG 1.4.3: 4.5:1, or 3:1 from 24 px (18.66 px bold).
    const svgText = await page.evaluate(async () => {
      const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const rgba = (css) => {
        probe.clearRect(0, 0, 1, 1);
        probe.fillStyle = 'rgba(0, 0, 0, 0)';
        probe.fillStyle = css;
        probe.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = probe.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const over = ([r, g, b, a], [R, G, B]) => [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)];
      const lum = (c) => {
        const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a, b) => { const [p, q] = [lum(a), lum(b)].sort((x, y) => y - x); return (p + 0.05) / (q + 0.05); };
      const ground = (el) => {
        for (let n = el; n; n = n.parentElement) {
          const c = rgba(getComputedStyle(n).backgroundColor);
          if (c[3] > 0) return c.slice(0, 3);
        }
        return [255, 255, 255];
      };
      const found = [];
      for (const box of document.querySelectorAll('[data-viz]')) {
        const texts = [...box.querySelectorAll('svg text')];
        if (!texts.length) continue;
        box.scrollIntoView({ block: 'center' });
        await new Promise((r) => setTimeout(r, 120));
        const base = ground(box);
        for (const t of texts) {
          const style = getComputedStyle(t);
          const rect = t.getBoundingClientRect();
          if (!rect.width || !rect.height || style.visibility === 'hidden' || Number(style.opacity) === 0 || style.fill === 'none') continue;
          const ink = over(rgba(style.fill), base);
          const size = parseFloat(style.fontSize);
          const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
          const need = large ? 3 : 4.5;
          let grounds;
          if (style.stroke !== 'none' && parseFloat(style.strokeWidth) >= 2 && style.paintOrder.startsWith('stroke')) {
            grounds = [over(rgba(style.stroke), base)];
          } else {
            // The topmost shape of the same drawing whose fill holds the label's centre, found by
            // geometry (elementsFromPoint skips shapes with pointer-events: none).
            const svg = t.ownerSVGElement;
            const cx = rect.x + rect.width / 2;
            const cy = rect.y + rect.height / 2;
            const shapes = [...svg.querySelectorAll('circle, rect, path, ellipse, polygon')].filter((e) => !t.contains(e));
            const under = shapes.reverse().find((e) => {
              const st = getComputedStyle(e);
              if (st.fill === 'none' || st.display === 'none' || st.visibility === 'hidden') return false;
              const m = e.getScreenCTM();
              if (!m) return false;
              const p = new DOMPoint(cx, cy).matrixTransform(m.inverse());
              return e.isPointInFill(p);
            });
            const fill = under ? getComputedStyle(under).fill : null;
            const alpha = under ? Number(getComputedStyle(under).fillOpacity) * Number(getComputedStyle(under).opacity) : 1;
            // Chrome reports a paint server as an absolute address: url("http://host/page/#id").
            const gradient = fill?.match(/url\("?[^#")]*#([^")]+)"?\)/)?.[1];
            const colours = gradient ? [...(document.getElementById(gradient)?.querySelectorAll('stop') ?? [])].map((s) => getComputedStyle(s).stopColor) : fill ? [fill] : [];
            grounds = colours.length ? colours.map((c) => { const v = rgba(c); return over([v[0], v[1], v[2], v[3] * alpha], base); }) : [base];
          }
          const worst = Math.min(...grounds.map((g) => ratio(ink, g)));
          if (worst < need) found.push(`${box.dataset.viz}: "${t.textContent.trim().slice(0, 24)}" ${worst.toFixed(2)}:1 < ${need}:1`);
        }
      }
      window.scrollTo(0, 0);
      return found;
    });
    if (svgText.length) errors.push(`svg text contrast: ${svgText.length} label(s) under WCAG 1.4.3, e.g. ${svgText.slice(0, 3).join(' | ')}`);
    if (SHOTS) {
      mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: join(SHOTS, `${name}-${width}-${scheme}.png`), fullPage: true });
    }
  }
  const small = width < PHONE_WIDTH ? await smallTargets(page) : [];
  await context.close();
  return { name, path: rel, width, scheme, full, errors: errors.concat(vizFailures), kb: Math.round(bytes / 1024), axe, hrefs, text, small, ...before };
}

const LINKS = new Map();
const LINK_FAILURES = [];
// In-page anchors: a link with a fragment needs an element with that id (or name) in the built
// page it points to, or it scrolls nowhere and nothing else would notice.
const FRAGMENTS = new Map();
// Project sites share this origin on GitHub Pages (korczis.github.io/<repo>/) but are other
// repositories' builds: they are checked by scripts/check-live.mjs, not against this build.
const PROJECT_SITES = new Set(
  [...readFileSync(new URL('../data/projects.toml', import.meta.url), 'utf8').matchAll(/^url = "([^"]+)"/gm)]
    .map(([, url]) => new URL(url))
    .filter((url) => url.origin === new URL(BASE).origin && url.pathname.split('/').filter(Boolean).length > 0)
    .map((url) => url.pathname.split('/').filter(Boolean)[0]),
);

// A link's path inside this build, or null when it leaves the build: another origin, or a
// same-origin path whose first segment this build does not have (another repository's GitHub Pages
// site, korczis.github.io/<repo>/, checked by check-live, not against this build).
// A link to the production address (zola.toml base_url) is internal too: the audit serves the site
// under another origin, so such a link once passed here and failed only in production (a Czech
// page linking the English home through a repository's own site, 2026-11-15).
const PRODUCTION = new URL(`${String(CONFIG.base_url).replace(/\/+$/, '')}/`);
function internal(abs) {
  const url = new URL(abs);
  const home = url.origin === new URL(BASE).origin ? new URL(BASE) : url.origin === PRODUCTION.origin ? PRODUCTION : null;
  if (!home) return null;
  const basePath = home.pathname;
  let rel = decodeURIComponent(url.pathname);
  rel = rel.startsWith(basePath) ? rel.slice(basePath.length) : rel.replace(/^\//, '');
  const first = rel.split('/').filter(Boolean)[0];
  if (first && (PROJECT_SITES.has(first) || !existsSync(join(SITE_DIR, first)))) return null;
  return rel;
}
const builtFile = (rel) => join(SITE_DIR, rel === '' || rel.endsWith('/') ? `${rel}index.html` : rel);
const langOfPath = (rel) => (OTHER_LANGS.includes(rel.split('/')[0]) ? rel.split('/')[0] : DEFAULT_LANG);

// A page of another language than the default links to pages of its own language: every internal
// link without a file extension (a page, not an asset, llms*.txt, a schema, an OG image, the
// sitemap or a well-known URI) stays under /<lang>/, except the language switch itself (hreflang).
function languageFinding(fromRel, raw, abs, hreflang) {
  const lang = langOfPath(fromRel);
  if (lang === DEFAULT_LANG || hreflang) return null;
  const rel = internal(abs);
  if (rel === null) return null;
  if (/\.[a-z0-9]+$/i.test(rel.split('/').pop()) && !rel.endsWith('.html')) return null;
  // A well-known URI (RFC 8615: the API catalogue) is a machine resource with no language.
  if (rel.startsWith('.well-known/')) return null;
  return rel.split('/')[0] === lang ? null : `/${fromRel}: link ${raw} leaves /${lang}/`;
}

function collect(result) {
  for (const [raw, abs, hreflang, rendered] of result.hrefs) {
    const rel = internal(abs);
    if (rel === null) continue;
    if (rel !== rel.toLowerCase()) LINK_FAILURES.push(`/${result.path}: upper case in link ${raw}`);
    const wrongLanguage = languageFinding(result.path, raw, abs, hreflang);
    if (wrongLanguage && !LINK_FAILURES.includes(wrongLanguage)) LINK_FAILURES.push(wrongLanguage);
    const url = new URL(abs);
    const fragment = url.hash.length > 1 ? decodeURIComponent(url.hash.slice(1)) : '';
    url.hash = '';
    url.search = '';
    if (!LINKS.has(url.href)) LINKS.set(url.href, `/${result.path}`);
    if (fragment && !rendered && !FRAGMENTS.has(`${url.href}#${fragment}`)) FRAGMENTS.set(`${url.href}#${fragment}`, { href: url.href, fragment, from: `/${result.path}` });
  }
}

function checkLinks() {
  for (const [href, from] of LINKS) {
    const rel = internal(href);
    if (rel !== null && !existsSync(builtFile(rel))) LINK_FAILURES.push(`404 ${href} (linked from ${from})`);
  }
  const ids = new Map();
  for (const { href, fragment, from } of FRAGMENTS.values()) {
    const file = builtFile(internal(href));
    if (!existsSync(file)) continue;
    if (!ids.has(file)) {
      const html = readFileSync(file, 'utf8');
      ids.set(file, new Set([...html.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1])));
    }
    if (!ids.get(file).has(fragment)) LINK_FAILURES.push(`no #${fragment} in ${href} (linked from ${from})`);
  }
  return LINKS.size;
}

// The Pro shell's mobile drawer, driven like a person would: open, focus inside, a link inside is
// on top (not under the backdrop), Escape closes and focus returns to the toggle; at desktop width
// the sidebar is visible and not aria-hidden.
// The footer's link columns, derived from data/nav.toml (rule project.everything-interlinked):
// one headed column per footer_group of the entries with footer = true, in first-seen order, plus
// the "site" column; each column holds exactly its group's links in the page's language, the
// columns stand side by side at 1280 px, and every footer link is a 44 px tap target at 390 px.
function footerModel(nav) {
  const groups = [];
  for (const n of nav.nav) if (n.footer && !groups.includes(n.footer_group)) groups.push(n.footer_group);
  if (!groups.includes('site')) groups.push('site');
  return { groups, paths: (g) => nav.nav.filter((n) => n.footer && n.footer_group === g).map((n) => n.path) };
}

async function checkFooter(browser) {
  const findings = [];
  const model = footerModel(parse(readFileSync(join(ROOT, 'data/nav.toml'), 'utf8')));
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  for (const prefix of ['', 'cs/']) {
    await page.goto(BASE + prefix, { waitUntil: 'networkidle' });
    const seen = await page.evaluate(() => [...document.querySelectorAll('footer nav[aria-labelledby]')].map((n) => ({
      group: n.getAttribute('aria-labelledby').replace(/^footer-/, ''),
      heading: document.getElementById(n.getAttribute('aria-labelledby'))?.textContent.trim() || '',
      left: Math.round(n.getBoundingClientRect().left),
      hrefs: [...n.querySelectorAll('a[href]')].map((a) => new URL(a.href).pathname + new URL(a.href).hash),
    })));
    const at = `/${prefix}`;
    const order = seen.map((c) => c.group).join(',');
    if (order !== model.groups.join(',')) findings.push(`${at}: columns ${order}, data says ${model.groups.join(',')}`);
    if (new Set(seen.map((c) => c.left)).size < seen.length) findings.push(`${at}: columns not side by side at 1280 px`);
    const base = new URL(BASE).pathname;
    for (const c of seen) {
      if (!c.heading) findings.push(`${at}: column ${c.group} has no heading`);
      for (const p of model.paths(c.group)) {
        const want = `${base}${prefix}${p.replace(/^\//, '')}`;
        if (!c.hrefs.includes(want)) findings.push(`${at}: column ${c.group} lacks ${want}`);
      }
    }
  }
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  const small = await page.evaluate(() => [...document.querySelectorAll('footer nav a[href]')]
    .filter((a) => a.getBoundingClientRect().height < 44).map((a) => a.textContent.trim()));
  if (small.length) findings.push(`/ at 390 px: footer links under 44 px tall: ${small.join(', ')}`);
  await context.close();
  return findings;
}

async function checkDrawer(browser) {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 375, height: 800 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  // Every control the topbar shows on a phone is a 44 px tap target (the owner's mobile-first bar).
  const small = await page.evaluate(() => [...document.querySelectorAll('#topbar a[href], #topbar button')]
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right <= innerWidth && getComputedStyle(e).visibility !== 'hidden'; })
    .filter((e) => { const r = e.getBoundingClientRect(); return r.width < 44 || r.height < 44; })
    .map((e) => { const r = e.getBoundingClientRect(); return `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 24)} ${Math.round(r.width)}x${Math.round(r.height)}`; }));
  if (small.length) findings.push(`topbar controls under 44x44 at 375 px: ${small.join(', ')}`);
  const state = () => page.evaluate(() => {
    const s = document.getElementById('sidebar');
    return { inert: s.hasAttribute('inert'), hidden: s.getAttribute('aria-hidden'), left: Math.round(s.getBoundingClientRect().left),
      expanded: document.getElementById('toggleSidebarMobile').getAttribute('aria-expanded'), focusInside: s.contains(document.activeElement) };
  });
  let st = await state();
  if (!st.inert || st.left >= 0) findings.push(`closed drawer must be inert and off-screen (inert=${st.inert}, left=${st.left})`);
  await page.click('#toggleSidebarMobile');
  await page.waitForTimeout(400);
  st = await state();
  if (st.inert || st.left !== 0 || st.expanded !== 'true' || !st.focusInside) findings.push(`open drawer: ${JSON.stringify(st)}`);
  const onTop = await page.evaluate(() => {
    const link = document.querySelector('#sidebar a[href*="/projects/"]');
    const r = link.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return link.contains(hit);
  });
  if (!onTop) findings.push('a link in the open drawer is covered (backdrop above the sidebar)');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  st = await state();
  if (!st.inert || st.expanded !== 'false') findings.push(`Escape did not close the drawer: ${JSON.stringify(st)}`);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForTimeout(300);
  st = await state();
  if (st.inert || st.hidden === 'true' || st.left !== 0) findings.push(`desktop sidebar must be visible and exposed: ${JSON.stringify(st)}`);
  await context.close();
  return findings;
}

// The README card of a work page (static/js/components/readme.js) with a README this check serves
// in the forge's place, so its length is known: a long one is folded to about a screen, the button
// opens and folds it, a link to a heading below the fold and the Tab key open it there; a folded one
// prints whole; a short one is shown whole, without a button.
async function checkReadme(browser) {
  const findings = [];
  const rel = DERIVED.pages.find(([, , template, lang]) => template === 'work.html' && lang === DEFAULT_LANG)?.[1];
  if (!rel) return ['no work page in the build'];
  const long = `# Title\n\n[To the end](#the-end)\n\n${'A paragraph of the README.\n\n'.repeat(200)}## The end\n\n[last](https://example.com/)\n`;
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    let md = long;
    const answer = (route) => route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', headers: { 'access-control-allow-origin': '*' }, body: md });
    await context.route(/^https:\/\/raw\.githubusercontent\.com\/|^https:\/\/gitlab\.com\/api\/v4\/projects\/.*README\.md\/raw/, answer);
    const open = async () => {
      const page = await context.newPage();
      await page.goto(BASE + rel, { waitUntil: 'load' });
      await page.waitForSelector('[data-readme-body] > *', { state: 'attached' });
      await page.waitForTimeout(200);
      return page;
    };
    const read = (page) => page.evaluate(() => {
      const body = document.querySelector('[data-readme-body]').getBoundingClientRect();
      const button = document.querySelector('[data-readme-toggle]');
      const end = document.getElementById('readme-the-end')?.getBoundingClientRect();
      return {
        tall: Math.round(body.height), button: Math.round(button.getBoundingClientRect().height),
        expanded: button.getAttribute('aria-expanded'), end: Boolean(end && end.top >= 0 && end.bottom <= window.innerHeight),
      };
    });
    const opened = (st, how) => {
      if (st.tall < 2 * height || st.expanded !== 'true') findings.push(`${width} px: ${how} does not open the README (${st.tall} px tall, aria-expanded ${st.expanded})`);
    };
    let page = await open();
    let st = await read(page);
    if (st.tall > height) findings.push(`${width} px: the long README is not folded (${st.tall} px tall)`);
    if (st.button < 44 || st.expanded !== 'false') findings.push(`${width} px: the folded README's button is ${st.button} px tall, aria-expanded ${st.expanded}`);
    await page.click('[data-readme-toggle]', { timeout: 5000 });
    await page.waitForTimeout(150);
    opened(await read(page), 'the button');
    await page.click('[data-readme-toggle]', { timeout: 5000 });
    await page.waitForTimeout(150);
    st = await read(page);
    if (st.tall > height || st.expanded !== 'false') findings.push(`${width} px: the button does not fold the README again (${st.tall} px tall)`);
    await page.emulateMedia({ media: 'print' });
    const print = await page.evaluate(() => ({
      cut: [...document.querySelectorAll('[data-readme-body]')].some((b) => b.scrollHeight > b.clientHeight + 1 && getComputedStyle(b).overflowY !== 'visible'),
      screenOnly: [...document.querySelectorAll('[data-readme-fade], [data-readme-toggle]')].filter((e) => e.checkVisibility()).length,
    }));
    await page.emulateMedia({ media: 'screen' });
    if (print.cut) findings.push(`${width} px: the folded README prints cut off`);
    if (print.screenOnly) findings.push(`${width} px: the README prints ${print.screenOnly} of its screen controls`);
    await page.click('[data-readme-body] a[href="#readme-the-end"]');
    await page.waitForTimeout(150);
    st = await read(page);
    opened(st, 'a link below the fold');
    if (!st.end) findings.push(`${width} px: a link below the fold does not show its heading`);
    await page.close();
    page = await open();
    await page.focus('[data-readme-body] a[href="#readme-the-end"]');
    if ((await read(page)).expanded !== 'false') findings.push(`${width} px: the focus above the fold opens the README`);
    await page.keyboard.press('Tab');
    await page.waitForTimeout(150);
    opened(await read(page), 'the Tab key');
    await page.evaluate(() => sessionStorage.clear());
    await page.close();
    md = '# Title\n\nA short README.\n';
    page = await open();
    st = await read(page);
    if (st.button !== 0) findings.push(`${width} px: a short README has a button`);
    await context.close();
  }
  return findings;
}
// The Pro shell's desktop collapse, driven like a person would at 1440 px: the toggle narrows the
// sidebar to its icons and the content follows, labels leave the eye but not the accessibility
// tree, hover and keyboard focus widen it again, the choice survives a reload, the toggle's
// aria-expanded and label follow, and nothing overflows.
async function checkCollapse(browser) {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  const away = async () => { await page.mouse.move(900, 600); await page.evaluate(() => document.activeElement?.blur?.()); await page.waitForTimeout(250); };
  const state = () => page.evaluate(() => {
    const s = document.getElementById('sidebar');
    const t = document.getElementById('toggleSidebar');
    const label = s.querySelector('[data-sidebar-label]');
    const links = [...s.querySelectorAll('a[href]')];
    return {
      width: Math.round(s.getBoundingClientRect().width),
      margin: Math.round(parseFloat(getComputedStyle(document.getElementById('main-content')).marginLeft)),
      expanded: t?.getAttribute('aria-expanded'), label: t?.getAttribute('aria-label'),
      labelExpand: t?.dataset.labelExpand, labelCollapse: t?.dataset.labelCollapse,
      labelWidth: Math.round(label?.getBoundingClientRect().width ?? -1),
      // A link the browser does not show (inside a closed <details>, which Chrome hides with
      // content-visibility, or display: none) is outside the accessibility tree and cannot be
      // unnamed; checkVisibility() says so. A visually hidden label (1 px, clipped) is still
      // visible to it, so a link whose only name is that label is still checked.
      unnamed: links.filter((a) => a.checkVisibility() && !(a.getAttribute('aria-label') || a.innerText.trim())).length,
      overflow: document.scrollingElement.scrollWidth > window.innerWidth,
    };
  });
  await away();
  let st = await state();
  if (st.expanded === undefined || st.expanded === null) { await context.close(); return ['no #toggleSidebar in the navbar']; }
  if (st.width !== 256 || st.margin !== 256 || st.expanded !== 'true' || st.label !== st.labelCollapse) findings.push(`expanded at first: ${JSON.stringify(st)}`);
  await page.click('#toggleSidebar');
  await away();
  st = await state();
  if (st.width !== 64 || st.margin !== 64 || st.expanded !== 'false' || st.label !== st.labelExpand) findings.push(`collapsed: ${JSON.stringify(st)}`);
  if (st.labelWidth > 1) findings.push(`collapsed, a label is still visible (${st.labelWidth} px wide)`);
  if (st.unnamed || st.overflow) findings.push(`collapsed: ${st.unnamed} unnamed link(s), overflow=${st.overflow}`);
  await page.hover('#sidebar a[href]');
  await page.waitForTimeout(250);
  st = await state();
  if (st.width !== 256 || st.margin !== 64 || st.labelWidth <= 1) findings.push(`hovered, the collapsed sidebar must widen over the content: ${JSON.stringify(st)}`);
  await away();
  await page.focus('#sidebar a[href]');
  await page.waitForTimeout(250);
  st = await state();
  if (st.width !== 256) findings.push(`focused, the collapsed sidebar must widen: ${JSON.stringify(st)}`);
  await away();
  await page.reload({ waitUntil: 'networkidle' });
  await away();
  st = await state();
  if (st.width !== 64 || st.expanded !== 'false') findings.push(`after a reload the collapse must hold: ${JSON.stringify(st)}`);
  await page.click('#toggleSidebar');
  await away();
  await page.reload({ waitUntil: 'networkidle' });
  await away();
  st = await state();
  if (st.width !== 256 || st.margin !== 256 || st.expanded !== 'true') findings.push(`expanded again and reloaded: ${JSON.stringify(st)}`);
  await context.close();
  return findings;
}

// The catalogue's detail drawer: Details opens it with focus on its close button and the project
// in the address; Escape closes it, makes it inert again and returns focus to the trigger; the
// table view filters with the cards.
async function checkDetail(browser) {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${BASE}projects/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);
  const trigger = page.locator('[data-card] button:has-text("Details")').first();
  await trigger.click();
  await page.waitForTimeout(400);
  let st = await page.evaluate(() => {
    const d = document.getElementById('project-drawer');
    return { inert: d.hasAttribute('inert'), right: Math.round(d.getBoundingClientRect().right), title: document.getElementById('project-drawer-title')?.textContent,
      focus: d.contains(document.activeElement), query: window.location.search };
  });
  if (st.inert || st.right !== 1280 || !st.title || !st.focus || !st.query.includes('project=')) findings.push(`detail drawer did not open properly: ${JSON.stringify(st)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  st = await page.evaluate(() => ({ inert: document.getElementById('project-drawer').hasAttribute('inert'),
    focusBack: document.activeElement?.textContent?.includes('Details'), query: window.location.search }));
  if (!st.inert || !st.focusBack || st.query.includes('project=')) findings.push(`detail drawer did not close properly: ${JSON.stringify(st)}`);
  await page.click('#view-table-tab');
  await page.fill('#project-search', 'rust');
  await page.waitForTimeout(400);
  const rows = await page.evaluate(() => [...document.querySelectorAll('[data-row]')].filter((r) => !r.hidden).length);
  const cards = await page.evaluate(() => [...document.querySelectorAll('[data-card]')].filter((c) => !c.hidden).length);
  if (rows !== cards || rows === 0) findings.push(`table view does not follow the filter: ${rows} rows, ${cards} cards`);
  await context.close();
  return findings;
}

// The command palette: Ctrl+K from any page opens it with focus in the combobox, typing filters,
// Enter on the first result opens that project's detail in the catalogue; Escape restores focus.
// Ctrl+K, then the word, once the palette has focused its input (it does so on the next tick, and
// keys typed before that are lost: a partial query whose first result is another page), and only
// after the input holds the whole word.
async function typeInPalette(page, word) {
  await page.keyboard.press('Control+k');
  await page.waitForFunction(() => document.activeElement?.id === 'palette-input', null, { timeout: 5000 });
  await page.keyboard.type(word);
  await page.waitForFunction((w) => document.getElementById('palette-input')?.value === w, word, { timeout: 5000 });
}

async function checkPalette(browser) {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.goto(`${BASE}stack/`, { waitUntil: 'networkidle' });
  await page.keyboard.press('Control+k');
  await page.waitForTimeout(200);
  let st = await page.evaluate(() => ({ focus: document.activeElement?.id, visible: !!document.getElementById('palette-input')?.offsetParent }));
  if (st.focus !== 'palette-input' || !st.visible) findings.push(`Ctrl+K did not open the palette: ${JSON.stringify(st)}`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  st = await page.evaluate(() => ({ visible: !!document.getElementById('palette-input')?.offsetParent }));
  if (st.visible) findings.push('Escape did not close the palette');
  await typeInPalette(page, 'oscilla');
  // The index (palette.json, with the dossiers' stacks and summaries) loads on first open.
  await page.waitForSelector('#palette-option-0', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(200);
  const first = await page.evaluate(() => document.querySelector('#palette-option-0')?.textContent?.replace(/\s+/g, ' ').trim());
  if (!first?.includes('Oscilla')) findings.push(`first result for "oscilla" is ${first}`);
  // Enter opens the first result, whichever page that is (the work page or the catalogue detail);
  // the destination must then show Oscilla as its heading or open detail.
  // Enter leaves the page, and Chrome drops a document's script coverage with it: read it first.
  await takeCoverage(page);
  await Promise.all([page.waitForURL(/oscilla/i, { timeout: 15000 }), page.keyboard.press('Enter')]);
  await page.waitForTimeout(800);
  const shown = await page.evaluate(() => {
    const drawer = document.getElementById('project-drawer');
    if (drawer && !drawer.hasAttribute('inert')) return document.getElementById('project-drawer-title')?.textContent;
    return document.querySelector('h1')?.textContent?.trim();
  });
  if (shown !== 'Oscilla') findings.push(`Enter did not open Oscilla (shown: ${shown})`);
  // A work page is found by what its dossier infers: a technology of one dossier's stack that no
  // other entry of the built palette names, typed, ranks that work page first (data/dossiers).
  const items = JSON.parse(readFileSync(join(SITE_DIR, 'palette.json'), 'utf8'));
  const hay = (i) => `${i.name} ${i.hint} ${i.terms ?? ''} ${i.about ?? ''} ${i.kind}`.toLowerCase();
  const dossiers = readdirSync(join(ROOT, 'data/dossiers')).filter((f) => f.endsWith('.json')).sort()
    .map((f) => JSON.parse(readFileSync(join(ROOT, 'data/dossiers', f), 'utf8')));
  let probe = null;
  for (const d of dossiers) {
    for (const tech of d.stack) {
      const w = tech.toLowerCase();
      if (!/^[a-z][a-z0-9-]{3,}$/.test(w)) continue;
      const hits = items.filter((i) => hay(i).includes(w));
      if (hits.length === 1 && hits[0].url.endsWith(`/work/${d.repo.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}/`)) { probe = { w, url: hits[0].url }; break; }
    }
    if (probe) break;
  }
  if (!probe) findings.push('no dossier stack term names exactly one work page in palette.json');
  else {
    await page.goto(`${BASE}stack/`, { waitUntil: 'networkidle' });
    await typeInPalette(page, probe.w);
    await page.waitForSelector('#palette-option-0', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(300);
    const href = await page.evaluate(() => document.querySelector('#palette-option-0 a, #palette-option-0')?.closest('[id^="palette-option-"]')?.textContent?.replace(/\s+/g, ' ').trim());
    await takeCoverage(page);
    await Promise.all([page.waitForURL((u) => u.pathname.includes('/work/'), { timeout: 15000 }), page.keyboard.press('Enter')]);
    const landed = new URL(page.url()).pathname;
    if (landed !== new URL(probe.url).pathname) findings.push(`typing the dossier term "${probe.w}" opened ${landed} (first: ${href}), not ${new URL(probe.url).pathname}`);
  }
  await context.close();
  return findings;
}

// Every visual has a keyboard twin (rule project.viz-component-layer), on every page of PAGES that
// has a visual: its "show as a list" opens from the keyboard, fills with real links, Tab reaches the
// first of them, and every link resolves (V4: the addresses a visual builds in JS are checked here,
// against the built files, and stay in the page's language).
async function checkLists(browser) {
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
    return { context, page: await context.newPage() };
  };
  const walked = await pooled(PAGES, async ([, rel], page) => {
    const findings = [];
    let links = 0;
    await page.goto(`${BASE}${rel}`, { waitUntil: 'networkidle' });
    const boxes = await page.locator('[data-viz]:not([aria-hidden="true"])').count();
    if (!boxes) return { findings, pages: 0, links };
    const count = await page.locator('details[data-viz-list]').count();
    if (count < boxes) findings.push(`/${rel}: ${boxes} visual(s) but ${count} list twin(s)`);
    for (let i = 0; i < count; i += 1) {
      const details = page.locator('details[data-viz-list]').nth(i);
      // The visual is the list's previous sibling, or inside it when the layer framed it.
      const box = details.locator('xpath=preceding-sibling::*[1]/descendant-or-self::*[@data-viz][1]');
      await box.scrollIntoViewIfNeeded();
      await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState), await box.elementHandle(), { timeout: 15000 }).catch(() => {});
      const kind = await box.getAttribute('data-viz');
      await details.locator('summary').focus();
      await page.keyboard.press('Enter');
      // The list fills on the toggle event, which fires after the keypress task: wait for a link.
      await details.locator('ul a[href]').first().waitFor({ timeout: 3000 }).catch(() => {});
      const hrefs = await details.locator('ul a').evaluateAll((as) => as.map((a) => [a.getAttribute('href'), a.href, a.hreflang]));
      if (!hrefs.length) { findings.push(`/${rel}: the ${kind} list opened empty`); continue; }
      await page.keyboard.press('Tab');
      const focused = await page.evaluate((el) => el.contains(document.activeElement) && document.activeElement.tagName === 'A', await details.elementHandle());
      if (!focused) findings.push(`/${rel}: Tab from the ${kind} list summary did not reach its first link`);
      for (const [raw, abs, hreflang] of hrefs) {
        links += 1;
        if (!raw || raw === '#' || /^(?:null|undefined)$|\/(?:null|undefined)(?:\/|$)/.test(raw)) { findings.push(`/${rel}: the ${kind} list has a link without an address (${raw})`); continue; }
        const target = internal(abs);
        if (target !== null && !existsSync(builtFile(target))) findings.push(`/${rel}: the ${kind} list links ${raw}, which the build does not have`);
        const wrongLanguage = languageFinding(rel, raw, abs, hreflang);
        if (wrongLanguage) findings.push(`${wrongLanguage} (the ${kind} list)`);
      }
    }
    return { findings, pages: 1, links };
  }, open);
  const findings = walked.flatMap((w) => w.findings);
  const pages = walked.reduce((n, w) => n + w.pages, 0);
  const links = walked.reduce((n, w) => n + w.links, 0);
  if (!pages) findings.push('no page of PAGES has a visual: the list check would pass vacuously');
  return { findings, pages, links };
}

// Every visual that is not static is maximizable and a simulator (rule project.viz-ergonomics),
// driven as a person would, on every page of PAGES that has one:
//  - Maximize covers the viewport, the visual redraws to the new box, ?viz=<id> is in the address,
//    and Escape restores it and returns focus to the button;
//  - the deep link ?viz=<id> opens it maximized;
//  - it declares at least one parameter, and every parameter round-trips: set it, the address
//    carries it, reload that address, the control holds the value.
async function checkFrames(browser) {
  const errors = [];
  const open = async () => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`page error: ${e.message}`));
    return { context, page };
  };
  const walked = await pooled(PAGES, async ([, rel], page) => {
    const findings = [];
    let visuals = 0;
    await page.goto(`${BASE}${rel}`, { waitUntil: 'networkidle' });
    const ids = await page.$$eval('[data-viz-frame]', (els) => els.map((e) => e.dataset.vizFrame));
    const statics = await page.$$eval('[data-viz]', (els) => els.filter((b) => !b.closest('[data-viz-frame]') && !b.matches('[aria-hidden="true"]')).map((b) => b.dataset.viz));
    for (const kind of statics) findings.push(`/${rel}: visual ${kind} has no frame and is not aria-hidden (declare it static with a reason, or let it be maximized)`);
    for (const id of ids) {
      visuals += 1;
      const where = `/${rel} ${id}`;
      const frame = page.locator(`[data-viz-frame="${id}"]`);
      const box = frame.locator(':scope > [data-viz]');
      await box.scrollIntoViewIfNeeded();
      await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState), await box.elementHandle(), { timeout: 15000 }).catch(() => {});
      if ((await box.getAttribute('data-viz-state')) !== 'ready') { findings.push(`${where}: not ready (${await box.getAttribute('data-viz-state')})`); continue; }
      const surface = () => box.evaluate((b) => {
        const r = b.getBoundingClientRect();
        const drawn = [...b.querySelectorAll('canvas, svg')].map((c) => c.getBoundingClientRect()).sort((x, y) => y.width * y.height - x.width * x.height)[0];
        return { w: r.width, h: r.height, dw: drawn?.width ?? 0, dh: drawn?.height ?? 0 };
      });
      const small = await surface();
      const maxButton = frame.locator('[data-viz-tool="max"]');
      await maxButton.click();
      // The redraw is waited for, not timed: on a slow runner the atlas needed more than the 700 ms this
      // once slept, and one deploy stopped on it (Pages run 50262975036). One that never comes still fails below.
      // A box emptied for its redraw is 0 px high for a moment, so it must have grown as well.
      await page.waitForFunction(([b, before]) => {
        const r = b.getBoundingClientRect();
        return r.height > before * 1.2 && [...b.querySelectorAll('canvas, svg')].map((c) => c.getBoundingClientRect())
          .some((c) => c.width >= r.width * 0.8 && c.height >= r.height * 0.8);
      }, [await box.elementHandle(), small.h], { timeout: 15000 }).catch(() => {});
      const vp = page.viewportSize();
      const rect = await frame.evaluate((f) => f.getBoundingClientRect().toJSON());
      if (rect.width < vp.width * 0.98 || rect.height < vp.height * 0.98) findings.push(`${where}: maximized frame is ${Math.round(rect.width)}x${Math.round(rect.height)}, not the viewport`);
      const big = await surface();
      if (big.h <= small.h * 1.2) findings.push(`${where}: the box did not grow when maximized (${Math.round(small.h)} -> ${Math.round(big.h)} px high)`);
      if (big.dw < big.w * 0.8 || big.dh < big.h * 0.8) findings.push(`${where}: the visual did not redraw to the maximized box (draws ${Math.round(big.dw)}x${Math.round(big.dh)} in ${Math.round(big.w)}x${Math.round(big.h)})`);
      await page.waitForFunction((v) => new URLSearchParams(window.location.search).get('viz') === v, id, { timeout: 5000 }).catch(() => {});
      if (new URL(page.url()).searchParams.get('viz') !== id) findings.push(`${where}: maximized, but the address does not say ?viz=${id}`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      if (await frame.evaluate((f) => f.classList.contains('is-max'))) findings.push(`${where}: Escape did not restore it`);
      if (!(await maxButton.evaluate((b) => b === document.activeElement))) findings.push(`${where}: focus did not return to the maximize button`);
      // Parameters: at least one, each round-tripping through the address.
      const keys = await frame.locator('.viz-panel [data-viz-control], .viz-bar [data-viz-control]').evaluateAll((els) => els.map((e) => e.dataset.vizControl));
      if (!keys.length) findings.push(`${where}: declares no simulation parameter (handle.controls())`);
      const panelButton = frame.locator('[data-viz-tool="sliders"]');
      if (await panelButton.count()) await panelButton.click();
      const set = await frame.evaluate((f) => {
        const out = {};
        for (const row of f.querySelectorAll('.viz-panel [data-viz-control]')) {
          const input = row.querySelector('input, select');
          if (!input) continue;
          if (input.type === 'range') input.value = input.max === input.value ? input.min : input.max;
          else if (input.type === 'checkbox') input.checked = !input.checked;
          else if (input.tagName === 'SELECT') {
            if (input.options.length < 2) continue;
            input.selectedIndex = input.selectedIndex === input.options.length - 1 ? 0 : input.options.length - 1;
          }
          input.dispatchEvent(new Event(input.type === 'range' ? 'input' : 'change', { bubbles: true }));
          out[row.dataset.vizControl] = input.type === 'checkbox' ? String(input.checked) : input.value;
        }
        return out;
      });
      // The address follows the parameters on the visual's own schedule (a heavy simulator under
      // the coverage recording takes longer than 400 ms): wait up to 5 s for every key.
      await page.waitForTimeout(400);
      await page.waitForFunction((keys) => keys.every((k) => new URL(location.href).searchParams.has(k)), Object.keys(set).map((k) => `${id}.${k}`), { timeout: 5000 }).catch(() => {});
      const address = page.url();
      for (const key of Object.keys(set)) if (!new URL(address).searchParams.has(`${id}.${key}`)) findings.push(`${where}: parameter ${key} changed, but the address does not carry ${id}.${key}`);
      if (Object.keys(set).length) {
        await page.goto(address, { waitUntil: 'networkidle' });
        const again = page.locator(`[data-viz-frame="${id}"]`);
        await again.scrollIntoViewIfNeeded();
        await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState), await again.locator(':scope > [data-viz]').elementHandle(), { timeout: 15000 }).catch(() => {});
        const held = await again.evaluate((f) => Object.fromEntries([...f.querySelectorAll('.viz-panel [data-viz-control]')].map((row) => {
          const input = row.querySelector('input, select');
          return [row.dataset.vizControl, input ? (input.type === 'checkbox' ? String(input.checked) : input.value) : null];
        })));
        for (const [key, value] of Object.entries(set)) if (held[key] !== value) findings.push(`${where}: parameter ${key}=${value} did not survive a reload of its address (holds ${held[key]})`);
      }
      // Play (a toolbar parameter) round-trips too: toggle it, reload its address, the state holds.
      const play = frame.locator('.viz-bar [data-viz-control]');
      if (await play.count()) {
        await page.goto(`${BASE}${rel}`, { waitUntil: 'networkidle' });
        const again = page.locator(`[data-viz-frame="${id}"]`);
        await again.scrollIntoViewIfNeeded();
        await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState), await again.locator(':scope > [data-viz]').elementHandle(), { timeout: 15000 }).catch(() => {});
        const button = again.locator('.viz-bar [data-viz-control]').first();
        const before = await button.getAttribute('aria-pressed');
        await button.click();
        await page.waitForTimeout(400);
        const toggled = page.url();
        const key = `${id}.${await button.getAttribute('data-viz-control')}`;
        if (!new URL(toggled).searchParams.has(key)) findings.push(`${where}: play toggled, but the address does not carry ${key}`);
        await page.goto(toggled, { waitUntil: 'networkidle' });
        await page.locator(`[data-viz-frame="${id}"]`).scrollIntoViewIfNeeded();
        await page.waitForTimeout(600);
        const after = await page.locator(`[data-viz-frame="${id}"] .viz-bar [data-viz-control]`).first().getAttribute('aria-pressed');
        if (after === before) findings.push(`${where}: play=${before === 'true' ? 'off' : 'on'} did not survive a reload of its address`);
      }
      // The deep link opens it maximized, as a modal: the sidebar stays inert after the page has
      // loaded (the drawer's own sync must not undo it), and Escape restores everything.
      await page.goto(`${BASE}${rel}?viz=${encodeURIComponent(id)}`, { waitUntil: 'load' });
      await page.waitForTimeout(800);
      const deep = page.locator(`[data-viz-frame="${id}"]`);
      if (!(await deep.evaluate((f) => f.classList.contains('is-max')))) findings.push(`${where}: ?viz=${id} did not open it maximized`);
      const sidebarInert = () => page.evaluate(() => { const s = document.getElementById('sidebar'); return s ? s.inert : null; });
      if ((await sidebarInert()) === false) findings.push(`${where}: opened by ?viz=, the sidebar behind the dialog is not inert`);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      if (await deep.evaluate((f) => f.classList.contains('is-max'))) findings.push(`${where}: Escape did not restore the deep-linked visual`);
      if ((await sidebarInert()) === true) findings.push(`${where}: restored at desktop width, the sidebar stays inert`);
      await page.goto(`${BASE}${rel}`, { waitUntil: 'networkidle' });
    }
    return { findings, visuals };
  }, open);
  const findings = walked.flatMap((w) => w.findings).concat(errors);
  const visuals = walked.reduce((n, w) => n + w.visuals, 0);
  if (!visuals) findings.push('no framed visual on any page: the gate would pass vacuously');
  findings.push(...await checkGestures(browser));
  return { findings, visuals };
}

// The New Year card (/pf/) with motion on, as a visitor meets it: the sky moves; a firework under the
// pointer names its project, a click opens that project's work page; an hour late nobody is left and
// the list is empty; the theme can turn while it plays; the link is copied; and in its season the
// landing shows the card under the hero, leading here.
async function checkGreeting(browser) {
  const findings = [];
  const pf = JSON.parse(readFileSync(join(ROOT, 'data/pf.json'), 'utf8'));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.on('pageerror', (e) => findings.push(`page error: ${e.message}`));
  const ready = async (query = '') => {
    await page.goto(`${BASE}pf/${query}`, { waitUntil: 'load' });
    const box = page.locator('[data-viz="fireworks"]');
    await box.scrollIntoViewIfNeeded();
    await page.waitForFunction((el) => el.dataset.vizState === 'ready', await box.elementHandle(), { timeout: 15000 });
    return box;
  };
  let box = await ready('?sky.late=60');
  await box.locator('xpath=ancestor::section[1]//details[@data-viz-list]/summary').click();
  if (await page.locator('main [data-viz-list] li').count()) findings.push('an hour late, the sky still lists fireworks');
  box = await ready();
  const shot = () => box.locator('canvas').evaluate((c) => c.toDataURL());
  const before = await shot();
  await page.waitForFunction(([c, was]) => c.toDataURL() !== was, [await box.locator('canvas').elementHandle(), before], { timeout: 10000 })
    .catch(() => findings.push('the sky does not move'));
  await page.evaluate(() => document.dispatchEvent(new Event('dark-mode')));
  // The first firework found under a moving pointer, walked over the box in steps.
  const area = await box.boundingBox();
  let name = '';
  for (let y = 60; y < area.height && !name; y += 30) {
    for (let x = 20; x < area.width - 200 && !name; x += 30) {
      await page.mouse.move(area.x + x, area.y + y);
      name = await box.evaluate((b) => b.querySelector('.viz-tip.is-on b')?.textContent ?? '');
    }
  }
  const project = pf.fireworks.find((f) => f.name === name);
  if (!project) findings.push(`no firework names a live project under the pointer ("${name}")`);
  // Shift opens it in a new tab, as a link would; this page stays, and its coverage with it.
  const tab = context.waitForEvent('page', { timeout: 10000 }).catch(() => null);
  await page.keyboard.down('Shift');
  await page.mouse.down();
  await page.mouse.up();
  await page.keyboard.up('Shift');
  const opened = await tab;
  await opened?.waitForLoadState();
  if (!opened?.url().includes('/work/')) findings.push(`a click on ${name} did not open its work page (${opened?.url() ?? 'nothing opened'})`);
  box = await ready();
  await box.hover();
  await page.mouse.move(2, 2);
  if (await box.locator('.viz-tip.is-on').count()) findings.push('the tooltip stays after the pointer left');
  await page.locator('[data-copy-to-clipboard-target="pf-link"]').click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  if (!copied.endsWith('/pf/')) findings.push(`the copied link is "${copied}"`);
  const today = new Date().toISOString().slice(0, 10);
  const season = today >= pf.from && today <= pf.until;
  await page.goto(BASE, { waitUntil: 'load' });
  const shown = await page.locator('[data-pf] a[href$="/pf/"]').count() > 0;
  if (shown !== season) findings.push(`the landing ${shown ? 'shows' : 'hides'} the card on ${today}; its season is ${pf.from} to ${pf.until}`);
  await context.close();
  return findings;
}

// The academy and the depth laboratory (rules project.academy-in-sync, project.pages-are-papers), used as
// a reader uses them, in every language: every lesson says its place in the order; the picture follows
// the typed text and never runs it; the property check passes unawaited over a defect, and says so
// awaited; the laboratory measures the page it stands on and another one, takes a changed floor, and
// refuses an address and a policy it cannot judge.
async function checkAcademy(browser) {
  const findings = [];
  for (const prefix of LANGS.map((l) => (l === DEFAULT_LANG ? '' : `${l}/`))) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    page.on('pageerror', (e) => findings.push(`${prefix}academy: page error: ${e.message}`));
    const expect = async (what, ask) => {
      const held = await ask().then((v) => v !== false, () => false);
      if (!held) findings.push(`${prefix}academy: ${what}`);
    };
    await page.goto(`${BASE}${prefix}academy/`, { waitUntil: 'load' });
    const lessons = await page.locator('[data-lessons] a').evaluateAll((list) => list.map((a) => a.href));
    for (const from of ['quality/', 'blog/the-property-nobody-waited-for/']) {
      await page.goto(`${BASE}${prefix}${from}`, { waitUntil: 'load' });
      const led = await page.locator('[data-learn] a').evaluateAll((list) => list.map((a) => a.href));
      await expect(`${from} leads to no lesson, to more than two, or to one that is not there`, async () => led.length > 0 && led.length < 3 && led.every((href) => lessons.includes(href)));
    }
    for (const [i, href] of lessons.entries()) {
      await page.goto(BASE + new URL(href).pathname.slice(1), { waitUntil: 'load' });
      await expect(`lesson ${i + 1} (${href}) does not say its number`, async () => await page.locator('[data-lesson-number]').getAttribute('data-lesson-number') === String(i + 1));
      if (await page.locator('[data-demo="picture"]').count()) {
        const drawn = (kind) => page.waitForFunction((k) => document.querySelector('[data-demo-kind]').textContent === k, kind, { timeout: 10000 });
        await expect('the sample table is not drawn as bars', () => drawn('bars'));
        await page.locator('#demo-text').fill('| a | b |\n| --- | --- |\n| <img src=x onerror="document.title=1"> | c |');
        await expect('a table of words is not drawn as pairs', () => drawn('pairs'));
        await expect('the picture does not show', () => page.waitForFunction(() => document.querySelector('[data-demo] img').naturalWidth > 0, null, { timeout: 10000 }));
        await expect('the typed text ran', async () => await page.title() !== '1');
      }
      if (await page.locator('[data-demo="property"]').count()) {
        const says = (passed, found) => page.waitForFunction(([p, f]) => {
          const shown = [...document.querySelectorAll('[data-demo-result] > p > span')].map((e) => e.checkVisibility());
          return shown[0] === p && shown[3] === f;
        }, [passed, found], { timeout: 10000 });
        const run = () => page.locator('[data-demo] button[type="submit"]').click();
        await run();
        await expect('unawaited, the test does not pass over the defect it found', () => says(true, true));
        await page.locator('[name="awaited"]').check();
        await run();
        await expect('awaited, the test does not fail on the defect', () => says(false, true));
        await page.locator('[name="wrong"]').uncheck();
        await run();
        await expect('without the defect the test does not pass', () => says(true, false));
      }
      if (await page.locator('[data-demo="ratchet"]').count()) {
        const says = (ok, added, stale) => page.waitForFunction((want) => {
          const seen = (at) => document.querySelector(at)?.checkVisibility() ?? null;
          return JSON.stringify([seen('[data-demo-result] > p > span'), seen('[data-demo-added]'), seen('[data-demo-stale]')]) === JSON.stringify(want);
        }, [ok, added, stale], { timeout: 10000 });
        await expect('an entry nobody finds is not refused', () => says(false, false, true));
        await page.locator('[data-demo] button').click();
        await expect('the list written back does not pass', () => says(true, false, false));
        await page.locator('#demo-found').fill('about: Contact\nnew: finding');
        await expect('a new finding is not refused', () => says(false, true, true));
        await page.locator('[data-demo] button').click();
        await expect('writing the list back excuses a new finding', () => says(false, true, false));
      }
      if (await page.locator('#depth-lab').count()) {
        const lab = page.locator('#depth-lab');
        const measure = async (path) => {
          await page.locator('#depth-path').fill(path);
          await lab.locator('button[type="submit"]').click();
          await page.waitForFunction(() => !document.querySelector('#depth-lab button[type="submit"]').disabled, null, { timeout: 20000 });
        };
        const result = () => lab.locator('[data-depth-result] > p').first().innerText({ timeout: 10000 });
        const error = () => lab.locator('[data-depth-error]').innerText({ timeout: 10000 });
        await measure('');
        await expect('the laboratory does not pass the lesson it stands on', async () => await result() === await lab.getAttribute('data-pass'));
        const policy = await page.locator('#depth-policy').inputValue();
        await page.locator('#depth-policy').fill(policy.replace(/words: \d+/g, 'words: 99999'));
        await measure(`/${prefix}quality/`);
        await expect('a floor raised by the reader is not applied', async () => (await result()).includes('99999'));
        await page.locator('#depth-policy').fill(policy.replace(/words:/g, 'wrods:'));
        await measure(`/${prefix}quality/`);
        await expect('a policy with an unknown part is not refused', async () => (await error()).includes('wrods'));
        await measure('/no-such-page/');
        await expect('an unknown page is not refused', async () => await error() === await lab.getAttribute('data-unknown'));
      }
    }
    if (lessons.length < 3) findings.push(`${prefix}academy lists ${lessons.length} lessons`);
    await context.close();
  }
  return findings;
}

// A node graph (static/js/graph-view.js) as it is drawn: its cards and edges in page pixels, read from
// the component's own Cytoscape instance. An edge's point is the middle of its drawn route, with
// the distance to the nearest card, so a pointer can be sent to one that is free.
async function graphReady(page, box) {
  await box.scrollIntoViewIfNeeded();
  await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState) && el.dataset.graph !== 'laying-out', await box.elementHandle(), { timeout: 30000 }).catch(() => {});
}
const graphModel = (box) => box.evaluate((el) => {
  const canvas = el.querySelector('[data-canvas]') || el;
  const { cy } = KorczisGraph.of(canvas);
  const r = canvas.getBoundingClientRect();
  const rect = (n) => {
    const b = n.renderedBoundingBox({ includeLabels: n.hasClass('text'), includeOverlays: false });
    return { left: b.x1 + r.left, top: b.y1 + r.top, right: b.x2 + r.left, bottom: b.y2 + r.top };
  };
  const nodes = cy.nodes('.card').map((n) => ({
    id: n.id(), name: n.data('name'), kind: n.data('kind'), at: [n.renderedPosition().x + r.left, n.renderedPosition().y + r.top],
    rect: rect(n), marked: n.hasClass('marked'), off: n.hasClass('off'), gone: n.hasClass('gone'),
  }));
  const free = (p) => Math.min(...nodes.map((n) => Math.hypot(Math.max(n.rect.left - p[0], 0, p[0] - n.rect.right), Math.max(n.rect.top - p[1], 0, p[1] - n.rect.bottom))));
  // An edge whose end the legend took out is not drawn and has no point.
  const links = cy.edges(':visible').map((e) => {
    const m = e.renderedMidpoint();
    const at = [m.x + r.left, m.y + r.top];
    return { index: e.data('index'), from: e.source().id(), to: e.target().id(), at, free: free(at) };
  });
  return { nodes, links, texts: cy.nodes('.text').map((n) => ({ text: n.data('text'), rect: rect(n) })), box: [r.left, r.top, r.width, r.height], zoom: cy.zoom() };
});
const legendOf = (box) => box.locator('xpath=ancestor::*[@data-viz-frame][1]').locator('.graph-legend');
// The legend's entries a reader cannot read whole: cut off by the legend or the box, or under a tool button.
const legendHidden = (box) => box.evaluate((el) => {
  const frame = el.closest('[data-viz-frame]') || el;
  const tools = [...frame.querySelectorAll('.viz-bar button')].map((b) => b.getBoundingClientRect());
  const key = frame.querySelector('.graph-legend');
  const within = [frame, key].map((x) => x.getBoundingClientRect());
  return [...key.querySelectorAll('button')].filter((b) => {
    const r = b.getBoundingClientRect();
    return within.some((w) => r.left < w.left - 1 || r.right > w.right + 1 || r.top < w.top - 1 || r.bottom > w.bottom + 1)
      || tools.some((x) => r.left < x.right - 1 && x.left < r.right - 1 && r.top < x.bottom - 1 && x.top < r.bottom - 1);
  }).map((b) => b.textContent.trim());
});
// The pairs of drawn boxes that cover each other by more than a pixel.
const covering = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const graphTip = (box) => box.locator('.viz-tip.is-on').innerText({ timeout: 2000 }).catch(() => '');

// The pointer on the charts (rule project.viz-ergonomics), with the mouse a visitor moves. On the
// home's graph of the latest activity every ringed (marked) repository's tooltip names it and says it
// is among the latest, one that is not ringed does not, an edge's names both its ends, a node of every
// kind answers, a drag moves a node without opening it, a legend button takes its kind out of the
// drawing and puts it back, two fingers zoom and one does not, the reset clears the address, and a
// layout that fails leaves the visual in its error state. On /quality/ the ratchet's axis tooltip names
// every drawn metric at a measurement, and a click on that point opens the commit it was measured
// on (data/quality.json, a new tab: an external address, answered here without the network).
async function checkGestures(browser) {
  const findings = [];
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await context.route((url) => !url.href.startsWith(BASE), (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>elsewhere</title>' }));
  const page = await context.newPage();
  const ready = async (box) => {
    await box.scrollIntoViewIfNeeded();
    await page.waitForFunction((el) => ['ready', 'error'].includes(el.dataset.vizState), await box.elementHandle(), { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(400);
  };
  // ECharts puts its tooltip last into the element the chart was made on.
  const tip = (box) => box.evaluate((el) => (el.querySelector('[data-canvas]') || el).lastElementChild?.innerText ?? '').catch(() => '');
  const latest = t('js_graph_latest', DEFAULT_LANG);

  // The graph whose nodes are ringed.
  await page.goto(BASE, { waitUntil: 'load' });
  const graphs = page.locator('[data-viz="graph"]');
  const drawings = [];
  for (let i = 0; i < await graphs.count(); i += 1) {
    const box = graphs.nth(i);
    await graphReady(page, box);
    drawings.push({ box, nodes: (await graphModel(box)).nodes });
  }
  const ringedAt = drawings.findIndex((g) => g.nodes.some((n) => n.marked));
  if (ringedAt < 0) findings.push('the home has no graph with a ringed (latest) repository');
  for (const [i, { box }] of drawings.entries()) {
    const where = `/: graph ${i + 1}`;
    await box.scrollIntoViewIfNeeded();
    const g = await graphModel(box);
    const hover = async (p) => { await page.mouse.move(0, 0); await page.mouse.move(...p); return graphTip(box); };
    const overlaps = g.nodes.flatMap((a, k) => g.nodes.slice(k + 1).filter((b) => covering(a.rect, b.rect)).map((b) => `${a.name} and ${b.name}`));
    if (overlaps.length) findings.push(`${where}: nodes cover each other: ${overlaps.slice(0, 3).join('; ')}`);
    // Every ringed repository, and the first node of every kind.
    const kinds = [...new Map(g.nodes.filter((n) => !n.marked).map((n) => [n.kind, n])).values()];
    for (const node of [...g.nodes.filter((n) => n.marked), ...kinds]) {
      const text = await hover(node.at);
      if (text.split('\n')[0] !== node.name) findings.push(`${where}: the pointer on ${node.name} raised ${JSON.stringify(text)}`);
      else if (node.marked !== text.includes(latest)) findings.push(`${where}: the tooltip of ${node.name} ${node.marked ? 'does not say' : 'says'} "${latest}" (${JSON.stringify(text)})`);
    }
    const name = (id) => g.nodes.find((n) => n.id === id).name;
    const edge = g.links.sort((a, b) => b.free - a.free)[0];
    const said = await hover(edge.at);
    if (!g.links.some((l) => said.includes(name(l.from)) && said.includes(name(l.to)))) findings.push(`${where}: an edge's tooltip does not name both ends of any edge (${JSON.stringify(said)})`);
    // A drag moves the node and opens nothing.
    const node = kinds[0];
    const address = page.url();
    await page.mouse.move(...node.at);
    await page.mouse.down();
    await page.mouse.move(node.at[0] + 30, node.at[1] + 16, { steps: 5 });
    await page.mouse.up();
    const moved = (await graphModel(box)).nodes.find((n) => n.id === node.id).at;
    if (Math.hypot(moved[0] - node.at[0] - 30, moved[1] - node.at[1] - 16) > 6) findings.push(`${where}: a drag of ${node.name} by 30, 16 moved it by ${moved.map((v, k) => Math.round(v - node.at[k])).join(', ')}`);
    if (page.url() !== address) findings.push(`${where}: a drag of ${node.name} opened ${page.url()}`);
    const cut = await legendHidden(box);
    if (cut.length) findings.push(`${where}: the legend hides ${cut.join(', ')}`);
    // The legend: each button hides its own kind and nothing else, and brings it back.
    const button = legendOf(box).locator('button').first();
    const kind = await button.getAttribute('data-kind');
    await button.click();
    const left = (await graphModel(box)).nodes.filter((n) => n.gone !== (n.kind === kind));
    if (left.length) findings.push(`${where}: with ${kind} switched off, ${left[0].name} is ${left[0].gone ? 'hidden' : 'shown'}`);
    await button.click();
    if ((await graphModel(box)).nodes.some((n) => n.gone)) findings.push(`${where}: ${kind} switched on again did not return`);
  }
  // The catalogue's graph of everything, at the width of a large screen: every card and legend entry
  // is readable, and the pointer on a card names it.
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${BASE}projects/`, { waitUntil: 'load' });
  const whole = page.locator('[data-viz="graph"]').first();
  await graphReady(page, whole);
  await whole.scrollIntoViewIfNeeded();
  const all = (await graphModel(whole)).nodes;
  const covered = all.flatMap((a, k) => all.slice(k + 1).filter((b) => covering(a.rect, b.rect)).map((b) => `${a.name} and ${b.name}`));
  if (covered.length) findings.push(`/projects/ at 1440 px: nodes cover each other: ${covered.slice(0, 3).join('; ')}`);
  const unread = await legendHidden(whole);
  if (unread.length) findings.push(`/projects/ at 1440 px: the legend hides ${unread.join(', ')}`);
  for (const node of new Map(all.map((n) => [n.kind, n])).values()) {
    await page.mouse.move(0, 0);
    await page.mouse.move(...node.at);
    const text = await graphTip(whole);
    if (text.split('\n')[0] !== node.name) findings.push(`/projects/: the pointer on ${node.name} raised ${JSON.stringify(text)}`);
  }
  // Two fingers zoom the graph and write the address; one finger belongs to the page; the reset
  // action clears it.
  const touch = await browser.newContext({ viewport: { width: 375, height: 800 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  const phone = await touch.newPage();
  await phone.goto(BASE, { waitUntil: 'load' });
  const frame = phone.locator('[data-viz-frame]').filter({ has: phone.locator('[data-viz="graph"]') }).first();
  const small = frame.locator('[data-viz="graph"]');
  await graphReady(phone, small);
  const cutOnPhone = await legendHidden(small);
  if (cutOnPhone.length) findings.push(`/: at 375 px the legend hides ${cutOnPhone.join(', ')}`);
  await small.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const before = await graphModel(small);
  const [mx, my] = [before.box[0] + before.box[2] / 2, before.box[1] + before.box[3] / 2];
  const cdp = await touch.newCDPSession(phone);
  const home = new URL(phone.url()).pathname;
  const fingers = (type, ...points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  const swipe = async ([x, y], dx, dy) => {
    await fingers('touchStart', [x, y]);
    for (let i = 1; i <= 10; i += 1) await fingers('touchMove', [x + (dx * i) / 10, y + (dy * i) / 10]);
    await fingers('touchEnd');
    await phone.waitForTimeout(400);
  };
  // From a card, sideways (the page has nowhere to go) and then up (the page scrolls).
  const card = before.nodes.find((n) => n.marked);
  const top = () => phone.evaluate(() => window.scrollY);
  const started = await top();
  await swipe(card.at, card.at[0] > 187 ? -80 : 80, 0);
  await swipe(card.at, 0, -120);
  if (new URL(phone.url()).pathname !== home) findings.push(`/: a finger that moved over ${card.name} opened ${phone.url()}`);
  if (!((await top()) - started > 60)) findings.push(`/: one finger moved 120 px up from ${card.name} scrolled the page by ${Math.round((await top()) - started)} px`);
  if ((await graphModel(small)).zoom !== before.zoom) findings.push('/: one finger changed the zoom of the graph; it belongs to the page');
  await small.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await fingers('touchStart', [mx - 30, my], [mx + 30, my]);
  for (const d of [40, 55, 70]) await fingers('touchMove', [mx - d, my], [mx + d, my]);
  await fingers('touchEnd');
  await phone.waitForTimeout(300);
  if (new URL(phone.url()).pathname !== home) findings.push(`/: two fingers on the graph opened ${phone.url()} when lifted`);
  const id = await frame.getAttribute('data-viz-frame');
  const param = () => new URL(phone.url()).searchParams.get(`${id}.zoom`);
  await phone.waitForFunction((k) => new URL(location.href).searchParams.has(k), `${id}.zoom`, { timeout: 3000 }).catch(() => {});
  if (!((await graphModel(small)).zoom > before.zoom) || !(Number(param()) > 1)) findings.push(`/: two fingers spread did not zoom the graph (${id}.zoom=${param()})`);
  await frame.locator('[data-viz-tool="sliders"]').click();
  await frame.locator('[data-viz-control="reset"]').click();
  await phone.waitForFunction((k) => !new URL(location.href).searchParams.has(k), `${id}.zoom`, { timeout: 3000 }).catch(() => {});
  if (param() !== null) findings.push(`/: the reset of ${id} left its zoom in the address (${param()})`);
  // A tap opens the node's page (the panel is closed first: it covers part of a small graph).
  await frame.locator('[data-viz-tool="sliders"]').click();
  await graphReady(phone, small);
  const hit = (await graphModel(small)).nodes.find((n) => n.marked);
  await takeCoverage(phone); // the tap leaves the page, and its coverage with it
  await fingers('touchStart', hit.at);
  await fingers('touchEnd');
  await phone.waitForURL((u) => u.pathname !== home, { timeout: 5000 }).catch(() => {});
  if (new URL(phone.url()).pathname === home) findings.push(`/: a tap on ${hit.name} opened nothing`);
  await touch.close();
  // A layout that fails: ELK's worker answers every request with an error.
  const broken = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await broken.route('**/elk-worker.min.js', (route) => route.fulfill({ contentType: 'text/javascript', body: "onmessage = (e) => postMessage({ id: e.data.id, error: { message: 'no layout' } });" }));
  const failing = await broken.newPage();
  await failing.goto(BASE, { waitUntil: 'load' });
  const stuck = failing.locator('[data-viz="graph"]').first();
  await graphReady(failing, stuck);
  const states = await stuck.evaluate((el) => `${el.dataset.vizState}/${el.dataset.graph}`);
  if (states !== 'error/error') findings.push(`/: a graph whose layout failed says ${states}, not error`);
  await broken.close();

  // The ratchet: the newest measurement, hovered, then clicked.
  await page.goto(`${BASE}quality/`, { waitUntil: 'load' });
  const ratchet = page.locator('[data-viz="ratchet"]').first();
  await ready(ratchet);
  const q = JSON.parse(readFileSync(join(ROOT, 'data/quality.json'), 'utf8'));
  const newest = q.history.at(-1);
  const r = await ratchet.evaluate((el) => {
    const canvas = el.querySelector('[data-canvas]') || el;
    const chart = echarts.getInstanceByDom(canvas);
    const box = canvas.getBoundingClientRect();
    const s = chart.getOption().series;
    const i = s[0].data.length - 1;
    return { names: s.map((x) => x.name), at: chart.convertToPixel({ seriesIndex: 0 }, [i, s[0].data[i]]).map((v, k) => v + (k ? box.top : box.left)) };
  });
  // A slower runner (CI) may not have raised the tooltip 300 ms after one move: move off and back,
  // waiting a little longer each time, until it names every series or ten tries are spent.
  let ratchetTip = '';
  for (let attempt = 0; attempt < 10 && !r.names.every((n) => ratchetTip.includes(n)); attempt += 1) {
    await page.mouse.move(0, 0);
    await page.mouse.move(...r.at, { steps: 4 });
    await page.waitForTimeout(300 + attempt * 200);
    // Every text the chart's element holds: the tooltip is its only text, wherever ECharts put it.
    ratchetTip = await ratchet.evaluate((el) => (el.querySelector('[data-canvas]') || el).innerText).catch(() => '');
  }
  const unnamed = r.names.filter((n) => !ratchetTip.includes(n));
  // What the pointer was on and what the chart's element held, so a failure on a runner says why.
  const seen = await ratchet.evaluate((el, at) => {
    const canvas = el.querySelector('[data-canvas]') || el;
    const under = document.elementFromPoint(...at);
    return {
      at, state: el.dataset.vizState, scrollY: window.scrollY, box: canvas.getBoundingClientRect().toJSON(),
      under: under && `${under.tagName}${canvas.contains(under) ? ' (in the chart)' : ` ${under.className}`}`,
      children: [...canvas.children].map((c) => `${c.tagName} ${getComputedStyle(c).display}: ${c.textContent.slice(0, 40)}`),
    };
  }, r.at);
  if (unnamed.length) findings.push(`/quality/: the ratchet's tooltip at the newest measurement does not name ${unnamed.join(', ')} (${JSON.stringify(ratchetTip)}; ${JSON.stringify(seen)})`);
  const want = `${CONFIG.extra.repo_url}/commit/${newest.commit}`;
  const [opened] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }).catch(() => null), page.mouse.click(...r.at)]);
  await opened?.waitForLoadState('load').catch(() => {});
  if (opened?.url() !== want) findings.push(`/quality/: a click on the newest measurement opened ${opened?.url() ?? 'nothing'}, not its commit ${want}`);
  await context.close();
  return findings;
}

// /production/ (templates/production.html, rule project.deployed-is-current) as a visitor reads it, in
// every language: one row per live project of data/production.json in its order, each row's two
// verdicts as data and as the badge label in that language, the served commit linked to its source,
// and the verified count in its KPI; a click on the first check that ran opens that run (an external
// address, answered here without the network).
async function checkProduction(browser) {
  const findings = [];
  const d = JSON.parse(readFileSync(join(ROOT, 'data/production.json'), 'utf8'));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await context.route((url) => !url.href.startsWith(BASE), (route) => route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>elsewhere</title>' }));
  const page = await context.newPage();
  let rows = 0;
  for (const lang of LANGS) {
    const at = `${BASE}${lang === DEFAULT_LANG ? '' : `${lang}/`}production/`;
    await page.goto(at, { waitUntil: 'load' });
    const where = `/${lang === DEFAULT_LANG ? '' : `${lang}/`}production/`;
    const ids = await page.locator('tr[data-deploy]').evaluateAll((trs) => trs.map((tr) => tr.id));
    const want = d.projects.map((p) => `p-${p.repo}`);
    if (JSON.stringify(ids) !== JSON.stringify(want)) findings.push(`${where}: rows ${ids.join(',')} are not the projects of data/production.json in order (${want.join(',')})`);
    for (const p of d.projects) {
      const row = page.locator(`tr#p-${p.repo}`);
      if (!await row.count()) continue;
      rows += 1;
      const got = await row.evaluate((tr) => ({
        deploy: tr.dataset.deploy,
        verify: tr.dataset.verify,
        badges: [...tr.querySelectorAll('td')].slice(0, 2).map((td) => td.querySelector('span, a')?.innerText.trim()),
        served: tr.querySelector('td a[href*="/commit/"]')?.getAttribute('href') ?? null,
      }));
      const labels = [t(`prod_deploy_${p.deploy.state}`, lang), t(`prod_verify_${p.verify.state}`, lang)];
      if (got.deploy !== p.deploy.state || got.verify !== p.verify.state) findings.push(`${where} ${p.repo}: the row says ${got.deploy}/${got.verify}, the data ${p.deploy.state}/${p.verify.state}`);
      if (JSON.stringify(got.badges) !== JSON.stringify(labels)) findings.push(`${where} ${p.repo}: badges ${JSON.stringify(got.badges)}, expected ${JSON.stringify(labels)}`);
      const commit = p.served ? `${p.source}/commit/${p.served}` : null;
      if (got.served !== commit) findings.push(`${where} ${p.repo}: the served commit links ${got.served}, not ${commit}`);
    }
    const kpi = `${d.totals.verify.verified} / ${d.totals.live}`;
    if (!(await page.locator('main').innerText()).includes(kpi)) findings.push(`${where}: no KPI reads ${kpi} verified`);
  }
  const ran = d.projects.find((p) => p.verify.run);
  if (ran) {
    await page.goto(`${BASE}production/`, { waitUntil: 'load' });
    await Promise.all([page.waitForURL(ran.verify.run, { timeout: 5000 }).catch(() => {}), page.locator(`tr#p-${ran.repo} td`).nth(1).getByRole('link', { name: ran.verify.job }).click()]);
    if (page.url() !== ran.verify.run) findings.push(`/production/: a click on ${ran.repo}'s ${ran.verify.job} opened ${page.url()}, not its run ${ran.verify.run}`);
  }
  await context.close();
  return { findings, rows };
}

// The architecture of a work page (static/js/viz/flow.js, rule project.dossiers-inferred), in every
// language, on the work page PAGES samples (or, when that one has no dossier, the first work page of
// the sitemap that has one, named in the result), with no part covering another, and once on a page
// whose flowchart has a decision and labelled edges, where no label may cover a part or a label: the flow mounts; its caption is the dossier's,
// labelled inferred; its list twin holds every part the island's flowchart has (parsed here with
// scripts/lib/flowchart.mjs, the module the browser bundles), each with the parts flowing in and out;
// and the model answers the visitor: hover shows a part and an edge, a click on a part traces
// downstream from it (the lit parts are exactly the module's trace), a drag is not a click, a click
// on the empty canvas lets the trace go, a click on an edge traces from its source, a second click
// on the traced part opens its page (the list twin's link), the direction turns the drawing, edge
// labels hide, Ctrl + wheel zooms (and stops at the limit), the theme event redraws, and the reset
// action clears the address.
async function checkFlow(browser) {
  const findings = [];
  const checked = [];
  const workPages = DERIVED.pages.filter(([, , template]) => template === 'work.html');
  const sitemap = [...readFileSync(join(SITE_DIR, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map(([, loc]) => decodeURIComponent(new URL(loc).pathname).replace(/^\//, ''));
  const html = (rel) => { try { return readFileSync(join(SITE_DIR, rel, 'index.html'), 'utf8'); } catch { return ''; } };
  const hasFlow = (rel) => html(rel).includes('data-viz="flow"');
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  page.on('pageerror', (e) => findings.push(`page error: ${e.message}`));
  for (const [, sampled, , lang] of workPages) {
    const prefix = lang === DEFAULT_LANG ? 'work/' : `${lang}/work/`;
    const rel = hasFlow(sampled) ? sampled : sitemap.find((r) => r.startsWith(prefix) && r !== prefix && hasFlow(r));
    if (!rel) { findings.push(`no ${lang} work page has an architecture: no dossier is drawn`); continue; }
    if (rel !== sampled) findings.push(`/${sampled}: the sampled work page has no architecture; checked /${rel} instead`);
    checked.push(`/${rel}`);
    const where = `/${rel}`;
    const island = JSON.parse(html(rel).match(/<script type="application\/json" id="architecture-data">([\s\S]*?)<\/script>/)[1]);
    const graph = parseFlowchart(island.mermaid);
    const near = neighbours(graph);
    const dossier = JSON.parse(readFileSync(join(ROOT, 'data/dossiers', `${island.repo}.json`), 'utf8'));
    const open = async (query = '') => {
      await page.goto(`${BASE}${rel}${query}`, { waitUntil: 'load' });
      const box = page.locator('[data-viz="flow"]');
      await graphReady(page, box);
      return box;
    };
    // The address follows a gesture on the layer's own schedule.
    const says = (key, value) => page.waitForFunction(([k, v]) => new URL(location.href).searchParams.get(k) === v, [`architecture.${key}`, value], { timeout: 3000 }).catch(() => {});
    const model = () => graphModel(page.locator('[data-viz="flow"]'));
    const param = (key) => new URL(page.url()).searchParams.get(`architecture.${key}`);

    let box = await open();
    if ((await box.getAttribute('data-viz-state')) !== 'ready') { findings.push(`${where}: the architecture is ${await box.getAttribute('data-viz-state')}, not ready`); continue; }
    // The caption: the dossier's own, in this language, labelled inferred.
    const caption = (await page.locator('[data-flow-caption]').innerText()).replace(/\s+/g, ' ');
    const want = dossier.architecture.caption[lang === DEFAULT_LANG ? DEFAULT_LANG : lang].replace(/\s+/g, ' ');
    if (!caption.includes(want)) findings.push(`${where}: the caption "${caption}" is not the dossier's "${want}"`);
    // The list twin: every part, with what flows in and out of it.
    const details = page.locator('[data-viz-frame="architecture"] + details[data-viz-list]');
    await details.locator('summary').click();
    await details.locator('ul a[href]').first().waitFor({ timeout: 3000 }).catch(() => {});
    const listed = await details.locator('li').evaluateAll((lis) => lis.map((li) => ({ label: li.querySelector('a').textContent, href: li.querySelector('a').href, note: li.querySelector('span')?.textContent ?? '' })));
    const labels = graph.nodes.map((n) => n.label).sort();
    if (JSON.stringify(listed.map((x) => x.label).sort()) !== JSON.stringify(labels)) findings.push(`${where}: the list twin holds ${JSON.stringify(listed.map((x) => x.label))}, the flowchart ${JSON.stringify(labels)}`);
    for (const n of graph.nodes) {
      const item = listed.find((x) => x.label === n.label);
      const ends = [...near.get(n.id).in.map((e) => e.from), ...near.get(n.id).out.map((e) => e.to)];
      const missing = item ? ends.filter((id) => !item.note.includes(graph.nodes.find((x) => x.id === id).label)) : [];
      if (missing.length) findings.push(`${where}: the list twin's ${n.label} does not name ${missing.join(', ')}`);
    }
    // Hover: a part and an edge each show their tooltip.
    let m = await model();
    const first = graph.nodes.find((n) => near.get(n.id).out.length) ?? graph.nodes[0];
    const at = (id) => m.nodes.find((n) => n.id === id).at;
    for (const [i, a] of m.nodes.entries()) for (const b of m.nodes.slice(i + 1)) if (covering(a.rect, b.rect)) findings.push(`${where}: ${a.name} covers ${b.name}`);
    await page.mouse.move(...at(first.id));
    const tip = await graphTip(box);
    if (!tip.includes(first.label)) findings.push(`${where}: hovering ${first.label} shows no tooltip naming it (${JSON.stringify(tip)})`);
    const label = (id) => graph.nodes.find((n) => n.id === id).label;
    const clear = [...m.links].sort((a, b) => b.free - a.free)[0];
    await page.mouse.move(0, 0);
    await page.mouse.move(...clear.at);
    const said = await graphTip(box);
    if (!said.includes(label(clear.from)) || !said.includes(label(clear.to))) findings.push(`${where}: hovering the edge ${clear.from} → ${clear.to} does not name both its ends (${JSON.stringify(said)})`);
    // A drag is not a click: the view pans, nothing is traced.
    await page.mouse.move(...at(first.id));
    await page.mouse.down();
    await page.mouse.move(at(first.id)[0] + 40, at(first.id)[1] + 20, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    if (param('from')) findings.push(`${where}: a drag from ${first.label} traced from it`);
    // A click traces downstream: the lit parts are the module's trace.
    box = await open();
    m = await model();
    await page.mouse.click(...at(first.id));
    await says('from', first.id);
    if (param('from') !== first.id) findings.push(`${where}: a click on ${first.label} did not trace from it (from=${param('from')})`);
    m = await model();
    const lit = m.nodes.filter((n) => !n.off).map((n) => n.id).sort();
    const expect = [...trace(graph, first.id, 'down').nodes].sort();
    if (JSON.stringify(lit) !== JSON.stringify(expect)) findings.push(`${where}: traced from ${first.label}, lit ${lit.join(', ')}, the module traces ${expect.join(', ')}`);
    // The empty canvas lets it go.
    const [bx, by, bw, bh] = m.box;
    await page.mouse.click(bx + bw - 30, by + bh - 10);
    await says('from', null);
    if (param('from')) findings.push(`${where}: a click on the empty canvas kept the trace from ${param('from')}`);
    // An edge traces from its source.
    await page.mouse.click(...clear.at);
    await says('from', clear.from);
    if (param('from') !== clear.from) findings.push(`${where}: a click on the edge ${clear.from} → ${clear.to} did not trace from its source (from=${param('from')})`);
    // A second click on the traced part opens its page, the list twin's link.
    box = await open(`?architecture.from=${encodeURIComponent(first.id)}`);
    m = await model();
    // The address without its query: a fragment link keeps the page's own query.
    const bare = (href) => { const u = new URL(href); return `${u.origin}${u.pathname}${u.hash}`; };
    const target = bare(listed.find((x) => x.label === first.label).href);
    await Promise.all([page.waitForURL((u) => bare(u.href) === target, { timeout: 5000 }).catch(() => {}), page.mouse.click(...at(first.id))]);
    if (bare(page.url()) !== target) findings.push(`${where}: the second click on ${first.label} opened ${page.url()}, not ${target}`);
    // The direction turns the drawing: an edge down the first layer runs along x (LR), y (TD), against x (RL).
    const e0 = graph.edges.find((e) => e.from === first.id);
    for (const [dir, axis, sign] of [['LR', 0, 1], ['TD', 1, 1], ['RL', 0, -1], ['BT', 1, -1]]) {
      box = await open(`?architecture.dir=${dir}`);
      m = await model();
      const d = (at(e0.to)[axis] - at(e0.from)[axis]) * sign;
      if (!(d > 0)) findings.push(`${where}: with dir=${dir}, ${e0.from} → ${e0.to} does not run along the flow`);
    }
    // Ctrl + wheel zooms and writes the address; a plain wheel scrolls the page; at the limit it stops.
    box = await open();
    m = await model();
    const centre = [m.box[0] + m.box[2] / 2, m.box[1] + m.box[3] / 2];
    await page.mouse.move(...centre);
    await page.mouse.wheel(0, 120);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
    await page.waitForTimeout(400);
    if (!param('zoom')) findings.push(`${where}: Ctrl + wheel did not zoom (no architecture.zoom in the address)`);
    box = await open('?architecture.zoom=3');
    m = await model();
    await page.mouse.move(m.box[0] + m.box[2] / 2, m.box[1] + m.box[3] / 2);
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, -200);
    await page.keyboard.up('Control');
    await page.waitForTimeout(400);
    if (param('zoom') !== '3') findings.push(`${where}: zoom went past its limit of 3 (${param('zoom')})`);
    // The theme event redraws; the reset action clears every parameter.
    await page.evaluate(() => document.dispatchEvent(new Event('dark-mode')));
    await page.locator('[data-viz-frame="architecture"] [data-viz-tool="sliders"]').click();
    await page.locator('[data-viz-frame="architecture"] [data-viz-control="reset"]').click();
    await page.waitForTimeout(400);
    if ([...new URL(page.url()).searchParams.keys()].some((k) => k.startsWith('architecture.'))) findings.push(`${where}: reset left ${new URL(page.url()).search} in the address`);
    if ((await box.getAttribute('data-viz-state')) !== 'ready') findings.push(`${where}: not ready after the theme event and reset`);
  }
  // A decision and labelled edges: the first work page whose flowchart has both.
  const flowchart = (rel) => parseFlowchart(JSON.parse(html(rel).match(/<script type="application\/json" id="architecture-data">([\s\S]*?)<\/script>/)[1]).mermaid);
  const rich = sitemap.find((r) => r.startsWith('work/') && hasFlow(r) && flowchart(r).nodes.some((n) => n.shape === 'diamond') && flowchart(r).edges.some((e) => e.label));
  if (!rich) findings.push('no work page has a flowchart with a decision and labelled edges: their drawing is unchecked');
  else {
    checked.push(`/${rich}`);
    const box = page.locator('[data-viz="flow"]');
    const want = flowchart(rich).edges.filter((e) => e.label).map((e) => e.label).sort();
    // A drawing that failed is a finding; asking it for its model would throw and lose the others.
    const drawn = async (query) => {
      await page.goto(`${BASE}${rich}${query}`, { waitUntil: 'load' });
      await graphReady(page, box);
      const state = await box.getAttribute('data-viz-state');
      if (state !== 'ready') findings.push(`/${rich}${query}: the architecture is ${state}, not ready`);
      return state === 'ready';
    };
    for (const [labels, expect] of [['1', want], ['0', []]]) {
      if (!(await drawn(`?architecture.labels=${labels}`))) continue;
      const m = await graphModel(box);
      const texts = m.texts.map((x) => x.text).sort();
      if (JSON.stringify(texts) !== JSON.stringify(expect)) findings.push(`/${rich}: labels=${labels} draws the edge labels ${JSON.stringify(texts)}, not ${JSON.stringify(expect)}`);
      const boxes = [...m.nodes.map((n) => [n.name, n.rect]), ...m.texts.map((x) => [x.text, x.rect])];
      for (const [i, [a, ra]] of boxes.entries()) for (const [b, rb] of boxes.slice(i + 1)) if (covering(ra, rb)) findings.push(`/${rich}: ${a} covers ${b}`);
    }
    // A kind the legend takes out takes the labels of its edges with it; a trace dims the rest.
    if (await drawn('')) {
      await legendOf(box).locator('button[data-kind="decision"]').click();
      const gone = (await graphModel(box)).nodes.filter((n) => n.gone !== (n.kind === 'decision'));
      if (gone.length) findings.push(`/${rich}: with decisions switched off, ${gone[0].name} is ${gone[0].gone ? 'hidden' : 'shown'}`);
    }
  }
  await context.close();
  return { findings, checked };
}

// The home's first viewport, as a hiring manager sees it in ten seconds (rule project.hire-surfaces,
// under project.ui-quality-gate): while data/cv.toml [hire] available is true, at 375x667 and
// 1440x900 in both themes and in every language, the h1 and a link to the language's /hire/ are
// inside the first viewport, the topbar's Hire me button meets the 24x24 px target size (WCAG 2.2
// 2.5.8), and the proof band comes first: #majordomus-title precedes the first visual after the hero.
// Rule project.landing-contract adds: a mailto: link and the rate ([data-rate], the cv.toml rate)
// are in the first viewport too, and a probe of /?role=<slug> (the first role, and the last, which
// must move) finds the badge visible, #role-<slug> the first role card on screen, the canonical
// unchanged and the text of <main>, minus the badge, the default text (no cloaking).
const FIRST_VIEWPORTS = [[375, 667], [1440, 900]];
const slugify = (s) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
async function checkRoleProbe(browser, lang, rel, cv) {
  const findings = [];
  const slugs = (cv.hire?.roles ?? []).map((r) => slugify(r.split(':')[0]));
  if (!slugs.length) return findings;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const snapshot = () => page.evaluate(() => {
    const badge = document.querySelector('[data-role-badge]');
    // The text of <main> without the badge and without what a live component writes (x-text: the
    // live release, its date), which may differ between two loads whatever the address says.
    const copy = document.querySelector('main')?.cloneNode(true);
    copy?.querySelectorAll('[data-role-badge], template, script').forEach((el) => el.remove());
    copy?.querySelectorAll('[x-text]').forEach((el) => { el.textContent = ''; });
    const b = badge?.getBoundingClientRect();
    const cards = [...document.querySelectorAll('#roles [id^="role-"]')].map((el) => [el.id, el.getBoundingClientRect()])
      .sort((x, y) => x[1].top - y[1].top || x[1].left - y[1].left);
    return {
      badge: Boolean(b && b.width > 0 && b.height > 0 && b.top >= 0 && b.bottom <= window.innerHeight),
      first: cards[0]?.[0] ?? null,
      canonical: document.querySelector('link[rel="canonical"]')?.href ?? null,
      text: (copy?.textContent ?? '').replace(/\s+/g, ' ').trim(),
    };
  });
  await page.goto(BASE + rel, { waitUntil: 'networkidle', timeout: 90000 });
  await page.waitForTimeout(300);
  const plain = await snapshot();
  for (const slug of [...new Set([slugs[0], slugs[slugs.length - 1]])]) {
    await page.goto(`${BASE}${rel}?role=${slug}`, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(300);
    const r = await snapshot();
    const where = `/${rel}?role=${slug}`;
    if (!r.badge) findings.push(`${where}: the role badge is not visible`);
    if (r.first !== `role-${slug}`) findings.push(`${where}: the first role card is #${r.first}, not #role-${slug}`);
    if (r.canonical !== plain.canonical) findings.push(`${where}: the canonical is ${r.canonical}, not ${plain.canonical}`);
    if (r.text !== plain.text) findings.push(`${where}: <main> says something the default page does not (cloaking)`);
  }
  await context.close();
  return findings;
}
// WCAG 2.2 SC 2.4.11 (focus not obscured) for hash navigation: a deep link to a #terms-* row, a
// #faq-* question or a chapter lands with its target below the fixed #topbar and inside the
// viewport, at both first viewports. And the #faq contract (templates/partials/hire-faq.html):
// under md an accordion whose first answer is open and the others closed, a click opens one and
// sets aria-expanded; from md up every answer is shown and every trigger says aria-expanded true.
const HASH_TARGETS = ['terms-start', 'terms-rate', 'faq-available', 'track', 'skills', 'contact'];
async function checkHashAndFaq(browser, lang, rel) {
  const findings = [];
  for (const [width, height] of FIRST_VIEWPORTS) {
    const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce' });
    const page = await context.newPage();
    for (const id of HASH_TARGETS) {
      await page.goto(`${BASE}${rel}#${id}`, { waitUntil: 'networkidle', timeout: 90000 });
      await page.waitForTimeout(300);
      const r = await page.evaluate((target) => {
        const el = document.getElementById(target);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        const bar = document.getElementById('topbar')?.getBoundingClientRect();
        return { top: Math.round(b.top), bar: Math.round(bar ? bar.bottom : 0), inView: b.top < window.innerHeight && b.bottom > 0 };
      }, id);
      const where = `/${rel}#${id} ${width}x${height}`;
      if (r === null) continue; // a row cv.toml does not state is not rendered; check-landing owns presence
      if (r.top < r.bar) findings.push(`${where}: the target's top (${r.top} px) is under the fixed topbar (${r.bar} px), WCAG 2.4.11`);
      if (!r.inView) findings.push(`${where}: the target is outside the viewport after the hash navigation`);
    }
    await page.goto(BASE + rel, { waitUntil: 'networkidle', timeout: 90000 });
    await page.waitForTimeout(300);
    const state = () => page.evaluate(() => [...document.querySelectorAll('#faq [data-accordion-target]')].map((btn) => {
      const body = document.querySelector(btn.getAttribute('data-accordion-target'));
      return { expanded: btn.getAttribute('aria-expanded'), shown: Boolean(body && body.getBoundingClientRect().height > 0) };
    }));
    const where = `/${rel}#faq ${width}x${height}`;
    const before = await state();
    if (!before.length) { await context.close(); continue; }
    if (width < 768) {
      if (!before[0].shown || before[0].expanded !== 'true') findings.push(`${where}: the first question is not open`);
      if (before.slice(1).some((x) => x.shown || x.expanded !== 'false')) findings.push(`${where}: a question other than the first is open on load`);
      if (before.length > 1) {
        await page.locator('#faq [data-accordion-target]').nth(1).click();
        const after = await state();
        if (!after[1].shown || after[1].expanded !== 'true') findings.push(`${where}: a click does not open the second question (aria-expanded ${after[1].expanded})`);
        if (after[0].shown || after[0].expanded !== 'false') findings.push(`${where}: opening the second question leaves the first open (collapse)`);
      }
    } else if (before.some((x) => !x.shown || x.expanded !== 'true')) {
      findings.push(`${where}: from md up every answer is shown with aria-expanded true`);
    }
    await context.close();
  }
  return findings;
}
async function checkFirstViewport(browser) {
  const findings = [];
  const cv = parse(readFileSync(join(ROOT, 'data/cv.toml'), 'utf8'));
  if (cv.hire?.available !== true) return { findings, runs: 0 };
  let runs = 0;
  for (const lang of LANGS) {
    const rel = lang === DEFAULT_LANG ? '' : `${lang}/`;
    for (const [width, height] of FIRST_VIEWPORTS) {
      for (const scheme of ['light', 'dark']) {
        const context = await browser.newContext({ viewport: { width, height }, colorScheme: scheme, reducedMotion: 'reduce' });
        const page = await context.newPage();
        await page.goto(BASE + rel, { waitUntil: 'networkidle', timeout: 90000 });
        await page.waitForTimeout(300);
        const where = `/${rel} ${width}x${height} ${scheme}`;
        const r = await page.evaluate(([prefix, basePath, rateText]) => {
          const inside = (el) => {
            if (!el) return false;
            const b = el.getBoundingClientRect();
            const st = getComputedStyle(el);
            return b.width > 0 && b.height > 0 && st.visibility !== 'hidden' && b.top >= 0 && b.left >= 0
              && b.bottom <= window.innerHeight && b.right <= window.innerWidth;
          };
          // The language switch (hreflang) leads to the other language's twin, never to hiring.
          const links = [...document.querySelectorAll('a[href]')].filter((a) => {
            const url = new URL(a.href);
            return !a.hasAttribute('hreflang') && url.origin === window.location.origin && url.pathname === `${basePath}${prefix}hire/`;
          });
          const button = document.querySelector('#topbar [data-hire-topbar] a');
          const box = button?.getBoundingClientRect();
          const hero = document.querySelector('section[aria-labelledby="hero-title"]');
          const firstViz = [...document.querySelectorAll('[data-viz]')].find((v) => !hero?.contains(v));
          const title = document.getElementById('majordomus-title');
          const rate = document.querySelector('[data-rate]');
          return {
            h1: inside(document.querySelector('h1')),
            hire: links.some(inside),
            mail: [...document.querySelectorAll('main a[href^="mailto:"]')].some(inside),
            // A non-breaking space (static/js/typography.js binds a currency to its amount) is a space.
            rate: !rateText || Boolean(rate && inside(rate) && rate.textContent.replace(/\s+/g, ' ').includes(rateText)),
            button: box ? [Math.round(box.width), Math.round(box.height), inside(button)] : null,
            order: Boolean(title && firstViz && (title.compareDocumentPosition(firstViz) & Node.DOCUMENT_POSITION_FOLLOWING)),
            noViz: !firstViz,
          };
        }, [rel, new URL(BASE).pathname, cv.hire.rate_from === undefined ? '' : `${cv.hire.rate_currency} ${cv.hire.rate_from}`]);
        if (!r.h1) findings.push(`${where}: the h1 is not inside the first viewport`);
        if (!r.mail) findings.push(`${where}: no mailto: link is inside the first viewport`);
        if (!r.rate) findings.push(`${where}: the rate ([data-rate]) is not inside the first viewport`);
        if (!r.hire) findings.push(`${where}: no link to /${rel}hire/ is inside the first viewport`);
        if (!r.button) findings.push(`${where}: the topbar has no Hire me button ([data-hire-topbar] a)`);
        else if (r.button[0] < 24 || r.button[1] < 24 || !r.button[2]) findings.push(`${where}: the topbar's Hire me is ${r.button[0]}x${r.button[1]} px${r.button[2] ? '' : ', outside the viewport'} (needs 24x24, WCAG 2.5.8)`);
        if (!r.order && !r.noViz) findings.push(`${where}: #majordomus-title does not precede the first visual after the hero (proof first)`);
        if (SHOTS) {
          mkdirSync(SHOTS, { recursive: true });
          await page.screenshot({ path: join(SHOTS, `home-first-viewport-${lang}-${width}x${height}-${scheme}.png`) });
        }
        runs += 1;
        await context.close();
      }
    }
    findings.push(...await checkRoleProbe(browser, lang, rel, cv));
    findings.push(...await checkHashAndFaq(browser, lang, rel));
  }
  return { findings, runs };
}

// --- coverage of the site's own scripts (rule project.new-code-tested) ---------------------------
// With --coverage every page any check opens records V8's precise block coverage over the Chrome
// DevTools Protocol from before it navigates. Chrome drops a document's script coverage when the
// page loads another one, so it is taken before every navigation the audit asks for and when the
// page or its context closes; each script's paintings merge (executed anywhere is executed). The source painted
// is the served file, and its hash goes with the reading so a stale reading is never judged.
// A function this file hands to the page (page.evaluate and the like) is compiled there from its own
// text, as a script with no URL: found once in this file (by the script's hash), its coverage paints
// this file's lines, written as this file's browser reading (scripts/coverage.mjs counts it with
// Node's, which never runs those functions).
const COVERAGE = opts.coverage;
const painted = new Map(); // static/js/<path> -> { source, state }
const sessions = new Map(); // page -> { cdp, parsed: scriptId -> Debugger.scriptParsed }
const OWN = { file: 'scripts/audit-ui.mjs', source: readFileSync(new URL(import.meta.url), 'utf8'), state: null, at: new Map() };
async function ownFunction(cdp, parsed, functions) {
  if (!parsed || parsed.length > OWN.source.length) return;
  if (!OWN.at.has(parsed.hash)) {
    const text = await cdp.send('Debugger.getScriptSource', { scriptId: parsed.scriptId }).then((r) => r.scriptSource, () => '');
    const at = text ? OWN.source.indexOf(text) : -1;
    OWN.at.set(parsed.hash, at >= 0 && OWN.source.lastIndexOf(text) === at ? at : -1);
  }
  const at = OWN.at.get(parsed.hash);
  if (at < 0) return;
  const moved = functions.map((f) => ({ ...f, ranges: f.ranges.map((r) => ({ ...r, startOffset: r.startOffset + at, endOffset: r.endOffset + at })) }));
  OWN.state = paint(OWN.source, moved, OWN.state);
}
async function takeCoverage(page, last = false) {
  const { cdp, parsed } = sessions.get(page) ?? {};
  if (!cdp) return;
  if (last) sessions.delete(page);
  let result = [];
  try { ({ result } = await cdp.send('Profiler.takePreciseCoverage')); } catch { return; } // a page already gone
  for (const script of result) {
    if (!script.url) await ownFunction(cdp, parsed.get(script.scriptId), script.functions);
    if (!script.url.startsWith(BASE)) continue;
    const rel = script.url.slice(BASE.length).split(/[?#]/)[0];
    if (!/^js\/(?!vendor\/).+\.js$/.test(rel) || !existsSync(join(SITE_DIR, rel))) continue;
    const file = `static/${rel}`;
    const was = painted.get(file);
    const source = was?.source ?? readFileSync(join(SITE_DIR, rel), 'utf8');
    painted.set(file, { source, state: paint(source, script.functions, was?.state) });
  }
}
function instrument(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const context = await newContext(...args);
    const newPage = context.newPage.bind(context);
    context.newPage = async () => {
      const page = await newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
      const parsed = new Map();
      cdp.on('Debugger.scriptParsed', (e) => { if (!e.url) parsed.set(e.scriptId, e); });
      await cdp.send('Debugger.enable');
      sessions.set(page, { cdp, parsed });
      for (const name of ['goto', 'reload', 'goBack', 'goForward']) {
        const go = page[name].bind(page);
        page[name] = async (...a) => { await takeCoverage(page); return go(...a); };
      }
      const shut = page.close.bind(page);
      page.close = async (...a) => { await takeCoverage(page, true); return shut(...a); };
      return page;
    };
    const close = context.close.bind(context);
    context.close = async (...a) => {
      for (const page of context.pages()) await takeCoverage(page, true);
      return close(...a);
    };
    return context;
  };
}
async function writeCoverage() {
  for (const page of [...sessions.keys()]) await takeCoverage(page, true);
  const files = {};
  for (const [file, { source, state }] of [...painted].sort(([a], [b]) => a.localeCompare(b))) {
    files[file] = { sha256: createHash('sha256').update(source).digest('hex'), ...lines(source, state) };
  }
  if (OWN.state) files[OWN.file] = { sha256: createHash('sha256').update(OWN.source).digest('hex'), ...lines(OWN.source, OWN.state) };
  writeFileSync(COVERAGE, `${JSON.stringify({ schema: 'korczis-hub-coverage-browser/v1', base: BASE, files })}\n`);
  const ran = Object.values(files).reduce((n, f) => n + f.covered.length, 0);
  const all = ran + Object.values(files).reduce((n, f) => n + f.uncovered.length, 0);
  console.log(`coverage: ${Object.keys(files).length} site scripts, ${ran} of ${all} executable lines ran -> ${COVERAGE}`);
}

// /hire/ as a reader reads it, in a real browser (rule project.bot-discoverability, check name
// hire-reader): at 375 and 1440 px, the main text is extracted the way a reader-mode extractor keeps
// it (text in document order, without nav, footer, aside, buttons, form controls and what the page
// does not render), and within the first data/discoverability.toml [extractor] budget characters come
// the h1, the lead sentence (scripts/lib/hire.mjs), the availability and the first [extractor] proof
// evidence links. And nothing is hidden: every text of <main> is rendered, except an answer inside
// a closed disclosure (<details>), a screen-reader label (.sr-only) of a visible control and the
// tooltip of a visible button, when it is as short as a label (40 characters).
async function checkHireReader(browser) {
  const findings = [];
  const cv = parse(readFileSync(join(ROOT, 'data/cv.toml'), 'utf8'));
  if (cv.hire?.available !== true) return { findings, runs: 0 };
  const conf = parse(readFileSync(join(ROOT, 'data/discoverability.toml'), 'utf8')).extractor;
  const squash = (x) => (x ?? '').replace(/[\s\u00a0\u202f]+/g, ' ').trim();
  let runs = 0;
  for (const lang of LANGS) {
    const rel = `${lang === DEFAULT_LANG ? '' : `${lang}/`}hire/`;
    for (const width of [375, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
      const page = await context.newPage();
      await page.goto(BASE + rel, { waitUntil: 'networkidle', timeout: 90000 });
      const r = await page.evaluate((proofN) => {
        const SKIP = 'nav, footer, aside, script, style, noscript, template, svg, button, input, select, textarea, [hidden], [aria-hidden="true"]';
        const BLOCK = /^(P|LI|DT|DD|H[1-6]|SUMMARY|TD|TH|BLOCKQUOTE|PRE|DIV|SECTION|ARTICLE|HEADER|UL|OL|DL|TABLE|TR|DETAILS|FIGCAPTION)$/;
        const main = document.querySelector('main');
        const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
        const parts = [];
        const hidden = [];
        const labelTip = (el) => {
          const tip = el.closest('[role="tooltip"][id]');
          if (!tip || tip.textContent.trim().length > 40) return false;
          const trigger = window.FlowbiteInstances?.getInstance('Tooltip', tip.id)?._triggerEl;
          return trigger?.tagName === 'BUTTON' && trigger.checkVisibility();
        };
        let lastBlock = null;
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
          const el = n.parentElement;
          if (!n.nodeValue.trim() || el.closest(SKIP)) continue;
          const rendered = el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
          if (!rendered) {
            // A responsive layout shows a text at another width (md:hidden, hidden md:table-cell):
            // the element that hides it carries a breakpoint display variant. Anything else is hidden.
            let hider = el;
            while (hider !== main && getComputedStyle(hider).display !== 'none') hider = hider.parentElement;
            const responsive = [...hider.classList].some((c) => /^(sm|md|lg|xl|2xl):(hidden|block|inline|inline-block|flex|inline-flex|grid|table|table-cell|table-row|table-header-group|contents)$/.test(c));
            if (!responsive && !el.closest('details:not([open])') && !el.closest('.sr-only') && !labelTip(el)) hidden.push(`${el.tagName.toLowerCase()} "${n.nodeValue.trim().slice(0, 40)}"`);
            continue;
          }
          let b = el;
          while (b !== main && !BLOCK.test(b.tagName)) b = b.parentElement;
          parts.push(b !== lastBlock && parts.length ? `\n${n.nodeValue}` : n.nodeValue);
          lastBlock = b;
        }
        const proof = [...document.querySelectorAll('[data-proof-list] > [data-proof] > p:first-child a')].slice(0, proofN).map((a) => a.textContent);
        return { text: parts.join(''), h1: document.querySelector('h1')?.textContent ?? '', proof, hidden };
      }, conf.proof);
      const where = `/${rel} ${width}px`;
      const first = squash(r.text).slice(0, conf.budget);
      const wants = [['the h1', squash(r.h1)], ['the lead sentence', squash(hireLead(lang, cv))], ['the availability', squash(t('hire_status', lang))],
        ...r.proof.map((p) => [`the proof link "${squash(p)}"`, squash(p)])];
      for (const [what, want] of wants) if (!want || !first.includes(want)) findings.push(`${where}: ${what} is not within the first ${conf.budget} characters a reader extracts`);
      if (r.proof.length !== conf.proof) findings.push(`${where}: ${r.proof.length} proof links, [extractor] proof asks for ${conf.proof}`);
      for (const h of r.hidden) findings.push(`${where}: text in <main> is not rendered: ${h}`);
      runs += 1;
      await context.close();
    }
  }
  return { findings, runs };
}

const results = [];
let failed = 0;
let pageFailures = 0;
if (DERIVED.findings.length) {
  failed += 1;
  console.log('FAIL pages: the derived pages do not cover every template and language');
  for (const f of DERIVED.findings) console.log(`     ${f}`);
} else {
  console.log(`ok   pages: ${PAGES.length} pages, one per template and language (${LANGS.join(', ')}), derived from ${SITE_DIR}/sitemap.xml`);
}
const browser = await chromium.launch();
if (COVERAGE) instrument(browser);
try {
  if (!ONLY || ONLY.test('home-first-viewport')) {
    const { findings: first, runs } = await checkFirstViewport(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], runs: 0 }));
    if (first.length) {
      failed += 1;
      console.log('FAIL home first viewport (hiring first)');
      for (const f of first) console.log(`     ${f}`);
    } else {
      console.log(runs ? `ok   home first viewport: h1, a /hire/ link, a mailto:, the rate and a 24x24 Hire me in view in ${runs} runs; proof precedes the visuals; ?role= reorders and labels, never cloaks; hash targets clear the topbar (2.4.11); #faq is an accordion under md`
        : 'ok   home first viewport: not available for hire (data/cv.toml), nothing to show');
    }
  }
  if (!ONLY || ONLY.test('hire-reader')) {
    const { findings: reader, runs } = await checkHireReader(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], runs: 0 }));
    if (reader.length) {
      failed += 1;
      console.log('FAIL /hire/ as a reader extracts it');
      for (const f of reader) console.log(`     ${f}`);
    } else {
      console.log(runs ? `ok   hire-reader: h1, lead, availability and the first proof links lead the extracted text of /hire/, nothing in <main> unrendered, in ${runs} runs`
        : 'ok   hire-reader: not available for hire (data/cv.toml), nothing to read');
    }
  }
  if (!ONLY || ONLY.test('production')) {
    const { findings: prod, rows } = await checkProduction(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], rows: 0 }));
    // One path for both verdicts, so every line runs on a pass too; the findings decide the words.
    const bad = rows ? prod : [...prod, 'no row checked: the gate would pass vacuously'];
    failed += bad.length ? 1 : 0;
    console.log(bad.length ? 'FAIL /production/ shows what data/production.json measured'
      : `ok   production: ${rows} rows in ${LANGS.length} languages carry both verdicts under their labels, link the served commit, and a check's run opens on a click`);
    for (const f of bad) console.log(`     ${f}`);
  }
  if (!ONLY || ONLY.test('palette')) {
    const palette = await checkPalette(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (palette.length) {
      failed += 1;
      console.log('FAIL command palette');
      for (const f of palette) console.log(`     ${f}`);
    } else {
      console.log('ok   palette: Ctrl+K opens with focus, Escape closes, search ranks, Enter opens the project, a dossier term finds its work page');
    }
  }
  if (!ONLY || ONLY.test('lists')) {
    const { findings: lists, pages, links } = await checkLists(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], pages: 0, links: 0 }));
    if (lists.length) {
      failed += 1;
      console.log('FAIL visual list twins');
      for (const f of lists) console.log(`     ${f}`);
    } else {
      console.log(`ok   lists: every visual on ${pages} pages opens as a list from the keyboard; ${links} links resolve in the page's language`);
    }
  }
  if (!ONLY || ONLY.test('frames')) {
    const { findings: frames, visuals } = await checkFrames(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], visuals: 0 }));
    if (frames.length) {
      failed += 1;
      console.log('FAIL maximizable simulators');
      for (const f of frames) console.log(`     ${f}`);
    } else {
      console.log(`ok   frames: ${visuals} visuals maximize to the viewport, redraw, restore with Escape, deep-link, and round-trip every parameter; tooltips and clicks answer the pointer`);
    }
  }
  if (!ONLY || ONLY.test('greeting')) {
    const greeting = await checkGreeting(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    failed += greeting.length ? 1 : 0;
    console.log(greeting.length ? 'FAIL New Year card (/pf/)' : 'ok   greeting: the sky plays, names and opens its projects, empties an hour late; the link copies; the landing shows the card in season');
    for (const f of greeting) console.log(`     ${f}`);
  }
  if (!ONLY || ONLY.test('academy')) {
    const academy = await checkAcademy(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    failed += academy.length ? 1 : 0;
    console.log(academy.length ? 'FAIL academy' : 'ok   academy: every lesson in order in every language; the picture follows the text, the property check answers both ways, the depth laboratory measures, takes a changed floor and refuses what it cannot judge');
    for (const f of academy) console.log(`     ${f}`);
  }
  if (!ONLY || ONLY.test('flow')) {
    const { findings: flow, checked } = await checkFlow(browser).catch((error) => ({ findings: [`threw: ${error.message.split('\n')[0]}`], checked: [] }));
    if (flow.length) {
      failed += 1;
      console.log('FAIL work page architecture (flow)');
      for (const f of flow) console.log(`     ${f}`);
    } else {
      console.log(`ok   flow: the architecture on ${checked.join(', ')} mounts, lists every part with its edges, traces, opens, turns, zooms and resets`);
    }
  }
  if (!ONLY || ONLY.test('detail')) {
    const detail = await checkDetail(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (detail.length) {
      failed += 1;
      console.log('FAIL detail drawer and table view (/projects/)');
      for (const f of detail) console.log(`     ${f}`);
    } else {
      console.log('ok   detail: Details opens with focus and address, Escape closes and returns focus, table follows filter');
    }
  }
  if (!ONLY || ONLY.test('footer')) {
    const footer = await checkFooter(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (footer.length) {
      failed += 1;
      console.log('FAIL footer link columns (1280 px, then 390 px)');
      for (const f of footer) console.log(`     ${f}`);
    } else {
      console.log('ok   footer: one headed column per footer_group of data/nav.toml in / and /cs/, side by side, 44 px links');
    }
  }
  if (!ONLY || ONLY.test('drawer')) {
    const drawer = await checkDrawer(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (drawer.length) {
      failed += 1;
      console.log('FAIL drawer (375 px, then 1280 px)');
      for (const f of drawer) console.log(`     ${f}`);
    } else {
      console.log('ok   drawer: topbar controls 44 px, opens, focus inside, links on top, Escape closes, desktop exposed');
    }
  }
  if (!ONLY || ONLY.test('readme')) {
    const readme = await checkReadme(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (readme.length) {
      failed += 1;
      console.log('FAIL README of a work page (390 px, then 1440 px)');
      for (const f of readme) console.log(`     ${f}`);
    } else {
      console.log('ok   readme: a long one is folded, the button, a link and the Tab key open it, a short one is whole');
    }
  }
  if (!ONLY || ONLY.test('collapse')) {
    const collapse = await checkCollapse(browser).catch((error) => [`threw: ${error.message.split('\n')[0]}`]);
    if (collapse.length) {
      failed += 1;
      console.log('FAIL sidebar collapse (1440 px)');
      for (const f of collapse) console.log(`     ${f}`);
    } else {
      console.log('ok   collapse: icons only, labels named, hover and focus widen, held across reloads, toggle state follows');
    }
  }
  const runs = FULL_RUNS.map(([w, s]) => [w, s, true]).concat(LAYOUT_WIDTHS.map((w) => [w, 'light', false]));
  const jobs = PAGES.filter(([n]) => !ONLY || ONLY.test(n)).flatMap(([name, rel]) => runs.map((run) => [name, rel, ...run]));
  const measured = await pooled(jobs, ([name, rel, width, scheme, full]) => measure(browser, name, rel, width, scheme, full));
  for (const [i, [name, rel, width, scheme, full]] of jobs.entries()) {
    {
      const r = measured[i];
      collect(r);
      delete r.hrefs;
      results.push(r);
      const findings = r.axe
        .map((v) => `axe ${v.id} (${v.impact}) x${v.nodes}: ${v.targets.join(' | ')}`)
        .concat(r.errors)
        .concat(r.overflow > 0 ? [`horizontal overflow ${r.overflow} px`] : [])
        .concat(r.text !== null && r.text < PHONE_TEXT ? [`half the text is ${r.text} px or smaller, a phone reads at ${PHONE_TEXT} px`] : [])
        .concat(r.small.length ? [`tap targets under ${TAP}x${TAP} px: ${r.small.join(' | ')}`] : [])
        .concat(r.cls > CLS_LIMIT ? [`CLS ${r.cls} > ${CLS_LIMIT}: ${r.shifts.join(' | ')}`] : []);
      const label = `/${rel} (${name}, ${width}/${scheme}${full ? '' : ', layout only'}) cls=${r.cls} ${r.kb} kB`;
      if (findings.length) {
        failed += 1;
        pageFailures += 1;
        console.log(`FAIL ${label}`);
        for (const f of findings) console.log(`     ${f}`);
      } else {
        console.log(`ok   ${label}`);
      }
    }
  }
} finally {
  if (COVERAGE) await writeCoverage();
  await browser.close();
}

const checked = checkLinks();
for (const f of LINK_FAILURES) console.log(`FAIL link ${f}`);
console.log(`links: ${checked} internal addresses and ${FRAGMENTS.size} in-page anchors checked, ${LINK_FAILURES.length} findings`);
if (LINK_FAILURES.length) failed += 1;
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
console.log(`audit: ${results.length - pageFailures}/${results.length} page runs without a finding, `
  + `${failed - pageFailures ? `${failed - pageFailures} other check(s) failed` : 'every other check passed'}`);
process.exit(failed ? 1 : 0);
