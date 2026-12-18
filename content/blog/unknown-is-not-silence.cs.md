+++
title = "Nevím není totéž co ticho"
description = "Plán, který jedná, když se přestanete ozývat, musí rozeznat vaše ticho od vlastní hluchoty. Týden se počítá, jen když celou dobu někdo poslouchal."
date = "2026-12-17"
template = "post.html"

[taxonomies]
tags = ["Systémy a infrastruktura", "Grand Finale", "Rust"]

[extra]
og_title = "Nevím není totéž co ticho"
og_image = "og/cs-blog-unknown-is-not-silence.png"
schema = "post"
terms = ["blog", "rust", "webassembly", "rhai", "risk-assessment", "audit-trail"]
keywords = ["Systémy a infrastruktura", "Grand Finale", "Rust", "Pojistka mrtvého muže", "Deterministické jádro", "Přehrání událostí", "Tomáš Korčák"]
+++
Představte si novináře, který chce, aby se jeho dokumenty dostaly ke kolegům, kdyby se mu něco stalo. Jednou za dva týdny se ozve. Když umlkne, otevře se týdenní okno, pak se plán zeptá přátel a teprve potom se něco stane.

[Grand Finale](@/work/grand-finale.cs.md) je jádro pro takové plány. Dnes je to *simulace*: napíšete plán, pustíte scénáře a vidíte, co by se stalo. Každý kanál je simulovaný a program ke skutečnému účinku nepřimějete, protože adaptéry pro skutečné účinky odmítnou vzniknout.

Nejtěžší otázka celého nápadu se objevila brzy: co je vlastně ticho?

## Týden, kdy nikdo neposlouchal

Jednoduchá verze počítá od poslední známky života. Sedm dní nic, okno uplynulo, jde se dál.

Teď si představte, že druhý den spadne poštovní server, který přihlášení přijímá. Novinář se ozývá každý den a nic nedorazí. Sedmý den plán usoudí, že autor mlčí.

Autor nemlčel. Plán byl hluchý.

V datech vypadá obojí stejně, jako prázdný záznam. Aby to plán rozeznal, musí si vést doklady i o *sobě*: které kanály fungovaly a kdy se to naposledy ověřilo. Pravidlo pak zní:

> Okno uplyne, jen když byl po celou jeho dobu prokazatelně zdravý dostatek kanálů. Jinak je stav *neznámý* a neznámý stav plán pozastaví.

```mermaid
%% title: Co znamená prázdný záznam
%% lead: Stejná prázdnota vede ke dvěma různým stavům podle toho, jestli mohl někdo něco slyšet.
flowchart TD
  empty([Žádná známka života]) --> healthy{Kanály zdravé?}
  healthy -->|ano| silence[Ticho]
  healthy -.->|ne, nebo se neví| unknown[Neznámo]
  unknown --> pause[Plán se pozastaví]
  silence --> window{Okno uplynulo?}
  window -->|ano| friends[Zeptat se přátel]
  window -->|ne| wait[Čekat dál]
```

## Stejný vstup, stejná odpověď

Něco takového musí jít ověřit. Jádrem je proto jediná čistá funkce: vezme plán, záznam událostí a aktuální čas a vrátí rozhodnutí s důvody. Nedívá se na hodiny, nelosuje, nečte disk ani síť.

Má to příjemné důsledky. Restart není nic zvláštního, záznam se přehraje a jste tam, kde jste byli. Zdvojená zpráva nic nezmění. Spor o to, proč to udělal, rozhodne každý, kdo má záznam, protože dostane stejný výstup do posledního bajtu. A tentýž kód běží na příkazové řádce i ve vašem prohlížeči.

Patří k němu patnáct scénářů: výpadek, rozdělená síť, opožděné potvrzení, zrušení na poslední chvíli, restart uprostřed. Každý říká, co se musí stát, a každá změna jádra musí projít všemi.

## Cena opatrnosti

Pozastavení není zadarmo. Plán, který se zastaví při každé nejistotě, možná nezasáhne, když má. Kdo by mu chtěl zabránit v běhu, mohl by kanály pořád rozbíjet.

Přesto si myslím, že je to takhle správně. Čin, který nejde vzít zpět, musí počkat na doklad a toho, že chybí, si lidé všimnout mohou. Musí to ale být *vidět*: pozastavený plán má nahlas říkat, že stojí a proč.

## V obyčejných systémech

K tomuhle závěť nepotřebujete. Dohled, který svítí zeleně, protože mu přestala chodit data, dělá stejnou chybu opačným směrem. Dejte stavu „nevím“ vlastní jméno i barvu a rozhodněte, co se v něm děje. Jinak se s ním bude potichu zacházet jako s jedním z těch dvou ostatních.

Jádro přinesl [commit a1c45e7](https://github.com/korczis/grand-finale/commit/a1c45e7), napsané je v [Rustu](@/glossary/rust.cs.md) a přeložené do [WebAssembly](@/glossary/webassembly.cs.md).
