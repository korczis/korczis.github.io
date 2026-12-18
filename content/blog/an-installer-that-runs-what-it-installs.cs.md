+++
title = "Instalátor, který spustí, co instaluje"
description = "Instalátor ohlásil na staré ARM desce úspěch a nechal tam program, který se nespustí. Kontrolní součet dokládá, co dorazilo, ne že to tu poběží."
date = "2026-11-29"
template = "post.html"

[taxonomies]
tags = ["Systémy a infrastruktura", "Shell"]

[extra]
og_title = "Instalátor, který spustí, co instaluje"
og_image = "og/cs-blog-an-installer-that-runs-what-it-installs.png"
schema = "post"
terms = ["blog", "shell", "majordomus", "rust", "ubuntu"]
keywords = ["Systémy a infrastruktura", "Shell", "glibc", "musl", "Distribuce softwaru", "Tomáš Korčák"]
+++
Instalátor [Majordoma](@/work/prismatic-majordomus.cs.md) dělal všechno, co se po instalátoru chce. Poznal procesor, stáhl odpovídající archiv, ověřil velikost, otisk i původ, rozbalil ho a ohlásil hotovo.

Na starší ARM desce, jakou lidé mívají ve skříni jako malý server, se nainstalovaný program nespustil.

## Co kontroly dokázaly

Všechny kontroly prošly a všechny byly poctivé. Dokazují, že soubor je ten, který byl vydán, a že ho cestou nikdo nezměnil. Žádná neříká, že na tomto stroji poběží.

Vydaný program potřeboval verzi 2.32 knihovny glibc, tedy knihovny jazyka C, o kterou se opírá skoro každý program na Linuxu. Deska měla Ubuntu 18.04 s verzí 2.27. Zavaděč hledal symboly, které tam nebyly, a vzdal to před prvním řádkem programu.

Existovala dokonce i závěrečná kontrola, která nainstalovaný příkaz spustí. Jenže příkaz je malý spouštěč v [shellu](@/glossary/shell.cs.md) a spouštěč fungoval. Kontrola skončila krok před tím, co bylo rozbité.

## Zeptat se stroje, ne tabulky

Obvyklou odpovědí je tabulka kompatibility: přečíst verzi glibc, porovnat, vybrat. Funguje, dokud program nezačne potřebovat novější symbol a nikdo tabulku neupraví.

Instalátor teď dělá něco jednoduššího. Rozbalí archiv do dočasného adresáře a *samotný program tam spustí*. Když naběhne, hodí se. Když ne, instalátor řekne proč, slovy zavaděče, a stáhne druhé sestavení stejného vydání, které je staticky spojené s knihovnou musl a od systému nic nepotřebuje.

```mermaid
%% title: Vyzkoušet dřív než nainstalovat
%% lead: Všechno se děje v dočasném adresáři; na instalaci sáhne jen sestavení, které se tu už jednou spustilo.
flowchart TD
  fetch[Stáhnout sestavení pro glibc] --> verify{Ověřeno?}
  verify -.->|ne| stop[Nic se neinstaluje]
  verify -->|ano| run{Běží tady?}
  run -->|ano| install[Nainstalovat]
  run -.->|ne, zavaděč řekne proč| musl[Stáhnout sestavení pro musl]
  musl --> again{Spustí se?}
  again -->|ano| install
  again -.->|ne| stop
```

Druhé sestavení prochází stejným ověřením jako první. Náhradní cesta, která kontrolu přeskočí, je cesta okolo kontroly.

## Pořadí je vlastnost

Tohle všechno se teď děje dřív, než instalátor založí svůj adresář nebo vezme zámek. Má to dva důsledky a oba za to přeskládání stály:

- Když neběží ani jedno sestavení, nic se nenainstaluje a stávající instalace zůstane, jak byla. Dřív mohla nepovedená aktualizace nahradit funkční verzi rozbitou.
- Druhý instalátor spuštěný ve stejnou chvíli nečeká na cizí pomalé stahování.

Na stejném místě číhá ještě menší past. Funkce volaná v shellu jako podmínka `if` běží s vypnutým „skonči při první chybě“, takže se selhání uvnitř potichu přeskočí. Stahování se proto volá jako obyčejný příkaz, kde chyba skript pořád ukončí.

## Otestováno bez desky

Test starý počítač nepotřebuje. Vyrobí falešná vydání, jejichž program odmítne naběhnout, a vyžaduje náhradní cestu, pak odmítnutí, když selžou obě, a pak odmítnutí, když druhému archivu nesedí otisk. Další případ hlídá opak: když první sestavení běží, nesmí se slovo musl vůbec objevit.

Úspěch má hlásit to, co se nainstalovalo, ne to, co instalovalo. Změnu nese [commit 6b014b56](https://github.com/korczis/prismatic-majordomus/commit/6b014b567219).
