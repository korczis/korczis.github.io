---
id: project.version-is-released
version: 1
kind: rule
title: Every landing shows its version on the site and is tagged with it, by the pipeline
description: The version is the last tag raised by the commits since, computed by crates/release-version under data/release-version.rhai, stamped into the build before the gates read it, shown in the footer of every page and in version.json, and tagged by the Pages run on the commit production serves.
statement: Never type a version and never tag by hand. Let scripts/version.mjs compute it from the last tag and the commits since, stamp it into the build before the gates run, and let the job "Tag the version" of pages.yml tag the commit production serves; change what a commit raises only in data/release-version.rhai; and call work done only when node scripts/version.mjs --served answers 0.
status: active
class: blocking
depends_on: [project.deployed-is-current@1, project.rust-core@1]
tags: [release, version, deploy, enforcement]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-version.mjs (version-lib, offline, the wiring included) and scripts/version.mjs --served (monitor.yml daily, and scripts/done.mjs at every finish); no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-30, verbatim: "chci ale videt updated gh pages, ve spravne verzi, toto
musi byt enforced via .ai, dlouhodobe mame problem s landovanim, s bumpvanim verzi" (I want to see the
updated GitHub Pages in the right version, this must be enforced through .ai, we have long had a
problem with landing and with bumping versions).

The tags v1.0.0 to v1.9.0 were made by hand, because the order to tag stood only as a sentence in
ADR 0007. Nothing made a tag, nothing refused its absence and no page showed a version, so after
2026-12-25 fifteen landings went out under none and nobody saw it.

# Required behaviour

- **Computed.** The highest `vX.Y.Z` on the line of the commit, raised by the highest level of the
  commits since, those inside merged branches included. Breaking raises the major number, `feat` the
  minor one, anything else the patch. The refresh (`chore(data)`) raises nothing: it lands several
  times a day, and the commit beside the version names it.
- **Stamped before the build.** `npm run assets` writes `static/version.json`, never committed. Only
  pages.yml on master builds a release; a pull request or a local build says "Unreleased build".
- **Tagged when served.** Not after the browser checks: a build that is served and then fails them has
  used its number, and a second build must not show the same one. A tag says "deployed"; "verified" is
  the verdict of Verify production, which `scripts/done.mjs` asks for as well.
- **Never moved, never back.** A tag on another commit fails the run. A commit that does not contain
  the newest release is refused before it builds, so an old run started again cannot take the site back.
  GitHub holds it as well: the ruleset "v*: a published version is neither moved nor deleted" refuses
  both to everyone and leaves creation free (a quorum of three for the owner, 2026-12-30).
- **A wrong tag has one way out.** A `v*` tag made by hand stops every release when it is off
  master's line, and is the base of the next version when it is on it. Only the owner removes one:
  disable the ruleset in the repository's settings, delete the tag, enable the ruleset again.

A site has no typed contract to measure, so the commits decide the level (Majordomus measures its
public surface instead). Mark a removed page or a changed JSON shape with `!`.

# Verification

```sh
node --test scripts/check-version.mjs
node scripts/version.mjs
node scripts/version.mjs --served
```
