---
schema: adr/v1
id: adr-0012
kind: adr
title: The version is allocated by the landing and tagged once production serves it
status: accepted
date: 2026-12-30
tags:
  - release
  - deploy
provenance:
  origin: authored
---

# 12. The version is allocated by the landing and tagged once production serves it

## Context

Ten tags were made by hand between 2026-11-18 and 2026-12-25, then none, while fifteen landings went to
production. The owner's order of 2026-12-30 (Claude Code session
`0e99c96b-adf6-4498-afd2-f576929a6c99`) asks for the right version on the site, enforced through `.ai/`,
and for a consultation. The review request on the mesh found no other live runtime, so two independent
agents reviewed the proposal, one designing it and one trying to break it. Majordomus had paid for the
same lessons: the version has one authority (its ADR 0085), it is allocated from the trunk and never on
a branch (0134), and publication does not wait for a later record (0131).

## Decision

1. The tag is the one authority. No file in the tree states the version; `package.json` lost its own.
2. The commits since the last tag raise it (`data/release-version.rhai`, `crates/release-version`).
3. The build is stamped before the gates read it, so what they judged is what deploys.
4. The Pages run tags the commit as soon as production serves it. The proposal was to tag after the
   browser checks. On 2026-12-18 a build was served, failed them, and its successor was served next: both
   would have shown one number.
5. A refresh of measured data raises nothing: 13 of the 15 landings after v1.9.0 were refreshes.
6. `majordomus finish` asks for the tag (`scripts/done.mjs`), and the Monitor asks daily.

## Consequences

A tag now says "deployed"; the tags up to v1.9.0 also said "verified", which stays a separate verdict. A
breaking change that no commit marks is understated, because nothing measures the site's surface.
