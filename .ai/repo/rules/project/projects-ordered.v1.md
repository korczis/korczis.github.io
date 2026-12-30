---
id: project.projects-ordered
version: 1
kind: rule
title: Projects stand from the most finished and interesting to the least, the ones that divide readers last
description: One policy, data/project-order.rhai, gives each project its points for being finished and interesting and names the projects that stand last with the reason; crates/project-order orders by it, scripts/build-order.mjs writes the order into the data every page reads, and the order gates refuse any list that differs.
statement: Never place a project by hand. Order every list of projects by data/project-order.rhai through npm run derive, the most finished and most interesting first; put a project that divides readers (attack tools, politics, named people, manipulation) into its last() with a reason, so it stands after all others in every list, also in lists by date; add no such project to [[landing.selected]] or the spotlight; and keep the order-lib, order and depth-core gates passing.
status: active
class: blocking
depends_on: [project.data-measured@1, project.rust-core@1, project.landing-contract@1]
tags: [projects, order, content, enforcement]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-order.mjs (order-lib) and scripts/build-order.mjs --check (order), which the gate manifest runs in npm run check, npm run verify, the pre-push hook, CI and the refresh; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-30, verbatim: "serada to nejak rozumne, od nejvic dokonecenych a nejvic
dotazenych a zajimavych projektu po ty min zajimave, ty kontroverzni hod az na konec, enforce via .ai"
(order it sensibly, from the most finished, most polished and interesting projects to the less
interesting ones; put the controversial ones at the very end; enforce it through .ai).

Until then the order was the order somebody had typed the catalogue in, and a list by date put
whatever was pushed last on top, an attack tool included.

# Required behaviour

- **Points are evidence.** Finished: a live site, a browser check on its production, a rule layer, a
  dossier its reader could verify. Interesting: featured, chosen for the landing or its spotlight,
  the highlights of its dossier, the posts about it. `node scripts/build-order.mjs --explain`
  prints them. To change the order, change the weights or finish the project.
- **Last is last everywhere.** The projects of `last()` end the catalogue, each category, the
  production table, the resume and the lists by date (`data/recent.json`, `data/index.json`), so the
  landing's latest activity names one only when nothing else is left. They are listed and linked like
  any other: nothing is hidden.
- **A choice of the reader wins.** Sorting a table by name, date or stars sorts all of it, and a time
  axis keeps its time.

# Verification

```sh
node --test scripts/check-order.mjs
node scripts/build-order.mjs --check
```
