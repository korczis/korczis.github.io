+++
title = "Produkce"
description = "Každý živý projekt: commit, který jeho produkce servíruje, proti trunku, a zda na něm prošla kontrola ve skutečném prohlížeči."
template = "production.html"
path = "cs/production"

[extra]
article_title = "Sloučeno, nasazeno, ověřeno, jinak to neexistuje"
terms = ["github-pages", "playwright", "github-actions", "commit", "repository", "majordomus"]
seo_title = "Produkce: nasazené verze ověřené v prohlížeči · Tomáš Korčák"
og_title = "Servíruje produkce trunk a ověřil ji prohlížeč?"
og_image = "og/cs-production.png"
schema = "about"
keywords = ["produkce", "nasazení", "průběžné doručování", "Playwright", "GitHub Pages", "end-to-end testy"]
+++
Práce je hotová, teprve když platí tři věci: je na trunku svého [repozitáře](@/glossary/repository.cs.md), produkce servíruje ten [commit](@/glossary/commit.cs.md) a na tom commitu prošla kontrola produkce ve skutečném prohlížeči. Větev, zelený pull request ani zelený build hotové nejsou. Tato stránka ukazuje, jak na tom je každý živý projekt v posledních dvou.

Servírovaný commit se čte přímo z produkce: každý web publikuje `revision.txt` s commitem, ze kterého byl postaven. Web, který ho nemá, se posuzuje podle záznamu [GitHub Pages](@/glossary/github-pages.cs.md) o jeho nasazení. Ten commit se porovná s hlavou trunku. Web, který je za trunkem déle než den, je zastaralý, pokud mu nechybějí jen commity měnící dokumentaci.

Kontrola v prohlížeči je job ve vlastním workflow projektu v [GitHub Actions](@/glossary/github-actions.cs.md), obvykle pojmenovaný Verify production. Počká, až produkce servíruje právě nasazený commit, pak otevře živý web v Chromiu přes [Playwright](@/glossary/playwright.cs.md) a selže na každé rozbité stránce, chybě v konzoli nebo neúspěšném požadavku. Zobrazený verdikt je nejnovější běh toho jobu na servírovaném commitu. Projekt bez takového jobu uvádí proč a počet takových projektů smí jen klesat.

Tabulku při každé plánované obnově měří `scripts/deployed.mjs` a zapisuje do `data/production.json`. Tentýž skript denně prochází všechny projekty a selže, když je některý zastaralý nebo má červenou kontrolu. Je to jedno z pravidel, kterými [Majordomus](@/glossary/majordomus.cs.md) tento repozitář drží.
