#!/usr/bin/env node
// Carries the stored measurements of a repository over to its new name after GitHub renamed it. The
// snapshots (data/github.json, index.json, recent.json, production.json) and the dossiers know a
// repository by its name, so a new name in data/projects.toml alone would leave it unmeasured until
// the next refresh, and every offline gate red. This changes the identity only (the name, the links to
// the repository, the live address data/projects.toml gives it), never a measured value; run again, it
// finds nothing left to do. The refresh then measures it under the new name.
//
// usage: node scripts/rename-repository.mjs --from <old name> --to <new name>
//          first change the name in data/projects.toml (and data/project-order.rhai), then run this,
//          then npm run derive; exit 1 when data/projects.toml does not list the new name
// scripts/check-moved.mjs runs every line of this file.
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { ROOT, identity } from './lib/derive.mjs';

const SELF = fileURLToPath(import.meta.url);

export function rename(root, owner, from, to) {
  const entry = parse(readFileSync(join(root, 'data/projects.toml'), 'utf8')).projects.find((p) => p.repo === to);
  if (!entry) throw new Error(`data/projects.toml lists no repo = "${to}": change the name there first`);
  const link = new RegExp(`(https://github\\.com/${owner}/)${from.replace(/\./g, '\\.')}(?=["/#?])`, 'g');
  const named = (r) => (r.name === from || r.repo === from ? { ...JSON.parse(JSON.stringify(r).replace(link, `$1${to}`)), ...(r.name === from ? { name: to } : {}), ...(r.repo === from ? { repo: to } : {}) } : r);
  const changed = [];
  const edit = (rel, change) => {
    const was = readFileSync(join(root, rel), 'utf8');
    const now = `${JSON.stringify(change(JSON.parse(was)), null, was.match(/^\{\n( *)/)?.[1] ?? 2)}\n`;
    if (now === was) return;
    writeFileSync(join(root, rel), now);
    changed.push(rel);
  };
  const swap = (list) => list.map((name) => (name === from ? to : name));
  edit('data/github.json', (d) => ({ ...d, projects: Object.fromEntries(Object.entries(d.projects).map(([k, v]) => [k === from ? to : k, v])), timeline: swap(d.timeline) }));
  edit('data/index.json', (d) => ({ ...d, all_repos: d.all_repos.map(named), repos: d.repos.map(named) }));
  edit('data/recent.json', (d) => ({ ...d, repos: d.repos.map(named) }));
  // Production's row keeps the project's display name; its address is the catalogue's.
  edit('data/production.json', (d) => ({ ...d, projects: d.projects.map((p) => (p.repo === from ? { ...named({ ...p, name: null }), name: p.name, url: entry.url } : p)) }));
  const dir = 'data/dossiers';
  if (existsSync(join(root, dir, `${from}.json`))) renameSync(join(root, dir, `${from}.json`), join(root, dir, `${to}.json`));
  for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.json')).sort()) {
    edit(`${dir}/${file}`, (d) => ({ ...named(d), ...(d.related ? { related: swap(d.related) } : {}) }));
  }
  return changed;
}

export function main(argv, { root = ROOT, owner = identity().github } = {}) {
  const opts = cliArgs({ '--from': '<old name>', '--to': '<new name>' }, { argv, file: SELF });
  if (!opts.from || !opts.to) {
    console.error('✗ rename: --from <old name> and --to <new name> are both needed');
    return 2;
  }
  try {
    const changed = rename(resolve(root), owner, opts.from, opts.to);
    console.log(`rename: ${opts.from} is ${opts.to} in ${changed.length} files${changed.length ? ` (${changed.join(', ')}); now npm run derive` : ', nothing left to do'}`);
    return 0;
  } catch (error) {
    console.error(`✗ rename: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] === SELF) process.exitCode = main(process.argv.slice(2));
