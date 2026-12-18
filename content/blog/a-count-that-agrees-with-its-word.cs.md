+++
title = "Počet, který ladí se svým slovem"
description = "Generovaná stránka jednou splete tvar slova za číslem. Kontrola nad sestaveným webem čte text jako čtenář a takovou větu odmítne, česky i anglicky."
date = "2026-11-19"
template = "post.html"

[taxonomies]
tags = ["Web", "JavaScript", "Testování"]

[extra]
og_title = "Počet, který ladí se svým slovem"
og_image = "og/cs-blog-a-count-that-agrees-with-its-word.png"
schema = "post"
terms = ["blog", "i18n", "static-site-generator", "nodejs"]
keywords = ["Web", "JavaScript", "Testování", "Tvary množného čísla", "Shoda s číslovkou", "Lokalizace", "Tomáš Korčák"]
+++
Každé číslo na tomto webu se čte z dat při sestavení stránky. Čísla jsou díky tomu poctivá, ale věty křehké. Šablona `{n} stránek` zní dobře u sedmi a špatně v den, kdy má projekt právě jednu. Nikdo nic neupravil, nikdo nic neschvaloval, a chyba je venku.

V angličtině to bolí málo. V češtině víc, protože podstatné jméno má tři tvary: *1 stránka*, *3 stránky*, *7 stránek*. A když vazbu řídí předložka, tvar se mění znovu: *ze 3 stránek* je správně, samotné *3 stránek* není.

## Kontrolovat stránku, ne šablonu

První nápad je kontrolovat překladové řetězce. Většinu případů mine, protože věta vzniká až v šabloně: počet přijde odjinud než podstatné jméno a jedno z nich obaluje odkaz. To, co vidí čtenář, existuje jen v sestaveném HTML, a proto kontrola čte právě to.

Odstraní skripty, styly a kód, ukončí frázi na konci každého odkazu, buňky a tlačítka a pak hledá číslo, za kterým stojí slovo:

- v angličtině `1` a za ní množné číslo;
- v češtině `1` a za ní genitiv nebo lokál množného čísla;
- v češtině dvě až čtyři a za nimi genitiv množného čísla, pokud ho nevysvětluje předložka před číslem.

Žádný slovník, žádný rozbor věty. České genitivy množného čísla většinou končí na *-ů*, *-ých* nebo *-ích* a výjimky pokryje seznam předložek. Lingvista by našel slova, která kontrola mine. Všechna znát nemusí: kontrola, která si je jistá tím, co odmítá, má větší cenu než ta, která hádá.

## Co bylo potřeba vynechat

Nejvíc práce daly výjimky, protože falešný poplach naučí lidi kontrolu ignorovat.

- Verze, datum ani desetinné číslo nejsou počtem následujícího slova.
- V oblaku štítků stojí „Arduino 1“ hned vedle „astronomers 1“. Číslo patří ke slovu nalevo, takže odkaz musí frázi ukončit.
- Předmět commitu citovaný na stránce je cizí text. Web citace neopravuje, citovaný prvek je proto označený jako doslovný a přeskočí se.
- Angličtina má spoustu slov, která končí na *s* a množná nejsou: *status*, *process*, *analysis*.

## Dvě cesty k opravě

Hlášení jmenuje obě. Buď řetězec dostane tvary pro jednotlivé počty, každý pod vlastním klíčem, nebo se věta napíše tak, aby tvar na čísle nezávisel: „Stránky, které na tom staví: 1“ platí pro každou hodnotu.

Ta druhá bývá lepší. Je kratší, přeloží se bez tabulky tvarů a nerozbije se, když se data změní, což je přesně ta porucha, kvůli které kontrola vznikla.

Obecnější poučení je o tom, kde testovat. Šablona je správná nebo špatná jen společně s daty, která ji naplní, a ta se tu mění každý den. Proto kontrola běží nad výstupem, při každém sestavení, proti číslům, jaká ten den zrovna jsou.

Kontrolu přidal [commit cd94bf50](https://github.com/korczis/korczis.github.io/commit/cd94bf50) [tohoto webu](@/work/korczis-github-io.cs.md). Patří do stejné rodiny jako ostatní kontroly [internacionalizace](@/glossary/i18n.cs.md): každý text existuje v obou jazycích a v obou se čte, jako by ho psal člověk.
