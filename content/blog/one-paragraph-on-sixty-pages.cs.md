+++
title = "Jeden odstavec na šedesáti stránkách"
description = "Webová příručka opakovala 94 odstavců napříč stránkami. Přesun každého do jedné sdílené šablony nesměl na žádné stránce změnit ani bajt."
date = "2026-11-22"
template = "post.html"

[taxonomies]
tags = ["Znalosti", "Python"]

[extra]
og_title = "Jeden odstavec na mnoha stránkách"
og_image = "og/cs-blog-one-paragraph-on-sixty-pages.png"
schema = "post"
terms = ["blog", "zola", "tera", "markdown", "static-site-generator"]
keywords = ["Znalosti", "Duplicitní obsah", "Refaktoring obsahu", "Šablony", "Tomáš Korčák"]
+++
Spravuji příručku o několika stech stránkách, která popisuje manipulativní techniky a způsoby, jak je rozpoznat. Stránky jedné rodiny sdílejí rámec: co je to za rodinu, čím se liší od sousedních, komu je text určen. Časem se ten rámec začal kopírovat.

Kontrola to spočítala: 94 odstavců, které stály na třech a více stránkách, 1 271 výskytů na 252 stránkách. Jeden z nich byl na šedesáti.

## Nejdřív otázka pro redakci

Duplicita není automaticky chyba. Některé z těch odstavců nesly nejdůležitější větu celé knihy, totiž že text nemá operační použití a slouží jen k rozpoznání a obraně. Čtenář z vyhledávače přistane uprostřed knihy a potřebuje ji vidět právě tam.

To nástroj nerozhodne. Ten spočítal a vybrat jsem musel já, s čísly před sebou: má rámec žít na jedné stránce, na kterou se odkáže, nebo zůstat všude, ale z jednoho zdroje? Nechal jsem ho všude. Čtenář má stejnou stránku a správce jediné místo k úpravě.

Na pořadí záleží. Kontrola umí opakování změřit, ale neví, které opakování je služba.

## Důkaz po bajtech

Přesunout tisíc pasáží ručně znamená tisíc příležitostí změnit slovo, a v téhle knize na slovech záleží. Dělá to tedy skript, v pevném pořadí:

1. Vezme přesně ty bloky, které kontrola účtuje. Ničeho jiného se nedotkne.
2. Každý blok zapíše do sdílené šablony tak, jak stál.
3. Na každé stránce, která ho nesla, vloží na jeho místo odkaz na šablonu.
4. Každou stránku v paměti znovu rozvine a porovná s původní.

Čtvrtý krok je celá pointa. Nic se nezapíše, dokud se **každá** stránka nerozvine zpět do předchozího textu, bajt po bajtu. Druhé spuštění už nemá co dělat.

Porovnání napoprvé selhalo, a ne kvůli textu. [Tera](@/glossary/tera.cs.md), šablonovací jazyk generátoru [Zola](@/glossary/zola.cs.md), dovoluje komentáři spolknout okolní bílé znaky, a moje rozvíjení to neumělo. Stránka podle skriptu a stránka podle generátoru se lišily o prázdné řádky. Jakmile se rozvíjení tohle pravidlo naučilo, byl důkaz přesný. Jinak bych musel napsat „shodné až na bílé znaky“, a právě v takové výjimce se skutečné změny schovávají.

## Co nástroj odmítl

Některé bloky vypadaly stejně a stejné nebyly: každý obsahoval kód své vlastní stránky. Ty skript nechá být a vypíše je. Kód by šlo předat jako parametr, jenže sdílený text by pak měl díru a kdo by četl šablonu, musel by hádat, co do ní patří. Ty zůstávají člověku.

## Kdy se to hodí

Postup sedí na každou větší sadu dokumentů, kde je formulace závazkem: podmínky, produktové listy, bezpečnostní upozornění.

- Opakování ať najde program, a jestli tam patří, ať rozhodne člověk.
- Text přesouvejte strojově a dokažte, že se pro čtenáře nic nepohnulo.
- Co nepasuje, vypište, a neohýbejte to, dokud to nepasuje.

Nástroj přinesl [commit f601b1a5](https://github.com/korczis/kompendium-epistemicke-anihilace/commit/f601b1a5) [Kompendia](@/work/kompendium-epistemicke-anihilace.cs.md).
