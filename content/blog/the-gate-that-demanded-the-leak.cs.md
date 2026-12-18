+++
title = "Kontrola, která si únik vynucovala"
description = "Oprava odstranila z veřejného repozitáře adresy privátní sítě a sestavení ji odmítlo: starší kontrola totiž vyžadovala, aby tam aspoň jedna byla."
date = "2026-12-15"
template = "post.html"

[taxonomies]
tags = ["Bezpečnost a OSINT", "Testování"]

[extra]
og_title = "Kontrola, která si únik vynucovala"
og_image = "og/cs-blog-the-gate-that-demanded-the-leak.png"
schema = "post"
terms = ["blog", "policy-as-code", "attack-surface", "github-actions", "yaml", "javascript"]
keywords = ["Bezpečnost a OSINT", "Testování", "Negativní kontroly", "Únik konfigurace", "Kontroly pravidel", "Tomáš Korčák"]
+++
I konfigurace se zveřejňuje. Lidé hlídají hesla a zapomínají, že soubor s nastavením ve veřejném repozitáři může popisovat síť za ním: jaké stroje existují, jak se jmenují, kde poslouchají. Žádné dveře to neotevře, ale nakreslí to plán budovy.

Repozitář tohoto webu takový soubor měl. Říká, které z mých strojů spolupracují, a uváděl adresy, na kterých se mohly najít. Pravidlo je jasné, privátní adresa se nikdy nezveřejňuje, a změna je tedy odstranila.

Sestavení zčervenalo.

## Dvě pravidla, jeden soubor

Starší kontrola četla tentýž soubor a vyžadovala, aby v něm aspoň jedna taková adresa byla. Když vznikla, dávalo to smysl: bez místa setkání by se stroje nenašly. Kontrola ho tedy hlídala.

Toho rozporu si nikdo nevšiml, protože obě pravidla vznikla v jinou dobu a s myšlenkou na jiné věci. Jedno říkalo *nikdy*. Druhé říkalo *aspoň jedna*. Soubor mohl vyhovět jen jednomu a vyhrálo to, které vynucoval stroj.

To je na tom nepříjemné. Automatická kontrola neví, jestli má pravdu. Staré rozhodnutí bude proti novému bránit se stejnou jistotou a v kteroukoli hodinu.

## Obrátit ji

Možnosti byly tři. Udělit výjimku: pak pravidlo platí všude kromě místa, o které v něm šlo. Kontrolu smazat: pak soubor nehlídá nic. Nebo ji obrátit.

Teď vyžaduje tři věci:

- stroje se hledají přes privátní síť, která má vlastní vyhledávání, takže místo setkání není potřeba zapisovat;
- seznam adres je *prázdný*;
- žádný řádek, ani komentář, nenese adresu nebo interní jméno stroje.

Na posledním bodu záleží víc, než se zdá. Když se hodnota odstraní, ráda přežije v komentáři: „dříve na adrese…“.

Účel staré kontroly přitom zůstal. Stroje se pořád musí umět najít a o to se stará první bod. Změnil se jen prostředek.

## Odmítne, co má?

Kontrola, která prochází, mnoho nedokazuje. Může procházet proto, že nic nekontroluje. Každá z těch tří podmínek proto dostala poškozenou kopii souboru: jednu s přidanou adresou, jednu s vypnutým vyhledáváním, jednu se jménem stroje v komentáři. Odmítnuté byly všechny.

Je s tím málo práce a kontrolu bez takového protipříkladu považuju za nedodělanou.

## Když se pravidlo mění

Nové pravidlo málokdy dopadne na prázdnou půdu. Než ho vyhlásíte, hledejte, co už vynucuje opak:

1. To, o čem pravidlo je, hledejte v kontrolách, nejen v dokumentech.
2. Kde to kontrola vyžaduje, obraťte ji *ve stejné změně*, která pravidlo zavádí.
3. Udělejte to ve všech projektech, které kontrolu převzaly, protože ji určitě někdo převzal.

A pokud už hodnota venku byla, smazáním z nejnovější verze z historie nezmizí. Berte ji jako známou a změňte, co se změnit dá.

Změnu nese [commit cf41dd9a](https://github.com/korczis/korczis.github.io/commit/cf41dd9a) [tohoto webu](@/work/korczis-github-io.cs.md).
