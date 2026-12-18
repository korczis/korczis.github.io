+++
title = "Kontrola, která četla jiný zdroj"
description = "Každé nasazení padalo, protože stránka a její kontrola napočítaly něco jiného. Obě čísla byla správná. Každé se četlo z jiného souboru."
date = "2026-11-26"
template = "post.html"

[taxonomies]
tags = ["Majordomus", "Testování"]

[extra]
og_title = "Kontrola, která četla jiný zdroj"
og_image = "og/cs-blog-the-checker-that-read-another-source.png"
schema = "post"
terms = ["blog", "majordomus", "github-actions", "static-site-generator", "json"]
keywords = ["Majordomus", "Testování", "Jediný zdroj pravdy", "Průběžná integrace", "Ověřování", "Tomáš Korčák"]
+++
Úvodní stránka [Majordoma](@/work/prismatic-majordomus.cs.md) ukazuje, kolik práce se začlenilo a kolik vydalo. Číslo je odvozené a před každým nasazením kontrola porovná, co říká stránka, s tím, co říkají data. Jednoho dne začala odmítat každé nasazení s touto zprávou:

```text
the product view counts the delivery as [merged 4, released 252],
and the inferred delivery gives [merged 2, released 252]
```

Čtyři proti dvěma. Nabízí se, že se plete stránka. Nepletla.

## Pravdu měly obě

Sestavení se předtím naučilo udělat si vlastní čerstvé čtení ve chvíli, kdy běží. Když to čtení existuje, šablona ukáže je. Když ne, sáhne po projekci uložené v repozitáři.

Kontrola se to nedozvěděla. Stránku dál porovnávala jen s uloženou projekcí. Stránka tedy ukazovala stav teď, kontrola čekala stav z posledního commitu, a jakmile se mezitím začlenily další dvě věci, neshodly se.

```mermaid
%% title: Jedna stránka, dvě čtení
%% lead: Šablona dala přednost čerstvému čtení, kontrola znala jen uložené. Každé bylo ve své chvíli správné.
flowchart LR
  build[Sestavení] --> fresh[(Čerstvé čtení)]
  repo[Repozitář] --> committed[(Uložená projekce)]
  fresh -->|první volba| page[Stránka]
  committed -.->|náhrada| page
  page --> check{Kontrola}
  committed -->|jediný zdroj, který znala| check
  check --> refused[Nasazení odmítnuto]
```

## Správný poplach na špatném místě

Tahle porucha se mi líbí, protože se každá část chovala dobře. Stránka byla čerstvější než dřív. Kontrola skutečně odmítla neshodu. A přesto se nedalo nic zveřejnit a hlášení ukazovalo na nevinnou stranu.

Když kontrola a to, co kontroluje, odvozují stejný fakt, sdílejí předpoklad, kde ten fakt bydlí. Nikdo ho nikam nenapíše. V den, kdy jedna z nich přejde na lepší zdroj, se druhá stane chybnou, aniž by se v ní změnilo písmeno.

## Oprava, a čím se stát nesmí

Láká to porovnání uvolnit: povolit rozdíl o pár kusů. Prošlo by to a kontrola by přestala cokoli znamenat.

Skutečná oprava nechá kontrolu vybrat zdroj podle stejného pravidla jako stránku: čerstvé čtení, pokud ho sestavení nese, jinak projekci. A zdroj jmenuje ve svém hlášení. Pokud se to někdy stane znovu, první řádek logu řekne, ze kterého souboru které číslo pochází, a nebude co hledat.

Nebezpečí číhá i na druhé straně. Kontrola, která volá stejný kód jako stránka, nekontroluje nic, protože by se obě mýlily společně. Sdílí proto jen volbu zdroje a nic dalšího. Text stránky dál čte jako čtenář a počítá sama.

Test tu neshodu vyrobí schválně. Se starou kontrolou selže přesně na tomto řádku a s novou projde.

## Otázka pro každý přehled

Máte-li sestavu a kontrolní součet, zeptejte se, kdy se které číslo četlo. „Incident kvality dat“ bývají často dvě správná čísla ze dvou okamžiků, postavená vedle sebe bez data.

Opravu nese [commit 6c773ada](https://github.com/korczis/prismatic-majordomus/commit/6c773ada06a6) a běží v [GitHub Actions](@/glossary/github-actions.cs.md) před každým nasazením.
