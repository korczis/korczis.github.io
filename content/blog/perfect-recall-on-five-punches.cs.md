+++
title = "Stoprocentní úspěšnost na pěti úderech"
description = "Najít vše v hrstce pokusů je 100 % a skoro to nic nedokazuje. Interval z roku 1927 řekne, jakou to má cenu, a prázdná třída výsledek nedostane."
date = "2026-12-09"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "TypeScript", "Testování"]

[extra]
og_title = "Stoprocentní úspěšnost na hrstce úderů"
og_image = "og/cs-blog-perfect-recall-on-five-punches.png"
schema = "post"
terms = ["blog", "source-criticism", "monte-carlo-simulation"]
keywords = ["Věda a vizualizace", "Testování", "Wilsonův interval", "Úplnost", "Metriky hodnocení", "Tomáš Korčák"]
+++
Rozpoznávač úderů a cviků se zkouší na nahrávkách, u kterých se ví, co se doopravdy stalo. Výsledkem bývala tabulka procent a na některých řádcích stálo 100 %.

Podívejte se na takový řádek blíž a říká: pět úderů padlo, pět se našlo. Je to dokonalý rozpoznávač? Hoďte pětkrát mincí, ať padne pětkrát panna, a nikdo nebude tvrdit, že mince druhou stranu nemá.

## Jakou cenu má pět z pěti

Americký statistik Edwin Wilson na to odpověděl v roce 1927. Pro počet úspěchů z daného počtu pokusů dává rozmezí skutečných hodnot, které se s pozorováním snesou.

| Nalezeno | Podíl | 95% interval |
| --- | --- | --- |
| 5 z 5 | 100 % | 57 % až 100 % |
| 20 z 20 | 100 % | 84 % až 100 % |
| 100 ze 100 | 100 % | 96 % až 100 % |
| 18 z 20 | 90 % | 70 % až 97 % |

První tři řádky mají stejné procento a znamenají něco úplně jiného. Pět z pěti se snese i s rozpoznávačem, který mine čtyři údery z deseti.

Školní vzorec, ten s plus minus, se rozbije přesně tady. U 100 % dá interval nulové šířky: absolutní jistotu z pěti pokusů. Wilsonův interval zůstává rozumný na krajích i při malém počtu vzorků, a právě tam moje testy žijí.

V [Prismatic BoxERu](@/work/prismatic-boxer.cs.md) teď tento interval nese každá úspěšnost. Kód se testuje proti hodnotám zveřejněným v článku z roku 1998, na čtyři desetinná místa, protože vzorec opsaný z webu si zaslouží stejné podezření jako všechno ostatní na internetu.

## Třída, kterou nikdo nezkoušel

Druhá změna je menší a podle mě důležitější. Jaká je úspěšnost u dřepů v nahrávce, kde žádné dřepy nejsou? Nula nalezených z nuly.

Starý kód říkal 1, tedy 100 %. Je to běžná volba, aby dělení neselhalo. Znamená také, že cvik, který nikdo nezkoušel, průměr *zvedne*. Smažte z nahrávky popisky a výsledky se zlepší.

Teď je odpověď *nedefinováno*, ukazuje se jako pomlčka a do žádného průměru nevstupuje. A ještě jedno pravidlo: pokud byla úspěšnost v posledním přijatém běhu číslem a dnes definovaná není, test selže. Nahrávka přišla o popisky a někdo se na ni musí podívat.

## Co interval neví

Popisuje jen náhodu ve výběru vzorků. Nahrávky vytváří umělý sportovec, který se hýbe podle téhož modelu, jenž říká, co bylo správně. Interval tedy neříká nic o tom, jak si program poradí se skutečným člověkem ve špatném světle. Dokumentace to uvádí hned vedle čísel.

Úzký interval kolem špatné otázky je ten nejpřesvědčivější druh omylu.

## Než uvěříte procentu

Zeptejte se na tři věci: z kolika, co se stalo s prázdnými skupinami a kdo rozhodl, co je správně. Přehled, který píše „100 %, 5 z 5“, je poctivý. Ten, který píše jen „100 %“, vynechal to, co jste potřebovali.

Změnu nese [commit 40961322](https://github.com/korczis/prismatic-boxer/commit/40961322).
