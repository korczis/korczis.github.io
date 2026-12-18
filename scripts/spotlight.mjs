#!/usr/bin/env node
// The landing's spotlight, measured: reads data/spotlight.toml (which project, which pages, which
// sources), reads each source from the project's own production, and writes data/spotlight.json:
// the served commit, the Open Graph image per language (the og:image of the project's landing) and
// one measured fact per [[facts]] entry (a JSON list counted by a field, or the pages of a sitemap
// under a prefix). Nothing the chapter shows is typed: a fact that measures 0, a missing image or
// an unserved commit is refused and nothing is written, so the landing never shows an empty or
// stale spotlight. check-fresh bounds the file's age like every other measured snapshot.
//
// usage: node scripts/spotlight.mjs           measure and write data/spotlight.json (network)
//        node scripts/spotlight.mjs --check   validate data/spotlight.json against the toml, offline
// The gate (scripts/gates.mjs, spotlight) runs scripts/check-spotlight.mjs with line coverage of
// this file at 100 %.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SELF), '..');
const LANGS = ['en', 'cs'];

// The og:image of an HTML page, or null.
export function ogImage(html) {
  return /<meta\s+property="og:image"\s+content="([^"]+)"/.exec(html)?.[1] ?? null;
}

// One fact from its source's text: { total, by? }.
export function measure(fact, text) {
  if (fact.list) {
    const items = JSON.parse(text)[fact.list];
    if (!Array.isArray(items)) throw new Error(`${fact.id}: ${fact.source} has no array "${fact.list}"`);
    const by = {};
    for (const item of items) by[item[fact.by]] = (by[item[fact.by]] ?? 0) + 1;
    return { total: items.length, by };
  }
  if (fact.prefix) {
    const locs = [...text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
    return { total: locs.filter((loc) => loc.startsWith(fact.prefix) && loc !== fact.prefix).length };
  }
  throw new Error(`${fact.id}: a fact needs either list (JSON) or prefix (sitemap)`);
}

// What is wrong with a spotlight snapshot, given its toml and data/projects.toml: [] when nothing.
export function validate(conf, data, projects) {
  const findings = [];
  if (!projects.some((p) => p.repo === conf.repo)) findings.push(`${conf.repo} is not a project in data/projects.toml`);
  if (data.repo !== conf.repo) findings.push(`data/spotlight.json measures ${data.repo}, the toml names ${conf.repo}`);
  if (!/^[0-9a-f]{40}$/.test(data.revision ?? '')) findings.push(`no served commit (revision ${data.revision})`);
  if (Number.isNaN(Date.parse(data.generated_at))) findings.push(`no measurement time (generated_at ${data.generated_at})`);
  for (const lang of LANGS) {
    if (!/^https:\/\//.test(data.image?.[lang] ?? '')) findings.push(`no Open Graph image for ${lang}`);
    if (data.home?.[lang] !== conf.home[lang] || data.cta?.[lang] !== conf.cta[lang]) findings.push(`home or cta for ${lang} differ from the toml`);
  }
  for (const fact of conf.facts) {
    if (!(data.facts?.[fact.id]?.total > 0)) findings.push(`fact ${fact.id} measured nothing at ${fact.source}`);
  }
  return findings;
}

// Measure the spotlight through get(url) -> text.
export async function derive(conf, get, now) {
  const image = {};
  for (const lang of LANGS) {
    image[lang] = ogImage(await get(conf.home[lang]));
  }
  const facts = {};
  for (const fact of conf.facts) facts[fact.id] = measure(fact, await get(fact.source));
  const revision = (await get(conf.revision)).trim();
  return { generated_at: now.toISOString(), repo: conf.repo, revision, home: conf.home, cta: conf.cta, image, facts };
}

export async function fetchText(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'korczis-hub-spotlight' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res.text();
}

export async function main(argv, { get = fetchText, now = new Date(), root = ROOT } = {}) {
  const opts = cliArgs({ '--check': true }, { argv, file: SELF });
  const conf = parse(readFileSync(join(root, 'data/spotlight.toml'), 'utf8'));
  const { projects } = parse(readFileSync(join(root, 'data/projects.toml'), 'utf8'));
  const out = join(root, 'data/spotlight.json');
  const data = opts.check ? JSON.parse(readFileSync(out, 'utf8')) : await derive(conf, get, now);
  const findings = validate(conf, data, projects);
  for (const f of findings) console.error(`✗ spotlight: ${f}`);
  if (findings.length) return 1;
  if (!opts.check) writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  const counts = conf.facts.map((f) => `${f.id} ${data.facts[f.id].total}`).join(', ');
  console.log(`spotlight: ${data.repo} at ${data.revision.slice(0, 8)}, ${counts}${opts.check ? ', PASS' : ''}`);
  return 0;
}

if (process.argv[1] === SELF) process.exitCode = await main(process.argv.slice(2));
