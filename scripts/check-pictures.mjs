#!/usr/bin/env node
// Tests of the picture gate (scripts/pictures.mjs, rule project.pictures-are-png) on scratch trees:
// a JPEG by its name or its first bytes, a text that names one, a page whose picture leads to a JPEG,
// to a file the build does not serve or to an unlisted host, a listed host no page needs and a host
// listed without a reason are each refused by name; a PNG this build serves, a vendored library, a
// fragment and an SVG data address pass. The fixtures put the JPEG names together at run time, so this
// file names none itself (the gate reads it too).
//
// usage: node scripts/check-pictures.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, no-jpeg-lib) runs it under node --test with line coverage of
// scripts/pictures.mjs at 100 %.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';
import {
  judgeFiles, judgeSite, jpegByBytes, jpegByName, main, namesJpeg, pictures, readsText, servedFile, tracked,
} from './pictures.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const J = ['jp', 'g'].join('');
const JE = ['jp', 'eg'].join('');
const TYPE = ['image', JE].join('/');
const PNG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 4, 176, 0, 0, 2, 118]);
const SOI = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'pictures-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), body);
  }
  return root;
}
const has = (findings, ...texts) => texts.every((t) => findings.some((f) => f.includes(t)));

test('a JPEG is known by its name and by its first bytes, and a text by what it names', () => {
  assert.equal(jpegByName(`a/photo.${J}`), true);
  assert.equal(jpegByName(`a/photo.${JE.toUpperCase()}?v=1`), true);
  assert.equal(jpegByName('a/photo.png'), false);
  assert.equal(jpegByName(`a/${J}-notes.md`), false);
  assert.equal(jpegByBytes(SOI), true);
  assert.equal(jpegByBytes(PNG), false);
  assert.equal(jpegByBytes(Buffer.from([0xff])), false);
  assert.equal(namesJpeg(`<img src="x.${J}">`), true);
  assert.equal(namesJpeg(`content-type: ${TYPE}`), true);
  assert.equal(namesJpeg('a PNG, never the other format'), false);
  assert.equal(readsText('templates/index.html'), true);
  assert.equal(readsText('zola.toml'), true);
  assert.equal(readsText('static/js/vendor/lib.js'), false);
  assert.equal(readsText('static/og/home.png'), false);
  assert.equal(readsText('README.md'), false);
});

test('the repository: a JPEG by name or bytes and a text naming one are refused, vendor/ and binaries are not read', () => {
  const root = tree({
    [`static/og/old.${J}`]: PNG,
    'static/og/renamed.png': SOI,
    'templates/page.html': `<p>ok</p>\n<img src="/og/x.${JE}">\n`,
    'scripts/serve.mjs': `const types = { png: 'image/png', other: '${TYPE}' };\n`,
    'static/js/vendor/lib.js': `const t = '${TYPE}';\n`,
    'static/blob.bin': Buffer.concat([Buffer.from([1, 0, 2]), Buffer.from(`x.${J}`)]),
    'README.md': `a README may name x.${J} to explain the rule\n`,
    'static/og/good.png': PNG,
  });
  const paths = ['static/og/old.' + J, 'static/og/renamed.png', 'templates/page.html', 'scripts/serve.mjs',
    'static/js/vendor/lib.js', 'static/blob.bin', 'README.md', 'static/og/good.png', 'gone.txt', 'static'];
  const findings = judgeFiles(root, paths);
  assert.equal(findings.length, 4, findings.join('\n'));
  assert.ok(has(findings, `static/og/old.${J}: a JPEG file (by its name)`, 'static/og/renamed.png: a JPEG file (by its first bytes)',
    'templates/page.html:2: names a JPEG picture', 'scripts/serve.mjs:1: names a JPEG picture'), findings.join('\n'));
  rmSync(root, { recursive: true });
});

test('tracked files come from git, and a failing git is an error', () => {
  assert.ok(tracked(ROOT).includes('scripts/gates.mjs'));
  assert.deepEqual(tracked('/x', () => ({ status: 0, stdout: 'a\0b/c\0' })), ['a', 'b/c']);
  assert.throws(() => tracked('/x', () => ({ status: 128, stderr: 'not a git repository' })), /git ls-files failed in \/x: not a git repository/);
});

test('every kind of picture a page names is found', () => {
  const html = `<html><head><style>.a { background: url("/s.png") } .b { mask: url(#m) }</style>
    <link rel="icon" href="/favicon.svg"><link rel="preload" as="image" href="/hero.png"><link rel="stylesheet" href="/app.css">
    <meta property="og:image" content="https://example.test/og/x.png"><meta name="twitter:image" content="https://example.test/og/x.png">
    <meta property="og:image:alt" content="not a picture"></head>
    <body><img src="/a.png" srcset="/a.png 1x, /a2.png 2x"><picture><source srcset="/b.png"></picture>
    <video poster="/v.png"></video><svg><image href="/i.png"/><image xlink:href="/x.png"/></svg>
    <div style="background-image: url(&quot;/d.png&quot;)"></div></body></html>`;
  assert.deepEqual(pictures(html).map(([, v]) => v), ['/favicon.svg', '/hero.png', 'https://example.test/og/x.png', 'https://example.test/og/x.png',
    '/a.png', '/a.png', '/a2.png', '/b.png', '/v.png', '/i.png', '/x.png', '/s.png', '#m', '/d.png']);
});

