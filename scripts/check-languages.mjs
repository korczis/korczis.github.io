#!/usr/bin/env node
// The languages this repository's tooling is written in (rule project.rust-core). No Python: no
// tracked file of it, and no script, hook, workflow or package.json line that calls it. Every Rust
// source has a test, and every Lean file proves without `sorry`, `admit` or an axiom of its own.
//
// usage: node scripts/check-languages.mjs          exit 1 with file and line of each finding
//        node --test scripts/check-languages.mjs   its own tests: each defect is refused
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cliArgs } from './lib/cli.mjs';

const ROOT = join(import.meta.dirname, '..');
const RUNS = /^(?:\.github\/|\.githooks\/|scripts\/|tests?\/|crates\/|package\.json$|(?:justfile|Makefile)$)/;
// uv is also a Czech ending in a list of words, so in quotes alone it counts only as what a call runs.
const CALL = /(?:^|[\s"'`(|&;$=/])(?:(?:python[\d.]*|pip3?|pytest)(?=[\s"'`;)]|$)|uvx?(?=\s))|[([]["'`]uvx?["'`]/;
const HOSTED = /\bsetup-python@|\b(?:container|image):\s*["']?(?:\S+\/)?python\b/;
const SELF = 'scripts/check-languages.mjs';

// files: Map(path -> text) of what git tracks -> findings
export function judge(files) {
  const out = [];
  const crates = new Set([...files.keys()].map((f) => f.match(/^crates\/[^/]+(?=\/src\/)/)?.[0]).filter(Boolean));
  for (const crate of crates) {
    if (![...files.keys()].some((f) => f.startsWith(`${crate}/tests/`))) out.push(`${crate}: a crate without tests/`);
    if (![...files.keys()].some((f) => f.startsWith(`${crate}/lean/`) && f.endsWith('.lean'))) out.push(`${crate}: a crate without a Lean proof of what it states`);
  }
  for (const [file, text] of files) {
    if (/\.(?:py|pyi|ipynb)$/.test(file) || /(?:^|\/)(?:requirements[^/]*\.txt|pyproject\.toml|Pipfile)$/.test(file)) out.push(`${file}: a Python file`);
    const lines = text.split('\n');
    if (file.endsWith('.lean')) {
      lines.forEach((line, i) => { if (/^\s*(?:(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable|unsafe)\s+)*axiom\b|.*(?:\bby|:=|;|·)?\s*\b(?:sorry|admit)\s*$)/.test(line)) out.push(`${file}:${i + 1}: a proof left open: ${line.trim()}`); });
    }
    if (RUNS.test(file) && file !== SELF) {
      lines.forEach((line, i) => { if (!/^\s*(?:#(?!!)|\/\/)/.test(line) && (CALL.test(line) || HOSTED.test(line))) out.push(`${file}:${i + 1}: calls Python: ${line.trim().slice(0, 100)}`); });
    }
  }
  return out;
}

if (process.env.NODE_TEST_CONTEXT) {
  const of = (o) => judge(new Map(Object.entries(o)));
  test('a clean tree passes, a comment may name it', () => {
    assert.deepEqual(of({ 'scripts/a.sh': '# not python3 any more\nnode x.mjs', 'content/work/x.md': 'python3 is used there', 'scripts/b.mjs': '// python3\nconst s = "the pythonic way";' }), []);
  });
  test('a file, a call and a shebang are refused with their line', () => {
    assert.deepEqual(of({ 'tools/a.py': '', 'pyproject.toml': '' }), ['tools/a.py: a Python file', 'pyproject.toml: a Python file']);
    assert.deepEqual(of({ '.github/workflows/x.yml': 'run: |\n  v="$(python3 -c 1)"' }), ['.github/workflows/x.yml:2: calls Python: v="$(python3 -c 1)"']);
    for (const line of ['  - uses: actions/setup-python@v5', '    container: python:3.12', "    image: 'ghcr.io/x/python:3'"]) assert.equal(of({ '.github/workflows/x.yml': line }).length, 1, line);
    assert.equal(of({ 'test/cases/a.sh': 'python3 x', justfile: '  pip install y' }).length, 2);
    assert.equal(of({ 'scripts/x': '#!/usr/bin/env python3' }).length, 1);
    for (const line of ["spawn('uv', ['run'])", 'uv sync', '"x": "uvx y"']) assert.equal(of({ 'scripts/x.mjs': line }).length, 1, line);
    assert.deepEqual(of({ 'scripts/x.mjs': "const ENDINGS = ['ova', 'uv', 'ovo'];" }), []);
    assert.equal(of({ 'package.json': '"x": "pip install y"' }).length, 1);
  });
  test('a crate needs tests and a proof, a proof is closed', () => {
    const crate = { 'crates/a/src/lib.rs': '', 'crates/a/tests/a.rs': '', 'crates/a/lean/A.lean': '/-! no `sorry` here -/\ntheorem x : True := trivial' };
    assert.deepEqual(of(crate), []);
    assert.deepEqual(of({ 'crates/a/src/lib.rs': '' }), ['crates/a: a crate without tests/', 'crates/a: a crate without a Lean proof of what it states']);
    assert.equal(of({ ...crate, 'crates/a/lean/A.lean': 'theorem x : False := by\n  sorry' }).length, 1);
    assert.equal(of({ ...crate, 'crates/a/lean/A.lean': 'axiom magic : False\n@[simp] axiom m : False\nprivate axiom n : False' }).length, 3);
  });
} else {
  cliArgs();
  const tracked = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean);
  const files = new Map(tracked.map((f) => {
    const read = RUNS.test(f) || f.endsWith('.lean');
    try { return [f, read ? readFileSync(join(ROOT, f), 'utf8') : '']; } catch { return [f, '']; }
  }));
  const findings = judge(files);
  for (const f of findings) console.error(`✗ languages: ${f}`);
  console.log(`languages: ${files.size} files, no Python, every crate tested and proven, ${findings.length ? 'FAIL' : 'PASS'}`);
  process.exit(findings.length ? 1 : 0);
}
