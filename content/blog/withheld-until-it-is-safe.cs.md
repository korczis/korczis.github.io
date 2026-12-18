+++
title = "Staženo, dokud to nebude bezpečné"
description = "Režim vizualizéru blikal při výchozím nastavení až 3,5krát za vteřinu, tedy nad limitem přístupnosti. Nejdřív se stáhl, opravovat se bude potom."
date = "2026-12-02"
template = "post.html"

[taxonomies]
tags = ["Média a umění", "JavaScript", "Testování"]

[extra]
og_title = "Staženo, dokud to nebude bezpečné"
og_image = "og/cs-blog-withheld-until-it-is-safe.png"
schema = "post"
terms = ["blog", "wcag", "webgl", "javascript", "playwright", "risk-assessment"]
keywords = ["Média a umění", "JavaScript", "Testování", "Fotosenzitivita", "Přístupnost", "Detekce blikání", "Tomáš Korčák"]
+++
Blikající světlo může u lidí s fotosenzitivní epilepsií vyvolat záchvat a někteří o ní nevědí, dokud se to nestane. Pravidla přístupnosti webu, [WCAG](@/glossary/wcag.cs.md), proto stanoví tvrdý limit: nic na stránce nesmí v žádné vteřině bliknout víc než třikrát.

Hudební vizualizér je skoro nejhorší možný případ. Celý smysl má v tom, že reaguje na rytmus, a taneční hudba má kolem dvou dob za vteřinu, ještě než spočítáte cokoli mezi nimi.

## Jak spočítat bliknutí

„Moc to nebliká“ není měření. Pravidlo bliknutí definuje přesně: dvojice opačných změn relativní světlosti alespoň o 10 %, přičemž tmavší z obou stavů je pod 0,8. A musí zabrat dostatečně velkou část zorného pole.

Měření v [Sonic Playgroundu](@/work/sonic-playground.cs.md) se té definice drží. Obraz se zmenší na malou mřížku buněk. Světlost každé buňky je signál v čase a stejně tak průměr každé oblasti. Výsledkem je největší počet bliknutí v libovolné klouzavé vteřině.

Na jednom detailu záleží nejvíc. Světlost se musí průměrovat v *lineárním* světle. Bajty obrázku jsou zakódované gama křivkou, a když se průměrují ty, vypadá řídký jasný detail mnohem tmavší, než je. Buňka, která byla ze čtvrtiny bílá, vyšla 0,051 místo 0,25. Špatný průměr se mýlí tím nebezpečným směrem.

## Tři měření jednoho režimu

Režim jménem *rave* dal při běžném nastavení ve třech bězích tato čísla:

| Běh | Místní bliknutí za vteřinu | Bliknutí celé plochy za vteřinu |
| --- | --- | --- |
| 1 | 3 | 3,5 |
| 2 | 2,5 | 3,5 |
| 3 | 2,5 | 2,5 |

Samotný třetí běh by prošel. Proto jeden běh nestačí a proto je laťka pro návrat režimu 2,5, a ne 3. Hodnota přesně tři nenechává žádné místo pro šum měření.

Musí to navíc platit při 60, 44 i 30 snímcích za vteřinu. Pomalejší počítač kreslí méně snímků, změna mezi dvěma je tedy větší, a co je na rychlém stroji plynulé, může být na pomalém stroboskop.

## Nejdřív stáhnout

Pořadí kroků jsem určil o dva dny dřív: nejdřív zablokovat, potom opravovat. Režim nad limitem se stáhne týž den. Nenabízí ho menu, střídání ani náhodný výběr. Starý odkaz, který ho jmenuje, funguje dál a otevře bezpečný režim, takže nikdo neskončí na chybě.

Něco to stojí. Nejpůsobivější režimy jsou právě ty, které blikají, a seznam stažených se protáhl. Druhá možnost je nechat to běžet, zatímco někdo hledá hezkou opravu, a po tu dobu riskuje návštěvník, který s ničím nesouhlasil.

Samotná změna má pět řádků v datovém souboru. Oprava přijde později u zdroje, v tom, jak režim kreslí, a cestu zpátky si musí vysloužit měřením.

## Pokud se vaše stránka hýbe

K tomuhle problému nepotřebujete vizualizér. Stačí video, které se samo spustí, animovaný banner, efekt při načítání nebo zákmit v přechodu. Měřte nejhorší vteřinu, ne průměrnou, měřte ji na pomalém stroji a rozhodněte předem, co se stane, když bude číslo moc vysoké. Když se budete rozhodovat až potom, budete se přitom dívat na něco krásného.

Změnu nese [commit f7a91edd](https://github.com/korczis/sonic-playground/commit/f7a91edd).
