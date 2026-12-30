#!/usr/bin/env node
// Tests of the social card rules of a built site (scripts/lib/og-site.mjs) on small fixture sites:
// every sitemap page has its own og:image that exists, and no two share a title and description;
// each defect of scripts/fixtures/og-site.json is refused by name.
//
// usage: node scripts/check-og.mjs     run the tests (node:test), exit 1 on a failure
// The gate (scripts/gates.mjs, og-lib) runs it under node --test with line coverage of
// scripts/lib/og-site.mjs at 100 %.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';
import { checkBuiltCard, checkSiteMetadata, imagesOf, siteBytes } from './lib/og-site.mjs';

if (!process.env.NODE_TEST_CONTEXT) cliArgs();

const fixturePath = new URL('./fixtures/og-site.json', import.meta.url);
const fixtures = JSON.parse(readFileSync(fixturePath, 'utf8'));

function fixtureSite(fixture) {
  const site = mkdtempSync(join(tmpdir(), 'og-site-'));
  if (fixture.sitemap !== false) {
    const urls = fixture.urls ?? fixture.pages.map((page) => `https://example.test${page.path}`);
    const entries = urls.map((url) => `<url><loc>${url}</loc></url>`).join('');
    writeFileSync(join(site, 'sitemap.xml'), `<urlset>${entries}</urlset>`);
  }
  for (const page of fixture.pages) {
    if (page.built === false) continue;
    const pathname = page.path.replace(/^\/+|\/+$/g, '');
    const directory = join(site, pathname);
    mkdirSync(directory, { recursive: true });
    const tags = [
      ['og:image', page.image],
      ['og:title', page.title],
      ['og:description', page.description],
    ].map(([property, content]) => `<meta property="${property}" content="${content}">`).join('');
    writeFileSync(join(directory, 'index.html'), tags);
    if (!page.missingImage) {
      const imagePath = join(site, page.image.replace(/^https?:\/\/[^/]+/, '').replace(/^\//, ''));
      mkdirSync(join(imagePath, '..'), { recursive: true });
      writeFileSync(imagePath, 'fixture image');
    }
  }
  return site;
}

function withFixture(name, run) {
  const site = fixtureSite(fixtures[name]);
  try {
    run(checkSiteMetadata(site));
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
}

test('accepts distinct, present social cards for sitemap pages', () => {
  withFixture('pass', (findings) => assert.deepEqual(findings, []));
});

test('refuses an og:image shared by two sitemap pages', () => {
  withFixture('duplicate-image', (findings) => {
    assert.match(findings.join('\n'), /og:image .* also used by/);
  });
});

test('refuses an og:image file missing from the built site', () => {
  withFixture('missing-image', (findings) => {
    assert.match(findings.join('\n'), /og:image .* does not exist/);
  });
});

test('refuses an og:image URL that cannot be resolved to a built file', () => {
  withFixture('invalid-image-url', (findings) => {
    assert.match(findings.join('\n'), /og:image .* does not exist/);
  });
});

test('refuses repeated og:title and og:description pairs', () => {
  withFixture('duplicate-title-description', (findings) => {
    assert.match(findings.join('\n'), /og:title and og:description/);
  });
});

test('refuses a sitemap that names no page', () => {
  withFixture('empty-sitemap', (findings) => {
    assert.match(findings.join('\n'), /names no page/);
  });
});

test('reports a missing sitemap, missing sitemap page, and invalid sitemap URL', () => {
  withFixture('missing-sitemap', (findings) => {
    assert.match(findings.join('\n'), /sitemap is missing/);
  });
  withFixture('missing-page', (findings) => {
    assert.match(findings.join('\n'), /sitemap page is missing/);
  });
  withFixture('invalid-url', (findings) => {
    assert.match(findings.join('\n'), /sitemap URL is invalid/);
  });
});

// One page of a built site with its card in two formats, and what each defect of it is told as.
const FORMATS = [{ id: 'card', suffix: '', width: 4, height: 2 }, { id: 'square', suffix: '-1x1', width: 3, height: 3 }];
const CARD = { path: '/tags/x/', address: 'example.test/tags/x/', image: 'og/tag-x.png' };
const png = (width, height) => { const b = Buffer.alloc(30); b.write('\x89PNG\r\n\x1a\n', 'latin1'); b.writeUInt32BE(width, 16); b.writeUInt32BE(height, 20); return b; };
const picture = ({ suffix, width, height }) => `<meta property="og:image" content="https://example.test/og/tag-x${suffix}.png"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="${width}"><meta property="og:image:height" content="${height}"><meta property="og:image:alt" content="A &amp; B">`;
const PICTURES = FORMATS.map(picture).join('');
const CANONICAL = '<link rel="canonical" href="https://example.test/tags/x/">';
function judge(head, files = { 'og/tag-x.png': png(4, 2), 'og/tag-x-1x1.png': png(3, 3) }) {
  const site = mkdtempSync(join(tmpdir(), 'og-page-'));
  try {
    for (const [file, bytes] of Object.entries({ ...files, ...(head === null ? {} : { 'tags/x/index.html': `<head>${head}</head><meta property="og:image" content="in the body">` }) })) {
      mkdirSync(join(site, file, '..'), { recursive: true });
      writeFileSync(join(site, file), bytes);
    }
    return { findings: checkBuiltCard(site, CARD, FORMATS), bytes: siteBytes(site) };
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
}
const told = (...args) => judge(...args).findings.join('\n');

test('a card draws the canonical address of its page, or og:url where the page is not indexed', () => {
  assert.equal(told(PICTURES + CANONICAL), '');
  const hidden = '<meta name="robots" content="noindex, follow">';
  assert.equal(told(`${PICTURES}${hidden}<meta property="og:url" content="https://example.test/tags/x/">`), '');
  assert.match(told(PICTURES + hidden), /has no og:url/);
});

test('refuses a page that is missing, without a canonical URL or with another address on the card', () => {
  assert.match(told(null), /the page is not in the build/);
  assert.match(told(PICTURES), /has no canonical URL/);
  assert.match(told(PICTURES + CANONICAL.replace('tags/x', 'y')), /the card draws example\.test\/tags\/x\/, .* is https:\/\/example\.test\/y\//);
});

test('refuses a missing format, another card, a false size, a picture without words and a file that is none', () => {
  assert.match(told(picture(FORMATS[0]) + CANONICAL), /names 1 pictures, not 2\n.*og:image 2 is missing, not og\/tag-x-1x1\.png \(square\)/);
  assert.match(told(PICTURES.replace('tag-x.png', 'home.png') + CANONICAL), /og:image 1 is https:\/\/example\.test\/og\/home\.png, not og\/tag-x\.png/);
  assert.match(told(PICTURES.replace('content="4"', 'content="5"') + CANONICAL), /is declared image\/png 5x2, not image\/png 4x2/);
  assert.match(told(PICTURES.replace('content="A &amp; B"', 'content=""') + CANONICAL), /has no og:image:alt/);
  assert.match(told(PICTURES + CANONICAL, { 'og/tag-x.png': png(9, 9), 'og/tag-x-1x1.png': 'not a picture at all, only text' }), /tag-x\.png is 9x9, not 4x2\n.*tag-x-1x1\.png is no PNG of the build, not 3x3/);
  assert.match(told(PICTURES + CANONICAL, {}), /is no PNG of the build/);
});

test('the pictures of a head carry what follows them, and a site weighs all its files', () => {
  assert.deepEqual(imagesOf(`<head>${PICTURES}</head>`).map((i) => [i.width, i.alt]), [['4', 'A & B'], ['3', 'A & B']]);
  assert.deepEqual(imagesOf('<meta property="og:image:alt" content="of nothing">'), []);
  assert.ok(judge('').bytes > 60);
});
