---
schema: knowledge/v1
id: tera2-templates
kind: knowledge
class: lesson
title: "Zola 0.23 renders Tera 2: components, bracket indexing, and filters that bind tighter than ~"
description: "When a template under templates/ is written or changed."
status: verified
epistemics: observed
date: 2026-12-03
tags:
  - templates
  - zola
provenance:
  origin: authored
---

# Zola 0.23 renders Tera 2: components, bracket indexing, and filters that bind tighter than ~

## What happened

The first build of the site failed with "Unknown tag import" on `{% import "macros.html" as m %}`:
Zola 0.23.4 ships Tera 2 (the owner's zola fork pins `tera = "2.0.0"`), and Tera 2 has no macros.

## What holds

- Shared markup is a component: `{% component name(arg: string, other = default) %}…{% endcomponent %}`
  in `templates/components.html`, called as `{{ <name arg="text" other={expr} /> }}`. Components are
  global, but they do not see the page context: no `config` inside one (use `get_url`).
- Arrays index as `x[1]`; `x.1` is a parse error.
- `trim_end(pat=".")` drops a final character; with another argument name it runs and trims nothing.
- Not available: `trim_start_matches`, `trim_end_matches`, `filter`, `concat`, `slice`. Count
  with `set_global` in a loop instead of building arrays; take "everything after the first piece"
  of a `split` with a loop over it and `loop.first` (partials/post-body.html does).
- Tests take named arguments: `is starting_with(pat="x")`, `is containing(pat="x")`; a positional
  argument is a parse error.
- `load_data(...).field` is refused: assign the call to a variable first. `default(value=…)` does
  not replace a null (a page's `updated` without a value): write `{% if x %}…{% else %}…{% endif %}`.
- A filter binds to the last operand of `~`: `a ~ "/" | json_encode` encodes only `"/"`. Parenthesise:
  `(a ~ "/") | json_encode | safe`. The JSON-LD in `partials/seo.html` broke this way once.

## Content is rendered by Tera too

- There are no shortcodes: `templates/shortcodes/` is not read, and `{{ name() }}` in Markdown is
  "Unknown function". A post calls a component, `{{ <measure of="gates" lang="cs" /> }}`, defined in
  `templates/components.html`.
- A component called from Markdown sees neither `config` (read `load_data(path="zola.toml")`) nor
  the sections: `get_section` fails with "not found" while page bodies render, because the bodies
  are rendered before the sections exist. A figure that needs a section (a post count) belongs to
  a template, not to a post.
- A literal `{{ … }}` in an example of a post goes inside `{% raw %}…{% endraw %}`; the old
  `{{/* … */}}` escape is a parse error.

The build refuses each of these in seconds with the line, so none ships; this note saves the
rebuilds. The blog session of 2026-12-03 met five of them although the first half of this note
already named two: read the notes on a path (`majordomus context resolve templates/`) before the
first edit there.

## Evidence

Commits 3126c82 (macros to components), 885b886 (JSON-LD parenthesised); `scripts/check-seo.mjs`
parses every JSON-LD block of the build, so the last class of error cannot ship silently.
Commit 89516cf1 (the blog: components `measure` and `gates_by_rule` called from posts, the
`post-body.html` loops that replace `slice`).
