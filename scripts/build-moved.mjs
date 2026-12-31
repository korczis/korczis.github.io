#!/usr/bin/env node
// Leaves a page at every address that moved to another home (data/moved.toml), written into the built
// site after Zola: it sends the reader on to the new address with the query and the fragment kept
// (scripts/lib/moved.mjs). Such a page is no page of this site, so it is in no sitemap, search index
// or list; an address the site itself renders is refused, never overwritten.
//
// usage: node scripts/build-moved.mjs [--site <dir>]            write the pages (npm run build does)
//        node scripts/build-moved.mjs [--site <dir>] --check    exit 1 when the list is wrong, a page is
//          missing or differs, the sitemap, site.json or the search index names an address that moved,
//          a new address on this host is no page of the build, or 404.html leads no such address on
// --site defaults to SITE_DIR, else public/. scripts/check-moved.mjs runs every line of this file.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';
import { ROOT, config, languages, readToml, t } from './lib/derive.mjs';
import { pageOf, pagesOf, problems } from './lib/moved.mjs';

const SELF = fileURLToPath(import.meta.url);
const INDEXES = ['sitemap.xml', 'site.json', 'palette.json', 'cs/palette.json', 'llms.txt', 'llms-full.txt'];

export function main(argv, { entries = readToml('data/moved.toml').moved, langs = languages(), base = `${config().base_url.replace(/\/$/, '')}/` } = {}) {
  const opts = cliArgs({ '--site': '<dir>', '--check': true }, { argv, file: SELF });
  const site = resolve(ROOT, opts.site || process.env.SITE_DIR || 'public');
  const findings = problems(entries);
  const pages = findings.length ? [] : pagesOf(entries, langs).map((p) => ({
    ...p, file: join(site, p.path, 'index.html'), html: pageOf(p, { title: t('moved_title', p.lang), lead: t('moved_lead', p.lang) }),
  }));
  if (!existsSync(join(site, 'index.html'))) findings.push(`${site}/index.html does not exist: run npm run build first`);
  else if (opts.check) {
    for (const p of pages) {
      if (!existsSync(p.file)) findings.push(`${p.path} moved, and the build has no page there: run npm run build`);
      else if (readFileSync(p.file, 'utf8') !== p.html) findings.push(`${p.path} is not the page scripts/build-moved.mjs writes: run npm run build`);
      if (p.to.startsWith(base) && !existsSync(join(site, p.to.slice(base.length), 'index.html'))) findings.push(`${p.path} leads to ${p.to}, which is no page of this build`);
    }
    for (const rel of INDEXES.filter((f) => existsSync(join(site, f)))) {
      const text = readFileSync(join(site, rel), 'utf8');
      for (const e of entries) if (text.includes(`${base.slice(0, -1)}${e.from}`)) findings.push(`${rel} names ${base.slice(0, -1)}${e.from}, which moved to ${e.to}`);
    }
    const lost = existsSync(join(site, '404.html')) ? readFileSync(join(site, '404.html'), 'utf8') : '';
    for (const e of entries) if (!lost.includes(`[${JSON.stringify(e.from)}, ${JSON.stringify(e.to)}]`)) findings.push(`404.html does not lead ${e.from} on to ${e.to}`);
  } else {
    for (const p of pages) {
      if (existsSync(p.file) && !/<noscript><meta http-equiv="refresh"/.test(readFileSync(p.file, 'utf8'))) {
        findings.push(`${p.path} is a page of this site: it did not move`);
        continue;
      }
      mkdirSync(dirname(p.file), { recursive: true });
      writeFileSync(p.file, p.html);
    }
  }
  for (const f of findings) console.error(`✗ moved: ${f}`);
  console.log(`moved: ${pages.length} addresses of ${entries.length} moved places ${opts.check ? 'checked' : 'written'}, ${findings.length ? `${findings.length} findings, FAIL` : 'PASS'}`);
  return findings.length ? 1 : 0;
}

if (process.argv[1] === SELF) process.exitCode = main(process.argv.slice(2));
