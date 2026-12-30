---
id: project.seo-derived
version: 3
kind: rule
title: Search and social metadata are derived from front matter and data, and state only what the page shows
description: Titles, descriptions, canonical URLs, Open Graph and Twitter tags, OG images and JSON-LD come from each page's front matter and data/, through templates/partials/seo.html and scripts/build-og.mjs; structured data states only what the page visibly shows, every page has its own illustrated card in every format a preview reads, drawn on each build with the page's own permalink, and all of it is gated on the built site.
statement: Put a page's search and social metadata in its front matter (title, description, [extra] seo_title, og_title, og_description, og_image, keywords, schema), never in a template; let JSON-LD state only what the page shows (one list rendered twice, never two lists); derive knowsAbout from measured skills, sameAs from profile URLs and roles from data/cv.toml; never commit or hand-make a social picture, but change the page, data/social.toml, scripts/lib/social.mjs or crates/social-card and build; and keep scripts/check-seo.mjs, scripts/check-social.mjs and build-og.mjs --check passing.
status: active
class: blocking
depends_on: [project.data-measured@1, project.viz-ergonomics@1, project.nda-never-named@1]
tags: [seo, open-graph, derived, structured-data]

x-majordomus:
  reviewed_because: the decision is the repository's own gate, scripts/check-seo.mjs and build-og.mjs --check, which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches it
---

# Rationale

A page is shared and found by its metadata. Typed per template it drifts from the page; derived
from the same front matter the page renders from, it cannot.

Version 2 adds what the build of /hire/ showed (ADR 0008): a FAQPage of five questions over an
accordion of four, because the questions were listed in two templates; a `knowsAbout` that named
two libraries the owner forbids; a product among the person's `sameAs`; roles with no organisation
or dates; and Czech OG cards that captioned an address that does not exist and an English badge.
Structured data a page does not show is the hidden text of rule `project.hire-surfaces` by another
route, and search engines treat it so.

Version 3 is the owner's order of 2026-12-30, verbatim: "vypimpi social/og/meta tags for every single
routable page, make it seo optimez, individualy for each page, vygeneruj stylove ilustrace ve vsech
resolution pro kazdou route pro social previews". That day the build had one 1200x630 card a page with
a small motif; 543 titles shorter than a search result shows, 536 of them "Rust (technology)"; an alt
text that ran two sentences together; `article:` dates on 450 pages that are no article; and no
preview facts outside the blog (ADR 0013).

# Required behaviour

- `templates/partials/seo.html` derives `<title>`, description, keywords, robots, canonical, Open
  Graph (`profile` on the home page), Twitter `summary_large_image` and one JSON-LD `@graph`
  (Person, WebSite, and the page as ProfilePage, CollectionPage with an ItemList of
  SoftwareSourceCode from the catalogue, or AboutPage, with a BreadcrumbList).
- **One illustration a page, in every format.** `scripts/lib/social.mjs` derives the card of every
  route, tag pages and 404 included, and `crates/social-card` draws it in the formats of
  `data/social.toml`: the card itself, the three shapes Google asks for and Pinterest's. The kind of
  the page chooses the scene (a repository is a city in the colours of its languages, a term a
  constellation of the pages that use it, a tag a seed head with one lit seed a page), the page's
  numbers shape it and its address seeds it. A translation keeps the picture of its original.
- **Drawn, never committed.** `npm run build` draws what changed; the fonts are in the binary, so every
  machine draws the same bytes and no renderer is installed. Each picture stays under its format's
  `max_bytes`, all of them under `max_total_bytes` and the built site under `max_site_bytes`, because
  GitHub Pages publishes no more than 1 GB. What every page repeats (the link index, the texts of the
  scripts) is one shared file a language (`scripts/share-data.mjs`).
- **The head names them all.** `og:image` names the card first and then each further format, each with
  its type, size and words; X gets the card; JSON-LD `image` holds the shapes marked `jsonld`.
- **The picture is described, the preview has facts.** `og:image:alt` and `twitter:image:alt` say what
  the illustration shows, no two pages alike; `twitter:label1`/`data1` (and 2) print the page's own facts.
  X repeats the Open Graph title, description and picture. `article:` tags stand on posts alone; the
  date of any other page is `og:updated_time`.
