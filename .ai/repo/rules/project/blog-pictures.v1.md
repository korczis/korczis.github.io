---
id: project.blog-pictures
version: 1
kind: rule
title: Every blog post has its own picture, drawn from its own text, and links both ways to what it is about
description: A post's cover, social card, alt text, preview labels and feed entry are derived from its Markdown by scripts/lib/post-art.mjs and scripts/lib/posts.mjs (its flowchart, else its table, code or outline); no picture is made, chosen or named by hand, no two posts of a language share one, and a project a post links shows that post on its own page.
statement: Never add or name a picture for a post by hand; change the post's text or the drawing in scripts/lib/post-art.mjs and run npm run derive; keep each post's picture its own in every language, with an alt text that says what it shows, no label cut and every bar as long as its number; keep the posts that link a project on that project's page and the projects, posts and commits a post links beside the post; await every property a test states; and keep the posts-lib, posts, og and og-site gates passing.
status: active
class: blocking
depends_on: [project.blog-bilingual@1, project.seo-derived@2, project.pictures-are-png@1, project.everything-interlinked@1, project.data-measured@1, project.new-code-tested@1]
tags: [blog, pictures, open-graph, seo, derived, property-tests, benchmarks]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-posts.mjs (posts-lib) and scripts/build-posts.mjs --check (posts), which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-25, verbatim: "zacneme tim, ze kazdy blog post bude mit vlastni image,
unique, social tags, previews, generic, derived, infered, dynamic, always up to date, surface, data
derived; enforced with tests, property tests, benchmarks" (every post gets its own unique picture,
social tags and previews, all derived from data and always current, enforced by tests, property
tests and benchmarks).

Until then every post had a card of its own by file and none by look: thirty-two posts shared one
drawing of a window with bars, whose heights were the digits of the date. The gate that compared
files saw thirty-two pictures. A reader saw one.

# Required behaviour

- **The text decides.** `figureOf()` takes the first of: a ```mermaid flowchart that reads at a
  glance, a table with a column of numbers, a table of words, a code block, the outline with each
  section as long as its share of the words. There is no front-matter key for a picture.
- **One figure, every surface.** The cover (`static/covers/<post>.svg`), the social card
  (`static/og/*blog-<post>.png`), `og:image:alt`, `twitter:image:alt`, the JSON-LD caption and the
  JSON Feed (`/feed.json`, `/cs/feed.json`) come from the same `postOf()`.
- **It is honest.** A bar is as long as its number; series of another order keep their own scale; a
  value is printed beside its bar. A flowchart shows every label whole or is drawn as its shape.
- **It is its own.** Two posts of one language with the same drawing are refused, whatever their
  colour. The colour follows the post's first concept, so posts of one topic are recognised.
- **Linked both ways.** `data/posts.json` lists the projects, posts and commits each post links and,
  for each project, the posts that link it; the post page, the project page and the JSON-LD
  (`about`, `citation`) render them.
- **Proven.** Properties run over generated posts with a fixed seed and are awaited: fast-check 5
  answers with a promise, and on the day this rule was written two of three planted defects passed
  because nobody waited for it. The drawing has a time budget the gate measures.

# Failure behaviour

`scripts/build-posts.mjs --check` exits 1 on a missing or stale cover, `data/posts.json` or feed, a
cover no post has, and two posts with one figure. `scripts/check-posts.mjs` exits 1 when a property
fails, a line of the drawing is not run, or the median picture takes longer than its budget.

# Verification

```sh
node scripts/build-posts.mjs --check
node --test scripts/check-posts.mjs
node scripts/check-posts.mjs --bench
```
