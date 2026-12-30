// The majordomus every workflow installs: one MAJORDOMUS_VERSION, read from the workflows that pin
// it. Two workflows that pin different versions are refused, so the README's prerequisites never
// name a version CI does not run (scripts/gates.mjs readme). Proven on scripts/fixtures/pins/ by
// scripts/check-derive.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const PINNED_BY = ['.github/workflows/ci.yml', '.github/workflows/refresh.yml', '.github/workflows/pages.yml'];

export function majordomusPin(root) {
  const pins = PINNED_BY.map((file) => {
    const match = readFileSync(join(root, file), 'utf8').match(/^\s*MAJORDOMUS_VERSION:\s*(v\d+\.\d+\.\d+)\s*$/m);
    if (!match) throw new Error(`${file}: no MAJORDOMUS_VERSION pin`);
    return match[1];
  });
  if (new Set(pins).size !== 1) {
    throw new Error(`MAJORDOMUS_VERSION differs: ${PINNED_BY.map((f, i) => `${f} ${pins[i]}`).join(', ')}`);
  }
  return pins[0];
}
