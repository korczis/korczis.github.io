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
import { checkBuiltCard, checkSiteMetadata } from './lib/og-site.mjs';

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

const CARD = { path: '/tags/x/', address: 'example.test/tags/x/', image: 'og/tag-x.png' };
const IMAGE = '<meta property="og:image" content="https://example.test/og/tag-x.png">';
const head = (...tags) => checkBuiltCard(tags.join(''), CARD, 'x');

test('a card draws the canonical address of its page, or og:url where the page is not indexed', () => {
  assert.deepEqual(head(IMAGE, '<link rel="canonical" href="https://example.test/tags/x/">'), []);
  const hidden = '<meta name="robots" content="noindex, follow">';
  assert.deepEqual(head(IMAGE, hidden, '<meta property="og:url" content="https://example.test/tags/x/">'), []);
  assert.match(head(IMAGE, hidden).join(), /has no og:url/);
});

test('refuses a page without a canonical URL, another address on the card and another card', () => {
  assert.match(head(IMAGE).join(), /has no canonical URL/);
  assert.match(head(IMAGE, '<link rel="canonical" href="https://example.test/y/">').join(), /the card draws example\.test\/tags\/x\/, .* is https:\/\/example\.test\/y\//);
  const canonical = '<link rel="canonical" href="https://example.test/tags/x/">';
  assert.match(head(canonical).join(), /names no og:image, not og\/tag-x\.png/);
  assert.match(head(canonical, IMAGE.replace('tag-x', 'home')).join(), /names https:\/\/example\.test\/og\/home\.png/);
});
