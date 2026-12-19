#!/usr/bin/env node
// Tests of the landing's spotlight measurement (scripts/spotlight.mjs) on recorded answers, no
// network: the og:image, copied into static/spotlight/ with the size its PNG header states,
// a JSON list counted by a field, sitemap pages under a prefix, the served commit; while the project
// serves no PNG the last copy stays; a source that answers an error, a fact with no list or prefix,
// a JSON without the array, and a snapshot with no image, an image of another site, no commit, a fact
// of 0 or a project the catalogue lacks are each refused, and a refused measurement writes nothing.
// And its age is bounded: scripts/check-fresh.mjs judges data/spotlight.json with every other
// measured snapshot.
//
// usage: node scripts/check-spotlight.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, spotlight) runs it under node --test with line coverage of
// scripts/spotlight.mjs at 100 %: a line no test runs fails the gate.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';
import { announceUntil, fetchBytes, fetchText, main, measure, ogImage, pngSize, validate } from './spotlight.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const HOME = { en: 'https://x.test/p/en/', cs: 'https://x.test/p/' };
const CTA = { en: 'https://x.test/p/en/sim/', cs: 'https://x.test/p/sim/' };
const TOML = `repo = "p"
revision = "https://x.test/p/revision.txt"
since = 2026-12-01
announce_days = 30
[home]
en = "${HOME.en}"
cs = "${HOME.cs}"
[cta]
en = "${CTA.en}"
cs = "${CTA.cs}"
[[facts]]
id = "connectors"
source = "https://x.test/p/c.json"
list = "connectors"
by = "status"
[[facts]]
id = "scenarios"
source = "https://x.test/p/sitemap.xml"
prefix = "https://x.test/p/en/sim/"
`;
const SHA = 'a'.repeat(40);
const page = (lang) => `<head><meta property="og:image" content="https://x.test/p/${lang}.png"></head>`;
const ANSWERS = {
  [HOME.en]: page('en'),
  [HOME.cs]: page('cs'),
  'https://x.test/p/c.json': JSON.stringify({ connectors: [{ status: 'simulated' }, { status: 'simulated' }, { status: 'proposed' }] }),
  'https://x.test/p/sitemap.xml': '<urlset><url><loc>https://x.test/p/en/sim/</loc></url><url><loc> https://x.test/p/en/sim/a/ </loc></url><url><loc>https://x.test/p/en/other/</loc></url></urlset>',
  'https://x.test/p/revision.txt': `${SHA}\n`,
};

function scratch({ projects = 'p' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'spotlight-'));
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data/spotlight.toml'), TOML);
  writeFileSync(join(root, 'data/projects.toml'), `[[projects]]\nrepo = "${projects}"\n`);
  return root;
}
// A PNG header of 1200 x 630 (signature, IHDR length and type, width, height).
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 176, 0, 0, 2, 118]);
const JPEG = new Uint8Array([255, 216, 255, 224, 0, 4]);
const getBytes = async () => PNG;
const get = (answers) => async (url) => {
  if (!(url in answers)) throw new Error(`${url} answered 404`);
  return answers[url];
};
const NOW = new Date('2026-12-18T00:00:00Z');

test('measures the image, the facts and the commit, and writes them; --check then passes', async () => {
  const root = scratch();
  assert.equal(await main([], { get: get(ANSWERS), getBytes, now: NOW, root }), 0);
  const data = JSON.parse(readFileSync(join(root, 'data/spotlight.json'), 'utf8'));
  assert.deepEqual(data.facts, { connectors: { total: 3, by: { simulated: 2, proposed: 1 } }, scenarios: { total: 1 } });
  assert.deepEqual(data.image, { en: '/spotlight/en.png', cs: '/spotlight/cs.png' });
  assert.deepEqual(data.image_source, { en: 'https://x.test/p/en.png', cs: 'https://x.test/p/cs.png' });
  assert.deepEqual(data.image_size, { en: { width: 1200, height: 630 }, cs: { width: 1200, height: 630 } });
  assert.deepEqual(new Uint8Array(readFileSync(join(root, 'static/spotlight/cs.png'))), PNG);
  assert.equal(data.revision, SHA);
  assert.equal(data.generated_at, NOW.toISOString());
  assert.equal(data.announce_until, '2026-12-31');
  assert.equal(await main(['--check'], { root }), 0);
  rmSync(root, { recursive: true });
});

test('while the project serves no PNG the last copy stays, and without a copy nothing is written', async () => {
  const root = scratch();
  const file = join(root, 'data/spotlight.json');
  const measured = (bytes, answers = ANSWERS) => main([], { get: get(answers), getBytes: async () => bytes, now: NOW, root });
  assert.equal(await measured(JPEG), 1);
  assert.equal(existsSync(file), false);
  assert.equal(await measured(PNG), 0);
  const taken = JSON.parse(readFileSync(file, 'utf8')).image_source;
  // The project moves its card to another address that serves no PNG: the copy and the address it
  // was taken from stay, and the snapshot never names the new picture.
  const moved = { ...ANSWERS, [HOME.en]: '<meta property="og:image" content="https://x.test/p/moved-en">' };
  assert.equal(await measured(JPEG, moved), 0);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).image_source, taken);
  assert.doesNotMatch(readFileSync(file, 'utf8'), /moved-en/);
  assert.deepEqual(readdirSync(join(root, 'static/spotlight')).sort(), ['cs.png', 'en.png']);
  assert.equal(await main(['--check'], { root }), 0);
  // A copy kept from a snapshot that recorded no address names none.
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), image_source: {} }));
  assert.equal(await measured(JPEG, moved), 0);
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).image_source, {});
  rmSync(root, { recursive: true });
});

