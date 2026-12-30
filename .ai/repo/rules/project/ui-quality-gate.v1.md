---
id: project.ui-quality-gate
version: 1
kind: rule
title: A UI change passes the browser gate before it lands
description: Every page, at phone and desktop width in both themes, has no WCAG 2.2 AA violation, no console or network error, no horizontal overflow, CLS at most 0.1, every visual mounted, and every internal link resolving.
statement: Before merging a change under templates/, styles/, static/ or data/, run the browser audit (scripts/audit-ui.mjs, in CI or npm run verify) and fix every finding until it exits 0.
status: active
class: blocking
depends_on: [project.ui-uses-flowbite-pro@1, project.viz-component-layer@1]
tags: [ui, accessibility, performance, testing]

x-majordomus:
  reviewed_because: the decision is the repository's own gate, scripts/audit-ui.mjs (axe-core, layout, CLS, visuals, interactions, links), which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches it
---

# Rationale

A green `zola build` says nothing about contrast in the dark theme, a chart that never mounted,
or a hero that shifts the page. Only a browser shows those, and the owner asks for maximum
attention to UI, UX and consistency.

# Required behaviour

- `scripts/audit-ui.mjs` covers one page of every template in every language, derived from the
  built sitemap and the content front matter (it fails when a template or a language has no page):
  axe-core WCAG 2.2 AA at 375 and 1440 px in light and dark; overflow and errors at 320, 768, 1024 and
  1920 px; CLS at most 0.1; each `[data-viz]` reaches `data-viz-state="ready"` and draws on a non-empty surface once scrolled
  into view; every rendered internal link resolves to a built file.
- Under the sm breakpoint (640 px) most of a page's text is at least 16 px. The type scale is raised
  for phones in one place, `styles/app.css` (`--text-sm`, `--text-xs`), never page by page.
- At the same widths a control standing on its own (a link, a button, a form field) is a tap target of
  at least 44x44 px; a text link takes the class `tap`, a chip, badge or icon button `tap-box`. A link
  inside a sentence is exempt, as in WCAG 2.5.8.
- CI (`.github/workflows/ci.yml`, job `validate`) runs it on every pull request and before every
  deployment, with screenshots as an artefact. Locally: `npm run verify` (one browser launch;
  mind the headless Chrome disk cost on the owner's Mac).
- Interactions are driven like a person would: the mobile sidebar drawer (open, focus inside,
  links above the backdrop, Escape, desktop exposed), the desktop collapse (icons only with named
  links, hover and focus widen, held across a reload, the toggle's state), and the catalogue's
  detail drawer and table view (Details opens with focus and `?project=`, Escape closes and
  returns focus, the table follows the filter), and the command palette (Ctrl+K opens with
  focus, Escape closes, search ranks, Enter opens the project).
- A work page's README, read live and of any length, is folded to about a screen; its button, a link
  to one of its headings and the Tab key open it (check `readme`).
- Every framed visual is maximized, redrawn, restored and deep-linked, and every simulator
  parameter round-trips through its address (`checkFrames`, rule project.viz-ergonomics); every
  list twin's link resolves; a Czech page links only into the Czech tree.
- The public site is audited the same way after every deployment (`pages.yml` job `verify`) and
  daily (`monitor.yml`), with `scripts/check-live.mjs` reaching every linked live project from its work page in a browser.
  The daily run judges the commit production serves (`revision.txt`), never the trunk's tip.

# Failure behaviour

Any finding exits 1 and blocks the merge and the deployment (`pages.yml` needs `ci`).

A 502, 503 or 504 for the audited page itself is the host failing, not the site (GitHub Pages
answered one during the production verify of e7d62bb on 2026-11-18): that load is retried twice
with a growing pause, each retry printed, and only the last attempt's findings count. Every other
status, and a host that keeps failing, is a finding as before.

The collapsed-sidebar check counts only links the browser shows (`checkVisibility()`): a link in a
closed `<details>` (hidden with content-visibility) is outside the accessibility tree, while a link
named only by a visually hidden label is still required to have that name.

# Verification

```sh
npm run verify                       # all gates, browser audit last
npm run verify -- --audit-only       # the browser audit alone
```
