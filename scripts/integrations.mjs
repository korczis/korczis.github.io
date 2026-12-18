#!/usr/bin/env node
// Which projects really work together, measured: reads data/integrations.toml (two repositories,
// the kind of the relation, a file and the text that proves it), finds that text on the trunk of
// the repository that uses the other one, and writes data/integrations.json with the commit, the
// line and a permanent link. Only a public repository is read. A relation whose file or text is
// gone is kept as `gone` with no line and no link, and no page, API or text shows it; an answer
// that could not be read stops the run and nothing is written.
//
// usage: node scripts/integrations.mjs            measure and write data/integrations.json (network)
//        node scripts/integrations.mjs --check    validate the file against the toml, offline
//        node scripts/integrations.mjs --check --strict    the same, and fail on a relation that is gone
// The gate (scripts/gates.mjs, integrations) runs scripts/check-integrations.mjs with line coverage
// of this file at 100 %.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';

const SELF = fileURLToPath(import.meta.url);
const ROOT = join(dirname(SELF), '..');
const OWNER = 'korczis';
export const TYPES = ['library', 'service', 'data', 'port'];

export const idOf = (e) => `${e.from}-${e.type}-${e.to}`;
export const linkOf = (e, commit, line) => `https://github.com/${OWNER}/${e.from}/blob/${commit}/${e.path}#L${line}`;

// The relations that are proven, the only ones a page or a projection may show.
export const proven = (data) => data.integrations.filter((e) => e.status === 'proven');

// What is wrong with the declaration itself, given the repositories the site lists: [] when nothing.
export function declared(conf, repos) {
  const findings = [];
  const seen = new Set();
  for (const e of conf.integrations) {
    const id = idOf(e);
    if (seen.has(id)) findings.push(`${id} is declared twice`);
    seen.add(id);
    if (!TYPES.includes(e.type)) findings.push(`${id}: ${e.type} is no type (${TYPES.join(', ')})`);
    if (e.from === e.to) findings.push(`${id}: a repository does not integrate with itself`);
    for (const name of [e.from, e.to]) if (!repos.has(name)) findings.push(`${id}: ${name} has no work page (data/index.json)`);
    for (const key of ['path', 'contains', 'note', 'note_cs']) if (!e[key]) findings.push(`${id}: no ${key}`);
  }
  return findings;
}

// What is wrong with a measured file, given its declaration: [] when nothing.
export function validate(conf, data) {
  const findings = [];
  if (Number.isNaN(Date.parse(data.generated_at))) findings.push(`no measurement time (generated_at ${data.generated_at})`);
  const ids = conf.integrations.map(idOf).join(', ');
  const got = data.integrations.map((e) => e.id).join(', ');
  if (ids !== got) return [...findings, `the file measures ${got || 'nothing'}, the toml declares ${ids}; run npm run integrations`];
  conf.integrations.forEach((want, i) => {
    const e = data.integrations[i];
    for (const key of ['path', 'contains']) if (e[key] !== want[key]) findings.push(`${e.id}: ${key} differs from the toml; run npm run integrations`);
    if (e.note.en !== want.note || e.note.cs !== want.note_cs) findings.push(`${e.id}: note differs from the toml; run npm run integrations`);
    if (!/^[0-9a-f]{40}$/.test(e.commit)) findings.push(`${e.id}: no commit (${e.commit})`);
    if (e.status === 'gone') {
      if (e.line !== null || e.url !== null) findings.push(`${e.id}: is gone and still names a line`);
    } else if (e.status !== 'proven' || !(e.line > 0) || e.url !== linkOf(e, e.commit, e.line)) {
      findings.push(`${e.id}: its proof is no line at its commit`);
    }
  });
  return findings;
}

// Measure every declared relation through read.head(repo) -> { visibility, commit } and
// read.file(repo, path, commit) -> text, or null when the file does not exist at that commit.
export async function derive(conf, read, now) {
  const heads = new Map();
  const integrations = [];
  for (const e of conf.integrations) {
    for (const name of [e.from, e.to]) {
      if (!heads.has(name)) heads.set(name, await read.head(name));
      if (heads.get(name).visibility !== 'public') throw new Error(`${idOf(e)}: a repository of this relation is not public`);
    }
    const { commit } = heads.get(e.from);
    const text = await read.file(e.from, e.path, commit);
    const line = text === null ? 0 : text.split('\n').findIndex((l) => l.includes(e.contains)) + 1;
    integrations.push({
      id: idOf(e), from: e.from, to: e.to, type: e.type, status: line ? 'proven' : 'gone',
      note: { en: e.note, cs: e.note_cs }, path: e.path, contains: e.contains, commit,
      line: line || null, url: line ? linkOf(e, commit, line) : null,
    });
  }
  return { generated_at: now.toISOString(), integrations };
}

const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

// Reads GitHub through the gh command line; only an explicit 404 means that a file is not there.
export function github(gh = runGh) {
  return {
    head: (repo) => {
      const { visibility, default_branch: branch } = JSON.parse(gh(['api', `repos/${OWNER}/${repo}`]));
      // The bare SHA: the full answer carries the commit's whole diff and can exceed the buffer.
      const commit = gh(['api', '-H', 'Accept: application/vnd.github.sha', `repos/${OWNER}/${repo}/commits/${branch}`]).trim();
      return { visibility, commit };
    },
    file: (repo, path, commit) => {
      try {
        return gh(['api', '-H', 'Accept: application/vnd.github.raw+json', `repos/${OWNER}/${repo}/contents/${path}?ref=${commit}`]);
      } catch (error) {
        if (/HTTP 404/.test(String(error.stderr))) return null;
        throw error;
      }
    },
  };
}

export async function main(argv, { read = github(), now = new Date(), root = ROOT } = {}) {
  const opts = cliArgs({ '--check': true, '--strict': true }, { argv, file: SELF });
  const conf = parse(readFileSync(join(root, 'data/integrations.toml'), 'utf8'));
  const index = JSON.parse(readFileSync(join(root, 'data/index.json'), 'utf8'));
  const out = join(root, 'data/integrations.json');
  const wrong = declared(conf, new Set(index.repos.map((r) => r.name)));
  const data = wrong.length ? null : opts.check ? JSON.parse(readFileSync(out, 'utf8')) : await derive(conf, read, now);
  const findings = data ? validate(conf, data) : wrong;
  const gone = data ? data.integrations.filter((e) => e.status === 'gone') : [];
  for (const e of gone) console.error(`${opts.strict ? '✗' : 'warn'} integrations: ${e.id}: ${e.path} no longer proves it; correct or delete it in data/integrations.toml`);
  for (const f of findings) console.error(`✗ integrations: ${f}`);
  if (findings.length || (opts.strict && gone.length)) return 1;
  if (!opts.check) writeFileSync(out, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`integrations: ${proven(data).length} proven, ${gone.length} gone${opts.check ? ', PASS' : ''}`);
  return 0;
}

if (process.argv[1] === SELF) process.exitCode = await main(process.argv.slice(2));
