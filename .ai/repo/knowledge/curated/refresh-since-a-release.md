---
schema: knowledge/v1
id: refresh-since-a-release
kind: knowledge
class: lesson
title: "Reflecting everything that moved since the hub's last release: the stale-dossier list is the work list, the pins are read from the workflows, and the owner's site-audit bar sets the limits"
description: "Before an 'update the hub with everything since the last release' pass: derive what moved from scripts/dossiers-stale.mjs, re-mine in parallel with one file per agent, fix only the related links the change introduced, build with the pinned Zola, and run site-audit on production first."
status: verified
epistemics: observed
date: 2026-12-17
tags:
  - dossiers
  - release
  - pins
  - seo
provenance:
  origin: authored
---

# Reflecting what moved since a release

Observed on 2026-12-17 (PR #83, v1.5.0 to v1.6.0). The owner asked to study which `~/dev`
repositories had moved since the last release and to update the hub, Majordomus included.

## What moved is derived, not surveyed

- A `git log` over every `~/dev` checkout lists local activity, private repositories and forks.
  Most of these are out of the hub's scope: FileCat, OpenTTD and meilisearch are forks, and v6,
  poppyhead and introspect are private. The hub reflects only the originals in `data/index.json`.
- The derived work list is `node scripts/dossiers-stale.mjs`. That day it listed 25 dossiers: 4
  missing, 5 read on another branch ("unlisted") and 16 behind. Each entry carries the head that
  `data/recent.json` measured, so every re-mine reads the same commit the refresh measured.

## Re-mining in parallel

- Five agents took five repositories each. Each agent wrote only its own `data/dossiers/<repo>.json`
  and ran only the read-only checks (`check-dossiers`, `check-nda`). The lead then ran
  `npm run derive` and every gate once.
- Every agent reported `related` links that became one-way: new dossiers that nobody named back,
  and sig, which dropped the OSINT repositories it no longer belongs with. Most one-way links in
  the corpus were already there before the change. The lead fixed only the ones the change
  introduced. Symmetry is not a gate.
- New stack names from re-mined dossiers fail the `articles` gate until they have a glossary term
  or an alias (WebMCP, rand, Web Workers; Model Context Protocol became an alias of MCP). A term
  that no dossier names any more must leave the glossary (Oban).
- A dossier count or confidence share that improves fails the quality ratchet until the bar is
  raised (`node scripts/quality.mjs --write`).

## Pins

- The README said "majordomus v1.0.1 (as CI)" in typed text while majordomus.dev served v1.5.0.
  `scripts/lib/pins.mjs` now reads `MAJORDOMUS_VERSION` from `ci.yml` and `refresh.yml`, and it
  refuses two values that differ. When you bump Majordomus, edit both workflows and let
  `gates.mjs readme` write the README.
- Homebrew's Zola was 0.23.6 and `.zola-version` pins 0.23.4. The build failed in a template date
  filter. Download the pinned release for this Mac from getzola/zola, check its digest against the
  one `gh release view --json assets` shows, and put it first on PATH for the gates and the hooks.

## The owner's bar sets the limits

- Run the `site-audit` skill on production before choosing improvements. With the hub's own
  playwright-core: `--node-modules node_modules`, after
  `npx playwright-core install chromium-headless-shell`. That day it found 5 failures in 36 checks.
- The schema allowed a 70-character `seo_title` and the audit's bar is 65. The schema now says 65,
  so `check-seo` refuses what the audit would. Long service names carry a `short` name, and case
  titles fall back to the sector's `short` name. Keep any limit the audit measures at the audit's
  number.
- Still open after v1.6.0: Flowbite 4 semantic tokens (1587 `gray-*` classes in templates and
  components), a footer with headed link columns, and tap targets and 16 px text at 390 px.
