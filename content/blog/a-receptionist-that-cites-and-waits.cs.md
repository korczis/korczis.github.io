+++
title = "Recepční, která cituje a čeká"
description = "Asistent, který skládá odpovědi z vašich souborů, je umí zdvořile vynést. Tenhle u každého faktu cituje soubor, zná publikum a nic neodesílá."
date = "2026-12-12"
template = "post.html"

[taxonomies]
tags = ["Inženýrství AI", "SIG", "Rust"]

[extra]
og_title = "Recepční, která cituje a čeká"
og_image = "og/cs-blog-a-receptionist-that-cites-and-waits.png"
schema = "post"
terms = ["blog", "ai-agent", "rhai", "rust", "source-criticism"]
keywords = ["Inženýrství AI", "Rust", "Schvalování konceptů", "Tok informací", "Znalostní báze", "Tomáš Korčák"]
+++
Někdo napíše: máte v lednu volno a děláte takovou práci? Odpověď je ve vašich souborech. Najít ji a zformulovat trvá deset minut a opakuje se to každý týden. Vypadá to jako ideální práce pro asistenta.

Je to také ideální způsob, jak něco vynést. Tytéž soubory obsahují poznámky o klientech, cenách a lidech. Asistent, který všechno přečte a píše plynně, jednou vloží do přátelské odpovědi nesprávnou větu.

[SIG](@/work/sig.cs.md) ten týden dostal příkaz a jeho první použití a návrh vyšel právě z téhle obavy.

## Každý fakt se souborem

`sig ask` přijme otázku a publikum. Neskládá souvislý text. Vrací seřazené fakty a u každého soubor, ze kterého pochází. Když některému nevěříte, soubor otevřete.

Důležitým parametrem je publikum. Každá vrstva znalostí patří do nějaké domény a pravidlo říká, ke komu smí která doména téct. Když publikum neuvedete, je to veřejnost, tedy to nejpřísnější. Vrstva, která k ní nesmí, se vůbec nečte, takže zapomenutý parametr přinese chudší odpověď, ne únik.

Hlásí se i to, co bylo odmítnuto: která doména, proč a kolik toho bylo. „Nic jsem nenašel“ a „našel jsem něco, co vám nesmím říct“ jsou dvě různé odpovědi a vlastník je potřebuje rozlišit.

## Koncept není zpráva

První použití se jmenuje recepční. Vezme otázku, vyžádá si fakty vhodné pro publikum odpovědi a vyplní vlastníkovu šablonu, pro každý fakt jeden číslovaný řádek zakončený souborem. Výsledek skončí ve složce k odeslání s údajem `approved: false`.

```mermaid
%% title: Od otázky ke konceptu
%% lead: Cesta končí ve složce k odeslání. Nic na ní zprávu odeslat neumí.
flowchart LR
  question([Otázka]) --> ask[Dotaz do znalostí]
  ask --> flow{Smí ven?}
  flow -.->|ne| refused[Odmítnuto s důvodem]
  flow -->|ano| facts[Fakty se soubory]
  facts --> any{Je nějaký fakt?}
  any -.->|žádný| fail[Běh selže]
  any -->|ano| draft[Koncept podle šablony]
  draft --> outbox[(K odeslání, approved: false)]
  outbox --> person([Rozhodne člověk])
```

Větev, ve které by se odesílalo, tu není. Není to přepínač, který je zrovna vypnutý. Program takový krok nemá a to se ověřuje mnohem snáz než slib.

## Bez faktů žádná odpověď

Když k otázce není žádný čitelný fakt, běh *selže*. Nenapíše milou obecnou odpověď. Právě tady je jazykový model nejnebezpečnější: otázka je jasná, tón je snadný a v souborech odpověď nic nepodpírá. Chyba je méně elegantní. Zato za vás nikomu neslíbí leden.

## Kde bydlí pravidla

Kroky jsou napsané v malém skriptovacím jazyce [Rhai](@/glossary/rhai.cs.md), takže se snadno čtou i mění. Pravidla ve skriptu nejsou. Čtení faktů i skládání odpovědi jsou funkce hostitelského programu v [Rustu](@/glossary/rust.cs.md) a tok informací ověřují při každém volání znovu. Kdo upravuje skript, může změnit pořadí a formulace. Nemůže změnit, kdo se smí co dozvědět.

Stavíte-li něco podobného, začal bych těmito třemi věcmi: zdroj u každého faktu, publikum, které je ve výchozím stavu nejpřísnější, a poslední krok, který patří člověku.

Obě změny nesou [commit 34071b9](https://github.com/korczis/sig/commit/34071b9) a [commit 83d8d99](https://github.com/korczis/sig/commit/83d8d99).
