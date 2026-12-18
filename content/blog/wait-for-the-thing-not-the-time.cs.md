+++
title = "Čekejte na věc, ne na čas"
description = "„Počkej 300 ms“ je v testu prohlížeče odhad cizího počítače. Pevné pauzy se změnily v otázky na stránku a dluh smí už jen klesat."
date = "2026-12-13"
template = "post.html"

[taxonomies]
tags = ["Testování", "JavaScript"]

[extra]
og_title = "Čekejte na věc, ne na čas"
og_image = "og/cs-blog-wait-for-the-thing-not-the-time.png"
schema = "post"
terms = ["blog", "playwright", "web-audio", "javascript"]
keywords = ["Testování", "JavaScript", "Nestabilní testy", "Čekání na podmínku", "Technický dluh", "Tomáš Korčák"]
+++
V každé sadě testů pro prohlížeč je řádek podobný tomuhle:

```javascript
await page.click('#play');
await page.waitForTimeout(300);
expect(await level()).toBeGreaterThan(0);
```

Někdo to kdysi sledoval a viděl, že zvuk naběhne asi za 200 milisekund. Sto přidal pro jistotu. Na jeho počítači to od té doby funguje.

Test říká „po 300 ms je slyšet zvuk“. Myslí tím „po stisku přehrávání je slyšet zvuk“. Rozdíl se ukáže na vytíženém sestavovacím serveru, kde 300 ms nestačí a test selže, přestože je program v pořádku. Lidé se naučí mačkat *spustit znovu*. Od té chvíle červený výsledek nic neznamená a to je ta skutečná škoda.

## Zeptat se, na co čekáte

V [Oscille](@/work/oscilla.cs.md), laboratoři akustiky v prohlížeči, zmizelo za jeden den dvacet takových pauz. Mechanická práce to není. U každé musíte odpovědět, *na co* čekala, a odpovědí je skoro vždy to, co kontroluje další řádek:

| Co pauza zakrývala | Na co test čeká teď |
| --- | --- |
| Otevření hlubokého odkazu | na oznámení, které stránka vydá |
| Přepnutí na světlý motiv | na motiv a konec barevných přechodů |
| Návrat v historii | na pracoviště, které jmenuje adresa |
| Nové načtení | na načtený dokument |
| Spuštění tónu | na tón, který zní |

Takové čekání skončí ve chvíli, kdy podmínka platí, takže na rychlém počítači se test *zrychlí*. Na pomalém čeká, jak dlouho musí, až do štědrého limitu, protože jeho dosažení teď opravdu znamená poruchu.

## Když jde právě o čas

Některé pauzy byly správně. Měření, které má zmrazit obraz v půlce, nějakou „půlku“ potřebuje. Pomlka v melodii musí nějak dlouho trvat.

Ale čí čas? Zvukové jádro má vlastní hodiny, které pohání zvuková karta. Test používal hodiny časovačů prohlížeče a ty se na vytíženém počítači zpožďují. Obojí se rozchází a test pak měří ten rozchod. Tato čekání se proto přesunula na zvukové hodiny: dokud zvuk nepostoupí o tolik a tolik, ať to venku trvá jakkoli dlouho.

Tohle pravidlo by mě předem nenapadlo. Potřebuje-li test dobu trvání, ať si ji vezme z hodin toho, co zkouší.

## Dluh, který umí jen klesat

Podobných nálezů bylo v celé sadě 212. Nikdo neopraví 212 věcí za odpoledne a kontrolu, která 212krát selže, do večera někdo vypne.

Existuje tedy soubor s aktuálním počtem pro každý testovací soubor. Nová pauza sestavení shodí. Stará se toleruje, a jakmile zmizí, musí zmizet i její záznam, aby číslo nemohlo potichu zase vyrůst. Jedna změna ho ten den snížila z 212 na 206 a jiná, na vlastní větvi, z 212 na 189.

Je to nejméně hrdinský způsob, jak zacházet s dluhem, a jediný, který jsem viděl fungovat: nejdřív zastavit růst a splácet pokaždé, když v tom souboru stejně jste.

Změny nesou [commit c5991fc9](https://github.com/korczis/oscilla/commit/c5991fc94) a [commit 57f551e1](https://github.com/korczis/oscilla/commit/57f551e14). Sada běží v [Playwrightu](@/glossary/playwright.cs.md).
