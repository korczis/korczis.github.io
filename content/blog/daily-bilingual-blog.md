+++
title = "A daily bilingual blog under the site's gates"
description = "Why this site now has a blog, how a post is started in English and Czech with a single command, and which checks a post must pass before it is published."
date = "2026-12-03"
template = "post.html"

[taxonomies]
tags = ["Blog", "Zola", "Majordomus"]

[extra]
og_title = "A daily bilingual blog under the site's gates"
og_image = "og/blog-daily-bilingual-blog.png"
schema = "post"
terms = ["blog", "zola", "majordomus", "web-feed", "front-matter", "i18n", "open-graph", "json-ld", "static-site-generator", "markdown", "mermaid"]
keywords = ["Blog", "Zola", "Majordomus", "Bilingual blog", "Atom feed", "Mermaid", "Tomas Korcak"]
+++
This site shows what I build: every repository has its own page, measured from GitHub and GitLab, and every page explains how to read it. What it did not have is a place for the reasoning between the commits. That is what this [blog](@/glossary/blog.md) is for: short, dated posts, one subject each, in English and in Czech, held to the same checks as every other page.

This first post is about the blog itself: how a post is made, what stops a bad one, how that compares with the usual ways of running a blog, and what a post can contain. Every figure below is read from the site's data when the page is built, so it is current on the day you read it.

## Why a blog here

A commit says what changed; it rarely says why a check exists, what a failed deploy taught, or what an agent got wrong and how it was caught. Those stories are the useful part of the work, and they get lost in chat logs and pull requests. A post keeps one of them, with a date and links to the evidence: the commit, the gate, the page.

Writing in two languages is deliberate. Most of my clients read Czech, most of the field reads English, and a text that has to survive translation has to be clear in the first place.

## From one command to a reader

The diagram below is the whole path of a post. It is drawn from Mermaid text in the post's Markdown and is a simulator, not a picture: pick a step to trace what it feeds or what feeds it, turn the flow, spread the layers, or open it full screen. A step named after a concept opens its glossary page.

```mermaid
%% title: From one command to a reader
%% lead: Every step a post passes, from the scaffold to the pages and feeds that carry it. Pick a step to trace it; a step named after a concept opens its glossary page.
flowchart LR
  post([npm run post]) --> drafts[Drafts in English and Czech]
  drafts --> text[The texts written]
  text --> derive[npm run derive]
  derive --> og[Open Graph]
  derive --> gloss[Glossary lists]
  derive --> llms[llms.txt]
  text --> check{npm run check}
  og --> check
  gloss --> check
  check -.->|refused| fix[Fix and run again]
  check -->|every gate passes| push[Pre-push hook]
  push --> ci{CI}
  ci -->|green| trunk[(master)]
  trunk --> deploy[GitHub Pages]
  deploy --> verify{Production checked in a browser}
  verify --> blog[The blog]
  verify --> tags[Tag pages]
  verify --> feed[Atom]
  verify --> ld[JSON-LD]
```

The only steps that need me are the first two boxes: one command, then the two texts. Everything after them is derived or checked by a machine.

## What one post costs

| Part of a post | Who makes it |
| --- | --- |
| Title, description and text, in each language | I write them |
| Date, slug, template, card path, keywords | `npm run post` |
| The glossary concepts | derived from the tags |
| The [Open Graph](@/glossary/open-graph.md) card of each language | `npm run derive` |
| Tag pages, glossary lists, command palette, `llms.txt`, sitemap, feeds | the build |
| [JSON-LD](@/glossary/json-ld.md) BlogPosting, links between the languages, breadcrumb | the templates |

The command is short:

```sh
npm run post -- --title "…" --title-cs "…" --tags "Blog,Zola"
```

It writes both files with today's date and the [front matter](@/glossary/front-matter.md) the site requires, and leaves a draft marker in each until its text is written.

## What the gates hold

The site's gate manifest lists {{ <measure of="gates" /> }} gates, from the schema of a page to the browser audit of production; {{ <measure of="gates_ci" /> }} of them run in CI, and together they enforce {{ <measure of="rules" /> }} rules. The blog adds one rule and one gate: a post is published only when every language exists with the same date, the same number of tags and the same concepts, and no draft marker is left ([i18n](@/glossary/i18n.md)). The gate proves itself on every run: it starts a scratch post with the same command and must refuse each defect put into it, by name.

The table is read from the gate manifest when the page is built; each rule links its text in the repository.

{{ <gates_by_rule /> }}

## The bar only rises

Beside the gates, the site keeps a quality ledger of {{ <measure of="metrics" /> }} measured metrics (accessibility, structured data, page weight and others). A change may raise a bar but never lower it silently: the refresh writes every gain, and a hard metric below its bar stops the run like a failing gate. The chart is that ledger, measurement by measurement.

```viz
kind = "ratchet"
source = "quality.history"
title = "The quality ratchet"
lead = "Each metric of data/quality.json against its bar, measurement by measurement; pick a metric to follow it. A bar moves only up."
```

## Compared with the usual ways

The same blog could live in a static site generator with a stock theme, or on a hosted platform. Each has its place; the difference is what is enforced rather than left to discipline.

| | This blog | A static site generator, out of the box | A hosted platform |
| --- | --- | --- | --- |
| A post missing its translation | refused by a gate | published; a reader finds the gap | translations are rarely paired at all |
| Translations linked for search engines | every post, checked | depends on the theme | rarely available |
| Structured data (BlogPosting) | every post, checked by a gate | depends on the theme | defined by the platform |
| Preview card | generated per post and language | often one image for the site | generated by the platform |
| Feed | Atom per language, full text | usually one feed | the platform's feed |
| A post linked to the work it is about | tags shared with projects, concepts with the glossary | tags within the blog | links within the platform |
| Checked after the deploy | in a real browser, against production | not part of the tool | not visible to the author |
| Who owns the address and the text | me, in a git repository | me | the platform |

A [static site generator](@/glossary/static-site-generator.md) can do every one of these things with enough configuration; the point here is that none of them depends on me remembering it at the end of a long day.

## What a post can contain

A post is [Markdown](@/glossary/markdown.md) with the usual tables, lists, quotes, code and footnotes,[^why] and three additions that the site draws itself:

~~~markdown
```mermaid
%% title: The card's title
%% lead: One sentence under it.
flowchart LR
  a[Idea] --> b[Post]
```

```viz
kind = "ratchet"
source = "quality.history"
title = "The card's title"
lead = "One sentence under it."
```

The site runs {% raw %}{{ <measure of="gates" /> }}{% endraw %} gates.
~~~

A `mermaid` block becomes the interactive diagram above ([Mermaid](@/glossary/mermaid.md), in the grammar the site's dossiers use); a `viz` block draws any of the site's visuals from its data; `measure` writes a figure from the data instead of a typed number. In the feed and in a reader without JavaScript, the blocks stay as text, so nothing is lost.

[^why]: Footnotes are numbered and linked back by Zola's Markdown renderer.

## Where a post appears

Besides the blog itself: on its tag pages, beside the projects that carry the same tag; in the glossary, where each concept lists the posts built on it; in the command palette; in `llms.txt` for language models; and in the [Atom feed](@/glossary/web-feed.md) of its language, `/atom.xml` and `/cs/atom.xml`.

## What comes next

A post a day, when there is something worth saying. The site is built with [Zola](@/glossary/zola.md) and supervised by [Majordomus](@/glossary/majordomus.md), so many posts will be about one or the other, and about the agents that do much of the typing under their rules.
