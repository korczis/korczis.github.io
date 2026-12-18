---
schema: knowledge/v1
id: working-on-the-hub-from-a-loaded-workstation
kind: knowledge
class: lesson
title: "Pinned tools, inherited git variables, a loaded host: what makes a local run of the gates lie"
description: "Before running the gates, the audit or a scratch repository of the hub on a workstation shared by several sessions."
status: verified
epistemics: observed
date: 2026-12-18
tags:
  - gates
  - git
  - audit
  - workstation
provenance:
  origin: authored
---

# What makes a local run lie

- **The pinned tool, not the installed one.** The build is made by the Zola of `.zola-version`. An
  installed neighbour version renders other bytes and other errors; put the pinned executable first
  in `PATH` for every gate, derive and push.
- **A test that makes a repository drops git's variables.** A hook of a linked worktree exports an
  absolute `GIT_DIR`, and `git init` in a temporary directory obeys it. On 2026-12-18 the boundary test did that
  from the pre-push hook: `core.bare = true` in the configuration all worktrees share, two fixture
  commits on the branch being pushed. It never shows from a shell. `scripts/lib/scratch.mjs`
  (`scratchEnv()`) is the environment for such a git, and `scripts/check-boundary.mjs` refuses a
  script that runs `git init` without it. Repair: `git config --file .git/config core.bare false`,
  then compare the branch with its reflog.
- **A full audit on an overloaded host is void.** At a load of three times the cores, timeouts and
  layout shifts are the host's. Run the one check the change touches (`--only`), and let CI give
  the verdict for the rest.
- **A lazy visual mounts when a frame shows it.** The audit scrolls the page; with a timer alone a slow
  runner passed several positions within one frame and reported "visual stream is not mounted" on
  production, for one of eight runs. It waits for a drawn frame at every position now.
- **Coverage is taken before the page closes.** A test that closes its page first loses the lines it ran.
- **Focus is measured after its transition.** An outline read during a transition looks absent.
- **A local preview serves the local build.** Opened against production's stylesheet it shows yesterday's
  classes; serve `public/` whole.
