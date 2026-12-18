+++
title = "Lokomotiva, která jede, ale koupit nejde"
description = "Dopravní bot vybíral nejrychlejší lokomotivu, která na trati jede. S příchodem elektrických nekoupil žádnou a hotové tratě zůstaly prázdné."
date = "2026-11-21"
template = "post.html"

[taxonomies]
tags = ["Učení a experimenty", "Testování"]

[extra]
og_title = "Lokomotiva, která jede, ale koupit nejde"
og_image = "og/cs-blog-the-locomotive-without-power.png"
schema = "post"
terms = ["blog", "squirrel", "decision-support-system", "open-source"]
keywords = ["Učení a experimenty", "Testování", "OpenTTD", "Herní umělá inteligence", "A/B testování", "Tomáš Korčák"]
+++
Fork hry OpenTTD, otevřené dopravní strategie, používám jako laboratoř rozhodování. Boti dvacet herních let řídí firmy proti sobě, každý zápas se nahrává a změna bota musí ukázat svůj účinek na přehrávkách týchž her.

Jedna konfigurace skončila v jednom zápase poslední. Přehrávka ukázala trať dlouhou 320 polí: koleje položené, stanice postavené, peníze utracené, vlak žádný. Celé roky.

## Dvě otázky, které zní stejně

Bot vybírá nejrychlejší lokomotivu pro daný typ kolejí. Skriptovací rozhraní hry na to má dotaz a kód ho používal: může tahle lokomotiva po těchto kolejích jet?

U elektrické lokomotivy na obyčejné trati zní odpověď ano. Jet může v tom smyslu, že na koleje pasuje. Nemá tam ale proud. A depo na obyčejné trati ji postavit odmítne.

Kód tedy dlouhá herní desetiletí fungoval. Pak se vynalezly elektrické lokomotivy, byly nejrychlejší, bot si jednu vybral a nákup selhal. Chyba, kterou v takovém případě skript dostane, zní „neznámá“.

```squirrel
} else if (!AIEngine.HasPowerOnRail(e, railtype)) {
    continue;
}
```

Dva řádky a správná otázka: má na těchto kolejích *proud*?

## Opakovaná chyba je pořád jedna chyba

Bot měl záchrannou síť. Když o vlak přijde, smyčka koupí náhradu. S touto chybou smyčka při každém cyklu žádala o tutéž nemožnou lokomotivu. V jedné přehrávce selhala 774krát.

Log byl plný a plné logy věci skrývají. Chyba, která se stane 774krát, vypadá jako šum, přitom šlo o jediné opakované rozhodnutí s jedinou příčinou. Opakované chyby se vyplatí třídit nejdřív podle různých důvodů a teprve potom podle počtu.

## Co řekly přehrávky

Teď ta poctivá část. Přehrál jsem sedm her v původním obsazení, starého bota proti novému:

| Přehrávka | Změna hodnoty firmy |
| --- | --- |
| 1 | +27,5 % |
| 2 | −5,2 % |
| 3 | −4,2 % |
| 4 | −5,7 % |
| 5, 6, 7 | 0 |

Geometrický průměr je asi +1,3 %. Konfigurace z prohraného zápasu se na své mapě dostala z 1,02 na 1,89 milionu, a přesto tři hry dopadly o něco hůř: firma, která koupí jiné vlaky, změní všechno, co následuje, i chování soupeřů.

Kdybych ukázal jen první řádek, vypadalo by to jako triumf. Kdybych ukázal jen průměr, vypadalo by to jako nic. Oprava je správná, protože staré chování byla vada, a tabulka říká, kolik ta vada v praxi stála: v několika hrách hodně, ve většině nic.

## Poučení platí i jinde

„Může tu jet“ a „mohu ji tu mít“ jsou různé otázky v každém systému s katalogem: knihovna se přeloží, ale nemá licenci, typ stroje existuje, ale ne ve vašem regionu, dodavatel by dodal, ale je blokovaný. Když katalog naroste, vyplatí se znovu přečíst právě tu kontrolu, která roky procházela.

Opravu nese [commit 05aa9a18](https://github.com/korczis/OpenTTD/commit/05aa9a18c3) v mém forku. Všechna čísla pocházejí z jeho zprávy.
