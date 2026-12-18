+++
title = "Jeden špatný bit udělá dva"
description = "Stanice na FM posílají vedle hudby pramínek dat se svým jménem. Chyby v něm chodí po sousedních dvojicích a dekodér, který to ví, ztratí mnohem méně."
date = "2026-12-14"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "Rust"]

[extra]
og_title = "Jeden špatný bit udělá dvojici"
og_image = "og/cs-blog-one-wrong-bit-makes-two.png"
schema = "post"
terms = ["blog", "software-defined-radio", "rust", "webassembly"]
keywords = ["Věda a vizualizace", "Rust", "RDS", "Oprava chyb", "Diferenciální kódování", "Tomáš Korčák"]
+++
Autorádio ukazuje jméno stanice. To jméno cestuje s hudbou na tiché nosné 57 kHz, vysoko nad vším, co je slyšet. Systém se jmenuje RDS, pochází z osmdesátých let a posílá 1187,5 bitu za vteřinu, zhruba jako tehdejší modem.

S levným softwarovým rádiem ho přijmete sami. Dekodér v [algoglyphu](@/work/algoglyph.cs.md) to uměl, dokud nepotkal slabou stanici. Na jedné bylo vadných šedesát z asi 450 bloků.

## Blok, který kontroluje sám sebe

Data chodí v blocích po 26 bitech: 16 nese zprávu a 10 kontrolu. Kontrolní bity jsou zbytek po dělení pevným polynomem, takže přijímač může dělit znovu a podívat se. Vyjde-li očekávaný zbytek, blok je v pořádku.

Když nevyjde, říká zbytek víc než „ne“. Závisí jen na tom, *které bity byly špatně*, ne na zprávě. Takovému zbytku se říká syndrom. Sestavte si tabulku syndromů pravděpodobných chyb a můžete v ní hledat a bity překlopit zpátky.

Které chyby jsou pravděpodobné? Nabízí se jeden špatný bit. Nabízená odpověď je špatně.

## Odkud se bere ten druhý

RDS neposílá bity samotné. Posílá, jestli se bit od minulého *změnil*, aby přijímač nemusel vědět, kterou stranou nahoru signál je. Praktický trik z doby jednoduchých přijímačů.

Má to důsledek. Přijímač porovnává každý přijatý bit s předchozím. Když se cestou poškodí jediný, použijí ho dvě porovnání: s předchůdcem a s následníkem. Špatně vyjdou obě.

```text
vysláno      1 0 0 1 1 0
přijato      1 0 1 1 1 0     jeden bit poškozen
dekódováno   . 1 1 0 0 1     dva se liší
správně      . 1 0 1 0 1     od správné odpovědi
```

Osamělý špatný bit se tedy prakticky nevyskytuje. Nejběžnější chybou v éteru je *dvojice* sousedů. Dekodér, který opravuje jednotlivé bity, je připravený na chybu, které samo kódování brání.

Vzorů s jedním nebo dvěma sousedními bity je v bloku o 26 bitech 51: 26 jednotlivých a 25 dvojic. Dekodér je teď zná všechny.

## Cena pomoci

Oprava se může i splést. Když jsou poškozené tři bity, syndrom se občas náhodou trefí do jednoho z těch 51 a blok se „opraví“ na nesmysl. V testu je to asi 5 % takových bloků. Opravené bloky se proto počítají zvlášť, aby bylo vidět, kolik z výsledku se přijalo a kolik dovodilo.

Příliš důvěřivý byl i začátek. V čistém šumu dřív nebo později přijde blok, jehož zbytek náhodou sedí, a dekodér ohlásil stanici. Teď počká na druhý blok, přesně tam, kde ho první předpovídá.

## V éteru

Deset vteřin na každé stanici, před změnou a po ní:

| Stanice | Vadné bloky dřív | Teď |
| --- | --- | --- |
| první | 60 | 1 |
| druhá | 172 | 40 |
| třetí | 22 | 0 |

Další dvě frekvence dřív hlásily stanici s 90 % chyb. Žádné RDS na nich není a dekodér to teď také řekne.

Opravujete-li chyby v čemkoli, zjistěte nejdřív, jak jedna porucha vypadá, než dorazí k vám. Mezi příčinou a vaší tabulkou obvykle stojí něco, co ji znásobí.

Změnu nese [commit 93fff5de](https://github.com/korczis/algoglyph/commit/93fff5de). Přijímačem je [softwarově definované rádio](@/glossary/software-defined-radio.cs.md) a stejný kód v [Rustu](@/glossary/rust.cs.md) dekóduje i v prohlížeči.
