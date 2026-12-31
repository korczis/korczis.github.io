#!/usr/bin/env node
// Tests of the addresses that moved (data/moved.toml, scripts/lib/moved.mjs, scripts/build-moved.mjs)
// and of the renaming that goes with a move (scripts/rename-repository.mjs), on scratch sites and
// scratch data: every wrong entry is named, the page left behind keeps the query and the fragment, a
// page of the site is never overwritten, a build that lost a page, lists an old address or whose
// 404.html leads nowhere is refused, and a rename changes names and links but no measured value.
//
// usage: node scripts/check-moved.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, moved-lib) runs it under node --test with line coverage of the three
// modules at 100 %.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { main as build } from './build-moved.mjs';
import { cliArgs } from './lib/cli.mjs';
import { readToml } from './lib/derive.mjs';
import { pageOf, pagesOf, problems } from './lib/moved.mjs';
import { main as renameMain } from './rename-repository.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const LANGS = ['en', 'cs'];
const BASE = 'https://example.test/';
const ENTRY = { from: '/old/', to: 'https://new.test/', reason: 'it has a home of its own', source: 'its sitemap', pages: ['', 'a/', 'cs/', 'cs/a/'] };
const OWN = { from: '/cs/work/x/', to: `${BASE}cs/work/y/`, reason: 'renamed', source: 'this site', pages: [''] };
const tree = (files) => {
  const root = mkdtempSync(join(tmpdir(), 'moved-'));
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), typeof text === 'string' ? text : `${JSON.stringify(text, null, 1)}\n`);
  }
  return root;
};
// What a call printed, and its answer.
const said = (call) => {
  const lines = [];
  const was = [console.log, console.error];
  console.log = (...a) => lines.push(a.join(' '));
  console.error = console.log;
  try {
    return { code: call(), out: lines.join('\n') };
  } finally {
    [console.log, console.error] = was;
  }
};

test('the list of the repository is right, and every wrong entry is named', () => {
  assert.deepEqual(problems(readToml('data/moved.toml').moved), []);
  assert.deepEqual(problems([ENTRY, OWN]), []);
  const wrong = problems([{ from: 'old', to: 'http://new.test', reason: ' ', pages: ['/a/', 'b', '../c/', 'd/', 'd/'] }, { ...ENTRY, pages: [] }, ENTRY]).join('\n');
  for (const w of ['from is no path of this host', 'to http://new.test is no https address', 'no reason', 'no source', '"/a/" is no page below it',
    '"b" is no page below it', '"../c/" is no page below it', '"d/" is listed twice', '/old/: no pages', '/old/: listed twice']) assert.ok(wrong.includes(w), `missing: ${w}\n${wrong}`);
  assert.equal(problems([{}]).length, 5);
});

test('every listed address has its new one and its language', () => {
  assert.deepEqual(pagesOf([ENTRY, OWN], LANGS).map((p) => [p.path, p.to, p.lang]), [
    ['/old/', 'https://new.test/', 'en'], ['/old/a/', 'https://new.test/a/', 'en'], ['/old/cs/', 'https://new.test/cs/', 'cs'],
    ['/old/cs/a/', 'https://new.test/cs/a/', 'cs'], ['/cs/work/x/', `${BASE}cs/work/y/`, 'cs'],
  ]);
});

test('the page left behind keeps the query and the fragment, and says where it leads', () => {
  const html = pageOf({ to: 'https://new.test/a/', lang: 'cs' }, { title: 'Pryč & jinde', lead: 'Teď' });
  let to = null;
  runInNewContext(html.match(/<script>(.*)<\/script>/)[1], { location: { search: '?q=1&r=2', hash: '#x', replace: (u) => { to = u; } } });
  assert.equal(to, 'https://new.test/a/?q=1&r=2#x');
  for (const part of ['<html lang="cs">', '<link rel="canonical" href="https://new.test/a/">', '<noscript><meta http-equiv="refresh" content="0; url=https://new.test/a/"></noscript>',
    '<h1>Pryč &amp; jinde</h1>', 'Teď <a href="https://new.test/a/">https://new.test/a/</a>']) assert.ok(html.includes(part), part);
  assert.doesNotMatch(html, /noindex/);
});

