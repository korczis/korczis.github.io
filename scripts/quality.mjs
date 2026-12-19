#!/usr/bin/env node
// The quality ratchet (rule project.quality-ratchet): the site may only get better. It measures a
// set of metrics from the repository's own data (data/) and from the built site (public/, so run
// `npm run build` first), each with the direction that is better, and keeps in data/quality.json
// the bar of every metric (the best value ever written), the metrics' definitions, and a short
// history of what was measured (appended when a value changes, capped at HISTORY_MAX entries).
//
// usage: node scripts/quality.mjs                print every metric against its bar (exit 0)
//        node scripts/quality.mjs --check        the gate: exit 1 when a hard metric fell below its
//          bar by more than its tolerance, when one rose above it by more than its margin (the bar
//          must be raised in the same change: --write), when a metric is new or gone, or when the
//          definitions in the ledger differ from METRICS below; a warn-only metric that fell prints
//          a warning and never fails
//        node scripts/quality.mjs --write [--accept <id,...>]
//          raise every bar to the measured value where that is better and append the measurement
//          to the history; refuses (exit 1, nothing written) while a hard metric is below its
//          tolerance, unless --accept names it: an accepted metric's bar is set to the measured
//          value, and the history entry records the acceptance. --accept also retires a metric
//          that is no longer measured. A warn-only metric's bar never falls without --accept.
//        --root <dir>   read data/ from another tree (fixtures)    --site <dir>   the built site
//        --file <path>  the ledger (default <root>/data/quality.json)
//
// npm run derive does not write the ledger: derive runs before the build, so it cannot measure
// the built site, and a bar must never be rewritten by a generator, only raised on purpose. The
// refresh (.github/workflows/refresh.yml) builds and runs --write before its gates, so every
// scheduled run keeps or raises the bar, and a hard regression stops the refresh like any gate.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';

const SELF = fileURLToPath(import.meta.url);
export const ROOT = join(dirname(SELF), '..');
export const SCHEMA = 'korczis-hub-quality/v1';
export const HISTORY_MAX = 120;
const EPS = 1e-9;