- Every indexable page has its own description and its own `og:description`: text another page
  has too (a template's README paragraph, a sentence of facts that fits several repositories)
  is not a description.
- 404 is `noindex`; every indexable page is in `sitemap.xml`.
- **Every route, read in a browser.** The route suite (`tests/e2e`, rule `project.every-route-tested`)
  opens every route of the build, and of production after the deploy, and reads its head as a
  link preview does: every Open Graph and Twitter tag, canonical and `og:url` naming the route, a
  PNG card of this site of 1200x630 that answers, every further picture with its own size and words, and no other page names, hreflang answered both
  ways and JSON-LD that parses.
- **Structured data states only what the page shows.** A list that appears both visibly and in
  JSON-LD is built once and rendered twice: the /hire/ questions and answers come from
  `templates/partials/hire-faq.html`, which renders the visible accordion and the `FAQPage`, so
  every `Question.name` is a visible `<summary>` and every answer is in the page text, both ways.
- **knowsAbout is measured.** `Person.knowsAbout` is the skills of `data/index.json` together with
  the technologies of `data/experience.json`, without the libraries the owner does not claim
  (glossary `claimed = false`: Chart.js, Cytoscape.js), each a `DefinedTerm` whose `url` is a built
  /glossary/ page.
- **sameAs names the person's profiles only**: the GitHub and GitLab accounts and the URLs of
  `cv.links`. A product the person made (Majordomus) is its own `SoftwareApplication` node with
  `author` `{"@id": "/#person"}`, never a `sameAs`.
- **Roles are dated.** Every `cv.roles` entry is a `worksFor` (current) or `alumniOf` (ended)
  `OrganizationRole` with `roleName`, `startDate`, `endDate` when it ended, and a nested
  `Organization`; an anonymised organisation gets no `url` (rule `project.nda-never-named`).
- **Dates and places are stated, not guessed.** `ProfilePage.dateModified` is `generated_at` of
  `data/index.json`; `homeLocation.address.addressCountry` is set only when `data/cv.toml` names the
  country.
- **An OG card captions its own page.** The URL drawn on a card is the permalink of the page that
  uses it, derived from its content path and language (`/work/<x>/`, `/cs/hire/`); the pills are
  facts of the page in the card's language (a repository's state and stack, a term's kind and the
  pages that use it, a service's deliverables), and the owner's pages (home, about, hire) show
  `hero_hire` while `data/cv.toml` says so. A live project's card says it is live.
- **A search title says what the page holds.** A page without a `seo_title` whose `og_title` opens
  with its title and says more is titled by that, with the site's name while both fit
  (`searchTitle()` in `scripts/lib/derive.mjs`, the same rule in `templates/partials/seo.html`).
  `check-seo.mjs` refuses a built title that differs from the one `site.json` states. On
  2026-12-18 the services page was "Services" to a search engine.
- **One card, one page.** Every page of the sitemap names a card no other page uses, tag pages and
  the tag index included, so a shared link is recognised before it is read. The kind of the page
  (work, service, skill, term, tag, post) sets the scene beside the text, and the
  page's own address seeds it. `scripts/lib/og-site.mjs` compares the built pages, and a
  title with a description another page has is refused with them.
- **A preview is a finished sentence.** A card takes the largest type at which all of its text fits
  above the pills, in each format (`crates/social-card/lean` proves the choice), and `build-og.mjs
  --check` refuses one whose text does not fit whole. A project's card is its name, the whole
  sentence of what it does and the technologies it is built with. `og:description` of a work page opens with what the project does and adds facts as whole
  sentences while they fit; `og:title` ends at a phrase. Every `description` and `og:description`
  ends as a sentence does, and `check-seo.mjs` refuses one that stops in the middle of a thought. On 2026-12-18 the shared link of a project
  read "run after loss…" over a list of its languages.

# Failure behaviour

`scripts/check-seo.mjs` exits 1 on a duplicate title, a title or sharing title outside the lengths of the front-matter schema, a duplicate description or
`og:description`, a description outside its lengths, a missing tag, a tag of X that differs from Open Graph's, a repeated description of a picture, an `article:` tag on a page that is no article, a missing shape in JSON-LD, an OG image that is not in the build at 1200x630, JSON-LD that does
not parse, a page with other than one `<h1>`, or a canonical URL missing from the sitemap; and on
a `FAQPage` question or answer the page does not show (or a visible one it lacks), a `knowsAbout`
entry that is not a measured skill or technology, has no built /glossary/ page or is a library the
bundle keeps out, a `sameAs` host that is not a profile host, a `cv.roles` entry without its dated
role, or a /hire/ h1 without the author; on a JSON-LD `abstract` (an inferred dossier summary) that
neither is nor is `subjectOf` a CreativeWork whose `creativeWorkStatus` says inferred in the page's
language, or a description, `og:description` or `twitter:description` that carries a dossier's
summary (descriptions stay measured; rule `project.dossiers-inferred`).
`build-og.mjs --check --site public` (gate `og-site`) exits 1 on a page without its card in every
format at the size it states, on a site over `max_site_bytes`, on a page of the sitemap with a card another page names, or with another page's title and description; gate `og-lib`
proves it on fixtures.
`build-og.mjs --check` exits 1 on a text that does not fit whole in some format, an empty fact, an alt
text over 420 characters, an unfilled variable or a text of the default language on another
language's card; gate `social-lib` proves it on fixtures and `depth-core` runs every line of the crate.

# Verification

```sh
node scripts/build-og.mjs --check
node --test scripts/check-og.mjs scripts/check-social.mjs scripts/share-data.mjs
npm run build && node scripts/check-seo.mjs && node scripts/build-og.mjs --check --site public
```
