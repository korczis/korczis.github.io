#!/usr/bin/env node
// Checks every Lean proof under crates/*/lean (rule project.rust-core) with the compiler, a warning
// being an error, and asks of every theorem which axioms it rests on: only Lean's own three pass, so
// neither `sorry` nor an axiom of ours hides in a proof. Then it proves itself: a copy with one
// theorem made false is refused, and so is one that rests on an added axiom.
//
// usage: node scripts/check-proofs.mjs     exit 1 when a proof fails or a false one passes
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cliArgs } from './lib/cli.mjs';

cliArgs();
const CRATES = join(import.meta.dirname, '..', 'crates');
const lean = (file) => spawnSync('lean', ['-DwarningAsError=true', file], { encoding: 'utf8' });
const scratch = mkdtempSync(join(tmpdir(), 'proofs-'));
const OWN = new Set(['propext', 'Quot.sound', 'Classical.choice']);
const THEOREM = /^(?:@\[[^\]]*\]\s*)?(?:(?:private|protected)\s+)?theorem\s+(\S+)/gm;
let theorems = 0;
let bad = 0;
const refuse = (text) => { bad += 1; console.error(`✗ proofs: ${text}`); };
// The file with a question after it for each theorem -> { run, foreign: axioms that are not Lean's }
function rests(text, name) {
  const space = text.match(/^namespace (\S+)/m)?.[1];
  const names = [...text.matchAll(THEOREM)].map((m) => (space ? `${space}.${m[1]}` : m[1]));
  const file = join(scratch, name);
  writeFileSync(file, `${text}\n${names.map((n) => `#print axioms ${n}`).join('\n')}\n`);
  const run = lean(file);
  const told = [...(run.stdout ?? '').matchAll(/depends on axioms: \[([^\]]*)\]/g)].flatMap((m) => m[1].split(',').map((a) => a.trim()));
  return { run, names, foreign: told.filter((a) => !OWN.has(a)) };
}
for (const crate of readdirSync(CRATES)) {
  const dir = join(CRATES, crate, 'lean');
  for (const name of existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.lean')) : []) {
    const text = readFileSync(join(dir, name), 'utf8');
    const { run, names, foreign } = rests(text, name);
    theorems += names.length;
    if (run.error) { refuse(`lean is not on PATH (https://lean-lang.org): ${run.error.message}`); continue; }
    if (run.status !== 0) refuse(`${crate}/${name}: ${run.stdout.trim()}`);
    if (foreign.length) refuse(`${crate}/${name}: rests on ${foreign.join(', ')}`);
    const planted = rests(`${text}\n@[simp] axiom planted : (1 : Nat) = 2\ntheorem leans : (1 : Nat) = 2 := planted\n`.replace(/^namespace .*$|^end .*$/gm, ''), `axiom-${name}`);
    if (!planted.foreign.includes('planted')) refuse(`${crate}/${name}: an added axiom is not noticed`);
    // The last statement of the file that compares with ≤, turned round: no longer provable.
    const at = text.lastIndexOf(' ≤ ', text.lastIndexOf(':= by'));
    const broken = join(scratch, name);
    writeFileSync(broken, `${text.slice(0, at)} > ${text.slice(at + 3)}`);
    if (at < 0 || lean(broken).status === 0) refuse(`${crate}/${name}: a false statement passes, so the check proves nothing`);
  }
}
rmSync(scratch, { recursive: true });
if (!theorems) refuse('no theorem found');
console.log(`proofs: ${theorems} theorems, ${bad ? 'FAIL' : 'PASS'}`);
process.exit(bad ? 1 : 0);