// Every metric, why it is hard (fails the gate) or warn-only (prints a warning), its tolerance
// (how far below the bar it may fall before that) and its margin (how far above the bar it may
// rise before the gate asks for --write). A metric is warn-only when something outside this
// repository moves it: a repository committing, a site going down, a new public repository.
//
// | id                 | better | gate | tolerance | why                                          |
// | dossiers.count     | up     | hard | 0         | dossiers are files of this repository        |
// | dossiers.coverage  | up     | warn | 0         | a new public repository arrives unread       |
// | dossiers.fresh     | up     | warn | 0         | the repositories keep committing elsewhere   |
// | dossiers.high      | up     | hard | 0.02      | confidence is written here; a new dossier    |
// |                    |        |      |           | may honestly start lower (the tolerance)     |
// | links.mean         | up     | hard | 0.5       | work pages and their links are generated here|
// | links.min          | up     | warn | 0         | one new repository without a dossier sets it |
// | links.orphans      | down   | hard | 0         | every page is reached from a generated list  |
// | glossary.evidenced | up     | warn | 0         | evidence is measured in outside repositories |
// | live.answering     | up     | warn | 0         | the project sites are served elsewhere       |
// | seo.jsonld         | up     | hard | 0         | JSON-LD comes from front matter and templates|
// | og.present         | up     | hard | 0         | every card is rendered here (npm run og)     |
// | og.own             | up     | warn | 0         | 404 shares the home card, every page else has|
// |                    |        |      |           | its own (gate og-site refuses a shared one)  |
// | i18n.parity        | up     | hard | 0         | every page is written here in every language |
// | pages.total        | up     | warn | 0         | the index decides how many pages exist       |
export const METRICS = [
  { id: 'dossiers.count', better: 'up', gate: 'hard', unit: 'count', tolerance: 0, margin: 0,
    why: 'Dossiers are files of this repository: only a commit here adds or removes one.' },
  { id: 'dossiers.coverage', better: 'up', gate: 'warn', unit: 'share', tolerance: 0, margin: 0,
    why: 'A new public repository joins the index at the next refresh, before anyone has read it.' },
  { id: 'dossiers.fresh', better: 'up', gate: 'warn', unit: 'share', tolerance: 0, margin: 0,
    why: 'The repositories keep committing elsewhere: a dossier ages without any change here.' },
  { id: 'dossiers.high', better: 'up', gate: 'hard', unit: 'share', tolerance: 0.02, margin: 0,
    why: 'Confidence is written here when a repository is read; a new dossier may start lower.' },
  { id: 'links.mean', better: 'up', gate: 'hard', unit: 'links', tolerance: 0.5, margin: 0.5,
    why: 'Work pages and the links on them are generated here from the data and the dossiers.' },
  { id: 'links.min', better: 'up', gate: 'warn', unit: 'links', tolerance: 0, margin: 0,
    why: 'One new repository without a dossier sets it until its dossier is written.' },
  { id: 'links.orphans', better: 'down', gate: 'hard', unit: 'count', tolerance: 0, margin: 0,
    why: 'Every page is reached from a listing the generators write: an orphan is a defect here.' },
  { id: 'glossary.evidenced', better: 'up', gate: 'warn', unit: 'share', tolerance: 0, margin: 0,
    why: 'Evidence is measured in the repositories, which are archived or renamed elsewhere.' },
  { id: 'live.answering', better: 'up', gate: 'warn', unit: 'share', tolerance: 0, margin: 0,
    why: 'The project sites are served elsewhere; the snapshot records whether they answered.' },
  { id: 'seo.jsonld', better: 'up', gate: 'hard', unit: 'share', tolerance: 0, margin: 0,
    why: 'Every page carries JSON-LD derived from its front matter by the templates here.' },
  { id: 'og.present', better: 'up', gate: 'hard', unit: 'share', tolerance: 0, margin: 0,
    why: 'Every Open Graph card is rendered here from front matter (npm run og).' },
  { id: 'og.own', better: 'up', gate: 'warn', unit: 'share', tolerance: 0, margin: 0,
    why: 'Every indexable page has a card of its own; only pages outside the sitemap may share one.' },
  { id: 'i18n.parity', better: 'up', gate: 'hard', unit: 'share', tolerance: 0, margin: 0,
    why: 'Every page is written or generated here in every language of the site.' },
  { id: 'pages.total', better: 'up', gate: 'warn', unit: 'count', tolerance: 0, margin: 0,
    why: 'The index decides how many repositories have pages; one deleted elsewhere removes two.' },
];

const round = (x, digits = 4) => Math.round(x * 10 ** digits) / 10 ** digits;
const ratio = (n, d) => (d ? round(n / d) : 0);
const readJson = (root, rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const readToml = (root, rel) => parse(readFileSync(join(root, rel), 'utf8'));

// --- the repository's own data ---------------------------------------------------------------
// Originals are data/index.json's repositories without the [index] hidden list (as
// check-dossiers.mjs counts them). A dossier is fresh when it was read at the commit
// data/recent.json measured as the repository's head, else when it was read on or after the day
// of that repository's last commit.
export function measureData(root) {
  const hidden = new Set((readToml(root, 'data/projects.toml').index?.hidden ?? []).map((n) => n.toLowerCase()));
  const originals = new Set(readJson(root, 'data/index.json').repos.map((r) => r.name).filter((n) => !hidden.has(n.toLowerCase())));
  const recent = new Map(readJson(root, 'data/recent.json').repos.map((r) => [r.name, r]));
  const dir = join(root, 'data/dossiers');
  const dossiers = readdirSync(dir).filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).filter((d) => originals.has(d.repo));
  const fresh = dossiers.filter((d) => {
    const r = recent.get(d.repo);
    const head = r?.commits?.[0]?.url?.split('/').pop();
    const last = (r?.last_commit ?? '').slice(0, 10);
    return d.sources.commit === head || (last !== '' && d.sources.read_at >= last);
  });
  const terms = readToml(root, 'data/glossary.toml').terms;
  const evidence = readJson(root, 'data/skills.json').terms;
  const evidenced = terms.filter((t) => Object.values(evidence[t.id]?.counts ?? {}).some((n) => n > 0));
  const asked = Object.values(readJson(root, 'data/github.json').projects).filter((p) => p.live_status != null);
  return {
    'dossiers.count': dossiers.length,
    'dossiers.coverage': ratio(dossiers.length, originals.size),
    'dossiers.fresh': ratio(fresh.length, dossiers.length),
    'dossiers.high': ratio(dossiers.filter((d) => d.confidence === 'high').length, dossiers.length),
    'glossary.evidenced': ratio(evidenced.length, terms.length),
    'live.answering': ratio(asked.filter((p) => p.live === true).length, asked.length),
  };
}

