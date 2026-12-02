#!/usr/bin/env node
// Writes the markdown twin of every built page that declares one (rule project.bot-discoverability):
// a page whose head carries <link rel="alternate" type="text/markdown" href="<its own URL>index.md">
// gets <its directory>/index.md, the main text as a reader-mode extractor keeps it
// (scripts/lib/extract.mjs), with its links, ending with the page's canonical URL. The twin is
// derived from the built HTML after `zola build`, so it is the page's own words and cannot drift;
// an answer engine that prefers Markdown reads exactly what the page shows. Today /hire/ declares
// one in every language (templates/hire.html).
//
// usage: node scripts/build-twins.mjs [--site <dir>]           write the twins (npm run build does)
//        node scripts/build-twins.mjs [--site <dir>] --check   exit 1 if a declared twin is missing
//                                                              or differs from the page's extraction
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/derive.mjs';
import { extract, toMarkdown } from './lib/extract.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--site': '<dir>', '--check': true });
const SITE = opts.site ?? process.env.SITE_DIR ?? join(ROOT, 'public');

const html = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
  const path = join(dir, e.name);
  return e.isDirectory() ? html(path) : e.name === 'index.html' ? [path] : [];
});

// The twins a site declares: [page file, twin file, markdown].
function twins(site) {
  const out = [];
  for (const file of html(site)) {
    const page = readFileSync(file, 'utf8');
    const canonical = page.match(/<link rel="canonical" href="([^"]*)"/)?.[1];
    const declared = page.match(/<link rel="alternate" type="text\/markdown" href="([^"]*\/index\.md)"/)?.[1];
    if (!canonical || !declared || declared !== `${canonical}index.md`) continue;
    out.push([file, file.replace(/index\.html$/, 'index.md'), toMarkdown(extract(page), canonical)]);
  }
  return out;
}

if (!existsSync(SITE)) {
  console.error(`✗ ${SITE} does not exist: run zola build first`);
  process.exit(1);
}
const found = [];
const list = twins(SITE);
for (const [, twin, md] of list) {
  const rel = twin.slice(SITE.length + 1);
  if (opts.check) {
    if (!existsSync(twin)) found.push(`${rel} is missing`);
    else if (readFileSync(twin, 'utf8') !== md) found.push(`${rel} differs from its page's extraction`);
  } else {
    writeFileSync(twin, md);
  }
}
if (found.length) {
  for (const f of found) console.error(`✗ ${f}`);
  process.exit(1);
}
console.log(`twins: ${list.length} markdown twin(s) ${opts.check ? 'current' : 'written'}: ${list.map(([, t]) => t.slice(SITE.length + 1)).join(', ')}`);
