+++
title = "Vlastnost, na kterou nikdo nečekal"
description = "Každý článek si tu kreslí obrázek z vlastního textu. Testy vlastností prošly hned napoprvé a s nimi i většina schválně vložených chyb."
date = "2026-12-25"
template = "post.html"

[taxonomies]
tags = ["Testování", "JavaScript", "Web"]

[extra]
og_title = "Vlastnost, na kterou nikdo nečekal"
og_image = "og/cs-blog-the-property-nobody-waited-for.png"
schema = "post"
terms = ["blog", "javascript"]
keywords = ["Testování", "JavaScript", "Web", "Tomáš Korčák"]
+++
[Test vlastností](https://fast-check.dev/) neověřuje jeden příklad. Vysloví něco, co musí platit pro každý vstup, a generátor se to pak snaží vyvrátit na stovkách vstupů. Když projdou všechny, výroku uvěříte. A právě o té víře je tenhle článek.

## Obrázek, který nikdo nekreslí

Každý článek na tomto blogu má teď obrázek z vlastního textu. Má-li v sobě vývojový diagram, je obrázkem ten diagram. Jinak je to první tabulka, první ukázka kódu, nebo osnova, kde je každý oddíl tak dlouhý, jaký má podíl na počtu slov. Změní se text a obrázek se změní s ním.

Předtím měl obrázek také každý článek a pokaždé to byl jiný soubor. Na všech ale byla stejná kresba okna s několika sloupci, jejichž výšku určovaly číslice data. Kontrola porovnávala soubory, takže byla spokojená.

Kresba od programu potřebuje pravidla, která program umí ověřit. Záleželo mi na třech:

- nic se nekreslí mimo plochu;
- popisek nikdy není uříznutý;
- sloupec je tak dlouhý, jak velké je jeho číslo.

To jsou vlastnosti, a tak jsem je jako vlastnosti zapsal, nad vygenerovanými články s podivnými slovy, dlouhými popisky a zápornými čísly.

## Hned zelené

Prošly napoprvé. Kód, který sází text do rámečků, napoprvé nefunguje, takže jsem tomu nevěřil a vložil tři chyby, na každé pravidlo jednu.

| Vložená chyba | Předtím | Potom |
| --- | --- | --- |
| Uzly širší než obrázek | prošla | odmítnuta |
| Uříznuté popisky | prošla | odmítnuta |
| Sloupec dlouhý jako odmocnina čísla | odmítnuta | odmítnuta |

Dvě ze tří prošly. Třetí se zachytila jen proto, že stejný test měl vedle vlastnosti i obyčejné porovnání.

## Slib není odpověď

Knihovna přešla na novou hlavní verzi a funkce, která vlastnost ověřuje, v ní odpovídá *příslibem*. Volání se vrátí hned a verdikt přijde až potom. Moje testy ji zavolaly a nepočkaly, takže každý skončil dřív, než se cokoli rozhodlo.

```javascript
check(property);        // položí otázku a odpověď zahodí
await check(property);  // na odpověď počká
```

Je to jedno slovo. Žádná chyba, žádné varování, jen řada zelených fajfek.

S tím slovem správný kód prošel dál a všechny tři chyby byly odmítnuty, každá testem, který ji pojmenuje.

## Otestovat test a nechat to tam

Bylo by snadné slovo doplnit a jít dál. Kdo tu bude psát další vlastnost, zapomene na něj stejně jako já, a tak sada začíná výrokem, který neplatí: každé číslo je menší než nula. Kdyby někdy prošel, celá sada spí. Druhý řádek odmítne každou vlastnost, na kterou se nečeká.

Tohle bych udělal dřív, než uvěřím jakémukoli novému druhu testu. Schválně rozbijte věc, kterou hlídá, a podívejte se, jestli zčervená. Test, který jste viděli jen zelený, vám zatím nic neřekl.

Zopakovat si to můžete v [lekci akademie](@/academy/property-that-bites.cs.md): zapněte chybu, vynechejte await a sledujte, jak test projde.

Změna je [commit 48f3e471](https://github.com/korczis/korczis.github.io/commit/48f3e471). Přidává obrázky, jejich kontroly a pravidlo, které je na tomto webu v [Zole](@/glossary/zola.cs.md) drží.
