---
id: project.new-code-tested
version: 1
kind: rule
title: Every line a change adds runs under the tests, the site's scripts in a real browser
description: A change to scripts/**/*.mjs or static/js ships with tests that run every line it adds or modifies; the site's scripts are exercised end to end by the Playwright browser audit in a real Chromium, the Node scripts by the gates themselves. scripts/coverage.mjs refuses, by file and line, a changed line no test ran, unless data/coverage-exemptions.toml exempts it with a written reason.
statement: Cover every line a change adds or modifies with a test that runs it - static/js through the browser audit (scripts/audit-ui.mjs --coverage, V8 block coverage of every page it opens), scripts/**/*.mjs through the gate list (NODE_V8_COVERAGE over every gate's process) - and keep scripts/coverage.mjs green in npm run verify and CI; a line no test can run gets an entry with a written reason in data/coverage-exemptions.toml, and every entry is listed in every run.
status: active
class: blocking
depends_on: [project.ui-quality-gate@1]
tags: [testing, coverage, e2e, playwright, quality, enforcement]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/coverage.mjs (the judgement after the audit, and its --self-test in the gate list), run by npm run verify, the pre-push hook (scripts/ only) and CI's validate job; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's standing order: every change ships tests that run every line it adds or modifies,
the browser code through real end-to-end Playwright tests in a real browser, enforced by a gate in
verify and CI that refuses any changed line no test ran, by file and line; exemptions carry a
written reason and are listed in every run; a check is proven against the build it must refuse.

Green gates say nothing about a line no gate executes. A generator's new branch that no data
reaches, a page script's handler no audit interaction fires, both pass every check and both are
where the next defect waits. Measuring what ran, line by line, turns "it is tested" from a claim
into a reading.

# Required behaviour

- The change is the diff (`git diff -U0`, untracked files whole) from a base: `--changed <ref>`,
  else `COVERAGE_BASE` (CI: the pull request's base, or the commit before the push), else the
  merge base with origin/master; where that is HEAD itself, HEAD when the working tree holds the
  change, else HEAD's first parent.
- Judged: `static/js/**/*.js` (not `vendor/`) by the browser audit's coverage: with
  `--coverage <file>` every page any check opens records V8's precise block coverage over the
  DevTools Protocol from before it navigates, taken before each navigation and when its context
  closes, merged per script, with the served source's SHA-256. `scripts/**/*.mjs` by Node's own
  coverage of every process the gates and the audit start (`NODE_V8_COVERAGE`). A function literal
  a script hands to the page (`page.evaluate` and the like) runs in the browser, never in Node: the
  audit finds each such function's text in its own source and records its block coverage as that
  script's browser reading, which counts with Node's. The audit's own scripts
  (`scripts/audit-*.mjs`) run only beside a browser.
- A changed line is covered when any of its characters ran. Blank lines, comments and lines of
  punctuation only are never judged. A script no test loaded is unread as a whole; a reading of
  another version of a file than the one on disk is refused.
- Exemptions live in `data/coverage-exemptions.toml`: `file`, optionally `contains` (only the lines
  holding that text), and `reason`. Every entry is printed with its reason and the number of
  changed lines it exempted in every run. An entry without a reason, for a file that is gone or
  for text no longer in its file, fails the gate. An entry is for what only the network, the
  owner's machine or a person at a terminal can run; anything else gets a test (an offline
  fixture reaches most network code through its pure parts).
- `npm run verify` makes a coverage directory, runs the gates under `NODE_V8_COVERAGE`, the audit
  with `--coverage`, then the judgement. `--fast` judges `scripts/` and names every `static/js`
  file and audit script it leaves to the full run. The pre-push hook runs it for a push of any
  branch, not only of master (gate `pre-push`), with `--ci` for a branch: only the gates CI runs, none
  that reads the owner's machine. Before that, on 2026-12-18 two pull requests waited for CI only
  to be refused for a stale `data/gates.json` and for two untested lines. CI's validate job runs the gates and the audit
  with `COVERAGE_DIR`, then `node scripts/coverage.mjs` as its own step.
- A failure branch of a gate is run by proving the gate against the input it must refuse, never by
  an exemption: `node scripts/check-refusals.mjs` (gate `refusals`) puts one defect into a linked
  copy of the build or of the dossiers per site gate and requires exit 1 naming it;
  `scripts/audit-refusals.mjs` (run by `scripts/verify-all.sh` after the audit, locally and in CI)
  serves the audited build with defects put into the pages and requires the audit to fail the
  checks they break.
- The gate is proven against the change it must refuse: `node scripts/coverage.mjs --self-test`
  (gate `coverage-self`, in the gate list) builds a scratch repository, records Node's real
  coverage of a fixture script with a function no test calls, and requires the refusal by file
  and line, the pass once it runs, the exemption rules, a page function counted by the audit's
  reading (and the audit's scripts left to the full run by `--no-browser`), and the refusal of a missing or stale
  reading and of a repository with no base.
- Tera templates and styles are not lines V8 can measure: they are proven by the browser audit
  (one page of every template in every language) and their content gates.

# Failure behaviour

`scripts/coverage.mjs` exits 1 and names every changed line no test ran
(`missing <file>:<line>: never ran under the tests: <code>`, or `never loaded by any test`),
every exemption problem and every missing or stale reading; a repository with no base to diff
against is refused, never judged against nothing.

# Verification

```sh
node scripts/coverage.mjs --self-test       # the gate refuses what it must, on a scratch repository
node scripts/check-refusals.mjs             # every site gate refuses a build with its defect put in
npm run verify                              # the gates, the audit, then the judgement of the change
npm run verify -- --fast                    # the gates, then the judgement of scripts/ only
```
