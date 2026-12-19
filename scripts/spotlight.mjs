#!/usr/bin/env node
// The landing's spotlight, measured: reads data/spotlight.toml (which project, which pages, which
// sources), reads each source from the project's own production, and writes data/spotlight.json:
// the served commit, the Open Graph image per language (the og:image of the project's landing) and
// one measured fact per [[facts]] entry (a JSON list counted by a field, or the pages of a sitemap
// under a prefix). The image is copied into static/spotlight/ and the landing shows the copy: a
// project that renames or drops its card cannot leave a hole on this page (2026-12-19: Grand Finale
// moved its cards from PNG to JPEG and the landing showed none). The copy is a PNG, as every picture
// of this site (owner order 2026-12-19): while the project serves anything else, the last good copy
// stays with the address it was taken from (image_source), and the run says so. Nothing the chapter
// shows is typed: a fact that measures 0, a missing image or an unserved commit is refused and
// nothing is written, so the landing never shows an empty or stale spotlight. check-fresh bounds the
// file's age like every other measured snapshot.
//
// usage: node scripts/spotlight.mjs           measure and write data/spotlight.json (network)
//        node scripts/spotlight.mjs --check   validate data/spotlight.json and its images against the
//                                             toml, offline
// The gate (scripts/gates.mjs, spotlight) runs scripts/check-spotlight.mjs with line coverage of
// this file at 100 %.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SELF), '..');
const LANGS = ['en', 'cs'];
// Where the copies live: under static/, so the built site serves them at the same path.
const DIR = '/spotlight';

// The og:image of an HTML page, or null.
export function ogImage(html) {
  return /<meta\s+property="og:image"\s+content="([^"]+)"/.exec(html)?.[1] ?? null;
}

// The width and height of a PNG from its IHDR chunk, or null for anything else.
export function pngSize(bytes) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 24 || sig.some((b, i) => bytes[i] !== b)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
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

// What is wrong with a spotlight snapshot, given its toml, data/projects.toml and file(path) -> the
// bytes of one of this site's static files or null: [] when nothing.
export function validate(conf, data, projects, file) {
  const findings = [];
  if (!projects.some((p) => p.repo === conf.repo)) findings.push(`${conf.repo} is not a project in data/projects.toml`);
  if (data.repo !== conf.repo) findings.push(`data/spotlight.json measures ${data.repo}, the toml names ${conf.repo}`);
  if (!/^[0-9a-f]{40}$/.test(data.revision ?? '')) findings.push(`no served commit (revision ${data.revision})`);
  if (Number.isNaN(Date.parse(data.generated_at))) findings.push(`no measurement time (generated_at ${data.generated_at})`);
  if (data.announce_until !== announceUntil(conf)) findings.push(`announce_until ${data.announce_until} is not since + announce_days`);
  for (const lang of LANGS) {
    const image = data.image?.[lang];
    const have = image?.startsWith(`${DIR}/`) ? file(image) : null;
    const size = have && pngSize(have);
    const want = data.image_size?.[lang];
    if (!size) findings.push(`no PNG of the project's Open Graph image for ${lang} (${image ?? 'the landing names none'})`);
    else if (size.width !== want?.width || size.height !== want?.height) findings.push(`${image} is ${size.width}x${size.height}, not the size data/spotlight.json states`);
    if (data.home?.[lang] !== conf.home[lang] || data.cta?.[lang] !== conf.cta[lang]) findings.push(`home or cta for ${lang} differ from the toml`);
  }
  for (const fact of conf.facts) {
    if (!(data.facts?.[fact.id]?.total > 0)) findings.push(`fact ${fact.id} measured nothing at ${fact.source}`);
  }
  return findings;
}

// The last day the hero announces the spotlight: since + announce_days, as YYYY-MM-DD (null when
// the toml gives no valid window, which the validation reports).
export function announceUntil(conf) {
  const since = Date.parse(String(conf.since));
  if (Number.isNaN(since) || !(conf.announce_days > 0)) return null;
  return new Date(since + conf.announce_days * 86400000).toISOString().slice(0, 10);
}

// Measure the spotlight through get(url) -> text and getBytes(url) -> Uint8Array: the snapshot, and
// the images it shows as { path: bytes }. kept(path) is the copy this site has, or null; earlier is
// the snapshot that copy was written with, or null. image_source names where each copy was taken
// from: this run's address, or, for a copy that stays, the address recorded with it, so the file
// never names a picture that is no PNG (gate no-jpeg).
export async function derive(conf, get, now, getBytes, kept, earlier = null) {
  const image = {};
  const image_source = {};
  const image_size = {};
  const files = {};
  for (const lang of LANGS) {
    const source = ogImage(await get(conf.home[lang]));
    const path = `${DIR}/${lang}.png`;
    const served = source ? await getBytes(source) : new Uint8Array();
    const fresh = pngSize(served) !== null;
    if (!fresh) console.warn(`! spotlight: ${source ?? conf.home[lang]} is no PNG; the last copy stays`);
    const bytes = fresh ? served : kept(path);
    if (!bytes) continue;
    image[lang] = path;
    image_size[lang] = pngSize(bytes);
    files[path] = bytes;
    const from = fresh ? source : earlier?.image_source?.[lang];
    if (from) image_source[lang] = from;
  }
  const facts = {};
  for (const fact of conf.facts) facts[fact.id] = measure(fact, await get(fact.source));
  const revision = (await get(conf.revision)).trim();
  const data = {
    generated_at: now.toISOString(), repo: conf.repo, revision, announce_until: announceUntil(conf),
    home: conf.home, cta: conf.cta, image, image_source, image_size, facts,
  };
  return { data, files };
}

async function fetchOk(url) {
  const res = await fetch(url, { headers: { 'user-agent': 'korczis-hub-spotlight' } });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}
export const fetchText = async (url) => (await fetchOk(url)).text();
export const fetchBytes = async (url) => new Uint8Array(await (await fetchOk(url)).arrayBuffer());

export async function main(argv, { get = fetchText, getBytes = fetchBytes, now = new Date(), root = ROOT } = {}) {
  const opts = cliArgs({ '--check': true }, { argv, file: SELF });
  const conf = parse(readFileSync(join(root, 'data/spotlight.toml'), 'utf8'));
  const { projects } = parse(readFileSync(join(root, 'data/projects.toml'), 'utf8'));
  const out = join(root, 'data/spotlight.json');
  const at = (path) => join(root, 'static', path);
  const kept = (path) => (existsSync(at(path)) ? readFileSync(at(path)) : null);
  const earlier = () => (existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : null);
  const { data, files } = opts.check
    ? { data: JSON.parse(readFileSync(out, 'utf8')), files: null }
    : await derive(conf, get, now, getBytes, kept, earlier());
  const findings = validate(conf, data, projects, files ? (path) => files[path] ?? null : kept);
  for (const f of findings) console.error(`✗ spotlight: ${f}`);
  if (findings.length) return 1;
  if (files) {
    mkdirSync(at(DIR), { recursive: true });
    for (const [path, bytes] of Object.entries(files)) writeFileSync(at(path), bytes);
    writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  }
  const counts = conf.facts.map((f) => `${f.id} ${data.facts[f.id].total}`).join(', ');
  console.log(`spotlight: ${data.repo} at ${data.revision.slice(0, 8)}, ${counts}${opts.check ? ', PASS' : ''}`);
  return 0;
}

if (process.argv[1] === SELF) process.exitCode = await main(process.argv.slice(2));
