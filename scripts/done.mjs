#!/usr/bin/env node
// Is this work done? Majordomus asks it when a task finishes (gate done, at-finish, .ai/repo/ci/gates.yaml;
// rule fleet.done-means-deployed-and-verified). Work is done when three facts hold for the head:
//   merged     the head is on origin/master
//   served     the build production serves (revision.txt) contains the head
//   verified   the job "Verify production" of the Pages run of that build succeeded
// A later landing that contains the head counts: containment is asked, not equality.
//
// usage: node scripts/done.mjs             exit 0 done, 10 not yet, 12 could not tell
//        node scripts/done.mjs --head <commit>   ask about another commit than HEAD
// Tests: scripts/check-done.mjs (gate done-lib) runs judge() on recorded answers.
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

const SELF = join(ROOT, 'scripts/done.mjs');
export const SITE = 'https://korczis.github.io/revision.txt';
export const REPO = 'korczis/korczis.github.io';
const SHA = /^[0-9a-f]{40}$/;

// run(argv) answers { status, stdout }; every fact is read through it, so tests replay answers.
export function judge(run, head) {
  const answer = (code, line) => ({ code, line });
  const contains = (older, newer) => run(['git', 'merge-base', '--is-ancestor', older, newer]).status;
  if (run(['git', 'fetch', '--quiet', 'origin', 'master']).status !== 0) return answer(12, 'could not tell: git fetch failed');
  const rev = run(['git', 'rev-parse', '--verify', `${head}^{commit}`]);
  if (rev.status !== 0) return answer(12, `could not tell: ${head} is no commit here`);
  const sha = rev.stdout.trim();
  const merged = contains(sha, 'origin/master');
  if (merged > 1 || merged === null) return answer(12, 'could not tell: git could not compare the head with origin/master');
  if (merged === 1) return answer(10, `not yet: ${sha.slice(0, 8)} is not on origin/master`);
  const page = run(['curl', '-fsS', '-m', '30', `${SITE}?nocache=${sha}`]);
  const served = page.stdout.trim();
  if (page.status !== 0 || !SHA.test(served)) return answer(12, 'could not tell: revision.txt gave no commit');
  const has = contains(sha, served);
  if (has > 1 || has === null) return answer(12, `could not tell: the served ${served.slice(0, 8)} is unknown here`);
  if (has === 1) return answer(10, `not yet: production serves ${served.slice(0, 8)}, which does not contain ${sha.slice(0, 8)}`);
  const runs = run(['gh', 'api', `repos/${REPO}/actions/workflows/pages.yml/runs?head_sha=${served}`, '--jq', '.workflow_runs[].id']);
  if (runs.status !== 0) return answer(12, 'could not tell: GitHub did not list the Pages runs');
  const verdicts = [];
  for (const id of runs.stdout.split('\n').filter(Boolean)) {
    const jobs = run(['gh', 'api', `repos/${REPO}/actions/runs/${id}/jobs`, '--jq', '.jobs[] | select(.name == "Verify production") | .conclusion // .status']);
    if (jobs.status !== 0) return answer(12, `could not tell: GitHub did not list the jobs of run ${id}`);
    verdicts.push(...jobs.stdout.split('\n').filter(Boolean));
  }
  if (!verdicts.includes('success')) return answer(10, `not yet: Verify production of ${served.slice(0, 8)} is ${verdicts.join(', ') || 'missing'}`);
  return answer(0, `done: ${sha.slice(0, 8)} is on master, served by ${served.slice(0, 8)} and verified there`);
}

export const shell = ([cmd, ...args]) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout ?? '' };
};

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === pathToFileURL(SELF).href) {
  const opts = cliArgs({ '--head': '<commit>' });
  const { code, line } = judge(shell, opts.head ?? 'HEAD');
  console.log(line);
  process.exit(code);
}
