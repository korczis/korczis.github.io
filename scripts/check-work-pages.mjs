#!/usr/bin/env node
// Every original repository has its own page, complete (rule project.every-repository-page). Reads
// the built site (public/, or SITE_DIR) against the one set, the original repositories of
// data/index.json, and fails when:
//   - an original repository has no page in some language, or a built work page has no repository;
//   - a page lacks its <title> (naming the repository), description, og:title, og:description,
//     og:image (in the build, at the OG size), canonical (its own address, in the sitemap with a
//     lastmod), hreflang for every language and x-default, or JSON-LD whose page entity is a
//     SoftwareSourceCode with a codeRepository for every forge the repository is on, its languages,
//     its dates and its state (active or archive, as data/recent.json measured it);
//   - it links none of its own tag pages (/tags/<tag>/, its category and languages);
//   - the catalogue (data/projects.toml) gives the project a live address and its page does not link
//     exactly that one, which check-live would refuse on production after the deploy;
//   - for a repository with a dossier (data/dossiers/<repo>.json, rule project.dossiers-inferred):
//     the SoftwareSourceCode's abstract is not the dossier's summary in the page's language, its
//     keywords lack a technology of the dossier's stack, its programmingLanguage names one the
//     repository's measured languages do not, or its subjectOf lacks the dossier as a CreativeWork
//     (#dossier, at #dossier-title on the page) whose abstract, creativeWorkStatus (inferred),
//     version (the commit), dateCreated (read_at), isBasedOn (the files at that commit) and about
//     (#code) say what it is; the description or og:description carries the dossier's summary
//     (both stay measured); without a dossier, the page has an abstract;
//   - the command palette's index (<lang>/palette.json) does not find the page by every technology
//     of its dossier's stack and by its summary;
//   - its sidebar's related work ([data-related-work]) is not exactly the repositories its dossier
//     relates it to and those whose dossiers relate them to it, each linking its work page in the
//     page's language (under /work/, as the breadcrumb), labelled inferred;
//   - static/llms-full.txt or static/site.json does not name the page in every language, or
//     site.json's pages[] gives it no category;
//   - its "Works with" card is not exactly the relations data/integrations.json proves, or one does
//     not link the other project's page and the line that proves it.
//
// usage: npm run build && node scripts/check-work-pages.mjs [--dossiers <dir>]
//          --dossiers  the dossiers in another directory than data/dossiers (scripts/check-refusals.mjs
//                      hands it one without a dossier the build drew, which must be refused)
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { ROOT, identity, isDefault, languages, limits, readJson, readToml, report, slug, t } from './lib/derive.mjs';
import { loadStrings } from './lib/strings.mjs';
import { cliArgs } from './lib/cli.mjs';
import { pagesOf } from './lib/moved.mjs';
import { proven } from './integrations.mjs';

const opts = cliArgs({ '--dossiers': '<dir>' });

const SITE = process.env.SITE_DIR || join(ROOT, 'public');
const me = identity();
const { width: OG_W, height: OG_H } = limits().og;
const index = readJson('data/index.json');
const recent = new Map(readJson('data/recent.json').repos.map((r) => [r.name, r]));
const llms = readFileSync(join(ROOT, 'static/llms-full.txt'), 'utf8');
const siteJson = readJson('static/site.json');
const site = new Map(siteJson.repositories.map((r) => [r.name, r]));
const sitePages = new Map(siteJson.pages.map((p) => [p.url, p]));
const sitemap = existsSync(join(SITE, 'sitemap.xml')) ? readFileSync(join(SITE, 'sitemap.xml'), 'utf8') : '';
// Where the catalogue says a project lives: what check-live looks for on production after a deploy.
const liveAt = new Map(readToml('data/projects.toml').projects.filter((p) => p.url).map((p) => [p.repo, p.url]));
const findings = [];
const fail = (where, what) => findings.push(`${where}: ${what}`);
const DOSSIERS = opts.dossiers ? (isAbsolute(opts.dossiers) ? opts.dossiers : resolve(opts.dossiers)) : join(ROOT, 'data/dossiers');
const dossiers = new Map(readdirSync(DOSSIERS).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(DOSSIERS, f), 'utf8'))).map((d) => [d.repo, d]));
const strings = loadStrings();
const INTEGRATIONS = proven(readJson('data/integrations.json'));
// The palette's index per language: work page url -> its searchable text (terms and about).
const palettes = new Map(languages().map((lang) => {
  const file = join(SITE, isDefault(lang) ? '' : lang, 'palette.json');
  const items = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [];
  return [lang, new Map(items.map((i) => [i.url, `${i.terms ?? ''} ${i.about ?? ''}`.toLowerCase()]))];
}));
let withDossier = 0;
let related = 0;
let integrated = 0;
const original = new Set(index.repos.map((x) => x.name));
if (!sitemap) report([`${SITE}/sitemap.xml is missing; run npm run build first`]);

