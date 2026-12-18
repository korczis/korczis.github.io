+++
title = "Bludiště, které se zfiltrovalo k zastavení"
description = "Wilsonův algoritmus losuje každé možné bludiště se stejnou šancí. Jeden úhledný řádek ho na milionu políček zadusil a stačilo jednou zamíchat."
date = "2026-12-16"
template = "post.html"

[taxonomies]
tags = ["Věda a vizualizace", "Rust"]

[extra]
og_title = "Bludiště, které se zfiltrovalo k zastavení"
og_image = "og/cs-blog-the-maze-that-filtered-itself-slow.png"
schema = "post"
terms = ["blog", "rust", "rand", "monte-carlo-simulation"]
keywords = ["Věda a vizualizace", "Rust", "Wilsonův algoritmus", "Náhodná kostra grafu", "Složitost", "Tomáš Korčák"]
+++
Většina generátorů bludišť má rukopis. Některé milují dlouhé chodby, jiné spoustu krátkých slepých uliček a po chvíli poznáte, který program bludiště kreslil.

Wilsonův algoritmus žádný nemá. Vybírá se stejnou pravděpodobností ze *všech* dokonalých bludišť, která se do mřížky vejdou. Matematici výsledku říkají rovnoměrně náhodná kostra grafu. [maze-rs](@/work/maze-rs.cs.md) ho má mezi svými generátory a na malé bludiště stačil. Řekněte si o tisíc krát tisíc a můžete jít vařit večeři.

## Jak funguje

Vložte do bludiště jedno políčko. Potom opakujte:

1. Vyberte políčko, které v bludišti ještě není.
2. Jděte z něj náhodně, dokud na bludiště nenarazíte. Když zkřížíte vlastní cestu, smyčku odstřihněte.
3. Cestu přidejte k bludišti.

Pomalý je začátek, protože náhodné procházce dlouho trvá, než najde jediné políčko. To je vlastnost metody. Jenže naše pomalost byla na *konci*, když už bylo skoro hotovo.

## Úhledný řádek

První krok byl napsaný tak, jak se nabízí. Držet seznam zbývajících políček, jedno náhodně vybrat a po procházce odfiltrovat ta, která právě přibyla:

```rust
remaining.retain(|cell| !in_maze(cell));
```

Je to čitelné a správné. A po každé procházce to projde celý seznam. Ke konci přidá procházka jedno dvě políčka a program kvůli nim prohlédne všechno, co zbývá. U milionu políček jsou těch procházek statisíce. Vynásobte to a máte svou večeři.

## Jednou zamíchat

Oprava spočívá v tom, že se na začátku zamíchají všechna políčka a pak se po řadě procházejí a ta, která už v bludišti jsou, se přeskočí. Na každé se sáhne jednou. Celá evidence stojí tolik, co dřív jediné filtrování.

Je to ale pořád Wilsonův algoritmus? Dřív se další začátek losoval z toho, co zbývá. Teď je pořadí dané předem. Kdyby na něm výsledek závisel, vyměnili bychom pomalý a spravedlivý generátor za rychlý s rukopisem.

Nezávisí. Důkaz Wilsonova algoritmu platí pro *libovolné* pořadí začátků, stačilo by i od prvního k poslednímu. Náhoda, na které záleží, je v krocích procházky. Podle pocitu bych si na tu změnu netroufl, protože drobné zkreslení v bludišti není vidět. Můžete se jich podívat na tisíc a nevšimnete si ničeho.

## Totéž bludiště znovu

Týž den dostaly generátory semínko. S `--seed 42` dostanete vždy stejné bludiště, na každé platformě, protože generátor náhody pod ním, ChaCha8, je definovaný do posledního bitu.

Zní to jako hračka a je to opak. Když někdo nahlásí, že je bludiště rozbité, semínko je celé hlášení chyby. A když přepisujete smyčku, dovolí vám semínko výsledek porovnat, místo abyste ho obdivovali.

## Kde se to schovává jinde

Hledejte `filter` nebo `retain` uvnitř smyčky. Jeden průchod je levný. Jeden průchod na každý krok je kvadratický a na zkušebních datech si ho nevšimnete, protože deset tisíc na druhou se pořád vejde do pauzy na kávu.

Změny nesou [commit 75fc3d5](https://github.com/korczis/maze-rs/commit/75fc3d5) a [commit 0209789](https://github.com/korczis/maze-rs/commit/0209789), napsané jsou v [Rustu](@/glossary/rust.cs.md).
