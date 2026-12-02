#!/usr/bin/env node
// Tells the IndexNow engines which pages changed (rule project.bot-discoverability). Bing, whose
// index ChatGPT search and Copilot draw on, Seznam, Yandex, Naver and the other participants share
// one endpoint (https://www.indexnow.org/documentation). pages.yml runs this after the production
// verify; it never fails a deploy: a refused or unreachable endpoint is logged and exits 0.
//
// The changed pages are derived: every <loc> of the deployed sitemap.xml that is new, or whose
// lastmod differs, against the sitemap production served before the deploy (--previous); with no
// previous sitemap, every page. The key and endpoint are data/crawlers.toml [indexnow]; the key file
// /<key>.txt is in the site, which proves the host to the engines.
//
// usage: node scripts/indexnow.mjs --site <dir> [--previous <sitemap.xml>] [--dry-run] [--endpoint <url>]
//          --dry-run   lists the URLs it would submit and sends nothing
//          --endpoint  another endpoint than data/crawlers.toml's (the self-test of
//                      scripts/lib/discoverability.mjs points it at a local server)
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { identity, readToml } from './lib/derive.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--site': '<dir>', '--previous': '<sitemap.xml>', '--dry-run': true, '--endpoint': '<url>' });
const site = opts.site ?? 'public';
const { key, endpoint: configured, max_urls: max } = readToml('data/crawlers.toml').indexnow;
const endpoint = opts.endpoint ?? configured;
const me = identity();

const entries = (xml) => new Map([...xml.matchAll(/<url>\s*<loc>([^<]*)<\/loc>(?:\s*<lastmod>([^<]*)<\/lastmod>)?/g)].map((m) => [m[1], m[2] ?? '']));
const sitemap = join(site, 'sitemap.xml');
if (!existsSync(sitemap)) {
  console.log(`indexnow: ${sitemap} does not exist, nothing submitted`);
  process.exit(0);
}
const now = entries(readFileSync(sitemap, 'utf8'));
const before = opts.previous && existsSync(opts.previous) ? entries(readFileSync(opts.previous, 'utf8')) : null;
const changed = [...now].filter(([loc, lastmod]) => !before || !before.has(loc) || before.get(loc) !== lastmod).map(([loc]) => loc).slice(0, max);
console.log(`indexnow: ${changed.length} of ${now.size} pages ${before ? 'changed since the previous sitemap' : 'submitted (no previous sitemap)'}`);
for (const u of changed.slice(0, 20)) console.log(`  ${u}`);
if (changed.length > 20) console.log(`  ... and ${changed.length - 20} more`);
if (!changed.length || opts.dryRun) process.exit(0);
if (!existsSync(join(site, `${key}.txt`))) {
  console.log(`indexnow: the key file /${key}.txt is not in ${site}, nothing submitted`);
  process.exit(0);
}

try {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: me.host, key, keyLocation: `${me.base}/${key}.txt`, urlList: changed }),
    signal: AbortSignal.timeout(30000),
  });
  // 200 received, 202 received with the key still to be validated; anything else is logged.
  console.log(`indexnow: ${endpoint} answered ${res.status} ${res.statusText}${res.ok ? '' : `: ${(await res.text()).slice(0, 300)}`}`);
} catch (error) {
  console.log(`indexnow: ${endpoint} unreachable (${error.message}); the deploy stands`);
}
