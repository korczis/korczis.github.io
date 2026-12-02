#!/usr/bin/env node
// Discoverability gate (rule project.bot-discoverability): scores every channel through which answer
// engines, crawlers and sourcing tools find the owner (robots, sitemap, indexnow, head, jsonld,
// extractor, llms, twin, resume, entity; scripts/lib/discoverability.mjs says what each asserts) on
// the built site in public/ (or SITE_DIR) and the data, and refuses a regression.
//
// usage: node scripts/check-discoverability.mjs --check      the gate: exit 1 on any failed assertion,
//                                                           or a channel or metric worse than the
//                                                           committed data/discoverability.json
//        node scripts/check-discoverability.mjs --write      write data/discoverability.json (what
//                                                           /hire/machines/ renders); exit 1 on a
//                                                           failed assertion
//        node scripts/check-discoverability.mjs --report     every session's evaluation: the scores,
//                                                           the weakest channel and the next strategy
//                                                           from the curated note, the age of the
//                                                           crawler list; never fails
//        node scripts/check-discoverability.mjs --freshness  monitor.yml, daily: exit 1 when the crawler
//                                                           list (data/crawlers.toml verified) or the
//                                                           note (.ai/repo/knowledge/curated/
//                                                           ai-readers-and-sourcing-tools.md, its line
//                                                           "Verified against the vendors' pages")
//                                                           is older than max_age_days, so the vendors'
//                                                           pages are read again
//          --at <YYYY-MM-DD>  judge --freshness as of that day, not today (scripts/check-refusals.mjs
//                             asks a day past max_age_days, which must be refused, and the day the
//                             list was verified, which must pass)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './lib/derive.mjs';
import { freshness, indexnowSelfTest, measure, metrics } from './lib/discoverability.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--check': true, '--write': true, '--report': true, '--freshness': true, '--at': '<YYYY-MM-DD>' });
const SITE = process.env.SITE_DIR || join(ROOT, 'public');
const TARGET = join(ROOT, 'data/discoverability.json');
const NOTE = '.ai/repo/knowledge/curated/ai-readers-and-sourcing-tools.md';

if (opts.freshness) {
  const f = freshness(opts.at ? Date.parse(`${opts.at}T00:00:00Z`) : Date.now());
  const stale = [['data/crawlers.toml verified', f.crawlers], [`${NOTE} Verified line`, f.note]].filter(([, x]) => !(x.age <= f.max));
  for (const [what, x] of stale) console.error(`✗ ${what} ${x.date ?? 'is missing'}${x.date ? ` is ${x.age} days old (at most ${f.max})` : ''}: re-read the vendors' pages and update both`);
  if (stale.length) process.exit(1);
  console.log(`crawlers: the list (${f.crawlers.date}) and the note (${f.note.date}) are ${Math.max(f.crawlers.age, f.note.age)} of at most ${f.max} days old, PASS`);
  process.exit(0);
}

if (!existsSync(join(SITE, 'index.html'))) {
  console.error(`✗ ${SITE}/index.html does not exist: run npm run build first`);
  process.exit(opts.report ? 0 : 1);
}
const result = measure({ site: SITE });
// scripts/indexnow.mjs runs only after a deploy: its behaviour is proven here on fixtures, as part of
// the indexnow channel (not on --report, which never waits on a server).
if (!opts.report) {
  const ix = result.channels.find((c) => c.id === 'indexnow');
  const failedCases = await indexnowSelfTest();
  ix.total += 1;
  if (failedCases.length) ix.findings.push(...failedCases);
  else ix.passed += 1;
  ix.value = Math.round((1000 * ix.passed) / ix.total) / 10;
}
const list = metrics(result);
const doc = {
  schema: 'korczis-hub-discoverability/v1',
  channels: result.channels.map(({ id, passed, total, value }) => ({ id, passed, total, value })),
  metrics: list,
};
const findings = result.channels.flatMap((c) => c.findings.map((f) => `${c.id}: ${f}`));

if (opts.report) {
  const f = freshness();
  console.log('discoverability, per channel (passed/total):');
  for (const c of result.channels) console.log(`  ${c.id.padEnd(10)} ${String(c.value).padStart(5)}  ${c.passed}/${c.total}${c.findings.length ? `  ${c.findings[0]}` : ''}`);
  for (const m of list.filter((x) => !x.id.match(/^discoverability\.[a-z]+$/))) console.log(`  ${m.id}: ${m.value} (${m.direction})`);
  // The next strategy: the weakest channel's line under "## Strategies" of the note, or, with every
  // channel whole, the first entry of its "## Next strategies".
  const note = readFileSync(join(ROOT, NOTE), 'utf8');
  const weakest = [...result.channels].sort((a, b) => a.value - b.value)[0];
  const section = (name) => (note.split(`\n## ${name}\n`)[1] ?? '').split('\n## ')[0];
  const line = weakest.value < 100
    ? section('Strategies').split('\n').find((l) => l.startsWith(`- \`${weakest.id}\``))
    : section('Next strategies').split('\n').find((l) => /^\d+\. /.test(l));
  console.log(weakest.value < 100 ? `weakest: ${weakest.id} (${weakest.value})` : 'weakest: none, every channel is whole');
  console.log(`next strategy (${NOTE}): ${line ? line.replace(/^(- |\d+\. )/, '') : 'none listed'}`);
  console.log(`crawler list verified ${f.crawlers.date} (${f.crawlers.age} days; re-verify at ${f.max})`);
  process.exit(0);
}

const text = `${JSON.stringify(doc, null, 1)}\n`;
if (opts.write) writeFileSync(TARGET, text);
if (opts.check && existsSync(TARGET)) {
  const was = JSON.parse(readFileSync(TARGET, 'utf8'));
  for (const m of list) {
    const before = (was.metrics ?? []).find((x) => x.id === m.id);
    if (!before) continue;
    const worse = m.direction === 'up' ? m.value < before.value - m.tolerance : m.value > before.value + m.tolerance;
    if (worse) findings.push(`${m.id} regressed: ${before.value} -> ${m.value} (${m.direction}, tolerance ${m.tolerance})`);
  }
  if (!findings.length && readFileSync(TARGET, 'utf8') !== text) console.log('note: data/discoverability.json differs from this build without a regression; node scripts/check-discoverability.mjs --write refreshes it');
} else if (opts.check) findings.push('data/discoverability.json is missing: node scripts/check-discoverability.mjs --write');

if (findings.length) {
  for (const f of findings) console.error(`✗ ${f}`);
  process.exit(1);
}
console.log(`discoverability: ${result.channels.map((c) => `${c.id} ${c.passed}/${c.total}`).join(', ')}${opts.write ? '; data/discoverability.json written' : ''}, PASS`);
