+++
title = "Než se zeptáte API, zeptejte se gitu"
description = "Noční kontrola se kvůli každému webu ptala sdíleného API s limitem, i když se nic nezměnilo. Jeden příkaz gitu odpoví na totéž a nic nestojí."
date = "2026-12-11"
template = "post.html"

[taxonomies]
tags = ["Nástroje", "JavaScript"]

[extra]
og_title = "Než se zeptáte API, zeptejte se gitu"
og_image = "og/cs-blog-ask-git-before-the-api.png"
schema = "post"
terms = ["blog", "git", "github-api", "github-actions", "javascript"]
keywords = ["Nástroje", "JavaScript", "git ls-remote", "Limity API", "Dohled nad nasazením", "Tomáš Korčák"]
+++
Dohled [tohoto webu](@/work/korczis-github-io.cs.md) klade každému mému živému projektu jednu otázku: servíruje produkce nejnovější commit hlavní větve? Projekt, který se opozdí o víc než den, běh shodí. Bez něj může web celé měsíce ukazovat starou verzi a nikdo vám to neřekne.

Otázka má dvě poloviny. Co je nasazené, stojí v malém souboru na každém webu. Co je nejnovější, se zjišťovalo z [API GitHubu](@/glossary/github-api.cs.md), jedním dotazem na každý projekt.

## Limit s mnoha hosty

API dovoluje účtu pevný počet dotazů za hodinu. Ten počet nepatří dohledu. Patří všemu, co pod účtem běží: dalším workflow, skriptům i agentům, kteří otevírají pull requesty a čtou výsledky kontrol.

Dohled není velký jedlík. Ptal se ale bez ohledu na to, jestli se něco změnilo, a dohled, který na limit narazí, selže. Selhaný dohled vypadá přesně jako zastaralý web, takže to, co má přinášet klid, by posílalo poplachy samo o sobě.

## Druhé dveře

Git má příkaz, který se vzdáleného repozitáře zeptá na větve a nic dalšího nestáhne:

```bash
git ls-remote https://github.com/korczis/algoglyph refs/heads/main
```

Odpovědí je jediný řádek s commitem, na který větev ukazuje. Jde přes protokol gitu, stejný jako `git fetch`, a z limitu API neubírá. U veřejného repozitáře nepotřebuje ani token.

Obě poloviny se teď nejdřív porovnají. Když se rovnají, projekt je aktuální a není se na co ptát. Teprve když se liší, dostane API otázku, a lepší: kdy ten commit vznikl a o kolik jsme pozadu?

| Stav projektu | Dřív | Teď |
| --- | --- | --- |
| Aktuální | dotaz na API | žádný dotaz na API |
| Pozadu za zdrojem | dotaz na API | dotaz na API |

V dobrý den, kdy je všechno aktuální, neudělá celý běh na API jediný dotaz. Cena kontroly se teď řídí počtem problémů, ne počtem projektů.

## Nejdřív levná otázka

Tohle pořadí mám rád nejen kvůli limitům. Kontrola mívá levnou část, která vyřeší skoro všechno, a drahou část, která vysvětlí zbytek. Než porovnáte dva soubory, porovnejte dva otisky. Než stáhnete seznam změn, zeptejte se, jestli se změnila verze. Než přečtete soubor, přečtěte jeho velikost.

Funguje to jen tehdy, když je levná otázka *přesná*. Dva stejné identifikátory commitu znamenají stejný obsah, bez jakéhokoli „nejspíš“. Kdyby se levná otázka mohla mýlit, z úspory by se stalo slepé místo a to raději zaplatím.

## Na co se podívat ve vlastních úlohách

Najděte plánovanou úlohu, která mluví s něčím API, a zeptejte se, co dělá, když se od včerejška nic nestalo. Pokud zní odpověď „totéž co vždycky“, utrácí většinu rozpočtu za zjištění, že se nic nestalo. A podívejte se, kdo další ze stejného limitu žije. Sdílený limit je sdílená porucha: jeden hladový skript zastaví deset jiných a chybová hláška se objeví až u desátého.

Změnu nese [commit 7106c00b](https://github.com/korczis/korczis.github.io/commit/7106c00b). Dohled běží jako workflow v [GitHub Actions](@/glossary/github-actions.cs.md).
