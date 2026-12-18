+++
title = "Písmo, které nikdo nikdy neviděl"
description = "Web měl Inter první v seznamu písem, ale nikdy ho neposílal, takže ho nikdo neviděl. Správné nasazení chtělo třetinu bajtů a vyladěnou náhradu."
date = "2026-12-04"
template = "post.html"

[taxonomies]
tags = ["Web", "CSS"]

[extra]
og_title = "Písmo, které nikdo nikdy neviděl"
og_image = "og/cs-blog-the-font-nobody-had-ever-seen.png"
schema = "post"
terms = ["blog", "i18n", "playwright"]
keywords = ["Web", "Webová písma", "Výběr znaků písma", "Posun rozložení", "Tomáš Korčák"]
+++
Styl [Sonic Playgroundu](@/work/sonic-playground.cs.md) začínal seznam písem jménem Inter. Návrh s Interem počítá a na počítači, kde je nainstalovaný, vypadaly stránky přesně podle něj.

Web ten soubor nikdy neposílal. Každý návštěvník, který Inter ve vlastním počítači nemá, tedy skoro každý, viděl to, co systém nabídl jako další. Nic nebylo rozbité, nic nehlásilo chybu a žádný test si nevšiml, protože text špatným písmem je pořád text.

## Krok první: poslat ho

Oficiální variabilní písmo je jediný soubor se všemi tloušťkami, zabalený má 352 kB. Nasazení znamená jedno pravidlo ve stylu a jeden řádek ve stránce, který prohlížeč požádá, aby ho stáhl včas.

Tím vznikne nový problém. Než soubor dorazí, prohlížeč ukazuje náhradu. Potom písmo vymění, a protože mají obě jinou šířku, řádky se zalomí jinde a stránka čtenáři poskočí před očima.

## Krok druhý: náhrada se stejnými rozměry

CSS umí popsat místní písmo s upravenými proporcemi. Existuje teď tedy písmo „Inter Fallback“, což je Arial, který už v počítači je, zvětšený tak, aby zabral místo, které bude Inter potřebovat:

```css
@font-face {
  font-family: "Inter Fallback";
  src: local("Arial");
  size-adjust: 106.71%;
  ascent-override: 90.78%;
  descent-override: 22.6%;
  line-gap-override: 0%;
}
```

Čísla jsou spočítaná z obou souborů písma a šířka z vlastních textů webu, protože průměr přes abecedu není průměr přes to, co tu lidé čtou. Když jsme písmo schválně o půldruhé vteřiny zdrželi, posun rozložení zůstal na 0,0063. Za dobré se považuje cokoli pod 0,1.

## Krok třetí: poslat jen použitá písmena

352 kB je kvůli vzhledu hodně. Celý soubor zná řečtinu, cyrilici, vietnamštinu a desítky stylistických variant. Web je anglicky a česky.

Výběr si nechává latinku se všemi českými písmeny, interpunkci, měny a šipky. A pak to, v čem se snadno chybuje: 44 dalších znaků, které stránky *skutečně ukazují*. Našly se průchodem textu všech sestavených stránek. Názvy skladeb přinesly věci, které by na ruční seznam nikdo nenapsal, třeba Σ, písmeno ọ ve jménu interpreta nebo dva názvy v cyrilici.

| | Velikost |
| --- | --- |
| Celé variabilní písmo | 352 240 bajtů |
| Výběr | 113 924 bajtů |

Zhruba třetina, a obě variabilní osy, vyrovnání párů i číselné styly zůstaly.

## Důkaz, že nic nechybí

Výběr písmen selhává potichu. Chybějící písmeno se vykreslí jiným písmem a vy vidíte jeden divný znak v jednom jméně na jedné stránce. Kontrola se proto ptá samotného prohlížeče: které písmo u každého textového prvku tyto znaky doopravdy nakreslilo? Na úvodní stránce to bylo v každém jazyce přes šestnáct tisíc znaků a všechny nakreslil Inter.

Otázka „jaké je to písmo?“ má dvě odpovědi: tu ve stylu a tu na obrazovce. Jste-li autor návrhu, je váš vlastní počítač nejhorší místo, kde hledat druhou. Zkuste stroj, který vaše písma nikdy neměl.

Obě změny nesou [commit 1635d8f4](https://github.com/korczis/sonic-playground/commit/1635d8f4) a [commit 310ff5d9](https://github.com/korczis/sonic-playground/commit/310ff5d9).
