---
schema: knowledge/v1
id: landing-a-stack-of-small-changes
kind: knowledge
class: lesson
title: "Small stacked pull requests land through the top one; the derived files are regenerated, never merged by hand"
description: "Before splitting a large change of the hub into several pull requests, or when a pull request shows DIRTY and no check runs."
status: verified
epistemics: observed
date: 2026-12-18
tags:
  - git
  - ci
  - pull-requests
  - derived
provenance:
  origin: authored
---

# Landing a stack

- **The top pull request lands the stack.** Each branch starts from the one below it. When the top one is
  green and merges, GitHub marks the contained ones merged, so one CI run judges what lands. Landing
  them one by one makes every next one conflict on the derived files and run CI again.
- **A pull request in conflict runs no CI.** `DIRTY` with no check is not a queue. Merge the trunk first.
- **`static/ai.json` and the generated parts of the READMEs are regenerated.** Take either side, then
  `node scripts/build-interfaces.mjs --measure`, `node scripts/gates.mjs readme`,
  `node scripts/build-readmes.mjs`, `npm run derive`. A change under `.ai/` needs the first of them even
  without a conflict.
- **A changed metric is written down.** When `METRICS` in `scripts/quality.mjs` changes, the pre-push gate
  refuses until `node scripts/quality.mjs --write` has recorded the new definition with the build that
  meets it.
- **Agree on the order with the session beside you.** Two sessions in `scripts/audit-ui.mjs` on the same day
  settled it by message: who merges first, and that the other resolves.
- **Pages deploys one at a time.** A pending run is replaced by the newer one; a started run is never
  cancelled. Read the served commit from `revision.txt`, not from the list of runs.
