+++
title = "Dvaatřicet stránek, kam nikdo nedošel"
description = "Na webu nebyl jediný rozbitý odkaz, a přesto bylo 32 stránek skoro nedostupných. Kontrola se ptá, kam odkazy vedou. Odkud, se neptal nikdo."
date = "2026-12-18"
template = "post.html"

[taxonomies]
tags = ["Web", "JavaScript", "Testování"]

[extra]
og_title = "Stránky, kam nikdo nedošel"
og_image = "og/cs-blog-the-pages-nobody-could-reach.png"
schema = "post"
terms = ["blog", "json", "static-site-generator", "javascript"]
keywords = ["Web", "JavaScript", "Testování", "Osiřelé stránky", "Vnitřní odkazy", "Informační architektura", "Tomáš Korčák"]
+++
Tenhle web kontroluje odkazy při každém sestavení. Žádný není rozbitý a zní to, jako by tím bylo hotovo.

Pak spočítejte opačný směr. Z 1 234 stránek se na 32 dalo dostat z jediného místa, z rejstříku štítků. Žádný článek, žádný projekt ani pojem na ně neodkazoval. Čtenář, kterého zajímalo přesně tohle téma, neměl prakticky šanci na ně narazit.

## Dvě různé otázky

Kontrola odkazů prochází odkazy, které *existují*, a ptá se, zda někam vedou. Stránka, na kterou žádný neukazuje, jí vůbec nevadí, protože není co kontrolovat.

Druhá otázka vychází od stránek: kolik jiných se o každé z nich zmiňuje a na kolik dalších posílá ona? K tomu se musí celý web vzít jako graf a u každého uzlu spočítat hrany dovnitř a ven.

## Co se počítá jako odkaz

Když počítáte všechno, vyjde skvělý výsledek, který je k ničemu. Menu a patička jsou na každé stránce, takže cokoli je v nich, má přes tisíc odkazů. O obsahu neříkají nic.

Počítají se proto jen odkazy uvnitř hlavní části stránky, tedy ty, které tam někdo nebo něco dalo proto, že spolu obě věci souvisejí. Meze jsou skromné:

- na každou stránku odkazují aspoň **2** jiné;
- každá stránka odkazuje aspoň na **3** další.

Jsou v datovém souboru spolu se seznamem výjimek. Výjimka potřebuje důvod a ta, která už není potřeba, se odmítne také. Jinak se ze seznamu stane místo, kam se problémy chodí zapomenout.

## Dvaatřicet z jednoho opomenutí

Vypadá to na psaní spousty odkazů. Byla to změna jedné šablony.

Všech 32 byly stránky štítků. Dovednosti, služby, případové studie i pojmy slovníku štítky v datech mají. Šablona těchto stránek je jen nikdy neukázala, takže štítky, které se vyskytovaly pouze tam, nebylo odkud odkázat. Jakmile každá stránka své štítky ukazuje, projde všech 1 234 bez jediné výjimky.

Proto raději měřím, než začnu opravovat. Dvaatřicet jednotlivých nálezů vypadá jako dvaatřicet úkolů. Vedle sebe měly jednu příčinu a ruční přidávání odkazů by ji zakrylo.

## Kontrola musí umět selhat

Kontrola, která projde na celém webu, je podezřelá, dokud něco neodmítne. Má proto vlastní test na malých nastražených webech, každý s jedinou vadou: stránka, na kterou nikdo neodkazuje, stránka, která nikam nevede, zbytečná výjimka, stránka bez hlavní části. Každou musí najít a na zdravém webu musí mlčet.

## Zkuste to na svém

Potřebujete seznam stránek, ten máte v mapě webu, a sestavené HTML. Posbírejte odkazy z hlavního obsahu, obraťte je a seřaďte stránky podle toho, kolik jich na ně vede. Podívejte se na konec seznamu. Obvykle tam leží buď věci, které se mají smazat, nebo věci, na které jste byli hrdí a nikde jste se o nich nezmínili.

Změnu nese [commit 3ce1e37a](https://github.com/korczis/korczis.github.io/commit/3ce1e37a) [tohoto webu](@/work/korczis-github-io.cs.md). Nápad je vypůjčený ze sesterského projektu [Grand Finale](@/work/grand-finale.cs.md), který kontrolu měl první.
