---
id: project.blog-bilingual
version: 1
kind: rule
title: Every blog post exists in every language, dated and tagged alike, with no draft left; it is linked everywhere it belongs
description: content/blog/ holds the blog, newest first; each post is <slug>.md plus a translation per language with the same date, the same number of tags (paired by position), the same glossary terms (blog always), template post.html, schema post and the Open Graph card og/<prefix>blog-<slug>.png; scripts/new-post.mjs starts a post and scripts/check-blog.mjs refuses a missing language, a mismatch a cross-language link, a leftover DRAFT: or a block that does not parse.
statement: Start a post with npm run post (scripts/new-post.mjs) or write the same front matter by hand; publish it only in every language of the site, with one date that is not ahead, equal tag counts in the same order, equal terms that include blog, template post.html, schema post and og_image og/<prefix>blog-<slug>.png; link each translation's pages in its language; leave no DRAFT:; date no page but a blog post (the Atom feeds hold every dated page); and keep the blog, front-matter, glossary, og, seo, i18n and audit gates passing.
status: active
class: blocking
depends_on: [project.i18n-everywhere@1, project.front-matter-contract@2, project.pages-are-articles@1, project.seo-derived@2, project.everything-interlinked@1, project.ui-uses-flowbite-pro@1, project.new-code-tested@1]
tags: [content, blog, i18n, seo, links]

x-majordomus:
  reviewed_because: the decision is the repository's own gates (scripts/check-blog.mjs with its self-test on scripts/new-post.mjs, scripts/check-front-matter.mjs, scripts/check-glossary.mjs, scripts/build-og.mjs --check, scripts/check-seo.mjs, scripts/audit-ui.mjs), run by the gate manifest in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's order of 2026-12-03 asks for a tagged, bilingual blog, as integrated and as polished as
the rest of the site and optimised for search, to which a post can be added every day with little
effort. Daily means the cost of one post must be one command and two texts; bilingual means a post
missing its second language must not slip out on a busy day; integrated means a post is found from
everything it touches, not only from /blog/.

# Required behaviour

- **One command.** `npm run post -- --title "…" --title-cs "…" --tags "A,B"` writes the post in
  every language with today's date and the derived front matter: the slug from the English title,
  the glossary terms the tags name (by id, name or alias, `blog` always), the keywords from the tags
  and the author, the card path from the slug. Each file carries `DRAFT:` until its text is written.
- **Every language, alike.** `scripts/check-blog.mjs` fails on a missing language, a slug that is
  not kebab-case, a date that is not `YYYY-MM-DD`, differs between languages or lies more than a day
  ahead, a template other than `post.html`, a schema other than `post`, a card path off the
  convention, unequal tag counts or no tags (the tag at one position is its translation; base.html
  pairs tag pages that way), unequal terms or terms without `blog`, a translation that links a page of another language
  (`@/x.md` from a `.cs.md`: Zola resolves it to the default language), any `DRAFT:` left, and a
  ```mermaid or ```viz block that does not parse. It proves
  itself on a scratch post from `new-post.mjs`: the draft is refused, and so is each defect put into
  a finished copy, by name.
- **Only posts are dated.** Zola's feeds hold every dated page, so `date` belongs to blog posts
  only; `/atom.xml` and `/cs/atom.xml` (templates/atom.xml) are then the blog, each entry with its
  full text, its tags as categories and its translation.
- **Integrated.** The sidebar, footer and command palette list the blog (data/nav.toml) with its
  post count; the palette lists every post; each tag page lists posts beside projects; each
  glossary term lists the posts that build on it (scripts/build-glossary.mjs reads front matter);
  `llms.txt` lists the posts with their dates; every page's head names the Atom feed of its
  language.
- **Search and readers.** A post is an Open Graph `article` (published time, author, section,
  tags) and a schema.org `BlogPosting` (headline, dates, author, image, keywords, word count,
  reading time, translation) inside the `Blog`, whose page lists every post; the breadcrumb is
  home, blog, post. Its card is rendered by `scripts/build-og.mjs` like every page's.
- **Diagrams, data and figures in Markdown.** A ```mermaid block (the flowchart grammar of
  scripts/lib/flowchart.mjs, with `%% title:` and `%% lead:` lines naming its card) is drawn by the
  flow simulator; a ```viz block (TOML: kind, source, title, lead) draws a registered visual from a
  data source of partials/viz-grid.html; `{{ <measure of="…" /> }}` writes a figure from data/ and
  `{{ <gates_by_rule /> }}` the gate manifest as a table (templates/components.html), so no post
  types a number data can give. partials/post-body.html draws the blocks, post.html loads each kind
  once, and the blog gate parses every block before a build; the feed and the reader's Markdown keep
  them as text.
- **Pro layout.** templates/blog.html and post.html adapt the Flowbite Pro publisher blocks
  (featured post, cards with image, the article with a right sidebar, related articles) inside the
  application shell; the post's body is its Publisher prose, so partials/article.html adds only
  its concepts.
