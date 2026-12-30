#!/usr/bin/env node
// Puts the projects in their order (rule project.projects-ordered): the most finished and most
// interesting first, the ones that divide readers last. data/project-order.rhai is the policy and
// crates/project-order orders by it; this script measures the facts, writes data/order.json, and moves
// the [[projects]] blocks of data/projects.toml, the [[landing.selected]] blocks of data/site.toml
// and the rows of data/production.json, which every page, feed and JSON file reads in file order.
// Lists by date take the last ones to their end where they are made (scripts/fetch-recent.mjs,
// scripts/fetch-index.mjs). It needs the binary: node scripts/build-core.mjs --native.
//
// usage: node scripts/build-order.mjs            write the order
//        node scripts/build-order.mjs --check    exit 1 when a file is not in it
//        node scripts/build-order.mjs --explain  print every project's points, change nothing
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'smol-toml';
import { cliArgs } from './lib/cli.mjs';
import { lastAfter, reorder } from './lib/order.mjs';

const REPO = join(import.meta.dirname, '..');

// What the policy is asked about: one row per project of the catalogue.
export function facts(root) {
  const read = (f) => readFileSync(join(root, f), 'utf8');
  const json = (f) => JSON.parse(read(f));
  const selected = parse(read('data/site.toml')).landing.selected.map((s) => s.repo);
  const spotlight = parse(read('data/spotlight.toml')).repo;
  const posts = Object.values(json('data/posts.json').posts);
  const index = json('data/index.json').repos;
  return parse(read('data/projects.toml')).projects.map((p) => {
    const file = `data/dossiers/${p.repo}.json`;
    const dossier = existsSync(join(root, file)) ? json(file) : null;
    return {
      name: p.repo,
      live: Boolean(p.url),
      verified: Boolean(p.url && p.verify),
      supervised: index.find((r) => r.name === p.repo)?.supervised === true,
      confident: dossier?.confidence === 'high',
      featured: p.featured,
      selected: selected.includes(p.repo),
      spotlight: spotlight === p.repo,
      highlights: dossier?.highlights.length ?? 0,
      posts: posts.filter((x) => x.works.includes(p.repo)).length,
    };
  });
}

export function core(root, args = []) {
  const run = spawnSync(join(REPO, 'target/release/project-order'), [join(root, 'data/project-order.rhai'), ...args], { input: JSON.stringify(facts(root)), encoding: 'utf8' });
  if (run.error || run.status !== 0) throw new Error(run.error ? `${run.error.message}: run node scripts/build-core.mjs --native` : run.stderr.trim());
  return JSON.parse(run.stdout);
}

if (process.argv[1] === import.meta.filename) {
  const opts = cliArgs({ '--check': true, '--explain': true, '--root': '<dir>' }, { derived: true });
  const root = opts.root ?? REPO;
  const read = (f) => readFileSync(join(root, f), 'utf8');
  const order = core(root);
  const names = order.projects.map((p) => p.name);
  if (opts.explain) {
    for (const p of order.projects) console.log(`${p.points.toFixed(1).padStart(5)}  ${p.name}${p.name in order.last ? `  (last: ${order.last[p.name]})` : ''}`);
    process.exit(0);
  }
  const index = JSON.parse(read('data/index.json')).repos;
  const findings = Object.keys(order.last).filter((n) => !index.some((r) => r.name === n)).map((n) => `data/project-order.rhai: last names ${n}, which data/index.json does not list`);
  const production = JSON.parse(read('data/production.json'));
  production.projects.sort((a, b) => names.indexOf(a.repo) - names.indexOf(b.repo));
  const files = {
    'data/order.json': `${JSON.stringify({ schema: 'korczis-hub-order/v1', ...order }, null, 2)}\n`,
    'data/projects.toml': reorder(read('data/projects.toml'), 'projects', names),
    'data/site.toml': reorder(read('data/site.toml'), 'landing.selected', names),
    'data/production.json': `${JSON.stringify(production, null, 2)}\n`,
  };
  for (const [file, text] of Object.entries(files)) {
    if (existsSync(join(root, file)) && text === read(file)) continue;
    if (opts.check) findings.push(`${file}: the projects are not in their order`);
    else writeFileSync(join(root, file), text);
  }
  for (const file of opts.check ? ['data/recent.json', 'data/index.json'] : []) {
    const listed = JSON.parse(read(file)).repos.map((r) => r.name);
    if (listed.join() !== lastAfter(listed, order.last, (n) => n).join()) findings.push(`${file}: a project that stands last is listed before others`);
  }
  for (const f of findings) console.error(`✗ order: ${f}`);
  console.log(`order: ${names.length} projects, ${Object.keys(order.last).length} last, ${findings.length ? 'FAIL' : opts.check ? 'PASS' : 'written'}`);
  process.exitCode = findings.length ? 1 : 0;
}
