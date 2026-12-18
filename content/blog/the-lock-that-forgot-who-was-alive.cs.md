+++
title = "Zámek, který zapomněl, kdo žije"
description = "Zámek si pamatoval, kdy počítač nastartoval. Na macOS se ten čas posune s každou opravou hodin, a živý proces najednou vypadal dávno mrtvý."
date = "2026-11-27"
template = "post.html"

[taxonomies]
tags = ["Systémy a infrastruktura", "Rust"]

[extra]
og_title = "Zámek, který zapomněl, kdo žije"
og_image = "og/cs-blog-the-lock-that-forgot-who-was-alive.png"
schema = "post"
terms = ["blog", "rust", "majordomus", "git"]
keywords = ["Systémy a infrastruktura", "Rust", "Zamykání souborů", "Identita procesu", "macOS", "Tomáš Korčák"]
+++
Soubor se zámkem odpovídá na jedinou otázku: žije ještě ten, kdo ho vzal? Pokud ano, čekejte. Pokud ne, zámek zůstal po pádu a dá se převzít.

Obvyklou odpovědí je číslo procesu. Má známou díru. Čísla se používají znovu a po restartu patří 4821 něčemu úplně jinému. Obvyklou záplatou je zapsat si k číslu i to, ke kterému startu počítače patří. Stejný start a proces existuje: žije. Jiný start: je jistě mrtvý.

Přesně to dělal zámek pracovních stromů v [Majordomu](@/work/prismatic-majordomus.cs.md), a na Macu to bylo špatně.

## Čas startu, který se hýbe

Linux dává každému startu náhodný identifikátor. macOS má hodnotu `kern.boottime` a podle jména to vypadá na totéž. Je to ale čas na hodinách, kdy stroj nastartoval.

Hodiny se opravují. Počítač se probudí ze spánku, zeptá se časového serveru a posune je o zlomek vteřiny. Systém pak čas startu přepočítá, protože „teď minus doba běhu“ dává jiný výsledek. Stroj se nerestartoval, a jeho start má nové jméno.

Pro zámek to znamenalo: start, který mám zapsaný, není ten, který vidím, držitel je tedy mrtvý a já smím převzít. Držitel žil a pracoval. Zámek, který má jediný smysl v tom, že ho drží jeden, drželi dva.

```mermaid
%% title: Jak byl živý držitel prohlášen za mrtvého
%% lead: Na celé této cestě se nic nerestartovalo, jen se opravily hodiny.
flowchart LR
  take[Držitel vezme zámek] --> note[Zapíše pid a čas startu]
  note --> ntp[Oprava hodin]
  ntp --> moved[Čas startu přepočítán]
  moved --> compare{Stejný start?}
  compare -->|ne, text se liší| dead[Držitel prohlášen za mrtvého]
  dead --> two[Dva držitelé]
```

## Identita, ne měření

Tentýž systém nabízí `kern.bootsessionuuid`: náhodnou hodnotu vylosovanou jednou při startu. Neříká, kdy se co stalo. Říká jen, který start to je, a na to jsme se ptali.

Tohle rozlišení stojí za zapamatování. Čas je *měření* něčeho a měření se opravují. Identita je *jméno* a jméno se měnit nesmí. Použít měření jako jméno funguje, dokud někdo měření nezlepší.

Vysvětluje to i vzácnost té chyby. Potřebovala opravu hodin mezi dvěma, kdo sáhnou na stejný zámek, a to se děje hlavně na noteboocích, které spí. Taková porucha se ukáže občas na notebooku a v testech nikdy.

## Staré zámky v šuplíku

Podobná oprava má druhou polovinu, na kterou se snadno zapomene. Zámky z předchozí verze pořád leží na disku a uvnitř mají čas startu. Nový kód ten text nesmí porovnat s identifikátorem, protože by se lišil vždy a každý starý zámek by vypadal opuštěně: tatáž chyba, tentokrát schválně. Starý zámek se proto pozná podle tvaru a posuzuje jen podle čísla procesu.

Ani test pro Mac nevěří tomu, jak jsem si vyložil manuál. Zeptá se na hodnotu systému jeho vlastním příkazem a porovná je.

## Kde hledat dál

Projděte si kód a hledejte identity postavené z času: „jedinečné“ jméno souboru z časového razítka, relaci určenou okamžikem, kdy začala, položku v mezipaměti pojmenovanou datem změny. Každá je jméno, které může změnit něčí oprava hodin.

Opravu nese [commit cb00b23f](https://github.com/korczis/prismatic-majordomus/commit/cb00b23fef32), napsaná je v [Rustu](@/glossary/rust.cs.md).
