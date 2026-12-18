#!/usr/bin/env node
// Tests of the measured relations between projects (scripts/integrations.mjs) on recorded answers,
// no network: a relation is proven by a line at a commit and links it; a file or text that is gone
// leaves it gone, with no line and no link, and --strict refuses it; a repository that is not
// public, an answer that cannot be read and a wrong declaration write nothing; an edited file is
// refused; the GitHub reader asks for the bare SHA and takes only a 404 for a missing file.
//
// usage: node scripts/check-integrations.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, integrations) runs it under node --test with line coverage of
// scripts/integrations.mjs at 100 %: a line no test runs fails the gate.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { declared, github, linkOf, main, proven, validate } from './integrations.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const SHA = 'a'.repeat(40);
const NOW = new Date('2026-12-18T00:00:00Z');
const EDGE = { from: 'app', to: 'kernel', type: 'library', path: 'Cargo.toml', contains: 'kernel = ', note: 'Uses it.', note_cs: 'Používá ho.' };
const toml = (edges) => edges.map((e) => `[[integrations]]\n${Object.entries(e).map(([k, v]) => `${k} = ${JSON.stringify(v)}`).join('\n')}\n`).join('\n');
const reader = ({ visibility = 'public', text = '[dependencies]\nkernel = "1"\n' } = {}) => ({
  head: async () => ({ visibility, commit: SHA }),
  file: async () => text,
});

function scratch(t, edges = [EDGE], repos = ['app', 'kernel']) {
  const root = mkdtempSync(join(tmpdir(), 'integrations-'));
  t.after(() => rmSync(root, { recursive: true }));
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data/integrations.toml'), toml(edges));
  writeFileSync(join(root, 'data/index.json'), JSON.stringify({ repos: repos.map((name) => ({ name })) }));
  return { root, file: join(root, 'data/integrations.json') };
}

test('a relation is proven by a line at the commit, and --check passes on it', async (t) => {
  const { root, file } = scratch(t);
  assert.equal(await main([], { read: reader(), now: NOW, root }), 0);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(data.generated_at, NOW.toISOString());
  assert.deepEqual(data.integrations, [{
    id: 'app-library-kernel', from: 'app', to: 'kernel', type: 'library', status: 'proven', note: { en: EDGE.note, cs: EDGE.note_cs },
    path: 'Cargo.toml', contains: 'kernel = ', commit: SHA, line: 2, url: `https://github.com/korczis/app/blob/${SHA}/Cargo.toml#L2`,
  }]);
  assert.equal(await main(['--check', '--strict'], { root }), 0);
});

test('a file or a text that is gone leaves the relation gone: shown nowhere, refused by --strict', async (t) => {
  for (const text of [null, 'nothing here']) {
    const { root, file } = scratch(t);
    assert.equal(await main([], { read: reader({ text }), now: NOW, root }), 0);
    const data = JSON.parse(readFileSync(file, 'utf8'));
    assert.deepEqual([data.integrations[0].status, data.integrations[0].line, data.integrations[0].url], ['gone', null, null]);
    assert.deepEqual(proven(data), []);
    assert.equal(await main(['--check'], { root }), 0);
    assert.equal(await main(['--check', '--strict'], { root }), 1);
  }
});

test('a private repository, an unreadable answer or a wrong declaration writes nothing', async (t) => {
  const closed = scratch(t);
  await assert.rejects(main([], { read: reader({ visibility: 'private' }), now: NOW, root: closed.root }), /is not public/);
  const down = scratch(t);
  await assert.rejects(main([], { read: { ...reader(), file: async () => { throw new Error('HTTP 502'); } }, now: NOW, root: down.root }), /502/);
  const wrong = scratch(t, [{ ...EDGE, type: 'friend' }]);
  assert.equal(await main([], { read: reader(), now: NOW, root: wrong.root }), 1);
  for (const { file } of [closed, down, wrong]) assert.equal(existsSync(file), false);
});

test('the declaration is refused for each defect by name', () => {
  const repos = new Set(['app', 'kernel']);
  assert.deepEqual(declared({ integrations: [EDGE] }, repos), []);
  const of = (...edges) => declared({ integrations: edges }, repos).join('\n');
  assert.match(of(EDGE, EDGE), /app-library-kernel is declared twice/);
  assert.match(of({ ...EDGE, to: 'app' }), /does not integrate with itself/);
  assert.match(of({ ...EDGE, to: 'secret' }), /secret has no work page/);
  assert.match(of({ ...EDGE, note_cs: '' }), /no note_cs/);
});

test('an edited measurement is refused', async (t) => {
  const { root, file } = scratch(t);
  await main([], { read: reader(), now: NOW, root });
  const good = JSON.parse(readFileSync(file, 'utf8'));
  const [e] = good.integrations;
  const of = (change, top = {}) => validate({ integrations: [EDGE] }, { ...good, ...top, integrations: [{ ...e, ...change }] }).join('\n');
  assert.equal(of({}), '');
  assert.match(of({}, { generated_at: 'never' }), /no measurement time/);
  assert.match(of({ path: 'x' }), /path differs from the toml/);
  assert.match(of({ note: { en: 'x', cs: 'x' } }), /note differs from the toml/);
  assert.match(of({ commit: 'main' }), /no commit \(main\)/);
  assert.match(of({ url: linkOf(e, SHA, 9) }), /its proof is no line at its commit/);
  assert.match(of({ status: 'gone' }), /is gone and still names a line/);
  assert.match(validate({ integrations: [EDGE] }, { ...good, integrations: [] }).join(), /measures nothing, the toml declares app-library-kernel/);
});

test('the GitHub reader asks for the bare SHA and takes only a 404 for a missing file', () => {
  const asked = [];
  const read = github((args) => {
    asked.push(args.at(-1));
    if (args.at(-1).endsWith('/commits/trunk')) { assert.ok(args.includes('Accept: application/vnd.github.sha')); return `${SHA}\n`; }
    if (args.at(-1).includes('/contents/')) return 'text';
    return JSON.stringify({ visibility: 'public', default_branch: 'trunk' });
  });
  assert.deepEqual(read.head('app'), { visibility: 'public', commit: SHA });
  assert.equal(read.file('app', 'a.toml', SHA), 'text');
  assert.deepEqual(asked, ['repos/korczis/app', 'repos/korczis/app/commits/trunk', `repos/korczis/app/contents/a.toml?ref=${SHA}`]);
  const failing = (stderr) => github(() => { throw Object.assign(new Error('gh failed'), { stderr }); });
  assert.equal(failing('gh: Not Found (HTTP 404)').file('app', 'a', SHA), null);
  assert.throws(() => failing('gh: Bad gateway (HTTP 502)').file('app', 'a', SHA), /gh failed/);
});
