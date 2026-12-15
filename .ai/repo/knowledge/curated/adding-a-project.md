---
schema: knowledge/v1
id: adding-a-project
kind: knowledge
class: lesson
title: "Adding or re-judging a project in data/projects.toml costs a CI round per gate you skipped locally"
description: "Before adding a project to data/projects.toml, moving one from verify_gap to verify, or changing a gate's name, run the whole non-build gate set, not a hand-picked list."
status: verified
epistemics: observed
date: 2026-12-15
tags:
  - registry
  - gates
  - production
provenance:
  origin: authored
---

# Adding or re-judging a project

Observed on 2026-12-15 (PRs #77 and #78). In each of three CI runs of about 40 minutes, a gate
refused something a local run of the full gate set would have caught in seconds.

## What a new registry entry pulls in

- Every `stack` name needs a term in `data/glossary.toml`. The `articles` gate refuses a stack name
  that has no term or alias ("Next.js ... has no term in data/glossary.toml"), and gives the term
  its own page.
- `npm run data` fetches the project into `data/github.json`, and `npm run derive` writes the
  category and work pages, glossary back-links, OG images, `site.json` and `static/ai.json`. Commit
  them in the same change.
- Renaming a gate in `scripts/gates.mjs` makes README's generated gate table stale. Run
  `node scripts/gates.mjs readme`.
- `verify = "<job>"` must name a job that ran green on the commit production serves.
  `scripts/deployed.mjs` lists the runs whose head_sha is the served commit and matches the job
  name by prefix. A job name that carries a reusable workflow's prefix (`pages / ...`) does not
  match. A gh-pages project whose deploy is pushed by hand has to dispatch its verify job on the
  trunk commit it deployed (majordomus-reel's `site/deploy.sh` does).
- Moving a project from `verify_gap` to `verify` lowers `MAX_VERIFY_GAPS` in the same change.
  `scripts/check-deployed.mjs` refuses a registry whose gap count differs from it.

## The local run

Run the whole list. A hand-picked one missed `articles` and `readme` once each:

```sh
node scripts/gates.mjs run --ci --keep-going
```

`--keep-going` runs every gate past a failure and names each one that failed. When the local Zola
differs from `.zola-version`, `build` fails, and the gates that need the build are skipped and
named, so everything else is still judged.

CI is the verdict for the build gates (`build`, `seo`, `nda-site`, `quality`, ...) when the
local Zola differs from the pin.

## When CI shows no checks

A PR whose derived files conflict with master is `DIRTY`, and GitHub then starts no pull_request
run at all: `gh pr checks` says "no checks reported". Read `mergeStateStatus` first. Merge master,
take master's side of each derived file, regenerate it (`node scripts/build-interfaces.mjs
--measure`, `npm run derive`), and push.
