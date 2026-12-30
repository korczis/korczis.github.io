#!/usr/bin/env node
// Runs the tests of the Rust core (crates/, rule project.rust-core) with every line counted, and
// refuses a line of crates/*/src no test ran. The compiler's own instrumentation and the llvm-tools
// of the pinned toolchain do the counting, so nothing else is installed. Only this workspace's crates
// are instrumented (RUSTC_WORKSPACE_WRAPPER): their dependencies are compiled once for every test run.
//
// usage: node scripts/check-core.mjs     exit 1 on a failing test or a line no test ran
import { spawnSync } from 'node:child_process';
import { globSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { cliArgs } from './lib/cli.mjs';

cliArgs();
const ROOT = join(import.meta.dirname, '..');
const out = mkdtempSync(join(tmpdir(), 'core-'));
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, env: { ...process.env, CARGO_TARGET_DIR: join(ROOT, 'target'), ...env } });
  if (r.error || r.status !== 0) {
    console.error(`✗ core: ${cmd} ${args.join(' ')}\n${r.error?.message ?? (r.stdout + r.stderr).split('\n').filter((l) => !/^\{|^\s+Compiling/.test(l)).join('\n')}`);
    rmSync(out, { recursive: true });
    process.exit(1);
  }
  return r.stdout;
};
const sysroot = run('rustc', ['--print', 'sysroot']).trim();
const tool = (name) => globSync(join(sysroot, 'lib/rustlib/*/bin', name))[0] ?? name;
const wrapper = join(ROOT, 'target/count-lines');
mkdirSync(join(ROOT, 'target'), { recursive: true });
// bash, not sh: Ubuntu's sh is dash, which drops a variable whose name has a hyphen, and the tests
// read CARGO_BIN_EXE_page-depth at compile time.
writeFileSync(wrapper, '#!/usr/bin/env bash\nexec "$@" -C instrument-coverage\n', { mode: 0o755 });
// A compiler cache (sccache) takes the wrapper for the compiler and refuses it, so none is used here.
const flags = { RUSTC_WRAPPER: '', RUSTC_WORKSPACE_WRAPPER: wrapper, LLVM_PROFILE_FILE: join(out, '%p-%m.profraw') };
const messages = run('cargo', ['test', '--locked', '--message-format=json-render-diagnostics'], flags);
const lines = messages.split('\n').filter((l) => l.startsWith('{')).map((l) => JSON.parse(l));
const binaries = lines.filter((l) => l.executable).map((l) => l.executable);
const tests = [...messages.matchAll(/test result: ok\. (\d+) passed/g)].reduce((n, m) => n + Number(m[1]), 0);
const data = join(out, 'all.profdata');
run(tool('llvm-profdata'), ['merge', '-sparse', ...globSync(join(out, '*.profraw')), '-o', data]);
const report = run(tool('llvm-cov'), ['export', '--format=lcov', `--instr-profile=${data}`, '--ignore-filename-regex=(registry|rustc|tests)/', ...binaries.flatMap((b, i) => (i ? ['--object', b] : [b]))]);
rmSync(out, { recursive: true });
let total = 0;
const missed = [];
for (const file of report.split('end_of_record')) {
  const name = relative(ROOT, file.match(/^SF:(.*)$/m)?.[1] ?? ROOT);
  for (const [, line, count] of file.matchAll(/^DA:(\d+),(\d+)$/gm)) {
    total += 1;
    if (count === '0') missed.push(`${name}:${line}`);
  }
}
for (const m of missed) console.error(`✗ core: ${m} never ran under the tests`);
console.log(`core: ${tests} tests, ${total} lines, ${missed.length} never ran, ${missed.length || !total || !tests ? 'FAIL' : 'PASS'}`);
process.exit(missed.length || !total || !tests ? 1 : 0);
