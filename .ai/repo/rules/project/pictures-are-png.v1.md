---
id: project.pictures-are-png
version: 1
kind: rule
title: Every picture is a PNG or an SVG this site serves itself; no JPEG anywhere
description: No tracked file is a JPEG and no source names one; every picture a built page names (img, source, poster, CSS, og:image, twitter:image) is a PNG or SVG this build serves, or sits on a host data/pictures.toml lists with its reason; a picture another repository serves is copied here first.
statement: Keep every picture of the site a PNG (or an SVG) in this repository, never a JPEG by name, by first bytes or by media type; name a picture of another project only as this site's own copy (scripts/spotlight.mjs copies the spotlight's card to static/spotlight/<lang>.png); show a picture of another host only when data/pictures.toml lists the host with its reason, and remove the entry when no page needs it; and keep scripts/pictures.mjs, its --site check of the build and scripts/check-pictures.mjs passing.
status: active
class: blocking
depends_on: [project.seo-derived@2, project.landing-contract@1, project.new-code-tested@1]
tags: [pictures, png, open-graph, landing, enforcement]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/pictures.mjs (gates no-jpeg and no-jpeg-site) and scripts/check-pictures.mjs (gate no-jpeg-lib), which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's orders of 2026-12-19, verbatim: "nenacitaji se obrazky https://korczis.github.io/" (the
pictures do not load) and "nikde nechceme jpeh, chceme png,enforce it, fix it" (we want no JPEG
anywhere, we want PNG; enforce it, fix it).

That morning the landing's one picture was dead in both languages. `data/spotlight.json` named the
spotlight project's social card at its own Pages address, the project moved its cards to JPEG under
another name, and the old address answered 404. No gate looked at what a page's pictures lead to:
the build passed, the audit passed, and the reader saw a hole.

A picture this site does not serve is a picture it does not control. A copy of the project's card in
this repository cannot move under the page, and the gate that reads every built page can prove each
picture is there.

# Required behaviour

- **PNG or SVG, never JPEG.** No tracked file is a JPEG, by its extension (`jpg`, `jpeg`, `jpe`,
  `jfif`, `pjpeg`, `pjp`) or by its first bytes (`FF D8 FF`). No content, data, i18n, script, static,
  style, template or test file, nor `zola.toml`, names a JPEG picture or the JPEG media type. A
  vendored library under a `vendor/` folder may name the format and is not read for it.
- **This site serves its pictures.** Every picture a built page names, in `img` `src` and `srcset`,
  `source`, a video's `poster`, an SVG `image`, an icon `link`, a `style` element or attribute, a
  stylesheet's `url()`, `og:image` and `twitter:image`, is a PNG or SVG file of the build when it is
  on this site's address. Another repository's Pages under the same host is not this build: its
  picture is copied here first, as `scripts/spotlight.mjs` copies the spotlight's card to
  `static/spotlight/<lang>.png` (it keeps the last good copy when the project serves no PNG, and
  fails when there is none).
- **Another host only by policy.** A picture on another host (a badge, a picture of a README) is
  shown only when `data/pictures.toml` lists that host with its reason. An entry without a reason,
  or one no page needs any longer, is refused, so the list only shrinks.
- **Loaded in a browser.** Rule `project.every-route-tested` opens every route and requires every
  picture to load (its natural width above zero once scrolled into view).

# Failure behaviour

`node scripts/pictures.mjs` (gate `no-jpeg`) exits 1 on a tracked JPEG, by name or first bytes, and
on a line of a read file that names a JPEG picture or the JPEG media type, each with its file and
line. `node scripts/pictures.mjs --site public` (gate `no-jpeg-site`, after the build) exits 1 on a
JPEG file of the build, on a page whose picture is a JPEG or a JPEG data address, on a picture of
this site's address that the build does not serve, on a picture of an unlisted host, and on a
policy entry without a reason or that no page needs. `scripts/check-pictures.mjs` (gate
`no-jpeg-lib`) proves each refusal on scratch trees and runs every line of `scripts/pictures.mjs`;
gate `refusals` proves the site check and the landing's spotlight check on a copy of the real build
with one dead picture put in.

# Verification

```sh
node scripts/pictures.mjs
node --test scripts/check-pictures.mjs
npm run build && node scripts/pictures.mjs --site public && node scripts/check-landing.mjs
```
