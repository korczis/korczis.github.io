+++
title = "Agenti, kteří nechávají záznamy, ne zprávy"
description = "Několika agentům v jednom repozitáři chat nestačí. Typované a podepsané záznamy s autorem, revizí a platností říkají, co z toho ještě platí."
date = "2026-11-20"
template = "post.html"

[taxonomies]
tags = ["Inženýrství AI", "Majordomus", "Rust"]

[extra]
og_title = "Agenti, kteří nechávají záznamy, ne zprávy"
og_image = "og/cs-blog-agents-that-leave-records.png"
schema = "post"
terms = ["blog", "majordomus", "ai-agent", "orchestration", "audit-trail", "rust", "mcp"]
keywords = ["Inženýrství AI", "Majordomus", "Rust", "Koordinace agentů", "Compare-and-swap", "Sdílená nástěnka", "Tomáš Korčák"]
+++
Pusťte do jednoho repozitáře dva [AI agenty](@/glossary/ai-agent.cs.md) a brzy si budou chtít něco sdělit. „Myslím, že příčinou je timeout.“ „Beru si instalátor.“ „Stojím, dokud nevyjde release.“ Nabízí se nástěnka se zprávami a jedno odpoledne funguje.

Večer se přidá někdo další a čte nástěnku od začátku. Které z těch vět ještě platí? Hypotézu mohla o hodinu později vyvrátit zpráva, která se o ní ani nezmiňuje. Překážka už mohla zmizet. Zpráva říká, co si někdo kdysi myslel. Přestat platit neumí.

## Záznam má typ

V [Majordomu](@/work/prismatic-majordomus.cs.md) se z věcí, přes které se agenti domlouvají, staly záznamy. Druhů je sedm: pozorování, hypotéza, plán, rozhodnutí, překážka, předání a výsledek. Každý nese úkol a cesty, kterých se týká, stav, zdroje, o které se opírá, i s jejich verzemi, platnost, číslo revize a případně záznam, který nahrazuje.

To stačí k odvození všeho, co čtenář potřebuje. Záznam, jehož zdroj se mezitím změnil, je zastaralý a řekne proč. Nahrazený záznam ukazuje na svého nástupce. Dva záznamy, které tvrdí opak, se ukážou jako konflikt, ne jako dva odstavce obrazovku od sebe.

```mermaid
%% title: Život koordinačního záznamu
%% lead: Zápis se přijme, nebo odmítne; co vidí čtenář, se odvozuje z celého žurnálu a nikdy se neukládá ručně.
flowchart LR
  agent([Agent zapíše záznam]) --> admit{Přijetí}
  admit -.->|stará revize, cizí autor, chybějící doklad| refused[Odmítnuto s důvodem]
  admit -->|přijato| journal[(Podepsaný žurnál)]
  journal --> fold[Složení stavu]
  fold --> current[Platné záznamy]
  fold --> stale[Zastaralé, s důvodem]
  fold --> conflict[Konflikty]
```

## Upravuje jen autor

Záznam patří relaci, která ho napsala. Autor ho smí upravit, ale jen na té revizi, kterou naposledy četl. Je to staré dobré compare-and-swap: pokud se záznam mezitím změnil, zápis se odmítne a autor se musí podívat znovu. Všichni ostatní ho mohou jen nahradit vlastním záznamem.

Vypadá to přísně, ale odstraní to nejhorší poruchu sdílených poznámek, kdy dva upravují stejný řádek a ten pomalejší potichu vyhraje.

Pozornost si zasloužila i opakování. Agent, kterému spadlo spojení, pošle stejný zápis znovu. Žurnál odpoví prvním zápisem a druhý nevytvoří, takže z nespolehlivé sítě nevzniknou zdvojená rozhodnutí.

## Žádné druhé úložiště

Druhou možností byla samostatná nástěnka s vlastním úložištěm. Prohrála, protože síť strojů už žurnál měla: podepsaný, replikovaný mezi stroji a skládaný do aktuálního stavu. Záznam je v něm jen další druh události. Starší verze, které ho neznají, ho předají dál beze změny.

Týž den přibyla ještě jedna věc. Záznam má volný text a lidé i agenti do volného textu vkládají všechno možné. Příkaz s tokenem by se podepsal a rozeslal na každý stroj. Text proto projde odstraněním tajných údajů ještě před přijetím, protože po podpisu už je pozdě.

## Co jsem si odnesl

Za zapamatování stojí otázka, jestli daná věc může přestat platit. Pokud ano, není to zpráva. Dejte jí autora, způsob, jak ji nahradit, a datum, a na otázku „platí to ještě?“ odpoví program.

Změnu přinesl [commit 92b817ca](https://github.com/korczis/prismatic-majordomus/commit/92b817cabd60), [odstranění tajných údajů](https://github.com/korczis/prismatic-majordomus/commit/b127de10b342) přibylo týž den.
