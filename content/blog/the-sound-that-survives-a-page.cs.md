+++
title = "Zvuk, který přežije změnu stránky"
description = "V akustické laboratoři v prohlížeči každý odchod ze stránky vše umlčel. Teď tón hraje dál a zastaví se jen měření. Co a proč, říká jedna tabulka."
date = "2026-11-24"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "JavaScript"]

[extra]
og_title = "Zvuk, který přežije změnu stránky"
og_image = "og/cs-blog-the-sound-that-survives-a-page.png"
schema = "post"
terms = ["blog", "web-audio", "javascript", "alpine-js", "playwright"]
keywords = ["Věda a vizualizace", "JavaScript", "Směrování zvuku", "Vlastnictví stavu", "Tabulka pravidel", "Tomáš Korčák"]
+++
[Oscilla](@/work/oscilla.cs.md) je akustická laboratoř, která běží v prohlížeči: generátor, syntezátor, sekvencer, měření. Její části žijí na oddělených stránkách jedné aplikace a do tohoto dne každý přechod mezi nimi umlčel všechno, co hrálo.

Byla to volba bezpečná a otravná. Nastavíte tón, jdete se na něj podívat do analyzátoru, a to, na co jste se chtěli dívat, je pryč.

## Dva druhy zvuku

Nabízená oprava „hrát dál“ je v jednom případě špatně. Měření také přehrává signál a zároveň poslouchá místnost. Kdyby zvuk běžel dál, zatímco odejdete na jinou stránku a něco tam spustíte, záznam se pokazí, a výsledek přitom pořád vypadá jako výsledek. Tón, který se zastaví, je nepříjemnost. Měření, které potichu změří něco jiného, je lež.

Otázka tedy nezněla, zda zvuk přežije, ale čí zvuk přežije. Moje odpověď se vejde do jedné věty: co hraje, hraje dál, lišta to vždy ukazuje a umí to zastavit, a měření se při odchodu zastaví, aby byl běh věrohodný.

## Pravidlo, které se dá přečíst

Dřív bylo pravidlo rozeseté v kódu, který řešil odchod z jednotlivých stránek. Teď je to jedna tabulka. Řádek říká, komu zvuk patří, co se stane při odchodu, jak poznat, že zní, a jakou větu rozhraní řekne:

| Vlastník | Při odchodu |
| --- | --- |
| Měření, referenční úroveň | zastaví se, pokud nejdete na jinou měřicí stránku |
| Tón, sekvence, studio | hraje dál |
| Syntezátor, držené noty | hrají dál |
| Mikrofon laboratoře | zůstává zapnutý |

Tabulku program přímo vykonává, není to dokumentace vedle něj. Nový zdroj zvuku musí přidat řádek a ten autora donutí na otázku odpovědět. Dvě funkce, které odchod řešily dřív, už nikdo nevolal, a tak zmizely.

## Slib potřebuje vypínač

„Hraje dál“ je přijatelné jen tehdy, když je vždy jasné, jak to zastavit. Byla tu mezera: stavová lišta držené noty za zvuk nepovažovala, takže by při znějící notě dál nabízela *Přehrát*. Stejná změna je proto do představy lišty o tom, že něco zní, zahrnula. Tlačítko pak hlásí *Stop* a noty zastaví, ať jste kdekoli.

První polovinu bez druhé bych nenasadil. Každý stav, který přežije svou stránku, potřebuje viditelného vlastníka a jeden způsob, jak ho ukončit.

## Testovat, co je slyšet

Nic z toho není vidět na snímku obrazovky. Test v prohlížeči podrží klávesu syntezátoru, přejde do analyzátoru a přečte špičku z analyzačního uzlu samotného zvukového jádra. Je-li tam špička, je tam zvuk. Pak stiskne stop ve stavové liště a podívá se znovu. Pro opačné pravidlo spustí měření, odejde a vyžaduje, aby měření skončilo.

Jednotkové testy dostaly nový kontrakt a nejdřív běžely proti starému kódu, kde selhávají. Test, který projde na obou stranách změny, zkouší něco jiného.

Změnu přinesl [commit a6d66725](https://github.com/korczis/oscilla/commit/a6d667252). Zvuk obstarává [Web Audio](@/glossary/web-audio.cs.md) a testy běží v [Playwrightu](@/glossary/playwright.cs.md).
