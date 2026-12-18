+++
title = "Úder čtěte před filtrem"
description = "Filtr, který uklidní chvění kamery, zploštil i to nejrychlejší v obraze. Pomohlo dvojí čtení téhož okamžiku, ne lepší ladění."
date = "2026-12-08"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "TypeScript"]

[extra]
og_title = "Úder čtěte před filtrem"
og_image = "og/cs-blog-read-the-punch-before-the-filter.png"
schema = "post"
terms = ["blog", "mediapipe", "webassembly"]
keywords = ["Věda a vizualizace", "Filtr One Euro", "Odhad pózy", "Zpracování signálu", "Tomáš Korčák"]
+++
[Prismatic BoxER](@/work/prismatic-boxer.cs.md) je trenér boxu v prohlížeči. Kamera se dívá, model na každém snímku odhadne klouby a program pojmenuje, co jste hodili a co mezitím dělal váš kryt.

Klouby se chvějí. Stůjte klidně a odhadnuté zápěstí stejně o centimetr dva tancuje. Mezi modelem a trenérem je proto filtr, One Euro, a je dobrý: při pomalém pohybu vyhlazuje hodně, při rychlém málo.

A přímé údery na kameru mizely.

## Proč zrovna tenhle úder

Úder z boku přejede přes obraz. Zápěstí urazí během pár snímků dlouhou cestu a i po filtru z pohybu dost zbude.

Úder přímo do objektivu se *v obraze* skoro nehne. Pohybuje se do hloubky, kterou model odhaduje nejhůř, a za okamžik je po něm. Zbude krátká ostrá špička, a ta pro filtr vypadá přesně jako šum, který má odstranit. Po filtru byla nižší než cokoli, co analyzátor za úder uzná.

## Knoflík bez správné polohy

Filtr se dá povolit. Úder se vrátí, jenže kryt, postoj i nohy se začnou třást a trenér vám vytkne spuštěnou ruku, kterou jste nespustili. Přitáhněte ho a kryt je klidný a úder pryč.

Svádí to správnou hodnotu dál hledat. Neexistuje, protože jde o dvě otázky s opačnými nároky. „Proběhl náhlý pohyb?“ chce syrový signál. „Kde se ruka drží?“ chce klidný.

```mermaid
%% title: Dvojí čtení jednoho okamžiku
%% lead: Tatáž póza jde dvěma cestami: syrová k tomu, co je rychlé, filtrovaná k tomu, co je pomalé.
flowchart LR
  camera([Snímek z kamery]) --> model[Model pózy]
  model -->|syrová póza| punches[Údery]
  model --> filter[Filtr One Euro]
  filter -->|klidná póza| guard[Kryt, postoj, nohy]
  filter -->|klidná póza| grade[Hodnocení úderu]
  punches --> coach[Trenér]
  guard --> coach
  grade --> coach
```

Analyzátor teď dostává obojí: pózu před filtrem i po něm. Údery hledá v první. Vše pomalejší a také hodnocení, jak byl úder provedený, čte z druhé.

## Co filtr zakrýval

Syrová data přinesla zpět i to, co filtr schovával. Pěst se cestou domů zastaví u brady a tam ji samotné chvění dokáže zvednout nad výšku, která označuje zvedák. Falešné zvedáky se objevily odnikud.

Drží je dvě pravidla a obě pocházejí z boxu, ne ze statistiky:

- Zvedák hází *jedna* ruka. Když se s ní zvedá i druhá, je to blok, zvednutý kryt nebo kroužení pažemi.
- Pěst, která se právě vrací z úderu, musí přes danou výšku i ve filtrovaném čtení.

Druhé pravidlo ukazuje, jak obě čtení spolupracují. Syrové navrhuje. Kde se o něm ví, že je nespolehlivé, musí souhlasit i to klidné.

## Jinde

Stejný uzel je v monitoringu, kde pětiminutový průměr schová desetivteřinový výpadek, i v účetnictví, kde měsíční součet schová den, kdy peníze odešly. Lékem není lepší průměr. Syrový signál si nechte na náhlé události, vyhlazený na stav, a u každé otázky řekněte, který z nich čtete.

Změnu nese [commit 08ecc21c](https://github.com/korczis/prismatic-boxer/commit/08ecc21c).
