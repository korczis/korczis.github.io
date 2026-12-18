---
schema: knowledge/v1
id: what-a-green-gate-does-not-see
kind: knowledge
class: lesson
title: "After 62 green gates an independent review found nine defects: what each gate was blind to"
description: "Before writing or trusting a gate of this site: which kinds of defect passed every gate, and the planted defect that now refuses each."
status: verified
epistemics: observed
date: 2026-12-18
tags:
  - gates
  - testing
  - review
provenance:
  origin: authored
---

# What a green gate does not see

On 2026-12-18 a change of the landing, the work pages and the publication boundary passed every
gate and a full browser audit. A reviewer who had not written it, and was given the public code
only, found nine defects in an hour. Eight were real, one was refuted in a browser. Each was a
gate that answered a narrower question than its name:

| the gate said | what passed it | what refuses it now |
|---|---|---|
| no protected name on the site | a name of two words over a line break or in a path, adjective and possessive forms, a name right after a `\n` in JSON | planted forms in `scripts/check-boundary.mjs`; seven of them fail on the old matcher |
| the card shows its measured state | a state said only by a colour, a project without a check shown as nothing, the date never compared | `scripts/check-landing.mjs` compares the words and the day with `data/production.json` (case `landing-production`) |
| text is readable on a phone | the most common size was 16 px while 12, 13 and 14 px together were most of the page | the audit reads the median character |
| every page has its card | an empty sitemap has no page without one | no page judged is a failure |
| a long README is folded | on paper it was cut off | the audit also reads the print layout |

# What follows

- **Ask what the gate compares, not what it is called.** A link's presence is not its text, the most
  common value is not the majority, and a loop over nothing passes.
- **Plant the defect in every form the reader can meet**, not in the one the gate was written for, and
  run the new case against the old code: a case that passes there proves nothing.
- **A planted defect needs a page of its own.** Two defects on one page let one finding hide the other.
- **Have a change that decides what is published reviewed by someone who did not write it**, after
  the gates are green and before it lands.
- **Check the review too.** Links into a closed `<details>` were reported as dead; a browser opens the
  block and lands on the target.
