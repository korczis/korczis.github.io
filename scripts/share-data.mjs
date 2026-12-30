#!/usr/bin/env node
// Moves the data every page of a language carries alike (the link index and the texts of the scripts,
// #link-index and #i18n-data of templates/base.html) out of the built pages into one file a language,
// shared/<hash>.js. A page names the file where the data stood; the file puts the same two elements
// back, before the scripts that read them run. A reader fetches the 70 kB once and not with every
// page, and the site stays well under the size GitHub Pages publishes (data/social.toml).
//
// usage: node scripts/share-data.mjs public     rewrite the pages of a built site; exit 1 when the
//                                               data differs between pages of one language
//        node --test scripts/share-data.mjs     its own tests
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { globSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { cliArgs } from './lib/cli.mjs';

const DATA = /<script type="application\/json" id="(link-index|i18n-data)">([\s\S]*?)<\/script>\s*/g;

// The file: it stands where the data stood and puts each element right after itself.
const fileOf = (parts) => `for (const [id, text] of ${JSON.stringify(parts)}.reverse()) {
  const data = document.createElement('script');
  data.type = 'application/json';
  data.id = id;
  data.textContent = text;
  document.currentScript.after(data);
}
`;

// One page -> { lang, html, name, file }, or null when it carries no such data.
export function split(html) {
  const parts = [...html.matchAll(DATA)].map((m) => [m[1], m[2]]);
  if (!parts.length) return null;
  const file = fileOf(parts);
  const name = `shared/${createHash('sha256').update(file).digest('hex').slice(0, 12)}.js`;
  let first = true;
  return {
    lang: html.match(/<html lang="([^"]+)"/)?.[1] ?? '', name, file,
    html: html.replace(DATA, () => { const tag = first ? `<script src="/${name}"></script>\n` : ''; first = false; return tag; }),
  };
}

export function share(site) {
  const files = new Map();
  const names = new Map();
  let pages = 0;
  let saved = 0;
  for (const rel of globSync('**/*.html', { cwd: site })) {
    const html = readFileSync(join(site, rel), 'utf8');
    const page = split(html);
    if (!page) continue;
    names.set(page.lang, (names.get(page.lang) ?? new Set()).add(page.name));
    files.set(page.name, page.file);
    pages += 1;
    saved += html.length - page.html.length;
    writeFileSync(join(site, rel), page.html);
  }
  mkdirSync(join(site, 'shared'), { recursive: true });
  for (const [name, file] of files) writeFileSync(join(site, name), file);
  return { pages, saved, findings: [...names].filter(([, set]) => set.size > 1).map(([lang, set]) => `the ${lang} pages carry ${set.size} different sets of shared data, not one`) };
}

if (process.env.NODE_TEST_CONTEXT) {
  const page = (lang, index) => `<html lang="${lang}"><body><main>x</main>
  <script type="application/json" id="link-index">${index}</script>
  <script type="application/json" id="i18n-data">{"a": "<b>"}</script>
  <script src="/js/site.js"></script></body></html>`;
  const site = (pages) => {
    const dir = mkdtempSync(join(tmpdir(), 'share-'));
    for (const [rel, html] of Object.entries(pages)) writeFileSync(join(dir, rel), html);
    return dir;
  };
  test('the pages of a language name one file that puts the same elements back in their place', () => {
    const dir = site({ 'a.html': page('en', '{"x": 1}'), 'b.html': page('en', '{"x": 1}'), 'c.html': page('cs', '{"x": 2}'), 'bare.html': '<html lang="en">' });
    const { pages, saved, findings } = share(dir);
    assert.deepEqual([pages, findings], [3, []]);
    assert.ok(saved > 0);
    const [a, b, c] = ['a', 'b', 'c'].map((x) => readFileSync(join(dir, `${x}.html`), 'utf8'));
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.ok(!a.includes('link-index') && a.indexOf('/shared/') < a.indexOf('/js/site.js'));
    const after = [];
    runInNewContext(readFileSync(join(dir, a.match(/src="\/(shared\/[^"]+)"/)[1]), 'utf8'), { document: { createElement: (tag) => ({ tag }), currentScript: { after: (e) => after.unshift({ ...e }) } } });
    assert.deepEqual(after.map((e) => [e.tag, e.type, e.id, e.textContent]), [['script', 'application/json', 'link-index', '{"x": 1}'], ['script', 'application/json', 'i18n-data', '{"a": "<b>"}']]);
    // A second run finds nothing left to move.
    assert.equal(share(dir).pages, 0);
    rmSync(dir, { recursive: true });
  });
  test('data that differs between pages of one language is refused', () => {
    const dir = site({ 'a.html': page('en', '1'), 'b.html': page('en', '2') });
    assert.deepEqual(share(dir).findings, ['the en pages carry 2 different sets of shared data, not one']);
    rmSync(dir, { recursive: true });
    assert.equal(split('<script type="application/json" id="link-index">1</script>').lang, '');
  });
} else {
  const [dir = 'public'] = cliArgs({}, { positional: '<site>' })._;
  const { pages, saved, findings } = share(join(import.meta.dirname, '..', dir));
  for (const f of findings) console.error(`✗ shared data: ${f}`);
  console.log(`shared data: ${pages} pages, ${(saved / 1e6).toFixed(0)} MB moved into one file a language, ${findings.length ? 'FAIL' : 'PASS'}`);
  process.exitCode = findings.length ? 1 : 0;
}
