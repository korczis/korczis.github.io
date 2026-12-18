+++
title = "Šest kliků, napočítáno patnáct"
description = "Kamera měří loket a počítadlo hlídá jedinou čáru. Šum ji překračuje znovu a znovu. Dvojice čar a paměť, nápad z roku 1938, počítají správně."
date = "2026-12-07"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "TypeScript"]

[extra]
og_title = "Kliky, které se počítaly dvakrát"
og_image = "og/cs-blog-six-push-ups-counted-as-fifteen.png"
schema = "post"
terms = ["blog", "data-visualisation", "mediapipe"]
keywords = ["Věda a vizualizace", "Schmittův klopný obvod", "Hystereze", "Odhad pózy", "Tomáš Korčák"]
+++
Počítat kliky kamerou zní jako vyřešená věc. Model najde rameno, loket a zápěstí, tři body dají úhel, úhel klesne a zase stoupne. Jeden pokles, jeden klik.

Na umělé sérii v [algoglyphu](@/work/algoglyph.cs.md), šest plných opakování a trocha šumu na úhlu, řekne to nejjednodušší počítadlo patnáct.

## Čára, kterou se přechází moc často

Nejjednodušší počítadlo nakreslí čáru na 125° a počítá pokaždé, když úhel klesne pod ni. S dokonalými daty je to správně.

Skutečná kamera se na každém snímku o pár stupňů splete. Zatímco paže čárou prochází, šum úhel vynese nad ni, pod ni, nad ni. Jeden pohyb dolů, dva nebo tři průchody. Při šumu 4° dalo počítadlo pro stejných šest kliků něco mezi 10 a 18, jen podle náhodného semínka.

## Tak to vyhladit?

To napadne každého jako první. Klouzavý průměr signál uklidní a falešné průchody jsou vzácnější. Vzácnější ale není nikdy: vyhlazené počítadlo pořád řeklo devět. A vyhlazení něco stojí, protože každé započítání přijde později. Přitvrdíte, zpoždění naroste a číslo stejně nesedí.

## Dvě čáry a paměť

Roku 1938 postavil Otto Schmitt obvod přesně na tenhle problém. Ne jednu čáru, ale dvě, a mezi nimi stav. Pro kliky to znamená:

- nad 150° jsou paže propnuté: stav NAHOŘE;
- pod 100° je tělo dole: stav DOLE;
- **mezi nimi se neděje nic**, ať si tam úhel dělá, co chce;
- započítává se přechod z DOLE zpátky do NAHOŘE.

Šum o několika stupních nepřenese úhel přes pásmo široké padesát stupňů. Obvod napočítá šest, pro každé semínko, které jsem zkusil, bez vyhlazení a bez přidaného zpoždění.

| Počítadlo, šum 4° | Napočítáno ze 6 |
| --- | --- |
| Jedna čára | 15 |
| Jedna čára, vyhlazeno | 9 |
| Dvě čáry, 50° od sebe | 6 |
| Dvě čáry, 2° od sebe | 9 |

Důležitý je poslední řádek. Dvě čáry těsně u sebe jsou zase jedna čára. Pásmo musí být širší než šum, v těchto bězích asi čtyři směrodatné odchylky, a užší než pohyb.

## Čáry něco znamenají

Nejvíc se mi líbí, že prahy přestanou být magická čísla. 150° znamená propnuté paže. 100° znamená, že tělo šlo pořádně dolů. Změňte je a změnili jste *definici* kliku, a o té se dá mluvit s trenérem.

Vyřeší to i podvádění. Pokles, který začne, v půlce se otočí a na spodní čáru nedosáhne, je částečné opakování. Obvod si ho všimne a ohlásí zvlášť. Jediná čára na 125° ho započítá jako celé.

## Nejen kliky

Dělá to termostat, jinak by kotel celý večer cvakal. Měl by to dělat i poplach na zatížení serveru, ukazatel „uživatel je online“ a pravidlo pro automatické škálování. Kdykoli něco poblikává kolem limitu, lidé sáhnou po průměru. Zkuste tomu nejdřív dát druhou čáru.

Stránku, kde si obě čáry můžete sami posouvat, přinesl [commit aa43cb4a](https://github.com/korczis/algoglyph/commit/aa43cb4a).
