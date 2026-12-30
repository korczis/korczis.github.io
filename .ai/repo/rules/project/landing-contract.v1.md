---
id: project.landing-contract
version: 1
kind: rule
title: The landing's chapters, their ids and order are a contract; every element links, every figure is measured, nothing is hidden
description: The home page answers a hiring team in ten seconds and an engineer in ten minutes in fixed chapters with stable ids; every element in its main region leads to its page, every figure comes from data/ or Zola, owner facts only from data/cv.toml, ?role= only reorders and labels, at most four mail links, nothing hidden, and no inflated label.
statement: Keep the landing's sections hero-title, spotlight, case-majordomus, instruments, experience, terms, track, path, roles, skills, body-of-work, proven, latest, now, archive, faq and contact in that order and identical in every language; derive #latest from data/recent.json and the dossiers, each dossier text labelled inferred; show in #spotlight only what scripts/spotlight.mjs measured into data/spotlight.json, with its phase and what does not run yet; give every element in <main> a link that resolves; take every figure from data/ or Zola and type no digit in a home_*, case_*, body_*, skills_*, proven_*, instruments_* or spotlight_* text; take owner facts only from data/cv.toml; let ?role= reorder and label, never add or remove content; keep at most four mailto links in <main>; hide nothing (ADR 0007); never label public evidence "years of experience" or "adopted"; never list a library the owner does not claim as a skill; and keep scripts/check-landing.mjs and node scripts/gates.mjs json --check passing.
status: active
class: blocking
depends_on: [project.hire-surfaces@1, project.data-measured@1, project.everything-interlinked@1, project.i18n-everywhere@1, project.ui-uses-flowbite-pro@1, project.viz-ergonomics@1, project.nda-never-named@1, project.ui-quality-gate@1]
tags: [landing, hire, content, links, honesty]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-landing.mjs (gate landing) and node scripts/gates.mjs json --check (gate gates-json), which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI, and the first-viewport and ?role= assertions of scripts/audit-ui.mjs under project.ui-quality-gate; no validator of the Majordomus doctrine dispatches them
---

# Rationale

The landing is read twice. A hiring team gives it seconds: name, role, availability, rate, a way to
write, and proof that the role is real. An engineer gives it minutes: the flagship, the client work,
the skills with their evidence, how the numbers are made and how the page is checked. The chapters
serve both in one order, and the order is what a reader, a deep link (`/#terms-start`), an outreach
link (`/?role=<slug>`) and a sourcing tool rely on. A chapter that moves, a figure typed by hand, an
anchor that leads nowhere or a label that inflates the evidence ("years of experience" for a span of
public repositories) costs the page the trust it is built to earn. The reasoning behind the chapters,
and what was tried and dropped, is in `.ai/repo/knowledge/curated/landing-conversion.md`.

# Required behaviour

- **The chapters.** `templates/index.html` renders, in this order and with these ids, in every
  language: `hero-title` (the h1, with the two primary paths of ADR 0010 under it: due diligence
  and M&A, then AI engineering, each with its mail CTA and a link to its case), `spotlight` (its
  h2 keeps `spotlight-title`; owner decision of 2026-12-18), `case-majordomus`
  (its h2 keeps `majordomus-title`), `instruments` (the selected work), `experience`, `terms`, `track`, `path`, `roles`, `skills`,
  `body-of-work`, `proven`, `latest`, `now`, `archive`, `faq`, `contact` (its heading
  keeps `cta-title`), then the article. The cases come before the terms and the catalogue (ADR 0010). A
  new chapter or a new order changes this rule and its gate together.
- **Selected work.** `#instruments` shows the projects of `data/site.toml [[landing.selected]]` in
  the order of rule `project.projects-ordered`. Only the choice, the problem and the name of the action are written there. The
  capability is the project's tagline, and the state (the served commit, the production browser
  check's run, the day both were measured) comes from `data/production.json` through the component
  `production_state`, here and in `#latest`: each state in its word and not by its colour alone, a
  project without a check included. The title opens the project's page; the action, the source and the state keep
  links of their own. Every other live project is one link away.
