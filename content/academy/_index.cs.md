+++
title = "Akademie"
description = "Krátké lekce o tom, jak se tento web sám kontroluje. Každá má živou ukázku, kód přímo z repozitáře a úkoly s odpověďmi."
template = "academy.html"
page_template = "lesson.html"
sort_by = "weight"

[extra]
og_title = "Akademie: lekce o softwaru, který se sám kontroluje, s živými ukázkami"
og_image = "og/cs-academy.png"
schema = "collection"
terms = ["markdown", "javascript", "rust", "rhai", "webassembly", "lean"]
keywords = ["Akademie", "Tutoriály", "Testování vlastností", "Rust", "WebAssembly", "Lean", "Tomáš Korčák"]
article_title = "Jak lekce zůstávají pravdivé"
+++
Tutoriál začne stárnout v den, kdy vyjde. Kód jde dál, stránka drží starou verzi a zjistí to až čtenář. Tyto lekce jsou postavené tak, aby se to nemohlo stát potichu.

**Kód se neopisuje.** Lekce uvádí soubor a řádek, kde blok začíná, a [skript](https://github.com/korczis/korczis.github.io/blob/master/scripts/build-academy.mjs) ho tam zapíše. Když se soubor změní a lekce ne, sestavení se zastaví. Zastaví se i tehdy, když vás lekce posílá spustit příkaz nebo otevřít soubor, který už neexistuje.

**Ukázka je skutečná věc.** Na stránce si zkoušíte modul, kterým se tento web staví a kontroluje, jen zabalený pro váš prohlížeč. Nic se nikam neposílá a není to záznam.

**Každý úkol má odpověď.** Nejdřív zkuste, pak otevřete. Úkoly jsou vybrané tak, aby je ukázka rozhodla.

## Pro koho to je

Píšete software a přečtete [JavaScript](@/glossary/javascript.cs.md). Třetí lekce přidává [Rust](@/glossary/rust.cs.md), [Rhai](@/glossary/rhai.cs.md) a [Lean](@/glossary/lean.cs.md). Znát je nemusíte, každý se vysvětlí tam, kde se objeví. Napoprvé jděte popořadě: každá lekce končí otázkou, na kterou odpovídá ta další.

## Co je spojuje

Jedna myšlenka ve čtyřech velikostech. Nejdřív soubor, který vzniká ze svého zdroje, ne ručně. Potom test, který jste viděli selhat. Potom pravidlo, jehož význam je dokázaný, ne jen vyzkoušený. A nakonec způsob, jak takové pravidlo zavést v projektu, který ho zatím nesplňuje.

| Lekce | Vyzkoušíte | Pak můžete říct |
| --- | --- | --- |
| Obrázek, který nikdo nekreslí | text, ze kterého vznikne jeho obrázek | tento soubor nemůže zastarat |
| Test, který umí selhat | chybu, kterou test mine, dokud nezačne čekat | viděl jsem tuto kontrolu odmítnout |
| Práh, který se dá dokázat | měření stránky podle pravidel, která si změníte | vím, co to číslo znamená |
| Seznam, který se jen zkracuje | starý dluh, který brána nechá klesat a nikdy růst | toto pravidlo platí ode dneška |

[Blog](@/blog/_index.cs.md) vypráví, co se cestou pokazilo, [stránka o kvalitě](@/quality.cs.md) ukazuje každou kontrolu s jejím posledním výsledkem a [rozhraní](@/interfaces.cs.md) podávají stejná data programu.

Našli jste chybu? Pod každou lekcí je odkaz na její zdroj a oprava je vítaná jako [issue](https://github.com/korczis/korczis.github.io/issues).
