+++
title = "Když se v počtech mýlí dokumentace"
description = "Při přenosu bayesovské kalkulačky do kapesního zařízení dal kód 0,988 a jeho dokumentace 0,976. Kdo má pravdu, rozhodne trocha ručního počítání."
date = "2026-11-25"
template = "post.html"

[taxonomies]
tags = ["Bezpečnost a OSINT", "Testování"]

[extra]
og_title = "Když se v počtech mýlí dokumentace"
og_image = "og/cs-blog-when-the-docstring-is-wrong.png"
schema = "post"
terms = ["blog", "flipper-zero", "risk-assessment", "source-criticism", "decision-support-system"]
keywords = ["Bezpečnost a OSINT", "Testování", "Bayesovská fúze", "Převod kódu", "Poměr šancí", "Tomáš Korčák"]
+++
Tři nezávislé zdroje vám řeknou totéž. Prvnímu věříte na 80 %, druhému na 70 %, třetímu na 90 %. Jak jistí si máte být?

Jedna moje vyšetřovací platforma na to má funkci a já ji převáděl do C pro [Flipper Zero](@/glossary/flipper-zero.cs.md), kapesní zařízení s malým displejem a několika tlačítky. Dokumentace té funkce uvádí přesně tento příklad a odpověď 0,976. Můj převod vypsal 0,988.

## První podezřelý je převod

Když se převod a originál neshodnou, je převod vinen, dokud se neprokáže opak. Procesor zařízení umí jen jednoduchou přesnost, takže se nabízelo zaokrouhlení. Jednoduchá přesnost je ale dobrá asi na sedm číslic. Chybu na druhé z nich nezpůsobí.

Takže originál. Jeho kód dává také 0,988. Kód a převod se shodly navzájem a neshodly se s větou nad kódem.

## Přepočítat ručně

Bayesovská aktualizace působí v pravděpodobnostech krkolomně a v poměru šancí se z ní stane prosté násobení. Začněte nerozhodnutí, s šancí jedna ku jedné. Zdroj, kterému věříte s jistotou *c*, šance vynásobí číslem *c / (1 − c)*:

| Zdroj | Jistota | Šance násobí |
| --- | --- | --- |
| první | 0,8 | 4 |
| druhý | 0,7 | 2,333 |
| třetí | 0,9 | 9 |

Součin je 84, šance jsou tedy 84 ku 1 a pravděpodobnost 84 / 85 = 0,988. Pravdu má kód. Číslo z dokumentace tato funkce nikdy nepočítala.

Rozdíl vypadá neškodně. Z druhé strany už ne: 0,976 nechává pochybnost 2,4 %, 0,988 jen 1,2 %. Dokumentace se ve zbývající pochybnosti mýlila dvojnásobně, a právě na zbývající pochybnosti rozhodnutí visí.

## Co s chybným příkladem

Upravit převod podle dokumentace by byla zdvořilá chyba. Místo toho:

- zařízení se řídí kódem;
- test drží hodnotu mezi 0,9882 a 0,9883 a komentář u něj říká, že dokumentace tvrdí něco jiného a proč se jí neřídíme;
- rozdíl uvádí i dokumentace převodu, aby to další člověk nemusel hledat znovu.

Příklad v dokumentaci je tvrzení a pravdivá zůstávají jen ta tvrzení, která něco vykonává. Několik jazyků umí příklady z dokumentace spouštět jako testy. Kde to jde, nevidím důvod to nedělat.

## Varování na štítku

Vzorec má podmínku hned v první větě: *nezávislé* zdroje. Troje noviny, které opsaly jednu agenturní zprávu, jsou jediný zdroj ve třech kabátech. Vynásobte je a budete si na 98,8 % jistí omylem jednoho člověka.

To za vás žádná kalkulačka neověří. Proto v aplikaci stojí vedle stupnic, které hodnotí spolehlivost zdroje, a proto je výsledná jistota na displeji vidět po každém přidaném zdroji. Vidíte, jak číslo po druhém zdroji vyskočí, a můžete se zeptat, jestli ten druhý zdroj byl opravdu druhý.

Kalkulačku přinesl [commit 30d303a](https://github.com/korczis/prismatic-flipperzero/commit/30d303a) projektu [Prismatic Pocket](@/work/prismatic-flipperzero.cs.md). Návyk, o který se opírá, má ve slovníku jméno: [kritika zdrojů](@/glossary/source-criticism.cs.md).
