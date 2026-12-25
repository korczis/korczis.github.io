#!/usr/bin/env node
// Gate for rule project.landing-contract over the built landing (public/index.html and every
// language's twin, or SITE_DIR). While data/cv.toml [hire] available is true it asserts:
//  - the chapter ids hero-title, spotlight, case-majordomus, instruments, experience, terms, track, path,
//    roles, skills, body-of-work, proven, latest, now, archive, faq and contact exist, in that order,
//    the same in every language (without availability: the chapters that do not hire);
//  - #latest lists exactly the first data/site.toml [landing] latest repositories of
//    data/recent.json with a period (newest commit first), each linking its work page in the page's
//    language, its last commit message verbatim (linking the commit), a link to every forge it is
//    on, its period, and, when it has a dossier, the dossier's first sentence labelled inferred
//    with the commit it was read at and a link to the dossier on its work page; the graph beside it
//    (data island related-data) marks the same repositories and holds exactly every repository and
//    pair their dossiers relate, in either direction;
//  - #instruments shows exactly data/site.toml [[landing.selected]], in its order: each card's title
//    links the project's page in the page's language, its action is named in that language and opens
//    the project's site, and its state is data/production.json's (the served commit and the browser
//    check's run, both linked);
//  - every <a> in <main> has an href that resolves to a built file, the page itself or an external
//    URL, and every fragment it names (#terms-*, #role-*, /hire/#role-*, /about/#cv-*, #faq-*, ...)
//    is an id of its target;
//  - at most four mailto: links in <main>;
//  - the landing's questions (#faq) are /hire/'s, in /hire/'s order, as a Flowbite accordion
//    (data-accordion="collapse", each question a button with aria-expanded and aria-controls, the
//    first open);
//  - every public repository data/experience.json names for a capability links its /work/ page;
//  - every role card (#role-<slug>) is a role of data/cv.toml, and data/role-slugs.json maps it;
//  - no library the owner does not claim (data/glossary.toml claimed = false, with its aliases)
//    appears in #skills, #roles or the sidebar's skillset ([data-skillset]);
//  - no "years of experience" and no "adopted" in <main>;
//  - nothing hidden (ADR 0007): no text inside aria-hidden="true", display:none, visibility:hidden
//    or a zero font size, no text in a `hidden` element that is not a responsive variant or a copy
//    button's state, no Unicode tag character, no screen-reader-only prose;
//  - the employer cards (#proof-<org>) are exactly the data/cv.toml roles that carry a url;
//  - no i18n value of a home_*, case_*, body_*, skills_*, proven_*, instruments_* or spotlight_* key types a
//    digit outside a {placeholder} (rule project.data-measured).
//
// usage: npm run build && node scripts/check-landing.mjs
//        node scripts/check-landing.mjs --write   regenerate data/role-slugs.json ({slug: current
//          slug}: every current slug maps to itself; a slug a reworded role had keeps mapping to
//          the role now at its place, so an outreach link sent earlier still works); no build needed
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, identity, isDefault, languages, readToml, slug } from './lib/derive.mjs';
import { loadStrings } from './lib/strings.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--write': true });

const SITE = process.env.SITE_DIR || join(ROOT, 'public');
const SLUGS = join(ROOT, 'data/role-slugs.json');
const findings = [];
const fail = (where, what) => findings.push(`${where}: ${what}`);

const cv = readToml('data/cv.toml');
const experience = existsSync(join(ROOT, 'data/experience.json')) ? JSON.parse(readFileSync(join(ROOT, 'data/experience.json'), 'utf8')) : {};
const hire = cv.hire ?? {};
const available = hire.available === true;
const me = identity();
const langs = languages();
const prefix = (lang) => (isDefault(lang) ? '' : `${lang}/`);

// Tera's slugify for the ASCII the roles use: lower case, every run of other characters one dash.
const slugify = (s) => s.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const roleSlugs = (hire.roles ?? []).map((r) => slugify(r.split(':')[0]));

