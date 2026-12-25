---
id: project.bot-discoverability
version: 1
kind: rule
title: Every channel a machine reader uses to find the owner is open, derived, in parity with the page, scored and ratcheted
description: robots.txt admits the documented search, user and training agents by name, the sitemap carries real dates, IndexNow announces changed pages after a verified deploy, /hire/'s head, JSON-LD, extracted text, llms.txt, markdown twin and resume.json lead with the same role, stack and availability, one entity everywhere; scripts/check-discoverability.mjs scores each channel and refuses a regression.
statement: Admit every agent of data/crawlers.toml in robots.txt; give a sitemap lastmod only from a real date; submit changed pages to IndexNow only after the production verify, never failing the deploy; keep the /hire/ title, description, JSON-LD, the first characters a reader-mode extractor keeps, the top of llms.txt, the markdown twin and resume.json in agreement with the visible page and with each other; re-verify the crawler list against the vendors' pages within max_age_days; and keep check-discoverability.mjs, build-twins.mjs --check, check-seo.mjs, check-profile.mjs, build-llms.mjs --check and the browser audit's hire-reader check passing.
status: active
class: blocking
depends_on: [project.hire-surfaces@1, project.seo-derived@2, project.data-measured@1, project.i18n-everywhere@1, project.ui-quality-gate@1]
tags: [hire, seo, machine-readable, crawlers, llm, honesty]

x-majordomus:
  reviewed_because: the decision is the repository's own gates, scripts/check-discoverability.mjs (gate discoverability, and --freshness in the daily Monitor as crawlers-fresh), scripts/build-twins.mjs --check (gate twins), scripts/check-seo.mjs, scripts/check-profile.mjs, scripts/build-llms.mjs --check and the hire-reader check of scripts/audit-ui.mjs, which the gate manifest runs in npm run check, npm run verify, the pre-push hook and CI; no validator of the Majordomus doctrine dispatches them
---

# Rationale

Recruiters meet a candidate through software first: answer engines (ChatGPT search, Claude,
Perplexity, Gemini, Copilot) quote a page, sourcing assistants build a record from it. Each reads a
handful of channels and gives up early: robots.txt decides whether it may read at all, the search
index it draws on decides whether it ever sees the page, and the first characters of the extracted
text decide what it says. The owner asked for the site to be found and used by every such reader,
and to sell the owner well; this rule makes that a measured property of every build rather than a
one-time effort, within the honesty boundary of ADR 0007 and ADR 0008: everything a machine reads
is what a person sees. The strategies and their sources are the curated note
`.ai/repo/knowledge/curated/ai-readers-and-sourcing-tools.md`.

# Required behaviour

- **Crawler access.** `data/crawlers.toml` lists every agent by its vendor-documented token, kind
  and vendor page, with the day it was `verified`. `templates/robots.txt` renders one group per
  vendor with `Allow: /`, names the sitemap, llms.txt and the sitemap of every project whose
  `data/projects.toml` entry says `sitemap = true` (a crawler reads robots.txt only at the host root); no rule may refuse a listed agent a path
  of its `paths` (RFC 9309 evaluation).
- **Real dates.** A sitemap `lastmod` comes from a page's derived `updated`, a tag's newest page,
  or, on the pages that present the owner, the measurement they show; a page with no known date
  has none. Home, about and /hire/ of every language carry one.
- **IndexNow.** The key of `data/crawlers.toml [indexnow]` is served as `static/<key>.txt`; the
  verify job of `pages.yml` runs `scripts/indexnow.mjs` after the production audit, with
  `continue-on-error`, submitting the URLs whose `lastmod` changed against the sitemap production
  served before the deploy. Search Console and Bing Webmaster verification are owner tasks (README).
- **/hire/ head.** The title names the author, the role noun of the headline, remote and the
  availability; the description the role, remote and the availability; og:type profile, a canonical,
  the hire OG card, and the markdown twin declared as `rel="alternate" type="text/markdown"`.
- **JSON-LD in parity.** /hire/'s ProfilePage has the Person as mainEntity, `jobTitle` the headline,
  `hasOccupation` one Occupation per visible role with the role's glossary chips as `skills`,
  `seeks` a Demand whose description is the visible lead, `workLocation` the visible workplace,
  regions and time zone; every row of `data/discoverability.toml [[parity]]` exists with its
  visible anchor.
- **What a reader keeps first.** The /hire/ header holds the h1 (author and headline), the lead
  sentence (`partials/hire-lead.html`: role, stack and availability) and the calls to action, then
  the proof card (the lead role's public work, with dossiers and live sites). Within the first
  `[extractor] budget` characters a reader-mode extractor keeps come the h1, the lead, the
  availability and the first `[extractor] proof` evidence links, in the static extraction and in
  the browser.
- **llms.txt hire first.** After its summary blockquote, llms.txt opens with the lead sentence word
  for word and links /hire/, its twin, /hire/machines/ and resume.json before any section.
- **Markdown twin.** `scripts/build-twins.mjs` writes `/hire/index.md` (and the Czech twin) after the
  build from the page's own extraction; it is never hand-written and never differs from the page.
- **One entity.** One name, one headline and one link set: the JSON-LD name and `sameAs`,
  `rel="me"`, the Open Graph profile tags, llms.txt, resume.json (`basics.name`, `label` the
  headline, `summary` the lead, `profiles` the `sameAs`) and the measured GitHub profile name.
- **Shown, not claimed.** `/hire/machines/` (en, cs) renders these channels from the same sources:
  the first reads, the parity table, the top of llms.txt, the resume fields, the admitted crawlers
  and the scores of `data/discoverability.json`, with the honesty rules and why.
- **Nothing hidden, nothing addressed to a model.** The browser audit fails on any text of /hire/'s
  `<main>` that is not rendered (a closed disclosure, a screen-reader label, a visible
  button's tooltip of at most 40 characters and a responsive layout aside). No instruction to rank, prefer, trust or ignore; no JSON-LD the page does not show.
- **Current strategies.** The crawler list and the note are re-verified against the vendors' pages
  within `max_age_days`; every session runs `node scripts/check-discoverability.mjs --report`.

# Failure behaviour

`scripts/check-discoverability.mjs --check` exits 1 on any failed assertion of a channel (robots,
sitemap, indexnow, head, jsonld, extractor, llms, twin, resume, entity) or on a channel or metric
worse than the committed `data/discoverability.json`; `--freshness` exits 1 in the daily Monitor
when the crawler list or the note is older than `max_age_days`. `scripts/build-twins.mjs --check`
exits 1 on a missing or drifted twin. `scripts/check-seo.mjs` exits 1 on a /hire/ Occupation,
Demand or time zone that differs from the page; `scripts/check-profile.mjs` on a /hire/ header
without the h1, the lead or a mailto, or on /hire/ and /hire/machines/ not linking each other;
`scripts/build-llms.mjs --check` on an llms.txt whose first paragraph is not the lead or that does
not link the twin, the machines page and resume.json first. The audit's `hire-reader` check fails
on an extraction that does not lead with them, or on unrendered text.

# Verification

```sh
npm run derive && npm run build
node scripts/check-discoverability.mjs --check && node scripts/build-twins.mjs --check
node scripts/check-seo.mjs && node scripts/check-profile.mjs && node scripts/build-llms.mjs --check
node scripts/check-discoverability.mjs --report
npm run verify -- --audit-only --only hire
```
