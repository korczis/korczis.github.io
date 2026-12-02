+++
title = "Jak stroje čtou /hire/"
description = "Co si odpovídací vyhledávače, crawlery a sourcingové nástroje ponechají ze stránky spolupráce: text, JSON-LD, llms.txt, robots.txt a resume.json, vše hlídané."
template = "hire-machines.html"
path = "cs/hire/machines"

[extra]
article_title = "Optimalizované pro stroje, poctivé k lidem"
terms = ["llm", "ai-agent", "json-ld", "open-graph", "front-matter", "wcag"]
seo_title = "Jak stroje čtou stránku spolupráce · Tomáš Korčák"
og_title = "Jak tento profil čtou odpovídací vyhledávače, crawlery a sourcing."
og_description = "Extrakce čtečkou, JSON-LD ve shodě, llms.txt, robots.txt a resume.json stránky spolupráce, každý kanál změřený a hlídaný při každém buildu."
og_image = "og/cs-hire-machines.png"
schema = "page"
keywords = ["LLM", "odpovídací vyhledávač", "AI crawler", "robots.txt", "llms.txt", "JSON-LD", "resume.json", "IndexNow", "Readability", "sourcing", "Tomáš Korčák", "korczis"]
+++
Recruiteři se s kandidátem čím dál častěji nejdřív potkají přes software: odpovídací vyhledávač shrnuje stránku, sourcingový asistent sestavuje záznam kandidáta, screeningový model čte životopis. Každý z nich je [LLM](@/glossary/llm.cs.md) nebo [AI agent](@/glossary/ai-agent.cs.md) s omezeným rozpočtem a stránku čte několika kanály: viditelný hlavní text, [JSON-LD](@/glossary/json-ld.cs.md), kartu [Open Graph](@/glossary/open-graph.cs.md), llms.txt a resume.json.

Tahle stránka ukazuje tyto kanály pro /hire/ tak, jak je vyrobí build. Nic tu není psané ručně pro jednotlivý kanál: úvodní věta, seznam crawlerů i strukturovaná data pocházejí ze stejných datových souborů jako stránka a [front matter](@/glossary/front-matter.cs.md), který určuje titulky, se proti nim ověřuje. Každý kanál má bránu, která odmítne commit, jenž by ho zhoršil, a prohlížečový audit, který stránku drží i na [WCAG](@/glossary/wcag.cs.md) 2.2 AA, čte /hire/ stejně jako extraktor typu čtečka.

Smyslem je opak triku. Profil, který každý stroj přečte správně, který na každém povrchu říká totéž a nic neskrývá před člověkem, který ho čte, je ukázkou nabízené dovednosti.
