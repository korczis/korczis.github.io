#!/usr/bin/env node
// The benchmarks of what this site computes (rule project.rust-core): each has a budget, is measured
// here and shown on /quality/. A benchmark is one entry of BENCHES; the ledger, the gate and the page
// follow from it. A time is the median of processor time, not of the clock: on a machine at a load of
// 140 the clock read 7 ms for work of 0.4 ms, and the gate would have judged the neighbours.
//
// usage: node scripts/bench.mjs           measure and print
//        node scripts/bench.mjs --check   the gate: exit 1 when a median is over its budget, or
//                                         data/bench.json does not list exactly these benchmarks
//        node scripts/bench.mjs --write   measure and write data/bench.json
// Run `npm run build` first: the depth of the site is measured on public/.
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';
import { contentPages, identity, languages, readToml } from './lib/derive.mjs';
import { cover, draw } from './lib/post-art.mjs';
import { feed, isPost, postOf, posts } from './lib/posts.mjs';
import { profiles } from './lib/tags.mjs';
import { ask } from './lib/core.mjs';
import { core as orderCore } from './build-order.mjs';
import { core as releaseCore, shell } from './version.mjs';
import { CUTS, property, ratchet } from './lib/demos.mjs';

const ROOT = join(import.meta.dirname, '..');
const LEDGER = join(ROOT, 'data/bench.json');

export function median(run, rounds) {
  const times = Array.from({ length: rounds }, () => {
    const start = process.cpuUsage();
    run();
    const { user, system } = process.cpuUsage(start);
    return (user + system) / 1000;
  }).sort((a, b) => a - b);
  return times[Math.floor(rounds / 2)];
}

// The ledger against the registry and the budgets.
export function judge(ledger, benches, now) {
  const findings = [];
  const listed = (ledger?.benches ?? []).map((b) => `${b.id} ${b.budget}`).join(', ');
  const wanted = benches.map((b) => `${b.id} ${b.budget}`).join(', ');
  if (listed !== wanted) findings.push(`data/bench.json lists "${listed}", not "${wanted}": run npm run bench -- --write`);
  for (const b of benches) if (!(now[b.id] <= b.budget)) findings.push(`${b.id}: ${now[b.id]} ms, over its budget of ${b.budget} ms`);
  return findings;
}

// One card drawn whole, from its text to its PNG, timed by the binary. It has only the
// clock, so it gives the fastest of seven turns, the one its neighbours disturbed least.
function socialCard() {
  const file = join(mkdtempSync(join(tmpdir(), 'bench-')), 'card.json');
  const { formats, scenes: { repository: { scene, tone } } } = readToml('data/social.toml');
  const card = { name: 'x', lang: 'en', author: identity().author, address: identity().host, title: 'A project of this site', description: 'What it does, said in one whole sentence.', pills: [], scene: { kind: scene, seed: '/', tone, shares: [0.6, 0.4] } };
  writeFileSync(file, JSON.stringify({ formats: formats.slice(0, 1).map(({ id, suffix, width, height, max_bytes }) => ({ id, suffix, width, height, max_bytes })), max_total: 1, cards: [card] }));
  return Number(shell([join(ROOT, 'target/release/social-card'), file, '--time', '7']).stdout);
}