- **Once on the page.** A list the page already has, or the catalogue holds, is not repeated: the
  newest repositories are in `#latest` only, the projects' timeline and the evidence of each
  capability open on demand.
- **Latest activity, derived.** `#latest` lists the first `data/site.toml [landing] latest`
  repositories of `data/recent.json` that have a period (the file is newest commit first, the projects that
  stand last after the rest, rule `project.projects-ordered`), across
  GitHub and GitLab. Each links its work page in the page's language, shows its last commit message
  verbatim (linking the commit), links every forge it is on and its period, and, when it has a
  dossier, shows the dossier's first sentence labelled inferred, with the commit and date it was read
  at and its confidence, and links the dossier on its work page (rule `project.dossiers-inferred`).
  Beside it the graph (viz source `recent.related`, the ecosystem graph's model) marks the same
  repositories and holds every repository and pair their dossiers relate, in either direction.
- **Spotlight, measured.** `#spotlight` shows the one project `data/spotlight.toml` names: its name,
  tagline and work page from `data/projects.toml`, a phase tag and one sentence of what does not run
  yet, and proof points whose every figure (scenarios, connectors by derived status, the served
  commit and its date) and whose image (its URL and pixel size, lazy, with an alt naming where it
  leads) come from `data/spotlight.json`, measured from the project's own production by
  `scripts/spotlight.mjs` and refused when a fact measures nothing. The image is this site's own PNG
  copy of the project's card (`static/spotlight/<lang>.png`, named through `get_url` and served by
  this build; rule `project.pictures-are-png`): on 2026-12-19 the project moved its card, the
  address the landing named answered 404 and the picture was dead in both languages. At most two buttons: the
  hands-on proof first, the code second. The hero announces it with one chip at the top of the hero's figures column,
  leading to `#spotlight`, only until `announce_until` (`since` plus `announce_days` of the toml):
  the availability stays the hero's one pill. The research behind it is in
  `.ai/repo/knowledge/curated/landing-conversion.md` (Spotlight).
- **The New Year card, in season.** Between `from` and `until` of `data/pf.json` (derived by
  `scripts/build-pf.mjs` from `data/pf.toml`) a card right under the hero shows the greeting's picture
  and leads to `/pf/`. It is no chapter: it carries no chapter id, the hero keeps the first screen, and
  a build outside the season leaves it out (`scripts/audit-ui.mjs`, greeting).
- **Everything links.** Every `<a>` in `<main>` has an href that resolves to a built file or is an
  external URL; every in-page and cross-page fragment the page uses (`#terms-*`, `#role-*`,
  `/hire/#role-*`, `/about/#cv-*`, `#faq-*`) names an element of its target (rule
  `project.everything-interlinked`).
- **Measured, never typed.** Every figure comes from `data/` or from Zola (reading time, counts);
  no value of a `home_*`, `case_*`, `body_*`, `skills_*`, `proven_*` or `instruments_*` key in
  `i18n/` holds a digit outside a `{placeholder}` (rule `project.data-measured`). The employer cards
  are exactly the `data/cv.toml` roles that carry a `url`, grouped by organisation, so an anonymised
  organisation is left out by structure (rule `project.nda-never-named`). `#proven` states how
  the page is checked from the same data: the gates of `data/gates.json`, the rules in force of
  `static/ai.json`, and the routes a browser test opens before each deploy with the pages that have
  a preview picture of their own, from `data/routes.json` (rule `project.every-route-tested`).
- **Owner facts from one file.** Availability, roles, rate, start, work authorization, relocation,
  time zone and overlap come only from `data/cv.toml [hire]` (ADR 0004, ADR 0007 and its addendum);
  a fact it does not state is not rendered.