const unescape = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const meta = (html, key) => {
  const m = html.match(new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`));
  return m ? unescape(m[1]) : null;
};
const pngSize = (file) => {
  const header = readFileSync(file).subarray(0, 24);
  return [header.readUInt32BE(16), header.readUInt32BE(20)];
};
const prefixOf = (lang) => (isDefault(lang) ? '' : `${lang}/`);
const LANGS = languages();

let pages = 0;
for (const r of index.repos) {
  const s = slug(r.name);
  const detail = recent.get(r.name);
  const forges = Object.values(r.hosts);
  for (const lang of LANGS) {
    const rel = `${prefixOf(lang)}work/${s}/index.html`;
    const url = `${me.base}/${prefixOf(lang)}work/${s}/`;
    const file = join(SITE, rel);
    if (!existsSync(file)) { fail(rel, `${r.name} is an original repository of data/index.json without its page`); continue; }
    pages += 1;
    const html = readFileSync(file, 'utf8');
    const title = unescape((html.match(/<title>([^<]*)<\/title>/) ?? [])[1] ?? '');
    if (!title) fail(rel, 'no <title>');
    for (const key of ['description', 'og:title', 'og:description', 'og:image', 'twitter:image']) if (!meta(html, key)) fail(rel, `no ${key}`);
    const image = meta(html, 'og:image');
    if (image) {
      const local = join(SITE, image.replace(`${me.base}/`, ''));
      if (!existsSync(local)) fail(rel, `og:image ${image} is not in the build`);
      else {
        const [w, h] = pngSize(local);
        if (w !== OG_W || h !== OG_H) fail(rel, `og:image is ${w}x${h}, not ${OG_W}x${OG_H}`);
      }
    }
    const canonical = (html.match(/<link rel="canonical" href="([^"]*)"/) ?? [])[1];
    if (canonical !== url) fail(rel, `canonical ${canonical} is not ${url}`);
    const entry = sitemap.match(new RegExp(`<loc>${url.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</loc>\\s*<lastmod>`));
    if (!entry) fail(rel, 'not in sitemap.xml with a lastmod');
    const alternates = Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([a-z-]+)" href="([^"]*)"/g)].map((m) => [m[1], m[2]]));
    for (const l of [...LANGS, 'x-default']) if (!alternates[l]) fail(rel, `no hreflang ${l}`);
    const ld = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    let code = null;
    try {
      const graph = JSON.parse(ld?.[1] ?? 'null')?.['@graph'] ?? [];
      code = graph.map((n) => n.mainEntity).find((e) => e?.['@type'] === 'SoftwareSourceCode') ?? null;
    } catch (error) {
      fail(rel, `JSON-LD does not parse: ${error.message}`);
    }
    if (!code) { fail(rel, 'JSON-LD has no SoftwareSourceCode as the page entity'); continue; }
    const repos = [code.codeRepository].flat();
    for (const u of forges) if (!repos.includes(u)) fail(rel, `JSON-LD codeRepository lacks ${u}`);
    if (!code.dateCreated || !code.dateModified) fail(rel, 'JSON-LD SoftwareSourceCode has no dateCreated or dateModified');
    if ((detail?.languages?.length || detail?.language) && !code.programmingLanguage?.length) fail(rel, 'JSON-LD SoftwareSourceCode has no programmingLanguage');
    if (Array.isArray(code.programmingLanguage) && !code.programmingLanguage.length) fail(rel, 'JSON-LD SoftwareSourceCode has an empty programmingLanguage');
    // Each tag of the page (its category and languages) links its own tag page, not only /tags/.
    const tagsHere = [...html.matchAll(/<a [^>]*href="([^"]*\/tags\/[^"/]+\/)"/g)].length;
    const live = liveAt.get(r.name);
    if (live && !html.slice(html.indexOf('<main')).includes(`href="${live}"`)) fail(rel, `does not link the live site ${live} of data/projects.toml`);
    if (!tagsHere) fail(rel, 'links no tag page of its own (/tags/<tag>/)');
    const state = t(detail?.period ? 'active' : 'archive', lang);
    if (code.creativeWorkStatus !== state) fail(rel, `JSON-LD creativeWorkStatus is ${code.creativeWorkStatus}, not ${state} as data/recent.json measured`);
    checkDossier(rel, lang, url, html, code, r, detail);
    checkRelated(rel, lang, html, r);
    checkIntegrations(rel, lang, html, r);
  }
  // Every language's page, in llms-full.txt and site.json (repositories[].pages, and pages[] with
  // the repository's category).
  for (const lang of LANGS) {
    const url = `${me.base}/${prefixOf(lang)}work/${s}/`;
    if (!llms.includes(` ${url}`)) fail('static/llms-full.txt', `does not name the ${lang} page of ${r.name}`);
    if (site.get(r.name)?.pages?.[lang] !== url) fail('static/site.json', `repositories[] does not name the ${lang} page of ${r.name}`);
    const entry = sitePages.get(url);
    if (!entry) fail('static/site.json', `pages[] does not list ${url}`);
    else if (entry.category !== r.category) fail('static/site.json', `pages[] gives ${url} the category ${entry.category}, not ${r.category}`);
  }
  if (site.get(r.name)?.page !== `${me.base}/work/${s}/`) fail('static/site.json', `does not name the page of ${r.name}`);
}

// The dossier in the page's structured data and in the palette, labelled inferred; the
// descriptions stay measured.
function checkDossier(rel, lang, url, html, code, r, detail) {
  const d = dossiers.get(r.name);
  if (!d) {
    if (code.abstract !== undefined) fail(rel, 'JSON-LD has an abstract but the repository has no dossier');
    return;
  }
  withDossier += 1;
  const summary = d.summary[lang];
  if (code.abstract !== summary) fail(rel, `JSON-LD abstract is not the dossier's ${lang} summary`);
  const keywords = new Set(String(code.keywords ?? '').split(', ').map((k) => k.toLowerCase()));
  for (const s of d.stack) if (!keywords.has(s.toLowerCase())) fail(rel, `JSON-LD keywords lack ${s} of the dossier's stack`);
  const measured = new Set([...(detail?.languages ?? []).map((l) => l.name), detail?.language].filter(Boolean));
  for (const l of [code.programmingLanguage ?? []].flat()) if (!measured.has(l)) fail(rel, `JSON-LD programmingLanguage ${l} is not measured`);
  const tree = d.sources.github ? `${d.sources.github}/tree/${d.sources.commit}` : `${d.sources.gitlab}/-/tree/${d.sources.commit}`;
  const node = [code.subjectOf ?? []].flat().find((n) => n['@id'] === `${url}#dossier`);
  if (!node) fail(rel, `JSON-LD subjectOf has no dossier ${url}#dossier`);
  else {
    const want = {
      '@type': 'CreativeWork', url: `${url}#dossier-title`, abstract: summary, creativeWorkStatus: strings.dossier_ld_status?.[lang],
      version: d.sources.commit, dateCreated: d.sources.read_at, isBasedOn: tree,
    };
    for (const [k, v] of Object.entries(want)) if (node[k] !== v) fail(rel, `JSON-LD dossier ${k} is ${node[k]}, not ${v}`);
    if (node.about?.['@id'] !== `${url}#code`) fail(rel, 'JSON-LD dossier is not about the code (#code)');
    if (!String(node.description ?? '').includes(d.sources.commit.slice(0, 8))) fail(rel, 'JSON-LD dossier description does not disclose the commit it was read at');
    if (!/\sid="dossier-title"/.test(html)) fail(rel, 'the dossier JSON-LD points at #dossier-title, which the page does not have');
  }
  // The descriptions are measured facts: no sentence of the inferred summary.
  const first = summary.split('. ')[0];
  for (const key of ['description', 'og:description']) if ((meta(html, key) ?? '').includes(first)) fail(rel, `${key} carries the dossier's inferred summary`);
  // The palette finds the page by its dossier's stack and summary.
  const hay = palettes.get(lang).get(url);
  if (hay === undefined) fail(`${prefixOf(lang)}palette.json`, `has no entry for ${url}`);
  else {
    for (const s of d.stack) if (!hay.includes(s.toLowerCase())) fail(`${prefixOf(lang)}palette.json`, `${r.name} is not found by ${s} of its dossier's stack`);
    if (!hay.includes(first.toLowerCase())) fail(`${prefixOf(lang)}palette.json`, `${r.name} is not found by its dossier's summary`);
  }
}

// The sidebar's related work: the dossier relations of this repository, both ways.
function checkRelated(rel, lang, html, r) {
  const want = new Set([...(dossiers.get(r.name)?.related ?? []),
    ...[...dossiers.values()].filter((d) => (d.related ?? []).includes(r.name)).map((d) => d.repo)]
    .filter((n) => n !== r.name && original.has(n)));
  const at = html.search(/<div\b[^>]*\sdata-related-work/);
  const block = at === -1 ? '' : html.slice(at, html.indexOf('</ul>', at));
  const shown = [...block.matchAll(/<a href="([^"]*)"[^>]*\sdata-related="([^"]*)"/g)].map((m) => [m[2], m[1]]);
  const names = new Set(shown.map(([n]) => n));
  if (names.size !== want.size || [...want].some((n) => !names.has(n))) {
    fail(rel, `sidebar related work is [${[...names].join(', ')}], the dossiers relate [${[...want].join(', ')}]`);
  }
  for (const [n, href] of shown) {
    const page = `${me.base}/${prefixOf(lang)}work/${slug(n)}/`;
    if (href !== page) fail(rel, `sidebar related ${n} links ${href}, not its work page ${page}`);
  }
  const ws = (x) => x.replace(/\s+/g, ' ');
  if (want.size && !ws(unescape(block)).includes(ws(strings.sidebar_related_inferred?.[lang] ?? '\0'))) fail(rel, 'sidebar related work is not labelled inferred');
  if (want.size) related += 1;
}

// "Works with": exactly the proven relations of this repository, both ways, each linking the other
// project's work page in the page's language and the line that proves it.
function checkIntegrations(rel, lang, html, r) {
  const want = INTEGRATIONS.filter((e) => e.from === r.name || e.to === r.name);
  const shown = new Map([...html.matchAll(/<li\b[^>]*\sdata-integration="([^"]*)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => [m[1], unescape(m[2])]));
  if (shown.size !== want.length || want.some((e) => !shown.has(e.id))) {
    fail(rel, `shows the integrations [${[...shown.keys()].join(', ')}], data/integrations.json proves [${want.map((e) => e.id).join(', ')}]`);
    return;
  }
  for (const e of want) {
    const page = `${me.base}/${prefixOf(lang)}work/${slug(e.from === r.name ? e.to : e.from)}/`;
    for (const href of [page, e.url]) if (!shown.get(e.id).includes(`href="${href}"`)) fail(rel, `integration ${e.id} does not link ${href}`);
  }
  if (want.length) integrated += 1;
}

// No built work page without its repository. What a renamed repository left at its old address is no
// work page: data/moved.toml lists it with its reason, and the gate `moved` holds it to where it leads.
const own = new Set(index.repos.map((r) => slug(r.name)));
const left = new Set(pagesOf(readToml('data/moved.toml').moved, LANGS).map((p) => p.path));
for (const lang of LANGS) {
  const dir = join(SITE, `${prefixOf(lang)}work`);
  for (const e of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
    if (e.isDirectory() && !own.has(e.name) && !left.has(`/${prefixOf(lang)}work/${e.name}/`)) fail(`${prefixOf(lang)}work/${e.name}/`, 'is a work page without an original repository in data/index.json');
  }
}

report(findings, `work pages: ${index.repos.length} original repositories, ${pages} pages in ${LANGS.join('/')}, each with title, ` +
  'description, OG card, canonical in the sitemap, hreflang, SoftwareSourceCode on every forge, in llms-full.txt and site.json; ' +
  `${withDossier} with their dossier as abstract, keywords and an inferred CreativeWork, found in the palette by stack and summary; ${related} with their related work in the sidebar; ${integrated} with their proven integrations, PASS`,
'run npm run derive && npm run build');
