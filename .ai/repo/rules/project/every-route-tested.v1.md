---
id: project.every-route-tested
version: 1
kind: rule
title: Every route of the site has its own browser test, run on the build that deploys and on production
description: The Playwright suite in tests/e2e derives one test per route from the build (the sitemap, the pages it leaves out, the not-found page in every language); each opens its route in Chromium at 390 px and requires its status, one h1 and one main, no console error or failed request, every picture loaded, no overflow, and the complete head with a PNG card of its own. A gate refuses a route without its test; CI runs the suite on the build it deploys, and the deploy's verify job runs it on production.
statement: Give every route of the built site exactly one test in tests/e2e/routes.spec.mjs, derived from the build by scripts/routes.mjs and never listed by hand; keep each test's assertions (status, one rendered h1 and main landmark, the route's language, no console or page error and no failed request to this site, every picture loaded, no horizontal overflow at 390 px, title, description, robots, canonical and og:url naming the route, og:locale, og:image a PNG of this site of 1200x630 that answers and no other page names, every twitter tag, theme-color, JSON-LD that parses, hreflang answered both ways); run the suite in ci.yml validate on the build that deploys and in pages.yml verify against production; keep data/routes.json counting the build; and keep scripts/routes.mjs --check and scripts/check-routes.mjs passing.
status: active
class: blocking
depends_on: [project.seo-derived@3, project.pictures-are-png@1, project.ui-quality-gate@1, project.new-code-tested@1, project.data-measured@1]
tags: [testing, e2e, playwright, routes, seo, open-graph, enforcement]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/routes.mjs --check (gate routes, after the build) and scripts/check-routes.mjs (gate routes-lib), which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI, and the suite itself (online gate e2e) in CI's validate job and the deploy's verify job; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The owner's orders of 2026-12-19, verbatim: "kazda stranka, route by mela mit playwright test a to by
melo byt enforced a documented" (every page, every route should have a Playwright test, and that
should be enforced and documented), "chybi og tags, social previews, all meta tags for every single
page" (OG tags, social previews, all meta tags are missing for every single page), and "vse
documented / markterd / zmineona main page / v tooling / ui /ux /dx / otestovane / pokryto tesyy/
enforced" (everything documented, marketed, mentioned on the main page, in the tooling, the UI, UX
and DX, tested, covered by tests, enforced).

The browser audit (rule `project.ui-quality-gate`) opens a chosen set of pages at five widths in both
themes. A page outside that set was judged by no browser: on the same day the landing's picture was
dead in both languages, and the tag pages shared one social card. A list of pages typed into a test
goes stale the day a page is added; a list derived from the build cannot.

# Required behaviour

- **One test per route, derived.** `scripts/routes.mjs` derives the routes of a build: every page of
  `sitemap.xml` (indexable), every built page the sitemap leaves out (a tag of one project:
  `noindex`), and the not-found page at a missing address under every language's prefix (GitHub
  Pages answers `404.html` for any; the site shows its Czech twin under `/cs/`).
  `tests/e2e/routes.spec.mjs` makes one test of each, named by its path, when the suite is
  collected, so a new page has its test the moment it is built.
- **An address that moved is a route too.** `data/moved.toml` lists the addresses of this host whose
  pages live elsewhere now, each with its reason; `scripts/build-moved.mjs` leaves a page at each of
  them after Zola and `404.html` leads on every other address below them. Such a page is no page of
  this site: it is in no sitemap, index or count of pages, and it carries a canonical and no
  `noindex`. Its test opens it with a query and a fragment and requires the new address to carry
  both, and requires a reader without scripts to arrive as well. One address below each moved place
  that nobody listed must lead on, and one that only looks like it must stay the not-found page.
- **What each test requires.** The route's status (200, 404 for the not-found page); exactly one
  rendered `h1` and one `main` landmark; `<html lang>` of the route's language; no console or page
  error and no failed request to this site; every picture loaded (each rendered one scrolled into
  view, its natural width above zero; an unrendered one loaded on the side); no horizontal overflow
  at 390 px, neither of the document nor of the pane the shell scrolls the page in (the document
  never scrolls sideways there: measured alone, it missed 97 routes on 19 December 2026); and the
  head a link preview reads, judged by `judgePage` of `scripts/routes.mjs`:
  title, description, robots, every Open Graph and Twitter tag and theme-color present; canonical
  and `og:url` naming the route; `og:locale` of its language; `og:image` a PNG of this site,
  declared and answering as `image/png` of 1200x630, named by no other page (the not-found page
  shows the landing's card by design); hreflang naming the page itself and answered back by its
  twin; JSON-LD that parses. A page outside the sitemap carries `noindex` and no canonical by
  design (rule `project.seo-derived`).
- **Quick, local, the build that deploys.** Without `BASE_URL` the suite answers every request from
  the build on disk at the address it was built for, as GitHub Pages answers it, and refuses every
  other host: a run needs no network and judges exactly the files CI uploads. CI's validate job runs
  it (`npm run test:e2e`) on `public/` before the site artifact is uploaded and deployed. A second
  viewport, axe and the interactions stay in the audit.
- **Production after the deploy.** With `BASE_URL` (pages.yml verify) the routes come from the
  deployed artifact and the pages from the network; the pages of a worker share one browser cache,
  other hosts are refused by the resolver, and a route GitHub Pages fails with 502 to 504 is opened
  again up to twice and reported as flaky.
- **Counted for the site.** `node scripts/routes.mjs --write` writes `data/routes.json` (routes,
  pages, pages with a card of their own, by kind and language, no date); the landing's `#proven`
  chapter states those counts in every language. The scheduled refresh writes it after its build.

# Failure behaviour

`node scripts/routes.mjs --check` (gate `routes`, after the build) exits 1 on a route without a
test in `playwright test --list`, a route with more than one, a test of no route of the build, a
build without `404.html`, and a `data/routes.json` that does not count this build ("run node
scripts/routes.mjs --write, then build again"). The suite exits 1 on any finding of any route and
prints each route's findings together. `scripts/check-routes.mjs` (gate `routes-lib`) proves on
scratch builds each refusal of the gate and each finding `judgePage` must name, lists the suite on
a scratch build through Playwright itself, and runs every line of `scripts/routes.mjs`.

`node scripts/build-moved.mjs --check` (gate `moved`) exits 1 on a wrong list, a listed address the build
left no page at, a sitemap or index that names an address that moved, a new address on this host that
is no page of the build, and a `404.html` that does not lead on; `scripts/check-moved.mjs` (gate
`moved-lib`) proves each refusal.

# Verification

```sh
node --test scripts/check-routes.mjs
node --test scripts/check-moved.mjs
npm run build && node scripts/routes.mjs --check && npm run test:e2e
npm run test:e2e -- --grep ' /about/$'
BASE_URL=https://korczis.github.io/ SITE_DIR=public npm run test:e2e
```
