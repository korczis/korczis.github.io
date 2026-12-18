---
schema: knowledge/v1
id: landing-conversion
kind: knowledge
class: lesson
title: "The landing is read in ten seconds by a hiring team and in ten minutes by an engineer; its chapters, its CTA budget and what was dropped"
description: "Before adding, moving or removing anything on the home page (templates/index.html), or a call to action, a figure, a personalisation or a visual there."
status: verified
epistemics: inferred
date: 2026-11-18
tags:
  - landing
  - hire
  - ui
  - honesty
provenance:
  origin: authored
---

# What the landing is for, and what it refuses

## The two readers

- **Ten seconds, a hiring team.** It needs, in the first screen at 375x667 and 1440x900: the name and
  the role (the h1 from `cv.hire.headline`), availability and the rate (the pill), a way to write (a
  `mailto:`), a way to read more (`/hire/`), and proof that the role is real (the proof strip:
  employers the CV links and the Majordomus release). Just below the fold: the hiring facts as chips
  (start, work authorization, relocation, time zone, engagement), each a link to its `#terms-<key>`
  row, so a sourcing filter's question has a stable address.
- **One minute, anyone.** The selected work, right after the two flagships (owner's brief of
  2026-12-18): six projects, each with its problem, its capability, what production serves and one
  named action. Before, the live instruments came tenth, and a phone scrolled 47 000 px of page.
- **Ten minutes, an engineer.** The anonymised client work, the track record with computed tenure,
  a reading path with Zola's reading time, the roles with measured chips, the skills table with
  evidence, how the repositories are counted, how the page is proven (`data/gates.json`), what is shipping now, the archive of
  visuals, the FAQ and the contact.

The order and the ids are the contract of `project.landing-contract`; `scripts/check-landing.mjs`
gates them.

## The CTA budget

At most four `mailto:` links in `<main>`: the hero's Email, the terms panel's Email and one in each
contact card. No role card asks for mail; the copy-email field lives only in Contact. More asks read
as pressure and dilute the one that matters; fewer leave a reader at the bottom with no way out.
Every Email carries `data-mail-role`, so `?role=<slug>` names the role in the subject.

## ?role= personalises without cloaking

An outreach link may carry `?role=<slug>` (slugs from the English heading, aliases kept in
`data/role-slugs.json` so a reworded role does not break a sent link). It adds one visible badge,
moves the role's card first with CSS order and rewrites the mail subjects. The server HTML is always
the default page and the canonical stays `/`: the same content for people and bots.

## Honest labels

- A span of public repositories is public evidence, never "years of experience".
- Forge figures are listings (`GitHub listings`), because a repository on both forges is one
  repository; the merged and original counts follow, and the provenance chart shows each step.
- The supervised count says "this site included"; Majordomus supervises, it is not "adopted".
- A library the owner does not claim (glossary `claimed = false`: Chart.js, Cytoscape.js) is never a
  skill, through the same flag that keeps it out of `knowsAbout`: not in `#skills`, `#roles` or the
  sidebar's skillset. The spec's separate `data/ui.toml [skills].exclude` list was not created, so
  there is one list, not two that can drift. A project's own stack in a data island (the ecosystem
  graph) still names such a library: that is a fact about the project, not a claimed skill.

## Small screens

- The FAQ is the Flowbite accordion under md (first question open, the others one tap away) and the
  grid from md up, from one list: a phone reader does not scroll six answers to reach Contact.
- Deep links (`#terms-*`, `#faq-*`, a chapter) land below the fixed topbar (`scroll-mt-24`,
  WCAG 2.2 SC 2.4.11); `scripts/audit-ui.mjs` navigates to them at both first viewports.

## What was tried and dropped, and why

- **A commit-hours overlap simulator** (when in the day commits land, as proof of US overlap): the
  sample is the agent-co-authored commits, so it is biased; it exposes night-hour patterns; its polar
  component was not registered; and it needs the owner's consent. The overlap is stated by the owner
  instead (`cv.hire.overlap`, ADR 0007 addendum).