test('the pages are written into a build, checked there, and each defect is refused', () => {
  const lost = `<script>[["/old/", "https://new.test/"], ["/cs/work/x/", "${BASE}cs/work/y/"]]</script>`;
  const site = tree({ 'index.html': 'home', 'cs/work/y/index.html': 'y', '404.html': lost, 'sitemap.xml': `<loc>${BASE}</loc>` });
  const options = { entries: [ENTRY, OWN], langs: LANGS, base: BASE };
  const run = (...flags) => said(() => build(['--site', site, ...flags], options));
  assert.match(run('--check').out, /\/old\/a\/ moved, and the build has no page there/);
  assert.equal(run().code, 0);
  assert.equal(run().code, 0, 'writing again overwrites only its own pages');
  assert.deepEqual(run('--check'), { code: 0, out: 'moved: 5 addresses of 2 moved places checked, PASS' });
  assert.match(readFileSync(join(site, 'old/cs/a/index.html'), 'utf8'), /Tato stránka se přestěhovala/);

  writeFileSync(join(site, 'old/a/index.html'), 'edited');
  writeFileSync(join(site, 'sitemap.xml'), `<loc>${BASE}old/a/</loc>`);
  writeFileSync(join(site, '404.html'), 'nothing');
  rmSync(join(site, 'cs/work/y'), { recursive: true });
  const { code, out } = run('--check');
  assert.equal(code, 1);
  for (const w of ['/old/a/ is not the page scripts/build-moved.mjs writes', `/cs/work/x/ leads to ${BASE}cs/work/y/, which is no page of this build`,
    `sitemap.xml names ${BASE}old/, which moved to https://new.test/`, '404.html does not lead /old/ on to https://new.test/']) assert.ok(out.includes(w), `missing: ${w}\n${out}`);
  const over = run();
  assert.equal(over.code, 1);
  assert.match(over.out, /\/old\/a\/ is a page of this site: it did not move/);
  assert.equal(readFileSync(join(site, 'old/a/index.html'), 'utf8'), 'edited');
  rmSync(join(site, '404.html'));
  assert.match(run('--check').out, /404\.html does not lead \/old\/ on/);
  assert.match(said(() => build(['--site', site], { ...options, entries: [{ ...ENTRY, reason: '' }] })).out, /no reason[\s\S]*0 addresses/);
  rmSync(site, { recursive: true });
  assert.match(said(() => build(['--site', site])).out, /index\.html does not exist: run npm run build first/);
});

test('a renamed repository keeps its measurements under the new name', () => {
  const url = 'https://github.com/me/old.tool';
  const repo = (name, link) => ({ name, stars: 7, hosts: { github: link }, commits: [{ message: 'about old.tool', url: `${link}/commit/1` }] });
  const other = repo('old.tool-site', `${url}-site`);
  const root = tree({
    'data/projects.toml': '[[projects]]\nrepo = "new"\nurl = "https://new.test/"\n',
    'data/github.json': { projects: { a: { stars: 1 }, 'old.tool': { stars: 7 } }, timeline: ['old.tool', 'a'] },
    'data/index.json': { all_repos: [repo('old.tool', url), other], repos: [repo('old.tool', url), other] },
    'data/recent.json': { repos: [repo('old.tool', url), other] },
    'data/production.json': { projects: [{ name: 'The tool', url: 'https://me.test/old/', repo: 'old.tool', source: url, verify: { run: `${url}/actions/runs/1` } }, { name: 'a', repo: 'a' }] },
    'data/dossiers/old.tool.json': { repo: 'old.tool', sources: { github: url }, related: ['a'] },
    'data/dossiers/a.json': { repo: 'a', related: ['old.tool'] },
    'data/dossiers/b.json': { repo: 'b' },
  });
  const read = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
  const run = (...argv) => said(() => renameMain(argv, { root, owner: 'me' }));
  assert.equal(run('--from', 'old.tool').code, 2);
  assert.match(run('--from', 'old.tool', '--to', 'unlisted').out, /lists no repo = "unlisted"/);
  assert.match(run('--from', 'old.tool', '--to', 'new').out, /old\.tool is new in 6 files/);
  assert.deepEqual(read('data/github.json'), { projects: { a: { stars: 1 }, new: { stars: 7 } }, timeline: ['new', 'a'] });
  const renamed = { ...repo('new', 'https://github.com/me/new') };
  assert.deepEqual(read('data/index.json'), { all_repos: [renamed, other], repos: [renamed, other] });
  assert.deepEqual(read('data/recent.json').repos, [renamed, other]);
  assert.deepEqual(read('data/production.json').projects, [{ name: 'The tool', url: 'https://new.test/', repo: 'new', source: 'https://github.com/me/new', verify: { run: 'https://github.com/me/new/actions/runs/1' } }, { name: 'a', repo: 'a' }]);
  assert.equal(existsSync(join(root, 'data/dossiers/old.tool.json')), false);
  assert.deepEqual(read('data/dossiers/new.json'), { repo: 'new', sources: { github: 'https://github.com/me/new' }, related: ['a'] });
  assert.deepEqual(read('data/dossiers/a.json').related, ['new']);
  assert.match(run('--from', 'old.tool', '--to', 'new').out, /in 0 files, nothing left to do/);
  rmSync(root, { recursive: true });
});
