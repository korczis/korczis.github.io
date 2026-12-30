---
schema: adr/v1
id: adr-0013
kind: adr
title: Every page has its own illustrated card in every format, drawn on each build
status: accepted
date: 2026-12-30
tags:
  - seo
  - open-graph
  - rust
provenance:
  origin: authored
---

# 13. Every page has its own illustrated card in every format, drawn on each build

## Context

The owner's order of 2026-12-30 (Claude Code session `0e99c96b-adf6-4498-afd2-f576929a6c99`) asks for
search and sharing metadata made for each page, and a stylish illustration in every resolution for
every route. The site had 1498 committed cards of 1200x630, drawn as SVG by a script, rendered by
rsvg-convert and quantised by pngquant: the bytes differed by machine, so a record of hashes and
encoder versions was kept beside them.

## Decision

1. A crate, `crates/social-card`, lays out and draws the cards with the resvg library and the Inter
   font inside the binary. The same input gives the same bytes on every machine.
2. The cards are build output. Five formats of every page are some 7500 files; committed, each change
   of the drawing would add their whole weight to the history for good.
3. The formats are those a reader of links uses: 1200x630, Google's 1:1, 4:3 and 16:9, and
   Pinterest's 2:3. A 9:16 story is left out, because no link preview reads one.
4. The scene is chosen by the kind of page and shaped by its data, never by hand or by an image model:
   a picture that says something about its page can be described truthfully in its alt text.
5. The pictures cost about 250 MB of the 1 GB GitHub Pages publishes. The link index and the script
   texts, 74 kB repeated in every page, moved to one shared file a language, and a gate bounds the site.

## Alternatives rejected

- Drawing on request: GitHub Pages runs no code.
- Pictures from an image model: they differ on every run, say nothing measured, and need review.
- Only 1200x630 cropped by the reader: Google's square crop cuts the title.

## Consequences

A first build on a machine draws every picture (minutes of processor time); later builds draw what
changed, from `target/social`. The refresh no longer commits pictures.
