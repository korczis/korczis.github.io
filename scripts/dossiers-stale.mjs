#!/usr/bin/env node
// Which repository dossiers to re-mine (rule project.dossiers-inferred), offline, derived from
// data/recent.json (each repository's measured head: the sha of commits[0].url; pushed_at against
// sources.read_at when no commits were read), data/index.json (the originals, without the [index]
// hidden list) and data/dossiers/. A dossier is stale when it is missing or its sources.commit is
// not the measured head, unless every commit since it only refreshed data (its subject is one
// .github/workflows/refresh.yml commits with). scripts/lib/dossiers.mjs says how each case is
// judged. Stale ones come
// most recently active first; then, breadth-first, the dossiers the stale ones name in related
// (depth 1), whose links the re-mining checks. The daily re-mining agent reads this list
// (.ai/repo/workflows/daily-dossiers.md). Policy: [dossiers] in data/projects.toml.
//
// usage: node scripts/dossiers-stale.mjs            the list, as text (exit 0)
//        node scripts/dossiers-stale.mjs --json     the list as JSON: [{ repo, hosts, dossier_commit,
//          read_at, head, head_at, reason, behind, since, days, depth, via? }] (exit 0)
//        node scripts/dossiers-stale.mjs --batch    only the first [dossiers] per_run entries: one run
//        node scripts/dossiers-stale.mjs --check    exit 1 when more than stale_budget dossiers are
//          stale or one is stale longer than stale_max_days (counted to the measurement), else 0;
//          the daily monitor (.github/workflows/monitor.yml) runs it, never the refresh: without
//          --check the script always exits 0, which is how npm run check reports it
//        --root <dir>   read data/ (recent.json, index.json, projects.toml, dossiers/) from another
//          directory (the fixtures under scripts/fixtures/dossiers/)
//        --workflow <file>  read the refresh commit subjects from another workflow file
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { parse } from 'smol-toml';
import { ROOT } from './lib/derive.mjs';
import { batch, refreshSubjects, staleDossiers, verdict } from './lib/dossiers.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--json': true, '--batch': true, '--check': true, '--root': '<dir>', '--workflow': '<file>' });
const absolute = (p) => (isAbsolute(p) ? p : resolve(p));
const base = opts.root ? absolute(opts.root) : ROOT;
const workflow = opts.workflow ? absolute(opts.workflow) : join(ROOT, '.github/workflows/refresh.yml');
const read = (rel) => readFileSync(join(base, rel), 'utf8');

const catalogue = parse(read('data/projects.toml'));
const policy = catalogue.dossiers ?? {};
for (const key of ['stale_budget', 'stale_max_days', 'per_run']) {
  if (!Number.isInteger(policy[key]) || policy[key] < 0) {
    console.error(`✗ data/projects.toml [dossiers] ${key} must be a whole number, is ${policy[key]}`);
    process.exit(1);
  }
}
let ignore;
try {
  ignore = refreshSubjects(readFileSync(workflow, 'utf8'));
} catch (e) {
  console.error(`✗ ${workflow}: ${e.message}`);
  process.exit(1);
}
const dir = join(base, 'data/dossiers');
const dossiers = new Map((existsSync(dir) ? readdirSync(dir) : []).filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))).map((d) => [d.repo, d]));
const result = staleDossiers({
  index: JSON.parse(read('data/index.json')),
  recent: JSON.parse(read('data/recent.json')),
  dossiers,
  hidden: catalogue.index?.hidden ?? [],
  ignore,
});
const entries = opts.batch ? batch(result.entries, policy.per_run) : result.entries;

if (opts.json) {
  console.log(JSON.stringify(entries, null, 2));
  process.exit(0);
}

const stale = result.entries.filter((e) => e.depth === 0);
const short = (sha) => (sha ? sha.slice(0, 12) : '-');
const why = (e) => {
  if (e.reason === 'behind') return `behind by ${e.behind} commit(s)`;
  if (e.reason === 'related') return `named by ${e.via}`;
  return e.reason;
};
console.log(`dossiers: ${result.originals} originals measured at ${result.measuredAt}: ${stale.length} stale, `
  + `${result.current.length} current, ${result['data-only'].length} behind only by data refreshes, `
  + `${result.ahead.length} read after the measurement, `
  + `${result.unmeasured.length} unmeasured`);
for (const e of entries) {
  const age = e.days === null ? '' : `, ${e.days} d`;
  console.log(`  ${e.depth ? '  ' : ''}${e.repo}: ${why(e)} (dossier ${short(e.dossier_commit)}, head ${short(e.head)} at ${e.head_at}${age})`);
}
if (result.ahead.length) console.log(`read after the measurement (the next refresh settles them): ${result.ahead.join(' ')}`);
if (result.unmeasured.length) console.log(`not in data/recent.json (run npm run recent): ${result.unmeasured.join(' ')}`);

if (opts.check) {
  const problems = verdict(result.entries, policy);
  for (const p of problems) console.error(`✗ ${p}`);
  if (problems.length) {
    console.error('dossiers-stale: FAIL; re-mine them (.ai/repo/workflows/daily-dossiers.md) and merge its pull request');
    process.exit(1);
  }
  console.log(`dossiers-stale: ${stale.length} stale within the budget of ${policy.stale_budget}, none older than ${policy.stale_max_days} days, PASS`);
}
