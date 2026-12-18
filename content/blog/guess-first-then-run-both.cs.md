+++
title = "Nejdřív hádejte, pak spusťte obojí"
description = "Dijkstra, nebo A*? Interaktivní pokus se před spuštěním zeptá na váš tip. Na jedné mapě A* ušetří skoro půlku práce, na jiné vůbec nic."
date = "2026-12-06"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "TypeScript", "Rust"]

[extra]
og_title = "Nejdřív hádejte, pak spusťte obojí"
og_image = "og/cs-blog-guess-first-then-run-both.png"
schema = "post"
terms = ["blog", "rust", "webassembly", "data-visualisation"]
keywords = ["Věda a vizualizace", "Rust", "Dijkstra", "Hledání A*", "Interaktivní učení", "Tomáš Korčák"]
+++
Zeptejte se někoho, kdo prošel kurzem algoritmů, co je lepší, jestli Dijkstra, nebo A\*, a uslyšíte „A\*, je rychlejší“. Je to odpověď, po které se přestává přemýšlet. Rychlejší kde? O kolik? Vždycky?

[algoglyph](@/work/algoglyph.cs.md) má stránku, kde to zjistíte na vlastní mapě, a začíná otázkou, na kterou musíte odpovědět dřív, než se cokoli pohne.

## Obě hledání v jednom odstavci

Obě hledají nejkratší cestu na mřížce a drží si frontu políček k navštívení. Dijkstra bere vždy políčko nejblíž startu. A\* k tomu přičte odhad zbývající vzdálenosti a bere to s nejmenším součtem. Odhad ho táhne k cíli. Pokud nikdy nepřestřelí, je cesta pořád nejkratší.

## Čtyři mapy

Jednotkou je zpracované políčko, tedy políčko vzaté z fronty a přijaté.

| Mapa | Dijkstra | A\* |
| --- | --- | --- |
| Zeď s průchodem stranou | 219 | 125 |
| Průchod na přímé spojnici | 187 | 17 |
| Zavřená zeď, cesta neexistuje | 130 | 130 |
| Vypnutý odhad | 219 | 219 |

Ve druhém řádku je A\* až nestydatý: dojde rovnou k cíli a na nic jiného se nepodívá. Ve třetím je odhad k ničemu. Abyste dokázali, že cesta neexistuje, musíte navštívit všechno, kam dosáhnete, a žádná chytrost to nezkrátí. Ve čtvrtém je A\* bez odhadu *přímo* Dijkstra, políčko po políčku.

Poctivá odpověď tedy zní: A\* je lepší o tolik, kolik toho váš odhad o mapě ví.

## Proč se hádá předem

Na animaci se dá minutu koukat a odnést si jen to, že byla hezká. Když ale musíte nejdřív říct, které hledání navštíví méně políček, máte co ztratit a díváte se jinak. Stránka pak každý tip porovná s měřením a rozdíl vysvětlí.

Poctivost tipu drží tři rozhodnutí:

- Tip se po spuštění zamkne. Jinak by měl nakonec pravdu každý.
- „Nevím“ je plnohodnotná odpověď. Bez ní by lidé klikali náhodně a stránka by chválila štěstí.
- Změna mapy tip i výsledek smaže. Sdílený odkaz nese mapu, nikdy váš tip.

## Rychlost, kterou vidíte, není ta rychlost

Obě animace se pohybují po jednom políčku na krok, takže svádějí k dojmu, že rychlejší program je ten, který skončí dřív. Stopky to nejsou. A\* má na jedno políčko víc práce, protože počítá odhad. Stránka to říká hned vedle výsledku, protože i poctivý obrázek může naučit něco nepravdivého, když u něj chybí jedna věta.

## Jediná implementace

Hledání běží v [Rustu](@/glossary/rust.cs.md) přeloženém do [WebAssembly](@/glossary/webassembly.cs.md) a tentýž kód odpovídá na příkazové řádce, přes HTTP i AI agentům. Stránka přehrává stopu, kterou vytvořil skutečný kód. Žádnou druhou verzi algoritmu, napsanou pro animaci, nemá, a obrázek se tak nemůže vzdálit od toho, co vysvětluje.

Čísla v tabulce jsou tvrzení ve zdroji stránky a test je při každém sestavení přepočítá. Kdyby někdo změnil pořadí při shodě, tabulka se odmítne dřív, než ji uvidí čtenář.

Pokus přinesl [commit 3a4660a0](https://github.com/korczis/algoglyph/commit/3a4660a0).
