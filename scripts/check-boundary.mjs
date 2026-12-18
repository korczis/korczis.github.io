#!/usr/bin/env node
// Tests of the publication boundary (scripts/check-nda.mjs, scripts/lib/nda.mjs) with made-up
// names: a small repository and a small built site are clean, then one projection at a time carries
// one, and the gate refuses each without ever printing it.
//
// usage: node scripts/check-boundary.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, nda-boundary) runs it under node --test.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';
import { compileDenylist, decoded, matchingLines } from './lib/nda.mjs';
import { scratchEnv } from './lib/scratch.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const GATE = join(dirname(fileURLToPath(import.meta.url)), 'check-nda.mjs');
// Nobody's name: built here from pieces, so this file itself holds none of its forms.
const NAME = ['Zkuš', 'ebnov'].join('');
const PLAIN = NAME.replace('š', 's');
const TWO = [['Zkuš', 'ebna'].join(''), ['Vym', 'yšlená'].join('')];
const ascii = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const work = mkdtempSync(join(tmpdir(), 'boundary-'));
after(() => rmSync(work, { recursive: true, force: true }));

const write = (path, text) => {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
};
const git = (root, ...args) => {
  const run = spawnSync('git', ['-C', root, '-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8', env: scratchEnv() });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout;
};

let count = 0;
// files: path -> text of the built site; message: the subject of the branch's one commit.
function judge(files, { message = 'docs: a page', env = {} } = {}) {
  count += 1;
  const root = join(work, `repo-${count}`);
  const site = join(work, `site-${count}`);
  mkdirSync(root);
  git(root, 'init', '-q', '-b', 'trunk');
  write(join(root, 'README.md'), 'a repository\n');
  git(root, 'add', 'README.md');
  git(root, 'commit', '-q', '-m', 'docs: start');
  git(root, 'branch', 'base');
  write(join(root, 'page.md'), 'a page\n');
  git(root, 'add', 'page.md');
  git(root, 'commit', '-q', '-m', message);
  write(join(site, 'index.html'), '<p>a clean page</p>\n');
  for (const [path, text] of Object.entries(files)) write(join(site, path), text);
  const run = spawnSync(process.execPath, [GATE, '--root', root, '--site', site, '--base', 'base'], {
    encoding: 'utf8',
    env: scratchEnv({ CI: '', NDA_DENYLIST: `${NAME}\n${TWO.join(' ')}`, EXPERIENCE_MAP: join(work, 'no-map.toml'), ...env }),
  });
  return { status: run.status, output: run.stdout + run.stderr };
}

test('a clean site passes', () => {
  const { status, output } = judge({ 'data.json': '{"name":"waveglass"}\n' });
  assert.equal(status, 0, output);
});

const escaped = NAME.replace('š', '\\u0161');
const PLANTED = {
  'a page': { 'work/x/index.html': `<p>${NAME}</p>` },
  'an image description': { 'index.html': `<img alt="${PLAIN} logo" src="a.png">` },
  'a named entity': { 'index.html': `<p>${NAME.replace('š', '&scaron;')}</p>` },
  'a numeric entity': { 'index.html': `<p>${NAME.replace('š', '&#353;')}</p>` },
  'a hexadecimal entity': { 'index.html': `<p>${NAME.replace('š', '&#x161;')}</p>` },
  'the JSON API': { 'site.json': `{"repos":["${escaped}"]}` },
  'the search index': { 'search_index.cs.json': `{"body":"práce pro ${NAME}a"}` },
  'a script bundle': { 'js/app.js': `const a="${escaped}";` },
  'a source map': { 'js/app.js.map': `{"sourcesContent":["// ${NAME}"]}` },
  'a drawing': { 'og/x.svg': `<svg><text>${NAME}</text></svg>` },
  'the sitemap': { 'sitemap.xml': `<loc>https://example.test/${encodeURIComponent(NAME)}/</loc>` },
  'the text for models': { 'llms-full.txt': `line\n${NAME.toUpperCase()}\n` },
  'a calendar or card file': { 'cv.vcf': `ORG:${NAME}` },
  'an inflected form': { 'cs/index.html': `<p>s ${NAME}em a u ${NAME}ovi</p>` },
  'the path of a page': { [`work/${PLAIN.toLowerCase()}/index.html`]: '<p>x</p>' },
  'the path of an image': { [`og/${PLAIN.toLowerCase()}.png`]: 'x' },
  'a text right after a JSON line break': { 'data.json': JSON.stringify({ a: `first\n${NAME}` }) },
  'a script with a byte escape': { 'js/a.js': `const a="${NAME.replace('e', '\\x65')}";` },
  'two words over a line break': { 'index.html': `<p>${TWO.join('\n  ')}</p>` },
  'two words with markup between': { 'index.html': `<p>${TWO[0]} <b class="x">${TWO[1]}</b></p>` },
  'two words, each in its case': { 'cs/index.html': `<p>pro ${TWO[0].slice(0, -1)}u ${TWO[1].slice(0, -1)}ou</p>` },
  'the path of a page, two words': { [`work/${TWO.map(ascii).join('-')}/index.html`]: '<p>x</p>' },
  'a file over eight megabytes': { 'big.json': `${'x'.repeat(9 << 20)}\n${NAME}\n` },
};
for (const [where, files] of Object.entries(PLANTED)) {
  test(`${where} that carries the name is refused, and the name is not printed`, () => {
    const { status, output } = judge(files);
    assert.equal(status, 1, output);
    assert.match(output, /matches a denylisted name/);
    assert.ok(!output.toLowerCase().includes(PLAIN.toLowerCase()) && !output.includes(NAME), 'the report names it');
  });
}

