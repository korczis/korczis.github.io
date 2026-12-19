#!/usr/bin/env node
// Tests of the screens measurement (scripts/screens.mjs) on recorded answers, no network: a
// project's list is read, each picture of both modes is copied into static/screens/<repo>/ and
// data/screens.json records it; a list not served yet records the project with no screens; a list
// that answers another error, a screen without a name, words or a PNG of its folder, a picture
// that is no PNG, a recorded project the catalogue lacks or names otherwise, and a copied picture
// that is gone are each refused, and a refused measurement writes nothing.
//
// usage: node scripts/check-screens.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, screens-lib) runs it under node --test with line coverage of
// scripts/screens.mjs at 100 %: a line no test runs fails the gate.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { fetchAnswer, fetchBytes, isPng, judgeList, main, pngSize, served, validate } from './screens.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const LIST = 'https://x.test/p/figures/screens.json';
// A PNG's signature and the start of its header: 1280 by 900.
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 5, 0, 0, 0, 3, 0x84]);
const SCREENS = { screens: [{ name: 'app-scan', alt: 'A scan, planned', light: 'app-scan-light.png', dark: 'app-scan-dark.png' }] };
const NOW = new Date('2026-12-19T12:00:00Z');
const TOML = `[[projects]]
repo = "p"
name = "P"
screens = "${LIST}"

[[projects]]
repo = "q"
name = "Q"
`;

const get = (answers) => async (url) => answers[url] ?? { status: 404, text: '' };
const getBytes = async () => PNG;
function scratch(toml = TOML) {
  const root = mkdtempSync(join(tmpdir(), 'screens-'));
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data/projects.toml'), toml);
  return root;
}
const served200 = { [LIST]: { status: 200, text: JSON.stringify(SCREENS) } };

test('a list is measured: both modes copied, recorded with where and when, and judged again offline', async () => {
  const root = scratch();
  mkdirSync(join(root, 'static/screens/gone'), { recursive: true });
  writeFileSync(join(root, 'static/screens/gone/old.png'), PNG);
  assert.equal(await main([], { get: get(served200), getBytes, now: NOW, root }), 0);
  const data = JSON.parse(readFileSync(join(root, 'data/screens.json'), 'utf8'));
  assert.equal(data.generated_at, NOW.toISOString());
  assert.deepEqual(data.projects.p, {
    source: LIST, status: 200,
    screens: [{ name: 'app-scan', alt: 'A scan, planned', light: 'screens/p/app-scan-light.png', dark: 'screens/p/app-scan-dark.png', width: 1280, height: 900 }],
  });
  assert.ok(isPng(readFileSync(join(root, 'static/screens/p/app-scan-dark.png'))));
  assert.ok(!existsSync(join(root, 'static/screens/gone')), 'a project that publishes nothing any longer leaves nothing');
  assert.equal(await main(['--check'], { root }), 0);
  rmSync(join(root, 'static/screens/p/app-scan-light.png'));
  assert.equal(await main(['--check'], { root }), 1);
});

test('a list not served yet records the project with no screens, and that passes', async () => {
  const root = scratch();
  assert.equal(await main([], { get: get({}), getBytes, now: NOW, root }), 0);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'data/screens.json'), 'utf8')).projects.p, { source: LIST, status: 404, screens: [] });
  assert.equal(await main(['--check'], { root }), 0);
});

test('no project names screens: nothing measured, and that is said', async () => {
  assert.equal(await main([], { get: get({}), getBytes, now: NOW, root: scratch('[[projects]]\nrepo = "q"\nname = "Q"\n') }), 0);
});

test('a refused measurement writes nothing', async () => {
  const cases = [
    { [LIST]: { status: 503, text: '' } },
    { [LIST]: { status: 200, text: '{}' } },
    { [LIST]: { status: 200, text: JSON.stringify({ screens: [{ name: 'Bad Name', alt: ' ', light: '../x.png', dark: 'x.jpg' }] }) } },
  ];
  for (const answers of cases) {
    const root = scratch();
    assert.equal(await main([], { get: get(answers), getBytes, now: NOW, root }), 1);
    assert.ok(!existsSync(join(root, 'data/screens.json')));
  }
  const root = scratch();
  assert.equal(await main([], { get: get(served200), getBytes: async () => new Uint8Array([0xff, 0xd8, 0xff]), now: NOW, root }), 1);
  assert.ok(!existsSync(join(root, 'static/screens')));
});

test('a list is judged screen by screen', () => {
  assert.deepEqual(judgeList('p', null), ['p: the list has no "screens" array']);
  assert.deepEqual(judgeList('p', { screens: [null] }), [
    'p: screen 1 has no name of letters, digits and dashes',
    'p: screen 1 has no words for a reader who cannot see it',
    'p: screen 1 names no PNG of its folder for light',
    'p: screen 1 names no PNG of its folder for dark',
  ]);
  assert.deepEqual(judgeList('p', SCREENS), []);
  assert.equal(served('p', 'a.png'), 'screens/p/a.png');
  assert.equal(isPng(null), false);
  assert.deepEqual(pngSize(PNG), { width: 1280, height: 900 });
});

test('a record is judged against the catalogue: another source, a project it lacks, no time', () => {
  const projects = [{ repo: 'p', screens: LIST }];
  assert.deepEqual(validate({ projects: { r: { source: LIST, screens: [] } } }, projects, () => PNG), [
    'no measurement time (generated_at)',
    `p: the catalogue names ${LIST}, data/screens.json measured nothing`,
    'r: measured, but the catalogue names no screens for it',
  ]);
});

test('the network helpers answer a status and the bytes of a 200, and refuse a picture that is not there', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: url.endsWith('/ok'), status: url.endsWith('/ok') ? 200 : 404, text: async () => 'body', arrayBuffer: async () => PNG.buffer,
  });
  try {
    assert.deepEqual(await fetchAnswer('https://x.test/ok'), { status: 200, text: 'body' });
    assert.deepEqual(await fetchAnswer('https://x.test/gone'), { status: 404, text: '' });
    assert.ok(isPng(await fetchBytes('https://x.test/ok')));
    await assert.rejects(fetchBytes('https://x.test/gone'), /answered 404/);
  } finally {
    globalThis.fetch = real;
  }
});