// --- data/role-slugs.json ------------------------------------------------------------------------
function slugMap() {
  const old = existsSync(SLUGS) ? JSON.parse(readFileSync(SLUGS, 'utf8')) : {};
  const previous = Object.keys(old).filter((k) => old[k] === k);
  const next = {};
  // A slug that was current and is not any more maps to the role now at its place; an alias that
  // led to it follows.
  previous.forEach((slug, i) => { if (!roleSlugs.includes(slug) && roleSlugs[i]) next[slug] = roleSlugs[i]; });
  for (const [k, v] of Object.entries(old)) {
    if (k in next || k === v) continue;
    next[k] = roleSlugs.includes(v) ? v : next[v] ?? roleSlugs[previous.indexOf(v)] ?? v;
  }
  // The current slugs first, in the roles' order (that order is how a later rewording is mapped),
  // then the aliases.
  return { ...Object.fromEntries(roleSlugs.map((slug) => [slug, slug])), ...next };
}
const slugText = `${JSON.stringify(slugMap(), null, 2)}\n`;
if (opts.write) {
  writeFileSync(SLUGS, slugText);
  console.log(`role-slugs: wrote ${Object.keys(slugMap()).length} slugs (${roleSlugs.length} current) to data/role-slugs.json`);
  process.exit(0);
}
if (!existsSync(SLUGS) || readFileSync(SLUGS, 'utf8') !== slugText) fail('data/role-slugs.json', 'is stale: run node scripts/check-landing.mjs --write');
const slugsOnDisk = existsSync(SLUGS) ? JSON.parse(readFileSync(SLUGS, 'utf8')) : {};
for (const [k, v] of Object.entries(slugsOnDisk)) if (!roleSlugs.includes(v)) fail('data/role-slugs.json', `${k} maps to ${v}, which is no current role`);

if (!existsSync(join(SITE, 'index.html'))) {
  console.error(`✗ ${SITE}/index.html does not exist: run npm run build first`);
  process.exit(1);
}