test('a commit message that carries the name is refused', () => {
  const { status, output } = judge({}, { message: `docs: a page for ${NAME}` });
  assert.equal(status, 1, output);
  assert.match(output, /commit [0-9a-f]+:1 matches/);
});

test('in CI a missing list is a failure, never a pass', () => {
  const home = join(work, 'home');
  mkdirSync(home);
  const { status, output } = judge({}, { env: { CI: 'true', NDA_DENYLIST: '', HOME: home } });
  assert.equal(status, 1, output);
  assert.match(output, /no denylist in CI/);
});

test('a hook\'s GIT_DIR never leads a scratch repository into the calling one', () => {
  const real = join(work, 'real');
  mkdirSync(real);
  git(real, 'init', '-q', '-b', 'trunk');
  git(real, 'commit', '-q', '--allow-empty', '-m', 'docs: start');
  const state = () => git(real, 'log', '--all', '--format=%H %D') + readFileSync(join(real, '.git/config'), 'utf8');
  const before = state();
  process.env.GIT_DIR = join(real, '.git');
  try {
    assert.equal(judge({}).status, 0);
  } finally {
    delete process.env.GIT_DIR;
  }
  assert.equal(state(), before);
});

test('every script that makes a scratch repository runs its git in the scratch environment', () => {
  const dir = dirname(GATE);
  const makers = readdirSync(dir).filter((f) => f.endsWith('.mjs') && /['"]init['"]/.test(readFileSync(join(dir, f), 'utf8')));
  assert.ok(makers.includes('check-boundary.mjs'));
  for (const f of makers) assert.match(readFileSync(join(dir, f), 'utf8'), /from '\.\/lib\/scratch\.mjs'/, f);
});

test('a name is found in the cases, the possessive and the adjective forms of Czech', () => {
  const forms = {
    Abcdný: ['Abcdného', 'abcdnému', 'abcdným', 'Abcdní'],
    Abcda: ['Abcdy', 'Abcdě', 'abcdou', 'abcdami'],
    Abcdnák: ['Abcdnákův', 'abcdnákovými', 'Abcdnákova', 'abcdnáci'],
    Abcdha: ['v Abcdze', 'Abcdhy'],
    Abcdek: ['Abcdka', 'abcdkem', 'Abcdek'],
  };
  for (const [name, all] of Object.entries(forms)) {
    const test = compileDenylist([name]);
    for (const form of all) assert.ok(test(`o ${form}.`), `${name}: ${form}`);
  }
  assert.ok(!compileDenylist(['Abcda Efghi'])('abcda a pak efghi'), 'two words apart are not the name');
});

test('an ending makes a match only on a long name, and an ordinary longer word does not match', () => {
  assert.ok(!compileDenylist(['Abcd'])('abcdem'), 'a short name stays a whole word');
  assert.ok(compileDenylist(['Abcdefa'])('o abcdefou'), 'a name ending in a vowel loses it');
  assert.ok(!compileDenylist(['Abcdef'])('abcdefinition'));
  assert.ok(!compileDenylist(['Abcde7'])('abcde7em'), 'a name ending in a digit takes no ending');
  assert.ok(!compileDenylist([])('anything'));
});

test('an invalid character reference decodes to a space, and lines are counted from one', () => {
  assert.equal(decoded('\\u{161}eb \\u0161eb'), 'šeb šeb');
  assert.equal(decoded('a&#0;b&nbsp;c &amp; &#9999999;'), 'a b c &  ');
  assert.deepEqual(matchingLines(compileDenylist(['Abcdef']), 'x\nAbcdef\n%41bcdef'), [2, 3]);
  assert.deepEqual(matchingLines(compileDenylist(['Abcdef']), '&#10;%0A\\n\nAbcdef'), [2], 'a decoded break adds no line');
  assert.deepEqual(matchingLines(compileDenylist([]), 'Abcdef'), []);
});