test('--check refuses an image of another site, a missing copy and a size that is not its own', async () => {
  const root = scratch();
  await main([], { get: get(ANSWERS), getBytes, now: NOW, root });
  const file = join(root, 'data/spotlight.json');
  const good = JSON.parse(readFileSync(file, 'utf8'));
  for (const wrong of [
    { image: { ...good.image, en: 'https://x.test/p/en.png' } },
    { image_size: { ...good.image_size, cs: { width: 1200, height: 600 } } },
    { image_size: undefined },
  ]) {
    writeFileSync(file, JSON.stringify({ ...good, ...wrong }));
    assert.equal(await main(['--check'], { root }), 1);
  }
  writeFileSync(file, JSON.stringify(good));
  assert.equal(await main(['--check'], { root }), 0);
  rmSync(join(root, 'static/spotlight/en.png'));
  assert.equal(await main(['--check'], { root }), 1);
  rmSync(root, { recursive: true });
});

test('a fact that measures nothing, a missing image or an unserved commit writes nothing', async () => {
  for (const broken of [
    { 'https://x.test/p/c.json': JSON.stringify({ connectors: [] }) },
    { [HOME.cs]: '<head></head>' },
    { 'https://x.test/p/revision.txt': 'not found' },
  ]) {
    const root = scratch();
    assert.equal(await main([], { get: get({ ...ANSWERS, ...broken }), getBytes, now: NOW, root }), 1);
    assert.equal(existsSync(join(root, 'data/spotlight.json')), false);
    rmSync(root, { recursive: true });
  }
});

test('--check refuses a snapshot of another project, an unknown project, or edited pages', async () => {
  const root = scratch();
  await main([], { get: get(ANSWERS), getBytes, now: NOW, root });
  const file = join(root, 'data/spotlight.json');
  const good = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...good, repo: 'q', generated_at: 'never', announce_until: '2027-01-01', cta: { ...good.cta, cs: 'x' } }));
  assert.equal(await main(['--check'], { root }), 1);
  const conf = { repo: 'p', home: HOME, cta: CTA, facts: [], since: '2026-12-01', announce_days: 30 };
  assert.deepEqual(validate(conf, good, [{ repo: 'other' }], () => PNG), ['p is not a project in data/projects.toml']);
  assert.match(validate(conf, { ...good, image: undefined, home: undefined }, [{ repo: 'p' }], () => null).join('\n'), /Open Graph image for en \(the landing names none\)/);
  rmSync(root, { recursive: true });
});

test('a source must answer, a fact needs list or prefix, a JSON list must be an array', async () => {
  await assert.rejects(main([], { get: get({}), getBytes, now: NOW, root: scratch() }), /answered 404/);
  assert.throws(() => measure({ id: 'x', source: 's' }, ''), /either list \(JSON\) or prefix/);
  assert.throws(() => measure({ id: 'x', source: 's', list: 'items' }, '{}'), /has no array "items"/);
  assert.equal(ogImage('<p>no meta</p>'), null);
  assert.equal(pngSize(new Uint8Array([1, 2, 3])), null);
  assert.equal(pngSize(new Uint8Array(24)), null);
  assert.equal(pngSize(JPEG), null);
  assert.equal(announceUntil({ since: 'never', announce_days: 30 }), null);
  assert.equal(announceUntil({ since: '2026-12-01', announce_days: 0 }), null);
});

test('fetchText returns the body of a 200 and refuses any other status', async () => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => ({
    ok: url.endsWith('/ok'), status: url.endsWith('/ok') ? 200 : 503, text: async () => 'body', arrayBuffer: async () => PNG.buffer,
  });
  try {
    assert.equal(await fetchText('https://x.test/ok'), 'body');
    assert.deepEqual(pngSize(await fetchBytes('https://x.test/ok')), { width: 1200, height: 630 });
    await assert.rejects(fetchText('https://x.test/down'), /answered 503/);
  } finally {
    globalThis.fetch = real;
  }
});

test('the spotlight ages like every other snapshot: check-fresh names it when it is too old', () => {
  const script = join(dirname(fileURLToPath(import.meta.url)), 'check-fresh.mjs');
  const run = (hours) => spawnSync(process.execPath, [script], { encoding: 'utf8', env: { ...process.env, MAX_HOURS: hours } });
  const fresh = run('1e9');
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.match(fresh.stdout, /data\/spotlight\.json, .*measured within 1000000000 h, PASS/);
  const stale = run('1e-9');
  assert.equal(stale.status, 1);
  assert.match(stale.stderr, /✗ data\/spotlight\.json: measured /);
  assert.equal(run('0').status, 2);
});
