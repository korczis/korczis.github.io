#!/usr/bin/env node
// Tests of what makes every page checkable (rules project.pages-are-papers, project.rust-core): the
// tag profiles, the explained terms, the local server and the benchmark ledger, with a property for each statement.
// The depth of a page is tested in crates/page-depth/tests.
//
// usage: node --test scripts/check-papers.mjs
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test, { after } from 'node:test';
import * as fc from 'fast-check';
import { judge, median, save } from './bench.mjs';
import { cliArgs } from './lib/cli.mjs';
import { kindOf, profiles } from './lib/tags.mjs';
import { NOTE_WORDS, noteFindings } from './lib/terms.mjs';
import { serve } from './serve.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const page = (rel, tags, extra = {}, rest = {}) => ({ rel, lang: 'en', fm: { title: rel, taxonomies: { tags }, extra, ...rest } });

test('a tag knows its pages, its newest, its company and its terms', () => {
  const pages = [
    page('work/a.md', ['Rust', 'Web', 'Web'], { terms: ['commit', 'rust-lang'] }, { updated: '2026-02-01T10:00:00Z' }),
    page('blog/b.md', ['Rust'], { terms: ['commit'] }, { date: '2026-03-01' }),
    page('glossary/rust-lang.md', ['Term'], { term: 'rust-lang', aliases: ['Rust'] }, { title: 'Rust (language)' }),
    page('about.md', ['Web']), { rel: 'raw.md', lang: 'en', fm: null }, page('work/c.md', undefined),
  ];
  const { en, cs } = profiles(pages, ['en', 'cs']);
  assert.deepEqual(cs, {});
  assert.deepEqual(Object.keys(en), ['Rust', 'Term', 'Web']);
  assert.deepEqual(en.Rust, { pages: 2, projects: 1, posts: 1, terms: 0, others: 0, newest: { file: 'blog/b.md', day: '2026-03-01' }, with: [{ name: 'Web', pages: 1 }], builds_on: ['rust-lang', 'commit'] });
  assert.deepEqual([en.Web.others, en.Term.terms, en.Term.newest], [1, 1, null]);
  assert.equal(kindOf('skills/x.md'), 'others');
});

test('a property that does not hold fails', async () => {
  await assert.rejects(async () => fc.assert(fc.property(fc.nat(), (n) => n < 0), { seed: 20261225 }), /Property failed/);
});

test('whatever the pages, the counts add up and company is mutual', async () => {
  const tag = fc.constantFrom('A', 'B', 'C', 'D');
  const pages = fc.array(fc.record({ dir: fc.constantFrom('work', 'blog', 'glossary', 'skills'), tags: fc.array(tag, { maxLength: 4 }) }), { maxLength: 12 });
  await fc.assert(fc.property(pages, (list) => {
    const { en } = profiles(list.map((p, i) => page(`${p.dir}/${i}.md`, p.tags)), ['en']);
    for (const [name, p] of Object.entries(en)) {
      assert.equal(p.pages, list.filter((x) => x.tags.includes(name)).length);
      assert.equal(p.projects + p.posts + p.terms + p.others, p.pages);
      for (const w of p.with) {
        assert.ok(w.pages <= p.pages && w.name !== name);
        assert.equal(en[w.name].with.find((x) => x.name === name).pages, w.pages);
      }
    }
  }), { seed: 20261225, numRuns: 200 });
});

const dir = mkdtempSync(join(tmpdir(), 'serve-'));
after(() => rmSync(dir, { recursive: true, force: true }));

test('the server answers as GitHub Pages does', async () => {
  mkdirSync(join(dir, 'a'));
  writeFileSync(join(dir, 'a/index.html'), 'page a');
  writeFileSync(join(dir, 'x.wasm'), 'wasm');
  writeFileSync(join(dir, 'x.odd'), 'odd');
  writeFileSync(join(dir, '404.html'), 'not here');
  const { server, port } = await serve(dir);
  const get = async (path) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { redirect: 'manual' });
    return [r.status, r.headers.get('content-type') ?? r.headers.get('location'), await r.text()];
  };
  assert.deepEqual(await get('/a/'), [200, 'text/html; charset=utf-8', 'page a']);
  assert.deepEqual(await get('/a'), [301, `http://127.0.0.1:${port}/a/`, '']);
  assert.deepEqual(await get('/x.wasm'), [200, 'application/wasm', 'wasm']);
  assert.deepEqual(await get('/x.odd'), [200, 'application/octet-stream', 'odd']);
  assert.deepEqual(await get('/gone'), [404, 'text/html; charset=utf-8', 'not here']);
  assert.equal((await get('//'))[0], 404);
  const raw = await new Promise((done) => { const s = connect(port, '127.0.0.1', () => s.write('GET :x HTTP/1.1\r\nHost: a\r\nConnection: close\r\n\r\n')); s.once('data', (d) => done(String(d))); });
  assert.match(raw, /^HTTP\/1\.1 400/);
  rmSync(join(dir, '404.html'));
  assert.equal((await get('/gone'))[2], '');
  await assert.rejects(serve(dir, port), /EADDRINUSE/);
  server.close();
});