- **Personalised, never cloaked.** `?role=<slug>` (slugs in `data/role-slugs.json`, where a reworded
  role keeps its old slug as an alias) adds one visible badge, reorders the role cards with CSS
  order and names the role in the mail subjects; the server HTML is the default page, the canonical
  stays `/`, and the text minus the badge is the default text.
- **A budget for asking.** At most four `mailto:` links in `<main>`: the two primary paths in the
  hero and the two cards of the closing section; the terms panel leads to `#contact`. The
  copy-email field is the only one on the page.
- **Nothing hidden (ADR 0007).** No text in an `aria-hidden` element, styled `display:none`,
  `visibility:hidden` or zero-sized, and no Unicode tag characters; a disclosure the visitor opens
  and a responsive variant are not hidden text.
- **Honest labels.** A span of public repositories is "public evidence", never "years of
  experience"; Majordomus supervises repositories, it is not "adopted"; a forge figure is a
  "listing"; a library the owner does not claim (glossary `claimed = false`, the one list
  `Person.knowsAbout` uses too) is never a skill in `#skills`, `#roles` or the sidebar's skillset
  (`[data-skillset]`).
- **One FAQ.** The landing's questions are `/hire/`'s (one partial, `templates/partials/hire-faq.html`),
  and the FAQPage structured data stays on `/hire/`. Under md they are the Flowbite accordion
  (`data-accordion="collapse"`, each question a button with `aria-expanded` and `aria-controls`, the
  first open); from md up every answer shows as the grid.
- **Client work links its public twins.** Every public repository `data/experience.json`
  `public_work` names for a capability is a link to its `/work/<slug>/` page (or its catalogue entry).
- **Deep links land in view.** A hash target (`#terms-*`, `#faq-*`, a chapter) clears the fixed
  topbar (WCAG 2.2 SC 2.4.11).

# Failure behaviour

`scripts/check-landing.mjs` exits 1 when `#instruments` shows other projects than
`data/site.toml` selects, in another order, or a card whose title, action, problem, served commit or
browser check differs from the data.

`scripts/check-landing.mjs` exits 1 on the built `public/index.html` and `public/cs/index.html` when
a chapter id is missing, out of order or differs between languages; `#latest` lists other
repositories than the newest of `data/recent.json`, or an item's work link, commit message, commit
link, forges, period, dossier label, dossier commit, summary or dossier link differs from the data,
or its graph marks or relates other repositories than the dossiers give; a fragment or a link in `<main>`
resolves to nothing; there are more than four mail links; a landing question differs from `/hire/`'s;
a role slug is not in `data/role-slugs.json`; the FAQ is not an accordion with the first question
open; a public-work name in `#experience` is not a link to its page; an unclaimed library shows in
`#skills`, `#roles` or the sidebar's skillset; a
forbidden label or a hidden-text pattern appears; an employer card is not a `data/cv.toml` role with
a url; or an i18n value of the landing's keys types a digit. `--write` regenerates
`data/role-slugs.json`. `node scripts/gates.mjs json --check` exits 1 on a stale `data/gates.json`.
`scripts/audit-ui.mjs` (rule `project.ui-quality-gate`) fails when the h1, a `/hire/` link, a mail
link or the rate is outside the first viewport at 375x667 or 1440x900, in either theme or language,
or when the `?role=` probe finds no badge, a different first role card, another canonical or other
text; when a hash navigation to `#terms-start`, `#terms-rate`, `#faq-available`, `#track`, `#skills`
or `#contact` leaves its target under the topbar (SC 2.4.11); or when `#faq` is not an accordion
under md (first open, a click opens another and closes it) or hides an answer from md up.

# Verification

```sh
npm run derive && npm run build
node scripts/check-landing.mjs && node scripts/gates.mjs json --check
BASE_URL=http://127.0.0.1:<port>/ SITE_DIR=public node scripts/audit-ui.mjs --only '^(cs-)?(index$|home)'
```
