#!/usr/bin/env node
// Copies the pinned browser bundles and the Inter font out of node_modules so the site self-hosts
// them (no CDN).
// Exact versions are pinned in package.json; static/js/vendor/ is ignored by git and rebuilt by
// every build, locally and in CI. ECharts is the exception: it is bundled from
// scripts/lib/echarts-entry.mjs with only the charts and components the site draws, because the
// full dist costs a phone 373 KB gzip. It is the site's one chart library; node graphs are
// Cytoscape.js laid out by ELK (the owner's standard, ADR 0011), drawn by static/js/graph-view.js
// with ELK's own worker file. The
// flowchart grammar and layout (scripts/lib/flowchart.mjs) are bundled too, as the global
// KorczisFlowchart: the work pages' architecture (static/js/viz/flow.js) parses with the very module
// the dossier gate does.
import { copyFileSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cliArgs } from './lib/cli.mjs';

cliArgs();

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TARGET = join(ROOT, 'static/js/vendor');
const BUNDLES = {
  'flowbite.min.js': 'node_modules/flowbite/dist/flowbite.min.js',
  'alpine.min.js': 'node_modules/alpinejs/dist/cdn.min.js',
  'p5.min.js': 'node_modules/p5/lib/p5.min.js',
  'd3.min.js': 'node_modules/d3/dist/d3.min.js',
  'cytoscape.min.js': 'node_modules/cytoscape/dist/cytoscape.min.js',
  'elk-api.js': 'node_modules/elkjs/lib/elk-api.js',
  'elk-worker.min.js': 'node_modules/elkjs/lib/elk-worker.min.js',
  // A work page renders its repository's README live: marked parses it, DOMPurify sanitises it.
  'marked.min.js': 'node_modules/marked/lib/marked.umd.js',
  'purify.min.js': 'node_modules/dompurify/dist/purify.min.js',
};

// Inter, the variable font the theme names (styles/app.css): the latin subset every page needs
// and latin-ext for Czech, each about 50 and 85 KB. static/fonts/ is rebuilt like the bundles.
const FONTS_TARGET = join(ROOT, 'static/fonts');
const FONT_DIR = 'node_modules/@fontsource-variable/inter/files';
const FONTS = ['inter-latin-wght-normal.woff2', 'inter-latin-ext-wght-normal.woff2'];
// The SIL Open Font License travels with the font files it covers.
const FONT_LICENCE = 'OFL.txt';

// Bundled from the repository's own modules: the bundle and the global it defines (none: the entry
// sets its own).
const BUILT = {
  'echarts.min.js': ['scripts/lib/echarts-entry.mjs', null],
  'flowchart.min.js': ['scripts/lib/flowchart.mjs', 'KorczisFlowchart'],
  // What the academy's demonstrations compute (static/js/components/academy.js).
  'demos.min.js': ['scripts/lib/demos.mjs', 'KorczisDemos'],
};

mkdirSync(TARGET, { recursive: true });
mkdirSync(FONTS_TARGET, { recursive: true });
for (const name of readdirSync(FONTS_TARGET)) {
  if (!FONTS.includes(name) && name !== FONT_LICENCE) rmSync(join(FONTS_TARGET, name));
}
for (const name of FONTS) copyFileSync(join(ROOT, FONT_DIR, name), join(FONTS_TARGET, name));
copyFileSync(join(ROOT, FONT_DIR, '../LICENSE'), join(FONTS_TARGET, FONT_LICENCE));
// A bundle the site no longer ships (a library dropped from BUNDLES) must not linger in a local
// build's output: the directory holds exactly these files.
for (const name of readdirSync(TARGET)) {
  if (!(name in BUNDLES) && !(name in BUILT)) rmSync(join(TARGET, name));
}
for (const [name, source] of Object.entries(BUNDLES)) {
  copyFileSync(join(ROOT, source), join(TARGET, name));
}
for (const [name, [entry, globalName]] of Object.entries(BUILT)) {
  buildSync({
    entryPoints: [join(ROOT, entry)],
    outfile: join(TARGET, name),
    bundle: true,
    minify: true,
    format: 'iife',
    ...(globalName ? { globalName } : {}),
    target: 'es2020',
    legalComments: 'eof',
    logLevel: 'warning',
  });
}
console.log(`vendor: ${Object.keys(BUNDLES).length + Object.keys(BUILT).length} bundles -> static/js/vendor/, ${FONTS.length} fonts -> static/fonts/`);
