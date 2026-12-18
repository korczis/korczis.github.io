+++
title = "Repozitáře"
description = "Každý původní veřejný repozitář na GitHubu a GitLabu, sloučený podle názvu, s odvozenou kategorií, jazykem a oběma odkazy."
template = "repositories.html"

[extra]
article_title = "Co se počítá za původní"
terms = ["repository", "commit", "fork", "mirror", "open-source"]
seo_title = "Repozitáře: všechny veřejné, jen původní práce · Tomáš Korčák"
og_title = "Každý veřejný repozitář, jen původní práce."
og_image = "og/cs-repositories.png"
schema = "index"
keywords = ["repozitáře Tomáše Korčáka", "korczis GitHub", "korczis GitLab", "open source", "Elixir", "Rust", "Ruby", "JavaScript"]

[[extra.viz]]
kind = "languages"
source = "index.languages"
title = "viz_languages_title"
lead = "viz_languages_lead"
span = 3
height = "lg"
+++
Rejstřík repozitářů má cenu, jen když je poctivý v autorství. Tento slučuje GitHub a GitLab podle názvu a pak každému [repozitáři](@/glossary/repository.cs.md) položí jednu otázku: kdo napsal jeho [commity](@/glossary/commit.cs.md)?

Repozitář se počítá za původní, když vlastník napsal aspoň polovinu z nich. [Fork](@/glossary/fork.cs.md) je cizí projekt zkopírovaný ke studiu nebo kvůli opravě; [mirror](@/glossary/mirror.cs.md) nese kód jiného projektu. Obojí se započítá do součtů, takže se nic neskrývá, ale ani jedno se nevypisuje jako vlastníkova práce. Stejně se počítá krátký seznam repozitářů, které se vlastník rozhodl skrýt.

Filtry zúží seznam podle jazyka nebo kategorie; každý řádek otevře [open-source](@/glossary/open-source.cs.md) kód, který popisuje.