- **A sticky mobile hire bar**: it covers content on hash navigation (WCAG 2.2 SC 2.4.11, focus not
  obscured) and reads as pushy; the navbar's Hire me already sits in every first screen.
- **Career eras and a derived arc** ("games, data, AI"): assigning eras is an interpretation, and its
  counts of roles and organisations inflated the record. The track record shows the CV's own roles.
- **A live clock, a second live GitHub poller, a scrollspy chapter nav, sortable skill columns and a
  linked-focus bus**: each cost viewport, motion or JavaScript for little reading value; the pulse is
  the page's one live poller, and the skills filter is radio buttons styled as Flowbite tabs (no JS).
- **A copy-email input in the hero** and **a mailto on every role card**: over the CTA budget.

## Spotlight (2026-12-18)

The owner chose, through AskUserQuestion, to put Grand Finale on the homepage everywhere it can
go: featured on /projects/, a hero pill and a Spotlight chapter under the hero. The answer was
"vse z toho + extra mile, msui byt best on market, nastuduj si na netu rules, porad se s peers".
A research pass read the sources below. The grand-finale session agreed which facts production
backs. Together they set these rules.

- **A concrete flagship under the hero, peeking above the fold.** Featured content tells visitors
  what the whole site offers, and the area just above the fold gets the attention
  (nngroup.com/articles/homepage-design-principles, nngroup.com/articles/page-fold-manifesto).
- **Plain heading, at most two buttons, specific labels.** Use the hands-on proof ("Run a scenario
  in the simulator") first and the code second. Never "Learn more". An external destination says
  so with its icon (nngroup.com/articles/learn-more-links, linear.app, stripe.com).
- **One clickable visual, no carousel, no autoplay.** The image and the primary CTA lead to the same
  place (nngroup.com/articles/clickable-elements).
- **Honest phase.** A "Simulation phase" tag and one sentence of what does not run yet stay until
  the product's own pages say otherwise (design-system.service.gov.uk/components/phase-banner).
  Aim for calibrated trust, not maximum trust (smashingmagazine.com/2025/09). Every proof point
  links its artifact, as signal.org/docs does. Imply no audit that does not exist
  (bitwarden.com/help/is-bitwarden-audited, proton.me/blog/security-audit-all-proton-apps).
- **Claim no more than the product's own production.** Grand Finale serves no page for its Lean
  theorems yet, and its CLI digest parity is a pre-alpha gate that production does not show. Both
  stay out until it does (grand-finale session, 2026-12-18). Its at-risk personas are not pitched
  here.
- **Accessible and fast.** The heading is an h2 under the hero's h1 and each proof point an h3. Tap
  targets are 44 px and contrast is 4.5:1 in both themes. The alt text names where the image leads
  (w3.org/WAI/tutorials/images/decision-tree). Motion is gated on prefers-reduced-motion. The
  below-the-fold image is lazy and carries its measured width and height, so nothing shifts
  (web.dev/articles/browser-level-image-lazy-loading, web.dev/articles/optimize-cls).
- **A hero pill is an indicator.** It has 2-5 words, one destination and a clickable look. It is
  shown only while the news is new, and there is at most one pill
  (nngroup.com/articles/indicators-validations-notifications). The hiring pill already fills that
  slot, so the spotlight is announced by a chip at the top of the hero's figures column. It leads to
  `#spotlight` and is built only until `since` plus `announce_days` (30) of data/spotlight.toml.
  A later build drops it, and check-landing refuses a chip past that day or a missing one before
  it.

## Evidence

The landing build spec of session `f877b790-5df2-4d41-990a-fddee785c35e` (three concepts judged by a
hiring-manager, a staff-engineer and a machine-reader judge; the evidence showcase as the spine with
grafts from the hiring-first concept). Rule `project.landing-contract`; gate `landing`.