test('the server runs as a program: it says its address, stops when told, and refuses to guess a site', async () => {
  const program = join(import.meta.dirname, 'serve.mjs');
  const site = join(dir, 'whole');
  mkdirSync(site);
  writeFileSync(join(site, 'index.html'), 'home');
  const child = spawn(process.execPath, [program, '--dir', site], { stdio: ['ignore', 'pipe', 'inherit'] });
  const [said] = await once(child.stdout, 'data');
  const home = await fetch(String(said).match(/http:\S+/)[0]).then((a) => a.text()).finally(() => child.kill('SIGTERM'));
  assert.deepEqual(await once(child, 'exit'), [0, null]);
  assert.equal(home, 'home');
  const port = Number(spawnSync(process.execPath, [program, '--free-port'], { encoding: 'utf8' }).stdout);
  const again = await serve(site, port);
  again.server.close();
  assert.equal(again.port, port, 'the port it names is free');
  const bare = spawnSync(process.execPath, [program], { encoding: 'utf8' });
  assert.equal(bare.status, 2);
  assert.match(bare.stderr, /name --dir <site> or --free-port/);
});

test('the core is refused by name when its compiler is not there', () => {
  const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-core.mjs')], { encoding: 'utf8', env: { ...process.env, PATH: '' } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /✗ core: rustc --print sysroot/);
});

test('the ledger holds each benchmark with its share of the budget', () => {
  const file = join(dir, 'bench.json');
  save(file, [{ id: 'a', budget: 8, code: 'a.mjs' }], { a: 2 });
  const { schema, measured_at: at, benches } = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual([schema, benches], ['korczis-hub-bench/v1', [{ id: 'a', budget: 8, code: 'a.mjs', ms: 2, share: 25 }]]);
  assert.ok(Date.now() - Date.parse(at) < 60000);
});

test('a benchmark over its budget, without a reading or missing from the ledger is refused', () => {
  const benches = [{ id: 'a', budget: 5 }];
  const ledger = { benches: [{ id: 'a', budget: 5 }] };
  assert.deepEqual(judge(ledger, benches, { a: 5 }), []);
  assert.match(judge(ledger, benches, { a: 6 })[0], /^a: 6 ms, over its budget/);
  assert.equal(judge(ledger, benches, { a: NaN }).length, 1);
  assert.match(judge(null, benches, { a: 1 })[0], /lists "", not "a 5"/);
  let n = 0;
  assert.ok(median(() => { n += 1; }, 5) >= 0);
  assert.equal(n, 5);
});

test('every benchmark of the ledger has its name in every language, which /quality/ shows', () => {
  const read = (path) => readFileSync(join(import.meta.dirname, '..', path), 'utf8');
  const names = read('i18n/papers.toml');
  for (const { id } of JSON.parse(read('data/bench.json')).benches) assert.match(names, new RegExp(`^\\[bench_${id}\\]\nen = ".+"\ncs = ".+"$`, 'm'), id);
});

test('a term is explained: a note of no term and a text missing or short are refused, by name', async () => {
  const text = (n) => Array(n).fill('word').join(' ');
  const note = (n) => ({ how: text(n), how_cs: text(n), limits: text(n), limits_cs: text(n) });
  assert.deepEqual(noteFindings(['rust'], { rust: note(NOTE_WORDS) }), []);
  assert.deepEqual(noteFindings([], { ghost: note(NOTE_WORDS) }), ['data/glossary-notes.toml: ghost is no term of data/glossary.toml']);
  assert.equal(noteFindings(['rust'], {}).length, 4);
  assert.match(noteFindings(['rust'], { rust: { ...note(NOTE_WORDS), limits_cs: text(3) } })[0], /rust has 3 words in limits_cs, at least 20/);
  await fc.assert(fc.property(fc.array(fc.nat(40), { minLength: 4, maxLength: 4 }), ([how, how_cs, limits, limits_cs]) => {
    const found = noteFindings(['t'], { t: { how: text(how), how_cs: text(how_cs), limits: text(limits), limits_cs: text(limits_cs) } });
    return found.length === [how, how_cs, limits, limits_cs].filter((n) => n < NOTE_WORDS).length;
  }), { seed: 20261225 });
});
