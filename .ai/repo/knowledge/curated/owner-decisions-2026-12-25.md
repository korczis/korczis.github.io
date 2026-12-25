---
schema: knowledge/v1
id: owner-decisions-2026-12-25
kind: knowledge
class: fact
title: "The owner's answer of 2026-12-25: nette-benchmark adds only Docker to the resume, not Nette or PHP"
description: "Before a catalogue entry adds a skill to resume.json, or before marking Nette or PHP as claimed in the glossary."
status: verified
epistemics: observed
date: 2026-12-25
tags:
  - owner
  - resume
provenance:
  origin: authored
---

# The owner's answer of 2026-12-25

Asked in Claude Code session 18109550-17b3-4508-8753-36f4f8b7254d on 2026-12-25 at 11:28 UTC with
AskUserQuestion, before PR #122; the question and the answer are quoted verbatim.

- Question: "Zápis nette-benchmark na korczis.github.io by do tvého veřejného životopisu
  (resume.json) automaticky přidal dovednosti Nette, PHP a Docker, s tímto projektem jako dokladem.
  Kód v Nette přitom vznikl s pomocí AI. Co má v životopisu být?"
- Answer: "Jen Docker (Recommended)"
- Done in PR #122: Nette and PHP carry `claimed = false` in the glossary, `build-resume.mjs` leaves
  unclaimed terms out, and the `discoverability` gate refuses one that appears there.