test('an address names a served file only when it is one, under the site', () => {
  const site = tree({ 'og/x.png': PNG, 'og/sub/index.html': '' });
  const base = new URL('https://example.test/');
  assert.equal(servedFile(site, base, new URL('https://example.test/og/x.png')), join(site, 'og/x.png'));
  assert.equal(servedFile(site, base, new URL('https://example.test/og/sub/')), null);
  assert.equal(servedFile(site, base, new URL('https://example.test/og/gone.png')), null);
  assert.equal(servedFile(site, base, new URL('https://example.test/%E0%A4%A')), null);
  assert.equal(servedFile(site, base, new URL('https://example.test/..%2F..%2Fsecret.png')), null);
  rmSync(site, { recursive: true });
});

const PAGE = (body) => `<!doctype html><html><head><meta property="og:image" content="https://example.test/og/home.png"></head><body>${body}</body></html>`;

test('a built site: every picture a PNG or SVG it serves, or on a listed host that a page needs', () => {
  const site = tree({
    'index.html': PAGE('<img src="/favicon.svg"><img src="https://badges.example.org/b.svg"><svg><use href="#i"/></svg>'),
    'about/index.html': PAGE('<img src="../og/home.png"><img src="data:image/svg+xml,%3Csvg/%3E"><span style="mask: url(#m)"></span>'),
    'og/home.png': PNG,
    'favicon.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    'css/app.css': '@font-face { src: url(../fonts/inter.woff2) } .x { background: url("data:image/svg+xml,%3Csvg/%3E") }',
    'fonts/inter.woff2': 'wOF2',
  });
  const result = judgeSite(site, 'https://example.test', { hosts: { 'badges.example.org': { reason: 'a third-party badge' } } });
  assert.deepEqual(result.findings, []);
  assert.equal(result.pages, 2);
  assert.ok(result.named >= 8);
  rmSync(site, { recursive: true });
});

test('a built site: a JPEG, a dead picture, another repository\'s picture and an unlisted host are refused', () => {
  const site = tree({
    'index.html': PAGE([
      `<img src="/og/photo.${J}">`,
      '<img src="https://example.test/grand-finale/social/en/page-home.png">',
      '<img src="/og/gone.png">',
      `<img src="data:${TYPE};base64,AAAA">`,
      '<img src="https://cdn.example.net/p.png">',
      `<img src="https://badges.example.org/b.${JE}">`,
      '<img src="http://[broken">',
      '<img src="ftp://example.net/p.png">',
    ].join('')),
    'sub/index.html': PAGE('<img src="https://example.test/outside.png">'),
    'og/home.png': PNG,
    [`og/photo.${J}`]: PNG,
    'og/renamed.png': SOI,
    'css/app.css': `.x { background: url("../og/bg.${J}") }`,
  });
  const policy = { hosts: { 'badges.example.org': { reason: 'a third-party badge' }, 'old.example.org': { reason: 'once needed' }, 'none.example.org': {} } };
  const { findings } = judgeSite(site, 'https://example.test/', policy);
  assert.ok(has(findings,
    `og/photo.${J}: a JPEG file in the build`,
    'og/renamed.png: a JPEG file in the build',
    `index.html: img src https://example.test/og/photo.${J} is a JPEG`,
    'index.html: img src https://example.test/grand-finale/social/en/page-home.png is not a file this build serves',
    'index.html: img src https://example.test/og/gone.png is not a file this build serves',
    'index.html: img src is a JPEG data address',
    'index.html: img src https://cdn.example.net/p.png is a picture on cdn.example.net, which data/pictures.toml does not list',
    `index.html: img src https://badges.example.org/b.${JE} is a JPEG`,
    'index.html: img src http://[broken is no address',
    `css/app.css: url() https://example.test/og/bg.${J} is a JPEG`,
    'data/pictures.toml: none.example.org is listed without a reason',
    'data/pictures.toml: no page shows a picture from old.example.org any longer',
  ), findings.join('\n'));
  assert.ok(!has(findings, 'ftp://'), 'a picture on a protocol no browser loads is not judged here');
  // Under a base with a path, a picture of the same host outside it is not this site's.
  const nested = judgeSite(site, 'https://example.test/sub/', {}).findings;
  assert.ok(has(nested, 'img src https://example.test/outside.png is not a file this build serves'), nested.join('\n'));
  rmSync(site, { recursive: true });
});

test('the command: the repository, a built site and a site that was not built', () => {
  const root = tree({
    'zola.toml': 'base_url = "https://example.test"\n',
    'data/pictures.toml': '[hosts]\n',
    'templates/page.html': '<img src="/og/home.png">\n',
    'templates/bad.html': `<img src="/og/home.${J}">\n`,
    'public/index.html': PAGE(''),
    'public/og/home.png': PNG,
    'broken/index.html': PAGE('<img src="/og/gone.png">'),
  });
  const listing = (paths) => () => ({ status: 0, stdout: `${paths.join('\0')}\0` });
  assert.equal(main([], { root, run: listing(['zola.toml', 'templates/page.html']) }), 0);
  assert.equal(main([], { root, run: listing(['templates/page.html', 'templates/bad.html']) }), 1);
  assert.equal(main(['--site', join(root, 'public')], { root }), 0);
  assert.equal(main(['--site', root], { root }), 1);
  assert.equal(main(['--site', join(root, 'broken')], { root }), 1);
  rmSync(join(root, 'data/pictures.toml'));
  assert.equal(main(['--site', join(root, 'public')], { root }), 0);
  rmSync(root, { recursive: true });
});
