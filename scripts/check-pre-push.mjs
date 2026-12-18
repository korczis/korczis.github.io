#!/usr/bin/env node
// Tests of the pre-push hook (.githooks/pre-push) in a scratch repository, with majordomus and npm
// replaced by recorders: a push of any branch runs the gates CI runs, once, and a push of master the
// owner's local ones as well; a failing gate or a
// refused finish refuses the push, and a deletion, a tag or a branch other than the one checked out
// runs none (CI judges that one).
//
// usage: node scripts/check-pre-push.mjs     run the tests (node:test), exit 1 on a failure
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', '.githooks', 'pre-push');
const ZERO = '0'.repeat(40);
const dir = mkdtempSync(join(tmpdir(), 'pre-push-'));
after(() => rmSync(dir, { recursive: true, force: true }));
// A hook of a linked worktree hands its GIT_DIR down: without this the scratch commits would land
// in the real repository.
const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_')));

const bin = join(dir, 'bin');
const log = join(dir, 'log');
mkdirSync(bin);
for (const name of ['majordomus', 'npm']) {
  const file = join(bin, name);
  writeFileSync(file, `#!/bin/sh\necho "${name} $*" >> "${log}"\nexit "\${${name.toUpperCase()}_EXIT:-0}"\n`);
  chmodSync(file, 0o755);
}
const repo = join(dir, 'repo');
const git = (...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@x.test', '-c', 'commit.gpgsign=false', ...args], { cwd: repo, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};
mkdirSync(repo);
git('init', '-q', '-b', 'feature/x');
git('commit', '-q', '--allow-empty', '-m', 'one');
const OLD = git('rev-parse', 'HEAD');
git('commit', '-q', '--allow-empty', '-m', 'two');
const HEAD = git('rev-parse', 'HEAD');

// Push the given [local sha, remote ref] pairs; what ran, in order, is in `ran`.
function push(refs, extra = {}) {
  rmSync(log, { force: true });
  const r = spawnSync(HOOK, ['origin', 'https://x.test/r.git'], {
    cwd: repo, encoding: 'utf8', env: { ...env, ...extra, PATH: `${bin}${delimiter}${env.PATH}` },
    input: refs.map(([sha, ref]) => `refs/heads/local ${sha} ${ref} ${ZERO}\n`).join(''),
  });
  return { status: r.status, err: r.stderr, ran: existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n') : [] };
}
const FINISH = 'majordomus finish --check';
const FULL = 'npm run --silent verify -- --fast';
const VERIFY = `${FULL} --ci`;

test('a branch runs the gates CI runs, master every local one', () => {
  for (const [ref, ran] of [['refs/heads/feature/x', VERIFY], ['refs/heads/master', FULL]]) {
    const r = push([[HEAD, ref]]);
    assert.equal(r.status, 0, r.err);
    assert.deepEqual(r.ran, [FINISH, ran], ref);
  }
});

test('one commit pushed to two refs is judged once', () => {
  assert.deepEqual(push([[HEAD, 'refs/heads/feature/x'], [HEAD, 'refs/heads/feature/y']]).ran, [FINISH, VERIFY]);
  assert.deepEqual(push([[HEAD, 'refs/heads/feature/x'], [HEAD, 'refs/heads/master']]).ran, [FINISH, FULL]);
});

test('a failing gate and a refused finish each refuse the push', () => {
  const gate = push([[HEAD, 'refs/heads/feature/x']], { NPM_EXIT: '1' });
  assert.equal(gate.status, 1);
  assert.match(gate.err, /a gate failed; nothing was pushed/);
  const finish = push([[HEAD, 'refs/heads/feature/x']], { MAJORDOMUS_EXIT: '3' });
  assert.equal(finish.status, 3);
  assert.deepEqual(finish.ran, [FINISH]);
});

test('a deletion and a tag run no gate', () => {
  for (const [sha, ref] of [[ZERO, 'refs/heads/feature/x'], [ZERO, 'refs/heads/master'], [HEAD, 'refs/tags/v1']]) {
    const r = push([[sha, ref]]);
    assert.equal(r.status, 0, r.err);
    assert.deepEqual(r.ran, [FINISH], ref);
  }
});

test('a commit that is not checked out: master is refused, a branch is left to CI by name', () => {
  const master = push([[OLD, 'refs/heads/master']]);
  assert.equal(master.status, 1);
  assert.match(master.err, /check out what you deploy/);
  const branch = push([[OLD, 'refs/heads/feature/x']]);
  assert.equal(branch.status, 0, branch.err);
  assert.deepEqual(branch.ran, [FINISH]);
  assert.match(branch.err, /feature\/x .*not checked out here; CI judges it/);
});
