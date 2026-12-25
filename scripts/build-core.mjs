#!/usr/bin/env node
// Builds the Rust core (crates/, rule project.rust-core): the native gate target/release/page-depth
// and the same code as WebAssembly for the page that shows it, static/wasm/page-depth.wasm, with the
// policy it reads, static/wasm/page-depth.rhai. All are build output, never committed. cargo decides
// what is out of date, so a second run takes a moment.
//
// usage: node scripts/build-core.mjs             the native gate and the browser's module
//        node scripts/build-core.mjs --native    the native gate alone
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';

const ROOT = join(import.meta.dirname, '..');
const TARGET = join(ROOT, 'target');
const opts = cliArgs({ '--native': true });

function cargo(...args) {
  const run = spawnSync('cargo', args, { cwd: ROOT, stdio: 'inherit', env: { ...process.env, CARGO_TARGET_DIR: TARGET } });
  if (run.error) console.error(`core: cargo is not on PATH (https://rustup.rs): ${run.error.message}`);
  if (run.status !== 0) process.exit(run.status || 2);
}

cargo('build', '--release', '--quiet', '--locked', '--bin', 'page-depth');
if (!opts.native) {
  cargo('build', '--release', '--quiet', '--locked', '--lib', '--target', 'wasm32-unknown-unknown');
  const out = join(ROOT, 'static/wasm');
  mkdirSync(out, { recursive: true });
  copyFileSync(join(TARGET, 'wasm32-unknown-unknown/release/page_depth.wasm'), join(out, 'page-depth.wasm'));
  copyFileSync(join(ROOT, 'data/page-depth.rhai'), join(out, 'page-depth.rhai'));
  console.log(`core: static/wasm/page-depth.wasm, ${Math.round(statSync(join(out, 'page-depth.wasm')).size / 1024)} kB`);
}
