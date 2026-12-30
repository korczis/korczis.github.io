---
id: project.rust-core
version: 1
kind: rule
title: New computation is Rust with its policy in Rhai, tested, benchmarked and proven; no Python
description: What the site computes anew lives in crates/ as one core that runs natively in the gates and as WebAssembly on the page that shows it; its policy is a Rhai script; tests, properties, a benchmark with a budget and a Lean proof of what it states come with it; no tracked file is Python and nothing here calls it.
statement: Write no Python and call none, in a script, a hook, a workflow or a one-off edit. Put a new computation in a crate under crates/ with tests/ and lean/, its policy in a Rhai file under data/, and a benchmark with a budget in scripts/bench.mjs; run the same code as WebAssembly where a page shows it. Keep Cargo.lock on crates.io alone. Node.js stays for what drives Zola, the browser and npm packages. Keep the languages, depth-core, proofs and bench gates passing.
status: active
class: blocking
depends_on: [project.new-code-tested@1, project.nda-never-named@1]
tags: [rust, wasm, rhai, lean, benchmarks, tooling]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-languages.mjs (languages), scripts/check-core.mjs (depth-core), scripts/check-proofs.mjs (proofs) and scripts/bench.mjs (bench), which the gate manifest runs in npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-25, verbatim: "nenavidim python, chci vsude kde to je mozne
rhai/rust/wasm + full test bench lean coverage, enforced, always" (no Python; Rust, WebAssembly and
Rhai wherever possible, with full tests, benchmarks, Lean and coverage, enforced, always).

Python was called in three places that day: twice to serve the audit's build, once to read a line of
`zola.toml` in the deploy.

# Required behaviour

- **One core, two targets.** The gate and the page run the same function, so what a reader measures
  is what the build was judged by.
- **A proof is about the definition.** The Lean file says what it proves and what it does not; a
  property test compares the Rust with a direct transcription of the definition Lean proves.
- **A lockfile is published.** Every `source` in `Cargo.lock` is crates.io; the owner's machine
  reaches crates through a private mirror, so the lockfile is written with an isolated `CARGO_HOME`.
- **Existing Node scripts stay until they change for another reason**; a rewrite with no gain is a
  risk without a buyer.

# Verification

```sh
node scripts/check-languages.mjs
node scripts/check-core.mjs
node scripts/check-proofs.mjs
node scripts/bench.mjs --check
```
