+++
title = "How machines read /hire/"
description = "What answer engines, crawlers and sourcing tools keep of the hire page: the extracted text, JSON-LD in parity, llms.txt, robots.txt and resume.json, all gated."
template = "hire-machines.html"
path = "hire/machines"

[extra]
article_title = "Optimised for machines, honest to people"
terms = ["llm", "ai-agent", "json-ld", "open-graph", "front-matter", "wcag"]
seo_title = "How machines read the hire page · Tomas Korcak"
og_title = "How answer engines, crawlers and sourcing tools read this profile."
og_description = "Reader extraction, JSON-LD parity, llms.txt, robots.txt and resume.json for the hire page, each channel scored and gated on every build."
og_image = "og/hire-machines.png"
schema = "page"
keywords = ["LLM", "answer engine", "AI crawler", "robots.txt", "llms.txt", "JSON-LD", "resume.json", "IndexNow", "Readability", "sourcing", "Tomas Korcak", "korczis"]
+++
Recruiters increasingly meet a candidate through software first: an answer engine summarising a page, a sourcing assistant building a candidate record, a screening model reading a CV. Each of them is an [LLM](@/glossary/llm.md) or an [AI agent](@/glossary/ai-agent.md) with a budget, and each reads a page through a few channels: the visible main text, [JSON-LD](@/glossary/json-ld.md), the [Open Graph](@/glossary/open-graph.md) card, llms.txt and resume.json.

This page shows those channels for /hire/ as the build produces them. Nothing here is hand-written per channel: the lead sentence, the crawler list and the structured data come from the same data files as the page, and the [front matter](@/glossary/front-matter.md) that sets the titles is checked against them. Every channel has a gate that fails a commit which makes it worse, and the browser audit, which also holds the page to [WCAG](@/glossary/wcag.md) 2.2 AA, reads /hire/ the way a reader-mode extractor does.

The point is the opposite of a trick. A profile that every machine parses correctly, that says the same thing on every surface, and that hides nothing from the person reading it, is the demonstration of the skill being offered.
