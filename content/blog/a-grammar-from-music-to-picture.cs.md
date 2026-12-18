+++
title = "Gramatika od hudby k obrazu"
description = "Každý režim hudebního vizualizéru měl vlastní představu o tom, co je hlasité, jasné a v rytmu. Společné mapování jim dalo řeč i stejné meze."
date = "2026-11-23"
template = "post.html"

[taxonomies]
tags = ["Média a umění", "JavaScript"]

[extra]
og_title = "Gramatika od hudby k obrazu"
og_image = "og/cs-blog-a-grammar-from-music-to-picture.png"
schema = "post"
terms = ["blog", "webgl", "web-audio", "javascript", "data-visualisation"]
keywords = ["Média a umění", "JavaScript", "Vizualizace hudby", "Kvintový kruh", "Rozbor zvuku", "Tomáš Korčák"]
+++
Hudební vizualizér roste po režimech. Napíšete jeden se sloupci, pak jeden s částicemi, pak tunel. Každý si vezme spektrum a vymyslí vlastní odpovědi: co je hlasité, jakou to má barvu, co má udělat úder. Po tuctu režimů působí sbírka jako tucet programů a oprava čehokoli znamená tucet oprav.

V [Sonic Playgroundu](@/work/sonic-playground.cs.md) jsem tyhle soukromé odpovědi nahradil jednou. Mezi rozborem zvuku a kreslicím kódem teď stojí jediný převodník a režim smí kreslit jen signály, které od něj dostane.

## Hlasité oproti čemu?

Holá hladina je špatný signál. Moderní nahrávka se drží u stropu od začátku do konce a sólový klavír se k němu nikdy nepřiblíží. Podle absolutní hladiny by první pořád zuřila a druhý pořád spal.

Každá hladina se proto porovnává s vlastními posledními vteřinami, což je nápad vypůjčený z MilkDropu. Jednička znamená běžné pro tuto skladbu, pod 0,7 je ticho, nad 1,3 hlasitost. Balada i stěna kytar se tak mohou rozkývat, protože se každá měří sama sebou.

## Co se řídí čím

| V hudbě | V obraze |
| --- | --- |
| Tónina | Odstín, umístěný na kvintovém kruhu |
| Jak zřetelně jedna tónina zní | Sytost |
| Jas barvy zvuku | Světlost |
| Doba a takt | Pulzy a lehké předjímání |
| Kopák, virbl, činely | Silný, střední a rozptýlený důraz |
| Nová část skladby | Nová varianta scény, prolnutím |

Nejraději mám řádek s odstínem. Na klaviatuře jsou C a Cis sousedé, ale pro ucho jsou si daleko. Na kvintovém kruhu sousedí tóniny, které mají většinu tónů společnou. Když odstín leží na tomto kruhu, obvyklá modulace barvu jen posune a neobvyklá ji změní výrazně. Barva sleduje to, co posluchač cítí, aniž by mu to kdo říkal.

Sytost pak slouží jako poctivost. Když žádná tónina nevyčnívá, v šumu nebo při sólu na bicí, obraz zešedne a nevybírá barvu náhodně.

## Čas bez snímkové frekvence

Hladina, která skáče z hodnoty na hodnotu, bliká. Každý signál proto rychle stoupá a pomalu klesá a obě rychlosti jsou zadané ve vteřinách. Na tom detailu záleží: vyhlazení napsané „na snímek“ běží na 120Hz displeji dvakrát rychleji a tatáž skladba vypadá na lepší obrazovce nervózně.

Posuvník, který určuje, jak silně obraz reaguje, násobí jen výkyv kolem klidové hodnoty. Stažený na nulu nechá obraz klidný, nikdy černý.

## Proč meze patří na stejné místo

Společný převodník je také jediné rozumné místo pro pravidla, která žádný režim nesmí porušit. Omezený pohyb, o který si člověk řekne v nastavení systému, ztlumí pohyb a z impulzů udělá barvu. Hlídá se tu i blikání. Dokud si jas počítal každý režim sám, dal se takový slib ověřit jen režim po režimu.

Režimy díky gramatice nevypadají stejně. Zmizela jen rozhodnutí, která nikdy nebyla otázkou stylu, a na každém režimu zůstalo to, co kreslí.

Převodník přinesl [commit 2af9e198](https://github.com/korczis/sonic-playground/commit/2af9e198). Signály dodává [Web Audio](@/glossary/web-audio.cs.md) a náročnější režimy kreslí ve [WebGL](@/glossary/webgl.cs.md).
