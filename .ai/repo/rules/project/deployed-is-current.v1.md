---
id: project.deployed-is-current
version: 1
kind: rule
title: Work exists once it is merged, deployed and verified in production
description: A change counts only when it is on the trunk, deployed, and verified on production by Playwright and the tests; scripts/deployed.mjs fails the daily Monitor for any live project whose production is behind its trunk past the grace.
statement: Never report work as done before it is merged into the trunk, deployed and verified on production in a real browser; a live project whose production is behind its trunk for longer than GRACE_HOURS fails the Monitor until it is deployed.
status: active
class: blocking
depends_on: []
tags: [deploy, verification, honesty]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, deployed-lib (offline, every line of scripts/deployed.mjs run on recorded GitHub answers) and deployed (online, monitor.yml daily); no validator of the Majordomus doctrine dispatches it
---

# Rationale

The owner's order of 2026-12-03, verbatim: "co neni integrated na main/master deployed na web,
verified using playwright a testy, tak neexistuje" (what is not integrated on main/master,
deployed to the web and verified with Playwright and tests does not exist).

Two failures of the same week made it a rule:

- u-tygra's trunk moved 18 commits past production. Its E2E gate had failed on every push since
  2026-11-30 (Playwright 1.58 refuses the ubuntu-latest 26.04 runner), so no deploy ran. The
  site kept serving its 2026-03-22 build, with the Tailwind Play CDN that the trunk had long
  replaced by compiled CSS. A red deploy notifies nobody.
- This repository's daily Monitor ended cancelled on every run from 2026-11-27 to 2026-12-03.
  The browser audit outgrew the job's 20 minutes, and the data checks after it never ran. A
  cancelled scheduled run notifies nobody either.

In both cases every local gate was green, and the reader still saw something else.

# Required behaviour

- Done means three facts, each read and not assumed:
  - the commit is on the trunk (`git merge-base --is-ancestor <sha> origin/<trunk>`);
  - production serves it (`revision.txt`, or the Pages deployment's sha);
  - the production checks passed on it: this repository's Verify production job, or the
    project's own production Playwright suite.
- `scripts/deployed.mjs` asks, for every live project in `data/projects.toml`, which commit
  production was built from:
  - first production itself: the commit its `revision.txt` serves (40 hex digits). It outranks
    GitHub's records: on 2026-12-11 algoglyph's latest github-pages deployment named a commit 273
    behind the one its `revision.txt` served, and the check called a current site stale;
  - for a workflow-built site without one, the latest github-pages deployment;
  - for a branch-built site, the trunk commit named by the deploy branch's head ("deploy: site
    from <sha>").
  It compares that commit with the trunk. A trunk ahead past `GRACE_HOURS` fails, counted from
  when the oldest undeployed work landed (its first-parent commit, not the date the work was
  written), unless every commit ahead changes documentation only.
- A site published by hand, whose deploy branch names no trunk commit, is listed as "not
  judged" in every run, with that reason. It is never silently passed.
- The Monitor runs the check daily, in a job of its own, so that no other check's timeout can
  cancel it. A failure is fixed by deploying, never by widening the grace.
- `scripts/check-live.mjs` reaches every live project as a reader does, in a real browser: from
  its work page on production it clicks the link to the live site, and judges the served
  `revision.txt` with the same verdict. After a deploy (`pages.yml`) the verdict is printed; in
  the Monitor (`--commits`) a stale or unknown one fails.

# Enforcement

- `deployed-lib` (offline, `scripts/gates.mjs`) runs `scripts/check-deployed.mjs` under
  `node --test` at 100 % line coverage of `scripts/deployed.mjs`. The answers are recorded, and
  every verdict is reached. Four planted defects each fail the tests: dating undeployed work by
  the branch's oldest commit, a stale verdict that never fires, counting every change as
  documentation, and preferring GitHub's deployment record to the commit `revision.txt` serves.
- `deployed` (online) runs in `monitor.yml`. Its first run, on 2026-12-03, failed on u-tygra
  only (18 commits, undeployed since 2026-03-22). Ten projects were current, two were deploying
  and two were published by hand.
