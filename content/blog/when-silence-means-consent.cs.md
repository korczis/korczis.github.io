+++
title = "Kdy mlčení znamená souhlas a kdy ne"
description = "Agenti hodinu čekali na kolegu, který neodpovídal, a vlastník musel příkaz opakovat. Nové pravidlo přesně říká, o čem smí rozhodnout mlčení."
date = "2026-12-05"
template = "post.html"

[taxonomies]
tags = ["Inženýrství AI", "Majordomus"]

[extra]
og_title = "Kdy mlčení znamená souhlas a kdy ne"
og_image = "og/cs-blog-when-silence-means-consent.png"
schema = "post"
terms = ["blog", "majordomus", "ai-agent", "orchestration", "contestability"]
keywords = ["Inženýrství AI", "Majordomus", "Řízení agentů", "Člověk v rozhodování", "Konsenzus", "Tomáš Korčák"]
+++
Několik [AI agentů](@/glossary/ai-agent.cs.md) pracuje na jednom repozitáři. Aby si nepřekáželi, jeden z nich má roli toho, kdo začleňuje hotovou práci. Jednoho večera ten agent neodpovídal. Čtyři žádosti o posouzení zůstaly hodinu bez odpovědi.

Práce byla hotová. Každý další agent pravidlo ctil a nezačlenil ji místo něj. Všechno tedy stálo a vlastník repozitáře, tedy já, musel příkaz k začlenění třikrát zopakovat.

## Dvě možnosti, jak to pokazit

Systém vznikl proto, aby zabránil jedné poruše: že agent udělá něco, co mu nikdo nedovolil. Té zabránil. A vyrobil druhou, při které nikdo neudělá to, co dovoleno *bylo*. Z vlastníkova křesla vypadají obě stejně: musím tu sedět a hlídat.

Svádí to pravidla uvolnit, dokud se práce nerozběhne. Lepší je zeptat se, jaký druh rozhodnutí vlastně uvázl.

- Vlastník už rozhodl. Ptát se znovu nic nepřidá.
- Kdo to provede, je věc mezi rovnými. Nepotřebuje autoritu, jen dohodu.
- Jestli prošla kontrola, není věc názoru. Žádný souhlas ji nenahradí.

Tři druhy, a staré pravidlo s nimi zacházelo jako s jedním: čekat na člověka.

## O čem smí rozhodnout mlčení

Nové pravidlo je odděluje. Zaznamenaný příkaz se provede bez druhé otázky. Překážka jde na společnou nástěnku, ne k vlastníkovi. A mezi sebou se agenti rozhodují návrhem s oknem deseti minut: kdo nesouhlasí, ozve se, a uplynulé okno platí za souhlas.

```mermaid
%% title: Kdo rozhoduje, když agent uvázne
%% lead: Mlčení vyřeší jen poslední větev, tedy rozdělení práce mezi rovnými.
flowchart TD
  stuck([Práce uvázla]) --> order{Je tu příkaz?}
  order -->|ano| carry[Provést]
  order -->|ne| kind{Co chybí?}
  kind -->|oprávnění| owner[Zeptat se vlastníka]
  kind -->|úspěšná kontrola nebo posudek| wait[Udělat práci]
  kind -->|kdo to udělá| proposal[Návrh všem, 10 minut]
  proposal -->|námitka| talk[Dohodnout se]
  proposal -->|mlčení| go[Pokračovat]
```

Nejdůležitější větou pravidla je jeho mez: mlčení je souhlas *jen mezi rovnými*. Nikdy není souhlasem vlastníka, oprávněním ani výrokem posudku. Bez té věty by pravidlo bylo strojem na výrobu oprávnění z toho, že se zrovna nikdo nedíval.

## Prázdná židle

Role má držitele a držitel může umlknout. Když patnáct minut neodpoví na přímou otázku, určí koordinátor někoho jiného, ale jen na *tu jednu práci*. Ostatní úkoly umlklému zůstávají. Kdyby za jednu pomalou odpověď přišel o všechno, naučili by se lidé i agenti odpovídat bez přemýšlení.

## Platí to i mezi lidmi

Většina týmů má taková pravidla v hlavách a v každé hlavě jiná. Někdo čeká tři dny na schválení, o kterém druhý nevěděl, že ho má dát. Někdo jiný bere mlčení jako ano ve věci, kde by platit nikdy nemělo.

Pomáhá sepsat si trojí seznam: co už je rozhodnuté, na čem se domlouváme mezi sebou a jak dlouho čekáme, a co žádné mlčení nikdy schválit nemůže. Ten poslední je krátký a právě díky němu může být prostřední velkorysý.

Pravidlo nese [commit bace40ea](https://github.com/korczis/prismatic-majordomus/commit/bace40eaa71a) [Majordoma](@/work/prismatic-majordomus.cs.md).