// --- HTML, read without a parser: tags balanced by name ------------------------------------------
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const decode = (s) => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const text = (html) => decode(html.replace(/<svg\b[\s\S]*?<\/svg>/g, ' ').replace(/<script\b[\s\S]*?<\/script>/g, ' ')
  .replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
// The element whose opening tag starts at `at`, with its end (the matching close tag).
function elementAt(html, at) {
  const name = html.slice(at + 1).match(/^([a-zA-Z][\w-]*)/)[1].toLowerCase();
  const openEnd = html.indexOf('>', at) + 1;
  if (VOID.has(name) || html[openEnd - 2] === '/') return html.slice(at, openEnd);
  const re = new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi');
  re.lastIndex = openEnd;
  let depth = 1;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    depth += m[1] ? -1 : 1;
    if (depth === 0) return html.slice(at, m.index + m[0].length);
  }
  return html.slice(at);
}
const byId = (html, id) => {
  const at = html.search(new RegExp(`<[a-zA-Z][\\w-]*\\b[^>]*\\sid="${id}"`));
  return at === -1 ? null : elementAt(html, at);
};
const mainOf = (html) => {
  const at = html.search(/<main\b/);
  return at === -1 ? '' : elementAt(html, at).replace(/<template\b[\s\S]*?<\/template>/g, '');
};
const idsOf = (html) => new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
const pages = new Map();
const builtFile = (path) => {
  const rel = path.replace(/^\//, '');
  const file = rel === '' || rel.endsWith('/') ? join(SITE, rel, 'index.html') : join(SITE, rel);
  return existsSync(file) ? file : null;
};
const htmlOf = (file) => {
  if (!pages.has(file)) pages.set(file, readFileSync(file, 'utf8'));
  return pages.get(file);
};

// --- the spotlight (#spotlight): every figure, the image and its box are data/spotlight.json's -----
// The image is this site's own PNG copy of the project's card (scripts/spotlight.mjs), named under the
// site's base and served by this build: a card the project moves can no longer leave a hole here.
const spotlight = JSON.parse(readFileSync(join(ROOT, 'data/spotlight.json'), 'utf8'));
function checkSpotlight(rel, lang, main) {
  const at = main.search(/\sid="spotlight"/);
  if (at === -1) return;
  const section = main.slice(at, main.indexOf('</section>', at));
  const text = section.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const conn = spotlight.facts.connectors;
  const want = {
    scenarios: String(spotlight.facts.scenarios.total),
    'connectors simulated': String(conn.by.simulated ?? 0),
    'connectors total': String(conn.total),
    'served commit': spotlight.revision.slice(0, 7),
  };
  for (const [what, value] of Object.entries(want)) {
    if (!new RegExp(`(^|\\D)${value}(\\D|$)`).test(text)) fail(rel, `#spotlight does not show the measured ${what} (${value})`);
  }
  const img = /<img\b[^>]*>/.exec(section)?.[0] ?? '';
  const size = spotlight.image_size[lang] ?? spotlight.image_size.en;
  const picture = spotlight.image[lang] ?? spotlight.image.en;
  // The copy is a local picture, so the page names it under the site's base (get_url), as every
  // other: a root-relative address breaks under a base with a path.
  const src = decode(img.match(/\ssrc="([^"]*)"/)?.[1] ?? '');
  if (src !== `${me.base}${picture}`) fail(rel, `#spotlight shows ${src || 'no image'}, not the measured Open Graph image ${me.base}${picture}`);
  if (!existsSync(join(SITE, picture))) fail(rel, `#spotlight shows ${picture}, which this site does not serve`);
  if (!img.includes(`width="${size.width}"`) || !img.includes(`height="${size.height}"`)) fail(rel, '#spotlight reserves no box of the image\'s measured size');
  if (!/\sloading="lazy"/.test(img) || !/\salt="[^"]+"/.test(img)) fail(rel, '#spotlight image is not lazy or has no alt');
  if (!section.includes(`href="${spotlight.cta[lang] ?? spotlight.cta.en}"`)) fail(rel, '#spotlight lost its call to action');
  // The hero's announcement is an indicator: present while the build day is within announce_until,
  // gone after it, and it leads to #spotlight.
  const announced = /data-spotlight-pill>\s*<a href="#spotlight"/.test(main);
  const due = new Date().toISOString().slice(0, 10) <= spotlight.announce_until;
  if (announced !== due) fail(rel, `the hero ${announced ? 'still announces' : 'does not announce'} the spotlight (announce_until ${spotlight.announce_until})`);
}

// --- the chapters ---------------------------------------------------------------------------------
const CHAPTERS = ['hero-title', 'spotlight', 'case-majordomus', 'instruments', 'experience', 'terms', 'track', 'path', 'roles', 'skills',
  'body-of-work', 'proven', 'latest', 'now', 'archive', 'faq', 'contact'];
const HIRE_ONLY = new Set(['terms', 'roles', 'faq']);
const want = CHAPTERS.filter((id) => available || !HIRE_ONLY.has(id));
const orders = {};

// Libraries the owner does not claim, by every name they go by.
const glossary = readToml('data/glossary.toml').terms ?? [];
const UNCLAIMED = [...new Set(glossary.filter((t) => t.claimed === false).flatMap((t) => [t.term, ...(t.aliases ?? [])]))];
const FORBIDDEN = [/years of experience/i, /\badopted\b/i];
// The project sites under this site's origin (data/projects.toml url) are other repositories' Pages.
// A project's own Pages site on this host is its first path segment (/grand-finale/ holds both its
// languages), whether data/projects.toml gives its url or data/spotlight.toml its landing.
const PROJECT_SITES = [...(readToml('data/projects.toml').projects ?? []).map((p) => p.url),
  ...Object.values(readToml('data/spotlight.toml').home ?? {})]
  .filter((u) => u && u.startsWith(`${me.base}/`))
  .map((u) => `${me.base}/${new URL(u).pathname.split('/')[1]}/`);
const employers = [...new Set((cv.roles ?? []).filter((r) => r.url).map((r) => slugify(r.organisation)))].sort();

// Latest activity (#latest): the first [landing] latest repositories of data/recent.json with a
// period (the file is newest commit first), and what their dossiers relate, both ways (inferred).
const strings = loadStrings();
const recentRepos = JSON.parse(readFileSync(join(ROOT, 'data/recent.json'), 'utf8')).repos;
const LATEST = readToml('data/site.toml').landing?.latest ?? 0;
const latestRepos = recentRepos.filter((r) => r.period).slice(0, LATEST);
const latestNames = new Set(latestRepos.map((r) => r.name));
const dossiers = new Map(readdirSync(join(ROOT, 'data/dossiers')).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(ROOT, 'data/dossiers', f), 'utf8'))).map((d) => [d.repo, d]));
const relatedPairs = new Set();
const relatedNodes = new Set(latestNames);
for (const [repo, d] of dossiers) {
  for (const o of d.related ?? []) {
    if (o === repo || !(latestNames.has(repo) || latestNames.has(o))) continue;
    relatedPairs.add([repo, o].sort().join(' '));
    relatedNodes.add(repo);
    relatedNodes.add(o);
  }
}
const sameSet = (a, b) => a.size === b.size && [...a].every((x) => b.has(x));
const attr = (tag, name) => { const v = tag.match(new RegExp(`\\s${name}="([^"]*)"`)); return v ? decode(v[1]) : null; };
function checkLatest(rel, lang, main) {
  const part = byId(main, 'latest');
  if (!part) return;
  if (!LATEST) fail('data/site.toml', '[landing] latest is not set');
  const items = [...part.matchAll(/<li\b[^>]*\sdata-latest="([^"]*)"[^>]*>/g)];
  const shown = items.map((m) => decode(m[1]));
  if (shown.join(' ') !== latestRepos.map((r) => r.name).join(' ')) {
    fail(rel, `#latest lists [${shown.join(', ')}], data/recent.json's newest ${LATEST} with a period are [${latestRepos.map((r) => r.name).join(', ')}]`);
  }
  for (const m of items) {
    const r = latestRepos.find((x) => x.name === decode(m[1]));
    if (!r) continue;
    const li = elementAt(part, m.index);
    const where = `${rel} #latest ${r.name}`;
    const work = `${me.base}/${prefix(lang)}work/${slug(r.name)}/`;
    const workLink = li.match(/<a\s+href="([^"]+)"[^>]*\sdata-latest-work/);
    if (decode(workLink?.[1] ?? '') !== work) fail(where, `links ${workLink?.[1] ?? 'no work page'}, not its page ${work}`);
    const commit = li.match(/<(a|p)\b([^>]*)\sdata-latest-commit[^>]*>([\s\S]*?)<\/\1>/);
    if (r.last_message) {
      if (!commit) fail(where, 'shows no last commit ([data-latest-commit])');
      else {
        if (text(commit[3]) !== r.last_message.replace(/\s+/g, ' ').trim()) fail(where, `commit "${text(commit[3])}" is not the last message verbatim "${r.last_message}"`);
        const url = r.commits?.[0]?.url;
        if (url && attr(`<a${commit[2]}>`, 'href') !== url) fail(where, `the commit does not link ${url}`);
      }
    }
    const row = li.match(/<div\b[^>]*\sdata-latest-forges="([^"]*)"[^>]*\sdata-latest-period="([^"]*)"/);
    const forges = new Set((row?.[1] ?? '').split(' ').filter(Boolean));
    if (!sameSet(forges, new Set(Object.keys(r.hosts)))) fail(where, `forges [${[...forges].join(', ')}] are not data/recent.json's [${Object.keys(r.hosts).join(', ')}]`);
    for (const u of Object.values(r.hosts)) if (!li.includes(`href="${u}"`)) fail(where, `does not link its forge ${u}`);
    if (row?.[2] !== String(r.period)) fail(where, `period ${row?.[2] ?? '(none)'} is not data/recent.json's ${r.period}`);
    if (production.get(r.name)?.served) checkState(where, li, production.get(r.name), lang);
    const d = dossiers.get(r.name);
    const block = li.match(/<div\b[^>]*\sdata-inferred[^>]*>/);
    if (!d) { if (block) fail(where, 'shows a dossier it does not have'); continue; }
    if (!block) { fail(where, 'has a dossier (data/dossiers) but shows no [data-inferred] summary'); continue; }
    const inferred = elementAt(li, block.index);
    if (attr(block[0], 'data-dossier-commit') !== d.sources.commit) fail(where, `the dossier is not labelled with the commit it was read at (${d.sources.commit})`);
    const label = strings.home_latest_inferred?.[lang];
    if (!label || !text(inferred).startsWith(label)) fail(where, `the dossier summary is not labelled "${label}"`);
    if (!text(inferred).includes(d.sources.commit.slice(0, 8))) fail(where, 'the dossier note does not name the commit it was read at');
    const summary = text(inferred.match(/<span\b[^>]*\sdata-latest-summary[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? '');
    const full = String(d.summary?.[lang] ?? '').replace(/\s+/g, ' ').trim();
    if (!summary || !full.startsWith(summary.replace(/\.$/, ''))) fail(where, `the summary "${summary.slice(0, 60)}" is not the start of the dossier's ${lang} summary`);
    const dossierLink = inferred.match(/<a\s+href="([^"]+)"[^>]*\sdata-latest-dossier/);
    if (decode(dossierLink?.[1] ?? '') !== `${work}#dossier-title`) fail(where, `the dossier link is ${dossierLink?.[1] ?? 'missing'}, not ${work}#dossier-title`);
  }
  // The graph beside it: the same repositories marked, every dossier relation that touches one.
  const island = main.match(/<script type="application\/json" id="related-data">([\s\S]*?)<\/script>/);
  if (!island) { fail(rel, '#latest has no relation graph (data island related-data)'); return; }
  let g;
  try { g = JSON.parse(island[1]); } catch (error) { fail(rel, `related-data does not parse: ${error.message}`); return; }
  if (!sameSet(new Set(g.marked), latestNames)) fail(rel, `related-data marks [${g.marked.join(', ')}], not #latest's repositories`);
  const nodes = new Set(g.projects.map((p) => p.repo));
  if (!sameSet(nodes, relatedNodes)) fail(rel, `related-data holds ${nodes.size} repositories, the dossiers relate ${relatedNodes.size} to the latest`);
  for (const p of g.projects) if (p.work !== true) fail(rel, `related-data: ${p.repo} does not open its work page`);
  const pairs = new Set(g.links.map(([a, b]) => [a, b].sort().join(' ')));
  if (!sameSet(pairs, relatedPairs)) fail(rel, `related-data relates ${pairs.size} pairs, the dossiers ${relatedPairs.size}`);
}