// --- the built site ----------------------------------------------------------------------------
// The pages are the sitemap's. Links are read as written (absolute or relative), resolved against
// the page, without query or fragment; internal means a page of the sitemap other than the page
// itself. The links of a work page are those inside its <main> (the content, not the navigation);
// an orphan is a page no other page links to anywhere.
const WORK = /^\/(?:[a-z]{2}\/)?work\/[^/]+\/$/;
const hrefs = (html) => [...html.matchAll(/\shref="([^"]*)"/g)].map((m) => m[1]);

export function measureSite(site) {
  const sitemap = join(site, 'sitemap.xml');
  if (!existsSync(sitemap)) throw new Error(`no built site at ${site} (no sitemap.xml): run npm run build first`);
  const urls = [...readFileSync(sitemap, 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const origin = new URL(urls[0]).origin;
  const pathOf = (href, from) => {
    const u = new URL(href.replace(/&amp;/g, '&'), `${origin}${from}`);
    return u.origin === origin ? u.pathname : null;
  };
  const pages = new Map();
  for (const url of urls) {
    const path = new URL(url).pathname;
    pages.set(path, readFileSync(join(site, path, path.endsWith('/') ? 'index.html' : ''), 'utf8'));
  }
  const inbound = new Map([...pages.keys()].map((p) => [p, 0]));
  const cards = new Map();
  const langs = new Set();
  const alternates = new Map();
  const work = [];
  let jsonld = 0;
  let og = 0;
  for (const [path, html] of pages) {
    const internal = (list) => new Set(list.map((h) => pathOf(h, path)).filter((p) => p !== path && pages.has(p)));
    for (const target of internal(hrefs(html))) inbound.set(target, inbound.get(target) + 1);
    if (WORK.test(path)) work.push(internal(hrefs(html.slice(html.indexOf('<main'), html.indexOf('</main>')))).size);
    if (/<script type="application\/ld\+json">/.test(html)) jsonld += 1;
    const card = html.match(/<meta property="og:image" content="([^"]+)"/)?.[1];
    if (card && existsSync(join(site, new URL(card).pathname))) og += 1;
    if (card) cards.set(card, (cards.get(card) ?? 0) + 1);
    const alt = [...html.matchAll(/<link rel="alternate" hreflang="([a-z]{2})" href="([^"]+)"/g)];
    for (const [, lang] of alt) langs.add(lang);
    alternates.set(path, alt.map(([, lang, href]) => [lang, pathOf(href, path)]));
  }
  const paired = [...alternates.values()].filter((alt) => [...langs].every((lang) => alt.some(([l, p]) => l === lang && pages.has(p))));
  const own = [...cards.values()].filter((n) => n === 1).length;
  return {
    'links.mean': work.length ? round(work.reduce((a, b) => a + b, 0) / work.length, 2) : 0,
    'links.min': work.length ? Math.min(...work) : 0,
    'links.orphans': [...inbound.values()].filter((n) => n === 0).length,
    'seo.jsonld': ratio(jsonld, pages.size),
    'og.present': ratio(og, pages.size),
    'og.own': ratio(own, pages.size),
    'i18n.parity': ratio(paired.length, pages.size),
    'pages.total': pages.size,
  };
}

// Every metric, in the order of METRICS.
export function measure(root, site) {
  const all = { ...measureData(root), ...measureSite(site) };
  return Object.fromEntries(METRICS.map((m) => [m.id, all[m.id]]));
}

// --- the ratchet -------------------------------------------------------------------------------
// One row per metric: its bar, the value now, and its state:
//   ok        at the bar (or better, within the margin)
//   within    below the bar, inside the tolerance
//   regressed a hard metric below the bar by more than its tolerance       (the gate fails)
//   warn      a warn-only metric below the bar by more than its tolerance   (a warning)
//   headroom  a hard metric above the bar by more than its margin           (the gate fails: --write)
//   raise     a warn-only metric above the bar by more than its margin      (the next --write)
//   new       measured, with no bar yet                                     (the gate fails: --write)
//   dropped   a bar of a metric no longer measured                          (the gate fails)
export function compare(bar, values) {
  const rows = METRICS.map((m) => {
    const now = values[m.id];
    const was = bar?.[m.id];
    if (was === undefined) return { ...m, bar: null, now, gain: null, state: 'new' };
    const gain = round(m.better === 'up' ? now - was : was - now, 6);
    let state = 'ok';
    if (gain < -m.tolerance - EPS) state = m.gate === 'hard' ? 'regressed' : 'warn';
    else if (gain < -EPS) state = 'within';
    else if (gain > m.margin + EPS) state = m.gate === 'hard' ? 'headroom' : 'raise';
    return { ...m, bar: was, now, gain, state };
  });
  for (const [id, was] of Object.entries(bar ?? {})) {
    if (!METRICS.some((m) => m.id === id)) rows.push({ id, gate: 'hard', bar: was, now: null, gain: null, state: 'dropped' });
  }
  return rows;
}

export const FAILING = ['regressed', 'headroom', 'new', 'dropped'];
export const definitions = () => METRICS.map(({ id, better, gate, unit, tolerance, margin, why }) => ({ id, better, gate, unit, tolerance, margin, why }));

// The ledger after a --write. Refused while a hard metric is regressed or a bar is dropped,
// unless accepted. Every bar keeps the better of itself and the value now; an accepted bar becomes
// the value now (a dropped one is removed). The history gains an entry when a value changed or a
// bar was accepted, and keeps the newest HISTORY_MAX.
export function ratchet(doc, values, { accept = [], at, commit }) {
  const rows = compare(doc?.bar, values);
  const unknown = accept.filter((id) => !rows.some((r) => r.id === id));
  if (unknown.length) return { rows, error: `--accept names no metric: ${unknown.join(', ')}` };
  const refused = rows.filter((r) => (r.state === 'regressed' || r.state === 'dropped') && !accept.includes(r.id));
  if (refused.length) return { rows, refused };
  const bar = {};
  for (const r of rows) {
    if (r.state === 'dropped') continue;
    bar[r.id] = r.bar === null || accept.includes(r.id) || r.gain > 0 ? r.now : r.bar;
  }
  const history = [...(doc?.history ?? [])];
  const changed = JSON.stringify(history.at(-1)?.values) !== JSON.stringify(values);
  if (changed || accept.length) history.push({ at, commit, values, ...(accept.length ? { accepted: accept } : {}) });
  const metrics = definitions();
  const same = !changed && !accept.length && JSON.stringify(bar) === JSON.stringify(doc?.bar)
    && JSON.stringify(metrics) === JSON.stringify(doc?.metrics);
  if (same) return { rows, doc, written: false };
  return {
    rows,
    written: true,
    doc: {
      schema: SCHEMA,
      about: 'The quality ratchet of the site (scripts/quality.mjs, rule project.quality-ratchet): each metric\'s bar is the best value written; the gate fails when a hard metric falls below it. Written by node scripts/quality.mjs --write, never by hand.',
      measured_at: at,
      commit,
      metrics,
      bar,
      history: history.slice(-HISTORY_MAX),
    },
  };
}

// --- the command line --------------------------------------------------------------------------
const shown = (r, v) => (v === null || v === undefined ? '-' : r.unit === 'share' ? `${round(v * 100, 2)} %` : String(v));
const NOTE = {
  ok: '',
  within: 'below the bar, inside the tolerance',
  regressed: 'REGRESSED below the bar beyond the tolerance',
  warn: 'warning: below the bar (moved outside this repository)',
  headroom: 'better than the bar: raise it with node scripts/quality.mjs --write',
  raise: 'better than the bar: the next --write raises it',
  new: 'no bar yet: node scripts/quality.mjs --write',
  dropped: 'no longer measured: retire it with --write --accept <id>',
};

function table(rows, out) {
  for (const r of rows) {
    out(`${r.state === 'ok' || r.state === 'within' || r.state === 'raise' ? 'ok  ' : r.state === 'warn' ? 'warn' : 'FAIL'} ${r.id.padEnd(19)} ${(r.gate ?? '').padEnd(5)}`
      + `bar ${shown(r, r.bar).padEnd(9)} now ${shown(r, r.now).padEnd(9)} ${NOTE[r.state]}`);
  }
}

const head = (root) => spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).stdout?.trim() || null;

