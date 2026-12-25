---
id: project.pages-are-papers
version: 1
kind: rule
title: No page is a stub; every page has the parts of a paper, measured and never padded
description: Every page the sitemap lists has text of its own, sections, a figure or table, sources outside this site and a citation of its own address, each above the floor of its kind in data/page-depth.rhai; crates/page-depth measures them on the built site and text repeated across pages counts for nothing.
statement: Never ship a page below the floors of data/page-depth.rhai and never meet one by repeating text; when a page is thin, derive more from its data (scripts/lib/tags.mjs is the example), or do not build the page. Raise a floor when the pages allow it, never lower one; excuse a page only with a written reason, and remove the excuse when the page meets its floors. Keep the references and the citation on every page (templates/partials/references.html), and keep the depth, depth-core and papers gates passing.
status: active
class: blocking
depends_on: [project.pages-are-articles@1, project.everything-interlinked@1, project.data-measured@1, project.i18n-everywhere@1, project.rust-core@1]
tags: [content, quality, references, derived, rhai]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, crates/page-depth over the built site (depth) and its tests (depth-core), which the gate manifest runs in npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-25, verbatim: "nechi zadne stub pages, proste kazda page, kazda jedna
single page musi byt academic paper quality (to enforce via .ai) prolinkovane se vsim, vse musi
zapadat, byt derived, covered, benched" (no stub pages; every single page is of academic-paper
quality, enforced through .ai, linked with everything, derived, covered and benchmarked).

Measured that day: the page of a tag on one project had about a hundred words, and some thirty of
them stood nowhere else. Every page passed every gate, because no gate asked how much a page says.

# Required behaviour

- **Own text, not length.** A floor on words is met by pasting a paragraph on every page. `own`
  leaves out every word of a run of five that stands on more than two pages of the language. Lean
  proves of this definition that a repeated run gives no word, whatever stands around it, and that a
  page added to the site raises no other
  (`crates/page-depth/lean/PageDepth.lean`).
- **A quotation is marked.** Text a page shows from another page of the site (a definition, a card's
  description) carries `data-quoted` and counts only for the page it is from. Unmarked, it takes the
  definition away from its own page.
- **A term is explained.** Beside its definition every term of `data/glossary.toml` says how it works
  and where it stops, in English and Czech (`data/glossary-notes.toml`); the gate `articles` refuses
  a term without them.
- **References are real.** "References" lists where the concepts of the page are defined, from the
  glossary. The citation card links the page's own source, so it is left out of every count.
- **The policy is a script.** `floors(kind)`, `exempt()` and an optional `extra(page)` in Rhai: a new
  criterion needs no Rust. A policy that names an unknown part or does not end is refused.
- **Shown.** /quality/ lists the thinnest page of each kind beside its floor, and its laboratory runs
  the same code as WebAssembly on any page, with a policy the reader may change.

# What it does not judge

Whether the text is right or well written. Numbers find a stub; a reader finds a bad page.

# Verification

```sh
npm run build && target/release/page-depth public
node scripts/check-core.mjs
node --test scripts/check-papers.mjs
```