// Selected work (#instruments): the owner's list, each card with its own links and its measured state.
const SELECTED = readToml('data/site.toml').landing?.selected ?? [];
const { measured_at: MEASURED_AT, projects: PRODUCTION } = JSON.parse(readFileSync(join(ROOT, 'data/production.json'), 'utf8'));
const production = new Map(PRODUCTION.map((p) => [p.repo, p]));
const siteOf = new Map((readToml('data/projects.toml').projects ?? []).map((p) => [p.repo, p.url]));

// A day as the templates write it (i18n fmt_date_short): the parts of strftime it uses, in UTC.
const day = (iso, lang) => {
  const at = new Date(iso);
  const parts = { '%-d': at.getUTCDate(), '%-m': at.getUTCMonth() + 1, '%Y': at.getUTCFullYear(), '%b': at.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) };
  return strings.fmt_date_short[lang].replace(/%-?\w/g, (part) => parts[part] ?? part).replace(/\s+/g, ' ');
};
// A card's production (component production_state): the served commit and its check, each state in
// its word, so a reader who does not see the badge's colour reads the same, and the day measured.
function checkState(where, card, p, lang) {
  const at = card.search(new RegExp(`<p\\b[^>]*\\sdata-production="${p.repo.replace(/[.]/g, '\\.')}"`));
  if (at === -1) { fail(where, 'does not show its production ([data-production])'); return; }
  const block = elementAt(card, at);
  const said = text(block);
  const hrefs = new Set([...block.matchAll(/<a\b[^>]*>/g)].map((a) => attr(a[0], 'href')));
  const word = (key, state) => strings[key][lang].replace('{commit}', p.served.slice(0, 8)).replace('{state}', strings[`prod_${state}`][lang]);
  const want = [word('prod_state_serves', `deploy_${p.deploy.state}`), word('prod_state_check', `verify_${p.verify.state}`),
    strings.prod_state_measured[lang].replace('{date}', day(MEASURED_AT, lang))];
  for (const w of want) if (!said.includes(w)) fail(where, `its production does not say "${w}"`);
  if (!hrefs.has(`${p.source}/commit/${p.served}`)) fail(where, `does not link the served commit ${p.served.slice(0, 8)}`);
  if (p.verify.run && !hrefs.has(p.verify.run)) fail(where, `does not link its browser check ${p.verify.run}`);
}

