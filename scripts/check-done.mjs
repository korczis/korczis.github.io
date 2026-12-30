#!/usr/bin/env node
// Tests of scripts/done.mjs (gate done-lib): each of the four facts missing is "not yet" (10), each
// answer that cannot be read is "could not tell" (12), and only all four together are done (0).
//
// usage: node --test scripts/check-done.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { block, judge, shell, wiring } from './done.mjs';
import { readFileSync } from 'node:fs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const HEAD = 'a'.repeat(40);
const LIVE = 'b'.repeat(40);
// Answers by command; a case overrides the ones it is about.
const replay = (over = {}) => (argv) => {
  const line = argv.join(' ');
  const answers = {
    'git fetch': { status: 0, stdout: '' }, 'git rev-parse': { status: 0, stdout: `${HEAD}\n` },
    'origin/master': { status: 0, stdout: '' }, curl: { status: 0, stdout: `${LIVE}\n` },
    'version.json': { status: 0, stdout: JSON.stringify({ version: '1.0.0', level: 'patch', revision: LIVE }) },
    'io/?nocache': { status: 0, stdout: 'data-version="1.0.0"' }, 'ls-remote': { status: 0, stdout: `${LIVE}\tx` },
    [LIVE.slice(0, 40)]: { status: 0, stdout: '' }, 'runs?head_sha': { status: 0, stdout: '7\n' },
    '/jobs': { status: 0, stdout: 'success\n' }, ...over,
  };
  const key = ['git fetch', 'git rev-parse', 'version.json', 'io/?nocache', 'ls-remote', 'curl', 'runs?head_sha', '/jobs', 'origin/master', LIVE].find((k) => line.includes(k));
  return answers[key];
};
const cases = [
  ['all four facts hold', {}, 0],
  ['the fetch fails', { 'git fetch': { status: 128, stdout: '' } }, 12],
  ['the head is no commit', { 'git rev-parse': { status: 128, stdout: '' } }, 12],
  ['git cannot compare with the trunk', { 'origin/master': { status: 128, stdout: '' } }, 12],
  ['the comparison was killed', { 'origin/master': { status: null, stdout: '' } }, 12],
  ['not merged', { 'origin/master': { status: 1, stdout: '' } }, 10],
  ['production does not answer', { curl: { status: 22, stdout: '' } }, 12],
  ['production answers a page, not a commit', { curl: { status: 0, stdout: '<html>' } }, 12],
  ['the served commit is unknown', { [LIVE]: { status: 128, stdout: '' } }, 12],
  ['merged, not served', { [LIVE]: { status: 1, stdout: '' } }, 10],
  ['GitHub lists no runs', { 'runs?head_sha': { status: 1, stdout: '' } }, 12],
  ['GitHub lists no jobs', { '/jobs': { status: 1, stdout: '' } }, 12],
  ['served, verification failed', { '/jobs': { status: 0, stdout: 'failure\n' } }, 10],
  ['served, verification still queued', { '/jobs': { status: 0, stdout: 'queued\n' } }, 10],
  ['served, no run verified it', { 'runs?head_sha': { status: 0, stdout: '' } }, 10],
  ['verified, not tagged', { 'ls-remote': { status: 0, stdout: '' } }, 10],
  ['verified, the version cannot be read', { 'version.json': { status: 28, stdout: '' } }, 12],
];
for (const [name, over, code] of cases) test(`${name}: exit ${code}`, () => assert.equal(judge(replay(over), 'HEAD').code, code));
test('a command that does not exist is an answer, not a crash', () => assert.deepEqual(shell(['no-such-command-here']), { status: null, stdout: '' }));
test('the script itself answers 12 when it has no git to ask', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./done.mjs', import.meta.url))], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
  assert.equal(r.status, 12);
  assert.match(r.stdout, /could not tell/);
});

// The wiring of the check itself (issue I0005), read from the real files, then broken one way at a
// time: each break must be named, so the gate cannot be switched off without this test failing.
const read = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
const real = { gates: read('.ai/repo/ci/gates.yaml'), policy: read('.ai/repo/policy.yaml'), pages: read('.github/workflows/pages.yml') };
const swap = (file, from, to) => {
  assert.ok(real[file].includes(from), `the fixture text is in ${file}: ${from}`);
  return { ...real, [file]: real[file].replace(from, to) };
};
test('the real wiring is intact', () => assert.deepEqual(wiring(real), []));
const AUDIT = 'run: SITE_DIR=site node scripts/audit-ui.mjs';
const breaks = [
  ['the gate stops running at finish', swap('gates', 'at-finish: true', 'at-finish: false'), 'the gate done does not run at finish'],
  ['the gate runs something else', swap('gates', 'runs: node scripts/done.mjs', 'runs: true'), 'the gate done does not run node scripts/done.mjs'],
  ['the gate is gone', swap('gates', '- id: done\n', '- id: gone\n'), 'the gate done does not run at finish'],
  ['the policy drops the requirement', swap('policy', '- publication_current', '- note_present'), 'the policy does not require publication_current'],
  ['the job is renamed', swap('pages', 'name: Verify production', 'name: Verify later'), 'pages.yml has no job Verify production'],
  ['the job is switched off', swap('pages', 'name: Verify production\n', 'name: Verify production\n    if: false\n'), 'Verify production has a job-level if'],
  ['the audit is removed', swap('pages', AUDIT, 'run: echo skipped'), 'Verify production does not run the browser audit'],
  ['the audit may fail', swap('pages', AUDIT, `continue-on-error: true\n        ${AUDIT}`), 'the browser audit step may be skipped or its failure ignored'],
  ['the audit is skipped', swap('pages', AUDIT, `if: false\n        ${AUDIT}`), 'the browser audit step may be skipped or its failure ignored'],
];
for (const [name, files, problem] of breaks) test(`${name}: named`, () => assert.ok(wiring(files).includes(problem), wiring(files).join('; ')));
test('a block that does not exist is empty', () => assert.deepEqual(block('a: 1\n', /^b:/), []));
test('a comment does not end a block', () => assert.deepEqual(block('a:\n  b: 1\n# note\n  c: 2\nd: 3\n', /^a:/), ['a:', '  b: 1', '# note', '  c: 2']));
