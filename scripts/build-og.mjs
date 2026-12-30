#!/usr/bin/env node
// The picture, words and facts a shared link of every page shows (rule project.seo-derived), in every
// format of data/social.toml. scripts/lib/social.mjs derives them from the page and data/, and
// crates/social-card draws them: static/og/<name><suffix>.png and data/social-cards.json (the alt
// text and the facts templates/partials/seo.html prints). All of it is build output, never committed:
// `npm run build` draws what changed, the rest comes from target/social, kept there by content.
//
// usage: node scripts/build-og.mjs                draw every card, remove the ones no page names
//        node scripts/build-og.mjs --check        lay every card out and draw nothing: exit 1 when a
//                                                 text does not fit whole in a format, a fact or an
//                                                 alt text is empty, or a card is in two languages
//        node scripts/build-og.mjs --check --site public
//                                                 also, on the built site: every page names its own
//                                                 card in every format at its true size, the drawn
//                                                 address is the page's own, titles and descriptions
//                                                 are unique, and the site keeps under the size
//                                                 GitHub Pages publishes
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CHECK, ROOT, contentPages, defaultLanguage, identity, languages, local, readJson, readToml, report, t } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';
import { loadGlossary } from './lib/terms.mjs';
import { checkBuiltCard, checkFormats, checkSiteMetadata, siteBytes } from './lib/og-site.mjs';
import { cardOf, checkCard, lostCard, taxonomyPages } from './lib/social.mjs';

const opts = cliArgs({ '--check': true, '--site': '<dir>' }, { derived: true });
const stop = (what) => {
  process.stderr.write(`build-og.mjs: ${what}\n`);
  process.exit(2);
};
if (opts.site && !CHECK) stop('--site is a check of the built site; use it with --check');
const site = opts.site ? resolve(ROOT, opts.site) : null;
if (site && !existsSync(site)) stop(`no built site at ${opts.site}; run npm run build first`);

const me = identity();
const social = readToml('data/social.toml');
const catalogue = readToml('data/projects.toml');
const glossary = loadGlossary(ROOT);
const written = contentPages().filter((page) => page.fm?.extra?.og_image);
// How many pages stand under each section, by its address.
const members = new Map();
for (const { rel, lang } of written) {
  const dir = rel.split('/').slice(0, -1).join('/');
  if (dir && !/^_index\./.test(rel.split('/').at(-1))) {
    const path = `${lang === defaultLanguage() ? '' : `/${lang}`}/${dir}/`;
    members.set(path, (members.get(path) ?? 0) + 1);
  }
}
const FIXED = ['og_pill_live', 'og_pill_supervised', 'hero_hire', 'cases_title'];
const data = {
  social,
  host: me.host,
  author: me.nameIn,
  available: Boolean(readToml('data/cv.toml').hire?.available),
  repos: new Map(readJson('data/recent.json').repos.map((r) => [r.name, r])),
  stacks: new Map(catalogue.projects.map((p) => [p.repo, p.stack])),
  live: catalogue.projects.filter((p) => p.url),
  index: readJson('data/index.json'),
  services: readJson('data/services.json'),
  deliverables: new Map(readToml('data/services.toml').services.map((s) => [s.id, s.deliverables.length])),
  greeting: readJson('data/pf.json'),
  termName: (id, lang) => local(glossary.byId.get(id), 'term', lang) ?? glossary.byId.get(id).term,
  members,
  fixed: new Set(FIXED.map((key) => t(key, defaultLanguage()))),
};

const pages = [...written, ...taxonomyPages(written, { languages: languages() })];
const entries = [...pages.map((page) => cardOf(page, data)), lostCard(data)];
const findings = entries.flatMap((entry) => checkCard(entry, data));

const store = join(ROOT, 'target/social');
const request = join(store, CHECK ? 'check.json' : 'request.json');
mkdirSync(store, { recursive: true });
writeFileSync(request, JSON.stringify({
  formats: social.formats.map(({ id, suffix, width, height, max_bytes }) => ({ id, suffix, width, height, max_bytes })),
  max_total: social.max_total_bytes,
  cards: entries.map((entry) => entry.card),
}));
const run = spawnSync(join(ROOT, 'target/release/social-card'), [request, ...(CHECK ? [] : [join(ROOT, 'static/og'), join(store, 'png')])], { encoding: 'utf8', maxBuffer: 1 << 26 });
if (run.error || run.status === 2) stop(`crates/social-card did not run (npm run core builds it): ${run.error?.message ?? run.stderr}`);
const drawn = JSON.parse(run.stdout);
findings.push(...drawn.findings);

if (site) {
  for (const entry of entries.filter((x) => x.name !== '404')) {
    findings.push(...checkBuiltCard(site, { path: entry.path, address: entry.card.address, image: `og/${entry.name}.png` }, social.formats));
  }
  findings.push(...checkFormats(site, '404.html', 'og/404.png', social.formats), ...checkSiteMetadata(site));
  const bytes = siteBytes(site);
  if (bytes > social.max_site_bytes) findings.push(`the built site is ${bytes} bytes, over the ${social.max_site_bytes} of data/social.toml: GitHub Pages publishes no more than 1 GB`);
}

const said = `${entries.length} cards x ${social.formats.length} formats`;
if (CHECK || findings.length) {
  report(findings, `og: ${said}, every text whole, every fact and alt text filled in, each card in its own language`
    + `${site ? '; every page names its own card in every format, at its size, with its address' : ''}`, 'npm run build draws them; data/social.toml holds the formats');
}
if (!CHECK) {
  writeFileSync(join(ROOT, 'data/social-cards.json'), JSON.stringify({ cards: Object.fromEntries(entries.map(({ name, alt, facts }) => [name, { alt, facts }])) }));
  console.log(`og: ${said}, ${drawn.drawn} drawn now, ${(drawn.bytes / 1e6).toFixed(0)} MB, the largest ${Math.round(drawn.largest / 1024)} kB`);
}
