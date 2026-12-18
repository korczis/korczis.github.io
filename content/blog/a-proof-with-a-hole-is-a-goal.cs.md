+++
title = "Důkaz s dírou je teprve cíl"
description = "Katalog měl algoritmus za dokázaný, když u něj ležel soubor s důkazem. V některých stálo „sorry“, což v Leanu znamená „doplním později“. Počet klesl."
date = "2026-12-10"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "Testování"]

[extra]
og_title = "Důkaz s dírou je teprve cíl"
og_image = "og/cs-blog-a-proof-with-a-hole-is-a-goal.png"
schema = "post"
terms = ["blog", "lean", "rhai", "rust"]
keywords = ["Věda a vizualizace", "Testování", "Formální ověřování", "Dokazování vět", "Poctivé metriky", "Tomáš Korčák"]
+++
Některé algoritmy v [algoglyphu](@/work/algoglyph.cs.md) mají strojově ověřený důkaz. Tvrzení je zapsané v jazyce [Lean](@/glossary/lean.cs.md) a překladač důkaz přijme, jen když každý krok plyne z předchozích. Nic silnějšího katalog o třídění říct nemůže: ne „zkusili jsme spoustu seznamů“, ale „pro každý seznam“.

Katalog také počítá. Položka je *podložená*, když má spustitelnou verzi i soubor v Leanu, a položky bez nich čekají na seznamu úkolů. Jednoho dne se ukázalo, že ve dvou podložených stojí tohle slovo:

```lean
theorem sort_is_sorted (xs : List Nat) : Sorted (sort xs) := by
  sorry
```

## Velmi zdvořilá díra

`sorry` je v Leanu řádná součást jazyka. Znamená „zatím to přijmi, dokážu to později“. Překladač vypíše varování, ne chybu, a zbytek souboru se dá psát, jako by věta platila. Tak se na dlouhých důkazech pracuje, od osnovy dovnitř.

Soubor tedy existoval, přeložil se a věta v něm měla pěkné jméno. Chyběl jen důkaz.

Naše kontrola se ptala, zda soubor existuje. V den, kdy vznikla, to byla rozumná otázka, protože soubor přibyl jedině s hotovým důkazem. Pak se změnil způsob práce a otázka zůstala.

## Hledat díru

Kontrola teď soubor otevře. Když v něm najde `sorry` nebo příbuzné `admit`, položka podložená není a vrátí se na seznam úkolů, dokud se věta nedokáže. Toho dne se tam vrátily odd-even sort a circle sort. Číslo na stránce kleslo o dvě a začalo být pravdivé.

O tom, jestli je taková kontrola k něčemu, rozhoduje jeden detail. Slovo se může objevit v *komentáři*, třeba „žádné sorry už tu není“, a to díra není. Komentáře se proto nejdřív odstraní, a protože Lean dovoluje komentář uvnitř komentáře, musí se párovat. Prosté hledání v textu by obviňovalo hotové důkazy a kontrolu, která obviňuje nevinné, přestanou lidé poslouchat.

```mermaid
%% title: Kdy se algoritmus počítá za podložený
%% lead: Soubor je dokladem jen tehdy, když říká to, co tvrdí, že říká.
flowchart LR
  entry([Položka katalogu]) --> exec{Běží?}
  exec -.->|ne| todo[Seznam úkolů]
  exec -->|ano| file{Soubor v Leanu?}
  file -.->|ne| todo
  file -->|ano| hole{Má díru?}
  hole -.->|ano| todo
  hole -->|ne| backed[Podložený]
```

## Seznam smí být dlouhý

Oba algoritmy nezmizely. Stojí pod svými jmény na seznamu otevřených cílů, kde je návštěvník vidí. Otevřený cíl podle mě stojí za ukázání. Říká, čemu věříme a co jsme nedokázali, a nikdo si to s tím druhým nesplete.

## Soubory místo skutečností

Jakmile ten vzorec začnete hledat, je všude:

- soubor s testy existuje a všechny testy v něm se přeskakují;
- dokument s pravidly existuje a v jeho třetí části stojí „doplnit“;
- soubor se zálohou existuje a má nula bajtů.

Pokaždé někdo ověří, že soubor je na místě, protože to se ověřuje snadno, a výsledek vydá za skutečnost samu. Když nějaké číslo závisí na existenci souborů, několik jich otevřete. A pak to naučte kontrolu.

Změnu nese [commit b4d921cf](https://github.com/korczis/algoglyph/commit/b4d921cf).