// { id, budget (ms), of (what one turn covers), code, measure() -> ms }
function registry() {
  const pages = contentPages();
  const blog = pages.filter(isPost);
  const list = posts(pages);
  const read = blog.map(postOf);
  // The depth core as the browser runs it (WebAssembly), on every fortieth page of the build.
  const core = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(join(ROOT, 'static/wasm/page-depth.wasm')))).exports;
  const policy = readFileSync(join(ROOT, 'data/page-depth.rhai'), 'utf8');
  const sample = Object.entries(JSON.parse(readFileSync(join(ROOT, 'public/depth.json'), 'utf8'))).filter((_, i) => i % 40 === 0).map(([path, own]) => ({
    path, lang: path.startsWith('/cs/') ? 'cs' : 'en', own, site: identity().base, html: readFileSync(join(ROOT, 'public', path, 'index.html'), 'utf8'), policy,
  }));
  // Two lists of a thousand lines that share half of them.
  const [found, tolerated] = [0, 500].map((from) => Array.from({ length: 1000 }, (_, i) => `page-${from + i}: name`));
  return [
    { id: 'post_figure', budget: 2, code: 'scripts/lib/post-art.mjs', measure: () => median(() => blog.map(postOf), 15) / blog.length },
    { id: 'post_cover', budget: 2, code: 'scripts/lib/post-art.mjs', measure: () => median(() => read.map((p) => cover(p.figure, { accent: p.accent, lang: p.lang, title: p.alt })), 15) / read.length },
    { id: 'post_card', budget: 2, code: 'scripts/lib/post-art.mjs', measure: () => median(() => read.map((p) => draw(p.figure, { x: 860, y: 172, w: 264, h: 392 }, p.accent)), 15) / read.length },
    { id: 'feed', budget: 5, code: 'scripts/lib/posts.mjs', measure: () => median(() => languages().map((l) => feed(list, l, identity())), 7) },
    { id: 'property', budget: 50, code: 'scripts/lib/demos.mjs', measure: () => median(() => property(CUTS.right, { seed: 1, runs: 1000 }), 7) },
    { id: 'ratchet', budget: 50, code: 'scripts/lib/demos.mjs', measure: () => median(() => ratchet(found, tolerated), 7) },
    { id: 'tags', budget: 100, code: 'scripts/lib/tags.mjs', measure: () => median(() => profiles(pages, languages()), 7) },
    { id: 'depth_page', budget: 20, code: 'crates/page-depth/src/lib.rs', measure: () => median(() => sample.forEach((request) => { const { error } = ask(core, request); if (error) throw new Error(`depth_page: ${error}`); }), 5) / sample.length },
    // Timed by the binary itself: a child's processor time is not this process's.
    { id: 'project_order', budget: 20, code: 'crates/project-order/src/lib.rs', measure: () => orderCore(ROOT, ['15']) },
    { id: 'social_card', budget: 400, code: 'crates/social-card/src/lib.rs', measure: () => socialCard() },
    { id: 'release_version', budget: 20, code: 'crates/release-version/src/lib.rs', measure: () => releaseCore(shell, { tags: ['v1.0.0'], commits: Array.from({ length: 200 }, (_, i) => `fix(part): change ${i}`) }, ['15']) },
  ];
}

// The ledger /quality/ shows: each benchmark with what it took and its share of the budget.
export function save(file, benches, now) {
  const rows = benches.map(({ id, budget, code }) => ({ id, budget, code, ms: now[id], share: Math.round((100 * now[id]) / budget) }));
  writeFileSync(file, `${JSON.stringify({ schema: 'korczis-hub-bench/v1', measured_at: new Date().toISOString(), benches: rows }, null, 2)}\n`);
}

if (process.argv[1] === import.meta.filename) {
  const opts = cliArgs({ '--check': true, '--write': true });
  const benches = registry();
  const now = Object.fromEntries(benches.map((b) => [b.id, Number(b.measure().toPrecision(3))]));
  for (const b of benches) console.log(`${b.id.padEnd(12)} ${String(now[b.id]).padStart(8)} ms   budget ${b.budget} ms`);
  if (opts.write) save(LEDGER, benches, now);
  const findings = judge(existsSync(LEDGER) ? JSON.parse(readFileSync(LEDGER, 'utf8')) : null, benches, now);
  for (const f of findings) console.error(`✗ bench: ${f}`);
  if (opts.check || opts.write) {
    console.log(`bench: ${benches.length} benchmarks, ${findings.length ? 'FAIL' : 'PASS'}`);
    process.exit(findings.length ? 1 : 0);
  }
}
