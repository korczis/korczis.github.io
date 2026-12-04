#!/usr/bin/env node
// Tests of scripts/done.mjs (gate done-lib): each of the three facts missing is "not yet" (10), each
// answer that cannot be read is "could not tell" (12), and only all three together are done (0).
//
// usage: node --test scripts/check-done.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { judge, shell } from './done.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const HEAD = 'a'.repeat(40);
const LIVE = 'b'.repeat(40);
// Answers by command; a case overrides the ones it is about.
const replay = (over = {}) => (argv) => {
  const line = argv.join(' ');
  const answers = {
    'git fetch': { status: 0, stdout: '' }, 'git rev-parse': { status: 0, stdout: `${HEAD}\n` },
    'origin/master': { status: 0, stdout: '' }, curl: { status: 0, stdout: `${LIVE}\n` },
    [LIVE.slice(0, 40)]: { status: 0, stdout: '' }, 'runs?head_sha': { status: 0, stdout: '7\n' },
    '/jobs': { status: 0, stdout: 'success\n' }, ...over,
  };
  const key = ['git fetch', 'git rev-parse', 'curl', 'runs?head_sha', '/jobs', 'origin/master', LIVE].find((k) => line.includes(k));
  return answers[key];
};
const cases = [
  ['all three facts hold', {}, 0],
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
];
for (const [name, over, code] of cases) test(`${name}: exit ${code}`, () => assert.equal(judge(replay(over), 'HEAD').code, code));
test('a command that does not exist is an answer, not a crash', () => assert.deepEqual(shell(['no-such-command-here']), { status: null, stdout: '' }));
test('the script itself answers 12 when it has no git to ask', () => {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL('./done.mjs', import.meta.url))], { encoding: 'utf8', env: { ...process.env, PATH: '/nonexistent' } });
  assert.equal(r.status, 12);
  assert.match(r.stdout, /could not tell/);
});
