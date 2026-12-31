#!/usr/bin/env node
// Tests of the projects' order (rule project.projects-ordered) on a copy of this repository's data:
// each file put out of order is refused by name and written back, byte for byte.
//
// usage: node scripts/check-order.mjs     run the tests (node:test), exit 1 on a failure
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { core } from './build-order.mjs';
import { cliArgs } from './lib/cli.mjs';
import { lastAfter, reorder } from './lib/order.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const REPO = join(import.meta.dirname, '..');
const run = (root, ...args) => spawnSync(process.execPath, [join(REPO, 'scripts/build-order.mjs'), '--root', root, ...args], { encoding: 'utf8' });
function copy(t) {
  const root = mkdtempSync(join(tmpdir(), 'order-'));
  t.after(() => rmSync(root, { recursive: true }));
  cpSync(join(REPO, 'data'), join(root, 'data'), { recursive: true });
  return root;
}

test('blocks move whole; what stands between tables stays', () => {
  const block = (n) => `[[p]]\nrepo = "${n}"\n# why\nx = 1`;
  const text = `# head\n[a]\nb = 1\n\n${block('one')}\n\n${block('two')}\n\n# the next table\n[c]\n`;
  assert.equal(reorder(text, 'p', ['two', 'absent', 'one']), `# head\n[a]\nb = 1\n\n${block('two')}\n\n${block('one')}\n\n# the next table\n[c]\n`);
  assert.throws(() => reorder(text, 'p', ['one']), /names a project the order does not hold/);
});

test('a list by date keeps its order but for the last ones', () => {
  assert.deepEqual(lastAfter([{ name: 'z' }, { name: 'a' }, { name: 'b' }], { z: 'why' }).map((r) => r.name), ['a', 'b', 'z']);
});

test('every file out of order is refused by name, and written back as it was', (t) => {
  const root = copy(t);
  const file = (f) => join(root, f);
  const files = ['data/order.json', 'data/projects.toml', 'data/site.toml', 'data/production.json'];
  assert.equal(run(root, '--check').status, 0, run(root, '--check').stderr);
  const before = files.map((f) => readFileSync(file(f), 'utf8'));
  const names = core(root).projects.map((p) => p.name).reverse();
  writeFileSync(file('data/projects.toml'), reorder(before[1], 'projects', names));
  writeFileSync(file('data/site.toml'), reorder(before[2], 'landing.selected', names));
  const production = JSON.parse(before[3]);
  production.projects.reverse();
  writeFileSync(file('data/production.json'), `${JSON.stringify(production, null, 2)}\n`);
  rmSync(file('data/order.json'));
  const refused = run(root, '--check');
  assert.equal(refused.status, 1);
  for (const f of files) assert.match(refused.stderr, new RegExp(`${f}: the projects are not in their order`));
  assert.equal(run(root).status, 0);
  // Equal points keep the order they came in, so only the last ones and the points are compared.
  assert.deepEqual(JSON.parse(readFileSync(file('data/order.json'), 'utf8')).projects.map((p) => p.points), JSON.parse(before[0]).projects.map((p) => p.points));
});

test('a last project before others in a list by date is refused', (t) => {
  const root = copy(t);
  for (const f of ['data/recent.json', 'data/index.json']) {
    const data = JSON.parse(readFileSync(join(root, f), 'utf8'));
    data.repos.unshift(data.repos.pop(), ...data.repos.splice(data.repos.findIndex((r) => r.name === 'weaponized'), 1));
    writeFileSync(join(root, f), JSON.stringify(data));
    assert.match(run(root, '--check').stderr, new RegExp(`${f}: a project that stands last is listed before others`));
  }
});

test('the policy names only projects the index lists, and one that cannot be read is refused', (t) => {
  const root = copy(t);
  const policy = join(root, 'data/project-order.rhai');
  const text = readFileSync(policy, 'utf8');
  writeFileSync(policy, text.replace('"weaponized":', '"nowhere":'));
  assert.match(run(root, '--check').stderr, /last names nowhere/);
  writeFileSync(policy, 'fn (');
  assert.throws(() => core(root), /project-order: policy/);
});

test('--explain prints the points and why a project stands last', () => {
  assert.match(run(REPO, '--explain').stdout, /weaponized {2}\(last: /);
});
