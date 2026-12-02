---
id: project.quality-ratchet
version: 1
kind: rule
title: The site's measured quality only ratchets up
description: scripts/quality.mjs measures a set of metrics from the repository's data and the built site, each with the direction that is better, and data/quality.json keeps the bar of each (the best value written); a hard metric below its bar beyond its tolerance, a gain not written, a new or dropped metric or stale definitions fail the quality gate, a metric moved from outside the repository only warns, and the refresh raises the bar before its gates.
statement: Keep the quality gate passing. Make no change that lowers a hard metric below its bar by more than its tolerance; when a change raises a metric above its bar, build and run node scripts/quality.mjs --write in the same change; lower a bar only on purpose with --write --accept <id>; add a metric only to METRICS in scripts/quality.mjs with its direction, gate, tolerance, margin and the reason it is hard or warn-only, its label and reason in i18n/quality.toml, and a test that runs every line it adds; never edit data/quality.json by hand.
status: active
class: blocking
depends_on: [project.data-measured@1, project.everything-interlinked@1, project.i18n-everywhere@1]
tags: [quality, ratchet, enforcement, data]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, node scripts/quality.mjs --check (after the build) and scripts/check-quality.mjs under node --test with 100 % line coverage of scripts/quality.mjs, which the gate manifest runs in npm run check, npm run verify, the pre-push hook, CI and the refresh; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order (2026-12-02): the site gets "better and better after every step", enforced, not
advised. A ratchet makes that a fact anyone can read back: every metric that can be measured about
the site's quality has a bar, the bar is the best value ever written, and the gate refuses a change
that makes the site worse than its bar. A gain that is not written fails too, so a better tree
cannot sit above an old bar and later slide back to it unnoticed.

Some metrics move without any change in this repository: a repository commits and its dossier
ages, a project site goes down, a new public repository arrives before anyone has read it. Failing
the gate on those would stop the refresh for something no commit here can fix, so they only warn,
and their bar never falls without `--accept`. Which metric is which, and why, is the table at the
top of `scripts/quality.mjs` and the `why` of each metric in the ledger.

# Required behaviour

- **Measured, never typed.** Every metric is computed by `scripts/quality.mjs` from `data/` and the
  built site (`public/`, after `npm run build`). `data/quality.json` is written only by
  `node scripts/quality.mjs --write`: the metrics' definitions, the bar of each, and a history of
  the newest `HISTORY_MAX` measurements, appended when a value changes.
- **The gate.** `node scripts/quality.mjs --check` (gate `quality`, after the build) fails on a hard
  metric below its bar by more than its tolerance, on a metric above its bar by more than its
  margin (raise the bar: `--write`), on a metric with no bar, on a bar of a metric no longer
  measured, and on definitions that differ from `METRICS`. A warn-only metric below its bar prints
  a warning.
- **Raising and lowering.** `--write` keeps the better of each bar and the value measured now and
  refuses a hard regression; `--write --accept <id,...>` sets the named bars to the values now (or
  retires a metric no longer measured) and the history entry records it.
- **The refresh.** `.github/workflows/refresh.yml` builds and runs `--write` before `npm run check`,
  so every scheduled run keeps or raises the bar, and a hard regression stops it like any gate.
  `npm run derive` does not write the ledger: it runs before the build, and a bar is never
  rewritten by a generator.
- **Shown.** /quality/ (en, cs) renders the ledger: each metric with its bar, its latest value, its
  tolerance and why it is hard or warn-only, and the history as a simulator through the viz layer.
- **Tested.** `scripts/check-quality.mjs` reaches every branch on the fixtures in
  `scripts/fixtures/quality/`; gate `quality-lib` runs it with 100 % line coverage of
  `scripts/quality.mjs`.

# Failure behaviour

`node scripts/quality.mjs --check` exits 1 and names each failing metric with its bar, its value
now and what to do; `--write` exits 1 and writes nothing while a hard metric is below its
tolerance. The gate `quality-lib` exits 1 when a test fails or a line of `scripts/quality.mjs`
runs in no test.
