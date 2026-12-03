---
id: project.directories-described
version: 1
kind: rule
title: Every directory is described in Markdown, and its files by their own header comments
description: data/directories.toml says what each directory is for; scripts/build-readmes.mjs derives one README.md per directory and the Directories table of README.md from it and from the files' header comments; the readmes gate refuses a directory nobody describes, an entry for a directory that is gone and a stale README.md.
statement: Describe a new directory in data/directories.toml in the change that adds it, give every new script, hook, workflow, template and data file a header comment whose first sentence says what it is for, regenerate with node scripts/build-readmes.mjs, and never edit a generated README.md.
status: active
class: blocking
depends_on: [project.data-measured@1, project.new-code-tested@1]
tags: [docs, derived]

x-majordomus:
  reviewed_because: the decision is the repository's own gate (scripts/build-readmes.mjs --check with its self-test), run by the gate manifest in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches it
---

# Rationale

The owner's order of 2026-12-03, verbatim: "at se da vse resit pres intents + interaktivni ui, vse
popsano v .ai + **/**/*.md". On that day no directory outside `.ai/` had a README.md. Twenty of them
written by hand would be wrong within a week, so only the purpose of a directory is written, once,
and the rest is read from the files.

# Required behaviour

- **One purpose per directory**, in `data/directories.toml`; `covers = true` speaks for the
  directories below it.
- **Served directories hold no README.md** (`content/`, `static/`): Zola would publish it. They have
  a row in README.md's Directories table.
- **A file describes itself** in its header comment; the README quotes its first sentence. A file
  with no comment is listed without one.
- **The gate proves itself** on a scratch tree, refusing each defect by name.
