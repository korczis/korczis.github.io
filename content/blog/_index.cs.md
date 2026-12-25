+++
title = "Blog"
description = "Krátké datované články o důkazech, AI agentech a nástrojích za tímto webem, každý česky i anglicky, se štítky a s Atom feedem pro každý jazyk."
template = "blog.html"
page_template = "post.html"
sort_by = "date"

[extra]
seo_title = "Blog: důkazy, AI agenti a nástroje tohoto webu · Tomáš Korčák"
og_title = "Blog: poznámky o důkazech, AI agentech a nástrojích za tímto webem"
og_image = "og/cs-blog.png"
schema = "blog"
terms = ["blog", "web-feed", "markdown", "i18n"]
keywords = ["Blog", "Tomáš Korčák", "AI agenti", "Majordomus", "Softwarové inženýrství", "Atom feed"]
article_title = "O tomto blogu"
+++
[Blog](@/glossary/blog.cs.md) krátkých článků, každý o jednom tématu, od nejnovějšího. Zbytek webu ukazuje, co stavím, změřené z repozitářů; články jsou pro úvahy mezi commity: proč nějaká kontrola existuje, co mě naučil nepovedený deploy, v čem se agent spletl a jak se na to přišlo.

Každý článek je napsaný česky i anglicky, se stejným datem, a nese štítky. Štítek vede na svou stránku, kde jsou články vedle projektů se stejným štítkem, a každý pojem, na kterém článek staví, ho uvádí ve slovníku. Článek je [Markdown](@/glossary/markdown.cs.md) s front matter a kontroly webu odmítnou článek, kterému chybí druhý jazyk ([i18n](@/glossary/i18n.cs.md)).

Příspěvky s daty od 19. listopadu do 18. prosince 2026, kromě toho z 3. prosince, vznikly společně a zpětně 18. prosince 2026. Každý stojí pod dnem, kdy se jeho změna začlenila, a odkazuje na commit, o kterém vypráví, takže se příběh dá ověřit u zdroje. Práce pro klienty se tu neobjevuje.

Každý článek má vlastní obrázek a nikdo ho nekreslí: je to diagram, tabulka, kód nebo osnova toho článku, takže se mění s textem. Stejný obrázek ukáže i odkaz na článek.

Blog můžete sledovat přes [Atom feed](@/glossary/web-feed.cs.md) svého jazyka.