function checkSelected(rel, lang, main) {
  const part = byId(main, 'instruments');
  if (!part) return;
  const cards = [...part.matchAll(/<article\b[^>]*\sdata-selected="([^"]*)"[^>]*>/g)];
  const shown = cards.map((m) => decode(m[1])).join(', ');
  const chosen = SELECTED.map((x) => x.repo).join(', ');
  if (!chosen || shown !== chosen) fail(rel, `#instruments shows [${shown}], data/site.toml selects [${chosen}]`);
  for (const m of cards) {
    const pick = SELECTED.find((x) => x.repo === decode(m[1]));
    if (!pick) continue;
    const card = elementAt(part, m.index);
    const where = `${rel} #instruments ${pick.repo}`;
    const work = `${me.base}/${prefix(lang)}work/${slug(pick.repo)}/`;
    const title = card.match(/<a\s+href="([^"]+)"[^>]*\sdata-selected-work/)?.[1];
    if (decode(title ?? '') !== work) fail(where, `the title links ${title ?? 'nothing'}, not its page ${work}`);
    const own = isDefault(lang) ? '' : `_${lang}`;
    if (!text(card).includes(pick[`problem${own}`])) fail(where, 'does not say the problem of data/site.toml');
    const hrefs = new Map([...card.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((a) => [attr(`<a ${a[1]}>`, 'href'), text(a[2])]));
    if (!hrefs.get(siteOf.get(pick.repo))?.startsWith(pick[`action${own}`])) fail(where, `no "${pick[`action${own}`]}" opens ${siteOf.get(pick.repo)}`);
    const p = production.get(pick.repo);
    if (!p?.served) { fail(where, 'data/production.json measured no served commit: select a project whose production is known'); continue; }
    checkState(where, card, p, lang);
  }
}

