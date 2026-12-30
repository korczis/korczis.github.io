#!/usr/bin/env node
// Is this work done? Majordomus asks it when a task finishes (gate done, at-finish, .ai/repo/ci/gates.yaml;
// rule fleet.done-means-deployed-and-verified). Work is done when four facts hold for the head:
//   merged     the head is on origin/master
//   served     the build production serves (revision.txt) contains the head
//   verified   the job "Verify production" of the Pages run of that build succeeded
//   released   production shows a version whose tag is on the commit it serves (scripts/version.mjs)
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
import { served as release } from './version.mjs';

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
  const tagged = release(run);
  if (tagged.code !== 0) return answer(tagged.code, tagged.line);
  return answer(0, `done: ${sha.slice(0, 8)} is on master, served by ${served.slice(0, 8)} and verified there, ${tagged.line}`);
}

export const shell = ([cmd, ...args]) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8' });
  return { status: r.status, stdout: r.stdout ?? '' };
};

// The wiring that makes this check matter, read from the files themselves (issue I0005): the gate
// done runs this script at finish, the policy requires publication_current, and Verify production
// opens the site in a real browser. wiring() lists what is broken; an empty list means intact.
const indentOf = (line) => line.search(/\S/);
const meaningful = (line) => line.trim() !== '' && !line.trimStart().startsWith('#');

// The lines from `from` to just before the next meaningful line indented as much or less.
function blockAt(lines, from) {
  const indent = indentOf(lines[from]);
  const end = lines.findIndex((l, j) => j > from && meaningful(l) && indentOf(l) <= indent);
  return lines.slice(from, end < 0 ? undefined : end);
}

// The block whose first line matches `start`, or [] when no line does.
export function block(text, start) {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => start.test(l));
  return at < 0 ? [] : blockAt(lines, at);
}

// Where the block that encloses line `at` starts: the nearest meaningful line above it indented less.
function parentAt(lines, at) {
  let up = at - 1;
  while (up >= 0 && !(meaningful(lines[up]) && indentOf(lines[up]) < indentOf(lines[at]))) up -= 1;
  return up;
}

export function wiring({ gates, policy, pages }) {
  const broken = [];
  const gate = block(gates, /^\s*- id: done\s*$/);
  if (!gate.some((l) => /^\s*at-finish: true\s*$/.test(l))) broken.push('the gate done does not run at finish');
  if (!gate.some((l) => /^\s*runs: node scripts\/done\.mjs\s*$/.test(l))) {
    broken.push('the gate done does not run node scripts/done.mjs');
  }
  const required = block(policy, /^\s*finish_requires:\s*$/);
  if (!required.some((l) => /^\s*- publication_current\s*$/.test(l))) {
    broken.push('the policy does not require publication_current');
  }
  const lines = pages.split('\n');
  const name = lines.findIndex((l) => /^\s*name: Verify production\s*$/.test(l));
  if (name < 0) return [...broken, 'pages.yml has no job Verify production'];
  // The name sits under the job's key (verify:), so the job is the name's enclosing block.
  const jobAt = parentAt(lines, name);
  const job = blockAt(lines, jobAt);
  const jobIndent = indentOf(lines[jobAt]);
  if (job.some((l) => meaningful(l) && indentOf(l) === jobIndent + 2 && /^\s*if:/.test(l))) {
    broken.push('Verify production has a job-level if');
  }
  const audit = job.findIndex((l) => /^\s*run:.*node scripts\/audit-ui\.mjs/.test(l));
  if (audit < 0) return [...broken, 'Verify production does not run the browser audit'];
  const step = blockAt(lines, parentAt(lines, jobAt + audit));
  if (step.some((l) => /^\s*(?:- )?(?:continue-on-error: true|if:)/.test(l))) {
    broken.push('the browser audit step may be skipped or its failure ignored');
  }
  return broken;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === pathToFileURL(SELF).href) {
  const opts = cliArgs({ '--head': '<commit>' });
  const { code, line } = judge(shell, opts.head ?? 'HEAD');
  console.log(line);
  process.exit(code);
}
