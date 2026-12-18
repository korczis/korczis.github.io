+++
title = "Sestavení, které nikdo netestoval"
description = "Na notebooku prošlo všech 190 testů a první hlídané nasazení web odmítlo. Různé verze jednoho nástroje stavěly různé weby."
date = "2026-11-30"
template = "post.html"

[taxonomies]
tags = ["Web", "Testování", "Zola"]

[extra]
og_title = "Sestavení, které nikdo netestoval"
og_image = "og/cs-blog-the-build-nobody-tested.png"
schema = "post"
terms = ["blog", "zola", "github-actions", "static-site-generator", "git"]
keywords = ["Web", "Testování", "Zola", "Připnutí verze", "Reprodukovatelné sestavení", "Průběžné nasazování", "Tomáš Korčák"]
+++
Web [jedné malé hospody](@/work/u-tygra.cs.md) dostal první pořádnou sadu kontrol kvality: 190 testů ve skutečném prohlížeči, přístupnost, bezpečnostní pravidla a nasazení, které čeká, až bude všechno zelené. Lokálně vše prošlo. Pak se rozběhla první pipeline a sestavení skončilo syntaktickou chybou v šabloně.

Ta šablona se ten den sestavila mnohokrát. Žádnou syntaktickou chybu neměla.

## Dva nástroje se stejným jménem

Web generuje [Zola](@/glossary/zola.cs.md). Na notebooku byla ve verzi 0.23.4, kterou tam kdysi dosadil správce balíčků. V pipeline byla 0.22.1, zapsaná v souboru workflow už dávno. Šablona slovníku použila zápis mapy, kterému novější verze rozumí a starší ho neumí přečíst.

Tentokrát to skončilo hlasitě, a to bylo štěstí. Výstup dvou verzí generátoru se může stejně dobře lišit *potichu*: jiné pořadí článků, jiný zápis speciálního znaku, kanál, kterému chybí jedno pole. Testy pak popisují jeden web a návštěvníci dostanou druhý.

## Co kontroly udělaly a co ne

Nenasadilo se nic. Kontroly stály před nasazením, sestavení selhalo a návštěvníkům zůstala předchozí verze. Od toho tam jsou.

Důležitější zjištění se ale týkalo těch 190 zelených testů. Byla to pravdivá tvrzení o sestavení, které se nikdy nemělo zveřejnit. *Otestované* a *nasazené* byly dvě různé věci se stejným číslem commitu.

```mermaid
%% title: Jedna verze pro všechny
%% lead: Verze stojí v jediném souboru a čte ji všechno, co web staví.
flowchart LR
  pin[(.zola-version)] --> hook[Hook před commitem]
  pin --> tests[Testy v CI]
  pin --> pages[Nasazení na GitHub Pages]
  pin --> mirror[Nasazení zrcadla na GitLabu]
  hook -.->|lokálně jiná verze| refused[Commit odmítnut]
```

## Jeden soubor

Verze teď bydlí v souboru `.zola-version`, ve kterém nic jiného není. Čte ho každá úloha a žádná neuvádí vlastní číslo:

```yaml
- name: Zola version (.zola-version, the one tests ran on)
  run: echo "ZOLA_VERSION=$(cat .zola-version)" >> "$GITHUB_ENV"
```

Tím jsou pokryté servery. Nebezpečnější polovinou je notebook, protože ten správce balíčků aktualizuje bez ptaní. Hook, který běží před každým commitem, proto porovná místní verzi se souborem, a když se liší, commit odmítne a řekne, kterou verzi našel a kterou čekal.

Hook se vyzkoušel oběma směry: se správnou verzí commit pustí, se špatnou ne. Kontrola, která zatím vždycky řekla ano, vyzkoušená není.

## Z aktualizace je událost

O pevné verzi se říká, že věci nechává zestárnout. Vidím to opačně. Dřív se notebook aktualizoval náhodou a server nikdy. Teď je aktualizace změna jediného řádku, která projde všemi testy, má datum i autora a dá se vrátit.

Totéž platí pro všechno, co tvaruje výstup: běhové prostředí jazyka, překladač CSS, prohlížeč, ve kterém testy běží. U každého se zeptejte, kde je jeho verze zapsaná a kolikrát. Zní-li odpověď „na třech místech“, už se liší, nebo brzy budou.

Změnu nese [commit d0ae9c9](https://github.com/korczis/u-tygra/commit/d0ae9c9). Pipeline běží v [GitHub Actions](@/glossary/github-actions.cs.md) a na GitLabu.
