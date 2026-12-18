---
id: project.viz-component-layer
version: 1
kind: rule
title: Every visual goes through one component layer
description: p5.js, D3 and Apache ECharts are constructed only in static/js/viz/<name>.js and Cytoscape.js with ELK only in static/js/graph-view.js, registered with KorczisHub.viz, lazy-loaded, themed from the CSS tokens and given a text alternative.
statement: Construct a visual only in static/js/viz/<name>.js registered as KorczisHub.viz('<name>'), mount it with data-viz="<name>" on a box that reserves its size, read colours from KorczisHub.palette(), and give the box a role and an aria-label that states what it shows.
status: active
class: blocking
depends_on: []
tags: [ui, visualisation, performance, accessibility]

x-majordomus:
  reviewed_because: the decision is the repository's own gate, scripts/check-viz-layer.mjs and scripts/audit-ui.mjs, which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches it
---

# Rationale

Chart libraries are the heaviest code the site ships. Loading each only when its box nears the
viewport, and only once the main thread is idle, keeps the first paint light; one layer also means one place for theming, redraw on
theme change, error reporting and the ready state the audit waits for.

# Required behaviour

- `static/js/site.js` owns the layer: `viz`, `lib` (lazy script loading), `data` (embedded JSON),
  `palette` (the `--hub-*` tokens of `styles/app.css`, converted to rgb), and the `dark-mode`
  event that asks every mounted visual to `update()`.
- A visual's data is embedded by the template as `<script type="application/json" id=…>` from
  `data/github.json` or `data/projects.toml`; a visual never fetches data itself. The only
  runtime fetch is the Majordomus release card (an Alpine component, not a visual), which shows
  the build-time snapshot until majordomus.dev answers.
- Pages compose their visuals in front matter (`[[extra.viz]]`: kind, source, title and lead
  i18n keys, span, height); `templates/partials/viz-grid.html` renders them and the base layout
  loads each declared kind's script. The schema enumerates kinds and named data sources.
- Art first: the D3 visuals (`spiral`, `pack`, `stream`) draw with the art palette (`--hub-art-*`,
  a hue walk from the brand blue through sky to violet), gradients and glow, animate in, answer
  hover with the shared tooltip (`KorczisHub.tooltip`, hidden from assistive tech because the
  card's aria-label states the same) and open the matching work on click.
- Everything clickable: every visual answers a click or tap and leads somewhere (a repository,
  a work page, a filtered index, GitHub activity of a day), and shows the pointer where it does.
  `scripts/check-viz-layer.mjs` refuses a visual without a click handler or pointer cursor (the
  decorative hero `glyphs` excepted; ECharts and the graph component set the pointer themselves), and a visual no page uses.
- The constellation draws the whole index as a galaxy on a canvas with its own 3D projection
  (no WebGL: a few hundred points need none, and the browser audit runs headless).
- Realtime: the pulse is the one visual that reads the network, in two modes: `recent.commits`
  (home: the owner's public events, a lane per repository) and `work.commits` (every work page,
  declared by `build-work.mjs`: the project's latest 30 commits, a lane per conventional commit
  type; live for GitHub, the six-hourly snapshot for GitLab). The page embeds the measured
  snapshot; the browser then polls the public GitHub events API every five minutes while the
  visual is on screen, with `If-None-Match` so a quiet poll costs no rate limit, and falls back to
  the snapshot (labelled "Snapshot") when offline or limited. A failed poll is never a console
  error. Any future live visual follows the same shape: snapshot first, live on top, labelled.
- Every listing and article type carries a visual, declared by its generator through
  `scripts/lib/viz.mjs` (`vizBlock`, the convention: full width, night sky): the glossary and
  every term page an `atlas` (co-occurrence map of terms, a term page centred on itself), every
  category page the `constellation` with its own arm lit (`source.focus`), the work list a
  `pulse` of all recent commits (`work.all`, a lane per category), every work page its own pulse,
  the stack page the skills sunburst, the projects page the ecosystem graph. Taxonomy pages have
  no front matter: their visuals are declared in `data/site.toml` (`[[taxonomy.list_viz]]`,
  `[[taxonomy.single_viz]]`; the tag index as bubbles, a tag as the tags it shares pages with),
  resolved by `base.html` and `viz-grid`, and checked by the same gates.
- Every visual has a keyboard and screen-reader twin (WCAG 2.1.1): the template renders an empty
  `partials/viz-list.html` (`<details data-viz-list>`) right after the box, and the visual's
  handle returns `items()` (label, url, note), which the layer turns into real links when the list
  is opened (live visuals list what they show now). `check-viz-layer` refuses a visual without
  `items()` and a template box without its twin; the audit's `lists` test opens every list from the
  keyboard and tabs into it.
- Motion respects `prefers-reduced-motion`; a decorative visual is `aria-hidden`.
- Alpine.js components live in `static/js/components/` and only enhance markup the template
  already rendered.

# Failure behaviour

`scripts/check-viz-layer.mjs` exits 1 with the file and the reason; the audit fails a visual that
does not reach `ready`.

# Verification

```sh
node scripts/check-viz-layer.mjs
```