let links = 0;
let fragments = 0;
for (const lang of langs) {
  const rel = `${prefix(lang)}index.html`;
  const file = join(SITE, rel);
  if (!existsSync(file)) { fail(rel, 'is not built'); continue; }
  const page = htmlOf(file);
  const main = mainOf(page);
  if (!main) { fail(rel, 'has no <main>'); continue; }
  const ids = idsOf(page);

  // Chapters, in order.
  const found = want.map((id) => [id, main.search(new RegExp(`\\sid="${id}"`))]);
  for (const [id, at] of found) if (at === -1) fail(rel, `has no chapter #${id}`);
  const present = found.filter(([, at]) => at !== -1);
  const order = [...present].sort((a, b) => a[1] - b[1]).map(([id]) => id);
  if (order.join(' ') !== present.map(([id]) => id).join(' ')) fail(rel, `chapters are out of order: ${order.join(', ')}`);
  orders[lang] = order.join(' ');
  if (!main.includes('id="majordomus-title"')) fail(rel, 'the case study lost its heading #majordomus-title');
  checkLatest(rel, lang, main);
  checkSelected(rel, lang, main);
  checkSpotlight(rel, lang, main);

  // Every link resolves, every fragment names an element.
  let mailto = 0;
  for (const m of main.matchAll(/<a\b([^>]*)>/g)) {
    const attrs = m[1];
    const raw = attrs.match(/(?:^|\s)href="([^"]*)"/)?.[1];
    if (raw === undefined) { fail(rel, `an <a> in <main> has no href: <a${attrs.slice(0, 80)}>`); continue; }
    const href = decode(raw);
    links += 1;
    if (href.startsWith('mailto:')) { mailto += 1; continue; }
    let url;
    try { url = new URL(href, `${me.base}/${prefix(lang)}`); } catch { fail(rel, `href ${href} is no URL`); continue; }
    if (url.origin !== new URL(me.base).origin) {
      if (!/^https?:$/.test(url.protocol)) fail(rel, `href ${href} is neither a page nor a web address`);
      continue;
    }
    if (PROJECT_SITES.some((site) => url.href.startsWith(site))) continue;
    const target = builtFile(decodeURIComponent(url.pathname));
    if (!target) { fail(rel, `href ${href} leads to no built file`); continue; }
    if (url.hash && url.hash.length > 1) {
      fragments += 1;
      const id = decodeURIComponent(url.hash.slice(1));
      const there = target === file ? ids : idsOf(htmlOf(target));
      if (!there.has(id)) fail(rel, `href ${href}: ${target.slice(SITE.length + 1)} has no #${id}`);
    }
  }
  if (mailto > 4) fail(rel, `<main> holds ${mailto} mailto: links, at most 4 (the CTA budget)`);

  // Nothing hidden (ADR 0007).
  if (/[\u{E0000}-\u{E007F}]/u.test(page)) fail(rel, 'holds Unicode tag characters (invisible text)');
  const RESPONSIVE = /(?:^|\s)(?:sm|md|lg|xl|2xl):(?:block|flex|inline|inline-flex|inline-block|grid|table|table-row|table-cell|table-header-group|contents)\b/;
  for (const m of main.matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>/g)) {
    const attrs = m[2];
    const cls = ` ${attrs.match(/\sclass="([^"]*)"/)?.[1] ?? ''} `;
    const style = attrs.match(/\sstyle="([^"]*)"/)?.[1] ?? '';
    let why = null;
    if (/\saria-hidden="true"/.test(attrs)) why = 'aria-hidden';
    else if (/display:\s*none|visibility:\s*hidden|font-size:\s*0(?![.\d])/.test(style)) why = `style "${style}"`;
    else if (/\shidden\s/.test(cls) && !RESPONSIVE.test(cls) && !/\sdata-copy-(?:success|default)/.test(attrs)) why = 'class hidden';
    else if (/\ssr-only\s/.test(cls)) {
      const t = text(elementAt(main, m.index));
      if (t.length > 160) fail(rel, `screen-reader-only prose (${t.length} characters): "${t.slice(0, 60)}…"`);
      continue;
    }
    if (!why) continue;
    const t = text(elementAt(main, m.index));
    if (t) fail(rel, `text inside an element hidden by ${why}: "${t.slice(0, 60)}"`);
  }

  // Labels: no inflation; no unclaimed library as a skill.
  const mainText = text(main);
  for (const re of FORBIDDEN) if (re.test(mainText)) fail(rel, `says "${mainText.match(re)[0]}" (rule project.landing-contract: public evidence, never that)`);
  for (const id of ['skills', 'roles']) {
    const part = byId(main, id);
    if (!part) continue;
    const t = text(part);
    for (const name of UNCLAIMED) if (t.includes(name)) fail(rel, `#${id} names ${name}, a library the owner does not claim`);
  }
  // The sidebar's skillset ([data-skillset], outside <main>) is a list of skills on the landing too.
  const skillset = page.match(/<div\b[^>]*\sdata-skillset[^>]*>/);
  if (!skillset) fail(rel, 'the sidebar has no skillset ([data-skillset])');
  else {
    const t = text(elementAt(page, skillset.index));
    for (const name of UNCLAIMED) if (t.includes(name)) fail(rel, `the sidebar skillset names ${name}, a library the owner does not claim`);
  }

  // Employer cards are the CV's roles with a url.
  const cards = [...main.matchAll(/\sid="proof-([a-z0-9-]+)"/g)].map((m) => m[1]).filter((s) => s !== 'majordomus' && s !== 'output').sort();
  if (cards.join(' ') !== employers.join(' ')) fail(rel, `employer cards are [${cards.join(', ')}], data/cv.toml roles with a url give [${employers.join(', ')}]`);

  if (available) {
    // Role cards: every one a current role, and data/role-slugs.json knows it.
    const cardsRoles = [...(byId(main, 'roles') ?? '').matchAll(/\sid="role-([a-z0-9-]+)"/g)].map((m) => m[1]);
    if (cardsRoles.join(' ') !== roleSlugs.join(' ')) fail(rel, `role cards are [${cardsRoles.join(', ')}], data/cv.toml [hire] roles give [${roleSlugs.join(', ')}]`);
    for (const s of cardsRoles) if (slugsOnDisk[s] !== s) fail(rel, `role ${s} is not in data/role-slugs.json`);

    // The FAQ asks /hire/'s questions, in /hire/'s order.
    const hireFile = join(SITE, prefix(lang), 'hire', 'index.html');
    if (!existsSync(hireFile)) fail(rel, `/${prefix(lang)}hire/ is not built`);
    else {
      const asked = [...htmlOf(hireFile).matchAll(/<details\b[^>]*data-faq-item[^>]*>[\s\S]*?<summary\b[^>]*>([\s\S]*?)<\/summary>/g)].map((x) => text(x[1]));
      const shown = [...(byId(main, 'faq') ?? '').matchAll(/<h3\b[^>]*id="faq-[^"]+"[^>]*>([\s\S]*?)<\/h3>/g)].map((x) => text(x[1]));
      if (!shown.length) fail(rel, '#faq asks no question');
      shown.forEach((q, i) => { if (q !== asked[i]) fail(rel, `#faq question ${i + 1} "${q}" is not /hire/'s "${asked[i] ?? '(none)'}"`); });
    }

    // Under md the FAQ is the Flowbite accordion: one collapse group, every question a button
    // with aria-expanded and aria-controls naming its answer, the first one open.
    const faq = byId(main, 'faq') ?? '';
    if (!/\sdata-accordion="collapse"/.test(faq)) fail(rel, '#faq is not a Flowbite accordion (data-accordion="collapse")');
    const triggers = [...faq.matchAll(/<button\b([^>]*)\sdata-accordion-target="#([^"]+)"([^>]*)>/g)].map((x) => ({ attrs: x[1] + x[3], body: x[2] }));
    if (triggers.length !== (faq.match(/<h3\b[^>]*id="faq-/g) ?? []).length) fail(rel, '#faq: not every question is an accordion trigger');
    triggers.forEach((t, i) => {
      const expanded = t.attrs.match(/\saria-expanded="(true|false)"/)?.[1];
      if (expanded !== (i === 0 ? 'true' : 'false')) fail(rel, `#faq trigger ${i + 1}: aria-expanded is ${expanded ?? 'missing'}, the first open and the rest closed`);
      if (!t.attrs.includes(` aria-controls="${t.body}"`)) fail(rel, `#faq trigger ${i + 1}: aria-controls does not name #${t.body}`);
      if (!new RegExp(`\\sid="${t.body}"`).test(faq)) fail(rel, `#faq trigger ${i + 1}: no answer #${t.body}`);
    });
  }

  // Client work: every public repository named for a capability is a link to its page.
  const xpPart = byId(main, 'experience') ?? '';
  for (const [cap, repos] of Object.entries(experience.public_work ?? {})) {
    if (!xpPart.includes(`id="xp-cap-${cap}"`)) continue;
    for (const repo of repos) {
      const a = xpPart.match(new RegExp(`<a\\s+href="([^"]+)"[^>]*\\sdata-public-work="${repo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`));
      if (!a) fail(rel, `#xp-cap-${cap}: the public repository ${repo} is not a link`);
      else if (!/\/work\/[^/]+\/$|\/projects\/\?project=/.test(a[1])) fail(rel, `#xp-cap-${cap}: ${repo} links ${a[1]}, not its /work/<slug>/ page`);
    }
  }
}
const distinct = new Set(Object.values(orders));
if (distinct.size > 1) fail('public/', `the chapters differ between languages: ${Object.entries(orders).map(([l, o]) => `${l}: ${o}`).join(' | ')}`);

// --- i18n: the landing's words type no figure ----------------------------------------------------
let keys = 0;
for (const [key, values] of Object.entries(strings)) {
  if (!/^(?:home|case|body|skills|proven|instruments|spotlight)_/.test(key)) continue;
  keys += 1;
  for (const lang of langs) {
    // A name with a digit inside it (B2B) is a word, not a figure.
    const v = String(values[lang] ?? '').replace(/\{[a-z_]+\}/g, '').replace(/\b[A-Z]+\d[A-Z]+\b/g, '');
    if (/\d/.test(v)) fail(`i18n ${key}.${lang}`, `types a digit ("${values[lang]}"): a figure comes from data/ through a {placeholder}`);
  }
}

if (findings.length) {
  for (const f of findings) console.error(`✗ ${f}`);
  process.exit(1);
}
console.log(`landing: ${want.length} chapters in order in ${langs.join(', ')}, ${links} links and ${fragments} fragments resolve, `
  + `${roleSlugs.length} roles, ${employers.length} employers, ${latestRepos.length} latest with ${relatedPairs.size} dossier relations, `
  + `nothing hidden, ${keys} keys type no figure, PASS`);
