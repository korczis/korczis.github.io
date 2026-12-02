#!/usr/bin/env node
// Checks the flowchart grammar and layered layout (scripts/lib/flowchart.mjs) that draw every
// dossier's architecture on its work page (static/js/viz/flow.js), offline:
//   - the fixtures in scripts/fixtures/flowchart/: every shape, link, label form, subgraph and
//     comment of the grammar parses to exactly the expected nodes, edges and groups, and every
//     refused form (other heads, directives, :::class, unclosed labels, stray words) fails with its
//     line and reason; layouts, traces and neighbours match their expected values;
//   - every data/dossiers/<repo>.json: its architecture parses, has 4 to 12 nodes, every edge joins
//     two of them, the layout places every node once with no two in the same slot of a layer and no
//     edge within a layer, and the same input gives the same layout;
//   - the browser's copy: scripts/lib/flowchart.mjs bundled as scripts/vendor.mjs bundles it (the
//     global KorczisFlowchart) parses and lays out every dossier exactly as the module does.
//
// usage: node scripts/check-flowchart.mjs    exit 0 when every assertion holds, 1 with each failure
//          --dir <dir>      the dossiers in another directory than data/dossiers
//          --bundle <file>  this script as the browser's copy instead of a fresh bundle of the module
//        scripts/check-refusals.mjs runs it with both, over a broken architecture and a skewed copy
import { readFileSync, readdirSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import { ROOT } from './lib/derive.mjs';
import { FlowchartError, layout, neighbours, parse, trace } from './lib/flowchart.mjs';
import { cliArgs } from './lib/cli.mjs';

const opts = cliArgs({ '--dir': '<dir>', '--bundle': '<file>' });

const FIX = join(ROOT, 'scripts/fixtures/flowchart');
const fixture = (name) => JSON.parse(readFileSync(join(FIX, name), 'utf8'));
const failures = [];
let passed = 0;
function check(what, actual, expected) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed += 1;
  else failures.push(`${what}: got ${JSON.stringify(actual)}, expected ${JSON.stringify(expected)}`);
}
const sorted = (set) => [...set].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

// --- the grammar -----------------------------------------------------------------------------------
const grammar = fixture('parse.json');
for (const c of grammar.valid) check(`parse: ${c.name}`, parse(c.source), c.expect);
for (const c of grammar.invalid) {
  let message = null;
  let typed = false;
  try {
    parse(c.source);
  } catch (error) {
    message = error.message;
    typed = error instanceof FlowchartError && Number.isInteger(error.line);
  }
  check(`refuses: ${c.name}`, Boolean(message?.includes(c.error)) && typed, true);
  if (!message?.includes(c.error)) failures.push(`refuses: ${c.name}: said ${JSON.stringify(message)}`);
}

// --- layout, trace, neighbours ------------------------------------------------------------------------
const laid = fixture('layout.json');
for (const c of laid.layout) check(`layout: ${c.name}`, layout(parse(c.source), c.options), c.expect);
const g = parse(laid.trace.source);
for (const c of laid.trace.cases) {
  const r = c.mode ? trace(g, c.from, c.mode) : trace(g, c.from);
  check(`trace: ${c.name}`, [sorted(r.nodes), sorted(r.edges)], [c.nodes, c.edges]);
}
{
  const { source, from, nodes, edges } = laid.trace.cycle;
  const r = trace(parse(source), from, 'down');
  check('trace: a cycle ends', [sorted(r.nodes), sorted(r.edges)], [nodes, edges]);
}
const near = neighbours(g);
for (const [id, want] of Object.entries(laid.trace.neighbours)) {
  check(`neighbours of ${id}`, { in: near.get(id).in.map((e) => e.from), out: near.get(id).out.map((e) => e.to) }, want);
}

// --- every dossier -----------------------------------------------------------------------------------
const DIR = opts.dir ? (isAbsolute(opts.dir) ? opts.dir : resolve(opts.dir)) : join(ROOT, 'data/dossiers');
const shown = relative(ROOT, DIR).startsWith('..') ? DIR : relative(ROOT, DIR);
const dossiers = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort()
  .map((f) => [f, JSON.parse(readFileSync(join(DIR, f), 'utf8')).architecture.mermaid]);
const outcomes = new Map();
for (const [file, source] of dossiers) {
  const where = `${shown}/${file}`;
  let graph;
  try {
    graph = parse(source);
  } catch (error) {
    failures.push(`${where}: does not parse (${error.message})`);
    continue;
  }
  const ids = new Set(graph.nodes.map((n) => n.id));
  check(`${where}: 4 to 12 nodes`, ids.size >= 4 && ids.size <= 12, true);
  check(`${where}: every edge joins two nodes`, graph.edges.every((e) => ids.has(e.from) && ids.has(e.to)), true);
  const l = layout(graph);
  check(`${where}: the layout places every node once`, l.nodes.map((n) => n.id), graph.nodes.map((n) => n.id));
  const slots = l.nodes.map((n) => `${n.layer}:${n.slot}`);
  check(`${where}: no two nodes share a slot`, new Set(slots).size, slots.length);
  const at = new Map(l.nodes.map((n) => [n.id, n.layer]));
  // Longest-path layers: no edge (but a self-loop) joins two nodes of one layer.
  check(`${where}: no edge within a layer`, graph.edges.every((e) => e.from === e.to || at.get(e.to) !== at.get(e.from)), true);
  check(`${where}: the same input lays out the same way`, layout(parse(source)), l);
  outcomes.set(file, { graph, layout: l });
}

// --- the browser's copy ------------------------------------------------------------------------------
const bundle = opts.bundle ? readFileSync(opts.bundle, 'utf8') : buildSync({
  entryPoints: [join(ROOT, 'scripts/lib/flowchart.mjs')],
  bundle: true, minify: true, format: 'iife', globalName: 'KorczisFlowchart', target: 'es2020', write: false,
}).outputFiles[0].text;
const sandbox = {};
runInNewContext(`${bundle};this.KorczisFlowchart = KorczisFlowchart;`, sandbox);
const browser = sandbox.KorczisFlowchart;
let same = 0;
for (const [file, source] of dossiers) {
  const mine = outcomes.get(file);
  if (!mine) continue;
  const theirs = { graph: browser.parse(source), layout: browser.layout(browser.parse(source)) };
  if (JSON.stringify(theirs) === JSON.stringify(mine)) same += 1;
  else failures.push(`${shown}/${file}: the browser bundle parses or lays it out differently`);
}
check('the bundle exposes the module', ['parse', 'layout', 'trace', 'neighbours', 'FlowchartError'].every((k) => typeof browser[k] === 'function'), true);

if (failures.length) {
  for (const f of failures) console.error(`✗ ${f}`);
  console.error(`flowchart: ${failures.length} failure(s), ${passed} assertion(s) held`);
  process.exit(1);
}
console.log(`flowchart: ${grammar.valid.length} grammar and ${grammar.invalid.length} refusal fixtures, ${laid.layout.length} layouts, `
  + `${dossiers.length} dossiers parsed and laid out (${same} identical in the browser bundle), ${passed} assertions, PASS`);
