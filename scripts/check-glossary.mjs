#!/usr/bin/env node
// Every page is also an article (rule project.pages-are-articles): it has a Markdown body and names
// the glossary terms it builds on (extra.terms). This gate checks, from the files alone:
//   - data/glossary-notes.toml: how every term works and where it stops, in English and Czech;
//   - data/glossary.toml: unique ids, a kind, a definition in English and Czech, an https source;
//   - every content page (outside content/glossary/): a non-empty body and at least one term;
//   - every term a page names exists, and every term is used by at least one page;
//   - article bodies link to the glossary only through @/ links (Zola checks those);
//   - every language and technology the measured data names (repositories' languages, curated
//     stacks, the mined engagements' technologies; scripts/lib/skills.mjs) has a term, so every
//     one has its own page with its evidence. A language only the measurement found (a new
//     repository's) is a warning here, so the refresh still lands, and a failure with --strict,
//     which the daily monitor runs (.github/workflows/monitor.yml).
//
// usage: node scripts/check-glossary.mjs [--strict] [--recent <file>]
//        exit 0 when it all holds, 1 with each finding; --recent judges another measurement than
//        data/recent.json (scripts/check-refusals.mjs plants an unknown language in one)
import { ROOT, contentPages, identity, readJson } from './lib/derive.mjs';
import { linksHome } from './lib/repos.mjs';
import { loadGlossary, noteFindings } from './lib/terms.mjs';
import { loadSources, measuredNames, renderedTerms, unexplained } from './lib/skills.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--strict': true, '--recent': '<file>' });

const g = loadGlossary(ROOT);
const me = identity();
const findings = [];

const seen = new Set();
for (const t of g.terms) {
  if (seen.has(t.id)) findings.push(`data/glossary.toml: duplicate id ${t.id}`);
  seen.add(t.id);
  if (!/^[a-z0-9-]+$/.test(t.id)) findings.push(`data/glossary.toml: id ${t.id} is not a slug`);
  if (!['language', 'technology', 'concept'].includes(t.kind)) findings.push(`data/glossary.toml: ${t.id} has kind ${t.kind}`);
  for (const f of ['term', 'definition', 'definition_cs']) if (!t[f] || t[f].length < (f === 'term' ? 1 : 20)) findings.push(`data/glossary.toml: ${t.id} lacks ${f}`);
  if (!/^https:\/\//.test(t.reference?.url ?? '') || !t.reference?.title) findings.push(`data/glossary.toml: ${t.id} needs a reference with a title and an https url`);
}

findings.push(...noteFindings(g.terms.map((t) => t.id), g.notes));

const sources = loadSources(opts.recent ?? 'data/recent.json');
const missing = unexplained(g, measuredNames(sources));
const owes = ({ name, from }) => `${name} (${from.slice(0, 2).join(', ')}) has no term in data/glossary.toml: add one (or an alias), so it gets its own page`;
findings.push(...missing.written.map(owes));
if (opts.strict) findings.push(...missing.measured.map(owes));
else for (const m of missing.measured) console.warn(`${process.env.GITHUB_ACTIONS ? '::warning::' : '! '}${owes(m)}`);

const used = new Set();
let pages = 0;
// A link to this site written as an absolute URL (or a bare /glossary/ path) escapes Zola's checks.
// Another project's site on the same host is no page of this one.
const sites = readJson('data/index.json').repos.map((r) => r.site).filter(Boolean);
const SELF = new RegExp(`\\]\\((https?:\\/\\/${me.host.replace(/\./g, '\\.')}[^)]*|\\/glossary\\/[^)]*)\\)`, 'g');
for (const { path: rel, fm, body: text } of contentPages()) {
  if (!fm) { findings.push(`${rel}: no TOML front matter, so no article or terms can be checked`); continue; }
  pages += 1;
  const body = text.trim();
  if (rel.startsWith('content/glossary/') && !rel.includes('_index')) continue; // term pages render their definition
  const terms = fm.extra?.terms ?? [];
  if (!body) findings.push(`${rel}: no article body (every page is also an article)`);
  if (!terms.length) findings.push(`${rel}: names no glossary terms (extra.terms)`);
  for (const id of terms) {
    if (!g.byId.has(id)) findings.push(`${rel}: extra.terms names ${id}, which data/glossary.toml does not define`);
    used.add(id);
  }
  for (const [, target] of body.matchAll(SELF)) {
    if (/^https?:/.test(target) && !linksHome(target, me.host, sites)) continue;
    findings.push(`${rel}: link ${target} should be an @/ link, so Zola checks it`);
  }
}
for (const ids of renderedTerms(g, sources).values()) for (const id of ids) used.add(id);
for (const t of g.terms) if (!used.has(t.id)) findings.push(`data/glossary.toml: ${t.id} is used by no page; name it in a page's extra.terms or remove it`);

if (findings.length) {
  for (const f of findings) console.error(`✗ ${f}`);
  console.error(`glossary: ${findings.length} finding(s), FAIL`);
  process.exit(1);
}
console.log(`glossary: ${g.terms.length} terms, ${pages} pages, every page an article with terms, every term used, PASS`);