export function main(argv = process.argv.slice(2), { now = () => new Date().toISOString(), out = console.log, err = console.error } = {}) {
  const opts = cliArgs({ '--check': true, '--write': true, '--accept': '<id,...>', '--root': '<dir>', '--site': '<dir>', '--file': '<path>' }, { argv, file: SELF });
  if (opts.check && opts.write) {
    err('quality.mjs: --check and --write exclude each other');
    return 2;
  }
  const root = resolve(opts.root ?? ROOT);
  const file = resolve(opts.file ?? join(root, 'data/quality.json'));
  let values;
  try {
    values = measure(root, resolve(opts.site ?? join(root, 'public')));
  } catch (error) {
    err(`✗ ${error.message}`);
    return 1;
  }
  const doc = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;

  if (opts.write) {
    const accept = (opts.accept ?? '').split(',').map((s) => s.trim()).filter(Boolean);
    const next = ratchet(doc, values, { accept, at: now(), commit: head(root) });
    table(next.rows, out);
    if (next.error) {
      err(`✗ ${next.error}`);
      return 2;
    }
    if (next.refused) {
      for (const r of next.refused) err(`✗ ${r.id}: ${NOTE[r.state]}; fix it, or lower its bar on purpose with --accept ${r.id}`);
      err('quality: nothing written');
      return 1;
    }
    if (!next.written) {
      out('quality: every bar holds and nothing changed; nothing written');
      return 0;
    }
    writeFileSync(file, `${JSON.stringify(next.doc, null, 2)}\n`);
    out(`quality: wrote ${file.replace(`${root}/`, '')} (${next.doc.history.length} measurement(s) in the history)`);
    return 0;
  }

  const rows = compare(doc?.bar, values);
  table(rows, out);
  if (!doc) {
    err(`✗ no ledger at ${file}: run node scripts/quality.mjs --write`);
    return opts.check ? 1 : 0;
  }
  const failing = rows.filter((r) => FAILING.includes(r.state));
  const stale = JSON.stringify(doc.metrics) !== JSON.stringify(definitions());
  if (stale) err('✗ the definitions in the ledger differ from METRICS in scripts/quality.mjs: run node scripts/quality.mjs --write');
  const warned = rows.filter((r) => r.state === 'warn').length;
  const verdict = failing.length || stale ? 'FAIL' : 'PASS';
  out(`quality: ${rows.length} metrics, ${failing.length} failing, ${warned} warning(s) against the bar of ${doc.measured_at}, ${verdict}`);
  return opts.check && verdict === 'FAIL' ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) process.exitCode = main();
