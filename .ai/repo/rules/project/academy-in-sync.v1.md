---
id: project.academy-in-sync
version: 1
kind: rule
title: A lesson shows the repository's own code, demonstrates it live and is refused when it drifts
description: Every lesson of content/academy/ exists in every language with one order, demonstration and set of tasks; its code blocks are written from the files it names by scripts/build-academy.mjs, and the gate refuses a stale block, a missing place, command or file, and a lesson without a demonstration or tasks.
statement: Never type a copy of code into a lesson; name the file and the first line of the block, and run scripts/build-academy.mjs. When code a lesson teaches changes, read the lesson again and correct what it says before the block is rewritten. Every lesson carries a demonstration that runs the site's own module, at least three tasks with answers the demonstration can settle, and the same content in every language. Keep the academy and academy-lib gates passing.
status: active
class: blocking
depends_on: [project.pages-are-papers@1, project.i18n-everywhere@1, project.everything-interlinked@1]
tags: [content, academy, tutorials, derived]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/build-academy.mjs --check (academy) and scripts/check-academy.mjs (academy-lib), which the gate manifest runs in npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-25, verbatim: "pridej demos, tutoruials, academy, enforcni update, in
sync, via tooling, tested, benchmarked, documented, all pages updated, extended, rich, presented,
explained, visible" (add demos, tutorials, an academy; enforce that they are updated and in sync,
through tooling). A tutorial with typed code is wrong after the first change of that code, and only
its reader finds out.

# Required behaviour

- **A block is named, not pasted.** Between `<!-- code: path :: first line -->` and
  `<!-- /code -->` stands what the file has. The first line must begin exactly one line of the file.
- **A demonstration is the module itself.** What a demonstration computes lives in
  `scripts/lib/demos.mjs`, tested in Node and bundled for the browser, or is the depth laboratory.
- **A command exists.** Every `npm run x` and every path under `scripts/`, `crates/`, `data/` or
  `static/` a lesson names is there.

- **A page leads to its lessons.** Under the references of every page stand at most two lessons, those
  that share the most glossary terms with it (`templates/partials/references.html`). The list comes
  from the front matter, so a new lesson appears on its pages by itself; the browser audit opens a
  post and `/quality/` and refuses a page that leads to none.

# What it does not judge

Whether the prose around a block still explains it. The gate says that the code moved; a person or an
agent reads the lesson again.

# Verification

```sh
node scripts/build-academy.mjs --check
node --test scripts/check-academy.mjs
```
