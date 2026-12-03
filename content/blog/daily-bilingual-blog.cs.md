+++
title = "Denní blog česky i anglicky, pod kontrolami webu"
description = "Proč má tento web blog, jak se článek jediným příkazem založí česky i anglicky a které kontroly musí projít, než se zveřejní."
date = "2026-12-03"
template = "post.html"

[taxonomies]
tags = ["Blog", "Zola", "Majordomus"]

[extra]
og_title = "Denní blog česky i anglicky, pod kontrolami webu"
og_image = "og/cs-blog-daily-bilingual-blog.png"
schema = "post"
terms = ["blog", "zola", "majordomus", "web-feed", "front-matter", "i18n", "open-graph", "json-ld", "static-site-generator", "markdown", "mermaid"]
keywords = ["Blog", "Zola", "Majordomus", "Dvojjazyčný blog", "Atom feed", "Mermaid", "Tomáš Korčák"]
+++
Tento web ukazuje, co stavím: každý repozitář má svou stránku, změřenou z GitHubu a GitLabu, a každá stránka vysvětluje, jak ji číst. Chybělo mu místo pro úvahy mezi commity. Na to je tento [blog](@/glossary/blog.cs.md): krátké datované články, každý o jednom tématu, česky i anglicky, pod stejnými kontrolami jako každá jiná stránka.

První článek je o blogu samotném: jak článek vzniká, co zastaví špatný článek, jak si to stojí proti běžným způsobům vedení blogu a co článek může obsahovat. Každé číslo níže se čte z dat webu při jeho sestavení, takže platí v den, kdy článek čtete.

## Proč blog právě tady

Commit říká, co se změnilo; jen zřídka říká, proč nějaká kontrola existuje, co mě naučil nepovedený deploy nebo v čem se agent spletl a jak se na to přišlo. Právě tyhle příběhy jsou na práci to užitečné a ztrácejí se v chatech a pull requestech. Článek jeden z nich uchová, s datem a s odkazy na doklady: commit, kontrolu, stránku.

Psaní ve dvou jazycích je záměr. Většina mých klientů čte česky, většina oboru anglicky, a text, který musí přežít překlad, musí být jasný už napoprvé.

## Od jednoho příkazu ke čtenáři

Diagram níže je celá cesta článku. Je nakreslený z textu Mermaid v Markdownu článku a je to simulátor, ne obrázek: vyberte krok a uvidíte, co z něj plyne nebo co do něj vede, otočte tok, roztáhněte vrstvy nebo ho otevřete na celou obrazovku. Krok pojmenovaný po pojmu otevře jeho stránku ve slovníku.

```mermaid
%% title: Od jednoho příkazu ke čtenáři
%% lead: Každý krok, kterým článek projde, od založení po stránky a feedy, které ho nesou. Vyberte krok a sledujte ho; krok pojmenovaný po pojmu otevře jeho stránku ve slovníku.
flowchart LR
  post([npm run post]) --> drafts[Koncepty česky a anglicky]
  drafts --> text[Napsané texty]
  text --> derive[npm run derive]
  derive --> og[Open Graph]
  derive --> gloss[Seznamy ve slovníku]
  derive --> llms[llms.txt]
  text --> check{npm run check}
  og --> check
  gloss --> check
  check -.->|odmítnuto| fix[Opravit a spustit znovu]
  check -->|všechny kontroly prošly| push[Hook před pushem]
  push --> ci{CI}
  ci -->|zelená| trunk[(master)]
  trunk --> deploy[GitHub Pages]
  deploy --> verify{Produkce ověřená v prohlížeči}
  verify --> blog[Blog]
  verify --> tags[Stránky štítků]
  verify --> feed[Atom]
  verify --> ld[JSON-LD]
```

Jediné kroky, které potřebují mě, jsou první dva: jeden příkaz a pak dva texty. Všechno za nimi odvodí nebo zkontroluje stroj.

## Co jeden článek stojí

| Část článku | Kdo ji vytvoří |
| --- | --- |
| Titulek, popis a text v každém jazyce | píšu je já |
| Datum, slug, šablona, cesta ke kartě, klíčová slova | `npm run post` |
| Pojmy ze slovníku | odvozené ze štítků |
| Karta [Open Graph](@/glossary/open-graph.cs.md) pro každý jazyk | `npm run derive` |
| Stránky štítků, seznamy ve slovníku, paleta příkazů, `llms.txt`, sitemapa, feedy | sestavení webu |
| [JSON-LD](@/glossary/json-ld.cs.md) BlogPosting, odkazy mezi jazyky, drobečková navigace | šablony |

Příkaz je krátký:

```sh
npm run post -- --title "…" --title-cs "…" --tags "Blog,Zola"
```

Zapíše oba soubory s dnešním datem a s [front matter](@/glossary/front-matter.cs.md), které web vyžaduje, a v každém nechá značku konceptu, dokud v něm není napsaný text.

## Co kontroly hlídají

Manifest kontrol webu jich uvádí {{ <measure of="gates" lang="cs" /> }}, od schématu stránky po audit produkce v prohlížeči; {{ <measure of="gates_ci" lang="cs" /> }} z nich běží v CI a dohromady vynucují {{ <measure of="rules" lang="cs" /> }} pravidel. Blog přidává jedno pravidlo a jednu kontrolu: článek se zveřejní, jen když existuje v každém jazyce se stejným datem, stejným počtem štítků a stejnými pojmy a nezbyla v něm značka konceptu ([i18n](@/glossary/i18n.cs.md)). Kontrola se při každém běhu sama prověří: stejným příkazem založí zkušební článek a musí odmítnout každou vadu, kterou do něj vloží, jménem.

Tabulka se čte z manifestu kontrol při sestavení stránky; každé pravidlo odkazuje na svůj text v repozitáři.

{{ <gates_by_rule lang="cs" /> }}

## Laťka jen stoupá

Vedle kontrol vede web knihu kvality s {{ <measure of="metrics" lang="cs" /> }} měřenými metrikami (přístupnost, strukturovaná data, váha stránek a další). Změna může laťku zvednout, ale nikdy ji potichu nesníží: obnova dat zapíše každé zlepšení a tvrdá metrika pod laťkou zastaví běh jako neprošlá kontrola. Graf je ta kniha, měření po měření.

```viz
kind = "ratchet"
source = "quality.history"
title = "Rohatka kvality"
lead = "Každá metrika z data/quality.json proti své laťce, měření po měření; vyberte metriku a sledujte ji. Laťka se hýbe jen nahoru."
```

## Ve srovnání s běžnými způsoby

Stejný blog by mohl žít v generátoru statických webů se standardní šablonou nebo na hostované platformě. Každá varianta má své místo; rozdíl je v tom, co je vynucené, a co ponechané na disciplíně.

| | Tento blog | Generátor statických webů, jak je | Hostovaná platforma |
| --- | --- | --- | --- |
| Článek bez překladu | odmítne ho kontrola | vyjde; mezeru najde čtenář | překlady se párují jen zřídka |
| Překlady provázané pro vyhledávače | každý článek, ověřeno | podle šablony | jen zřídka |
| Strukturovaná data (BlogPosting) | každý článek, ověřuje kontrola | podle šablony | určuje platforma |
| Náhledová karta | vytvořená pro každý článek a jazyk | často jeden obrázek pro celý web | vytváří platforma |
| Feed | Atom pro každý jazyk, celý text | obvykle jeden feed | feed platformy |
| Článek provázaný s prací, o které je | štítky sdílené s projekty, pojmy se slovníkem | štítky uvnitř blogu | odkazy uvnitř platformy |
| Kontrola po nasazení | ve skutečném prohlížeči, proti produkci | není součástí nástroje | autor ji nevidí |
| Komu patří adresa a text | mně, v git repozitáři | mně | platformě |

[Generátor statických webů](@/glossary/static-site-generator.cs.md) zvládne každou z těchto věcí, když se dost nastaví; jde o to, aby žádná z nich nezávisela na tom, jestli si na ni na konci dlouhého dne vzpomenu.

## Co článek může obsahovat

Článek je [Markdown](@/glossary/markdown.cs.md) s běžnými tabulkami, seznamy, citacemi, kódem a poznámkami pod čarou,[^proc] a se třemi doplňky, které web kreslí sám:

~~~markdown
```mermaid
%% title: Titulek karty
%% lead: Jedna věta pod ním.
flowchart LR
  a[Nápad] --> b[Článek]
```

```viz
kind = "ratchet"
source = "quality.history"
title = "Titulek karty"
lead = "Jedna věta pod ním."
```

Web spouští {% raw %}{{ <measure of="gates" lang="cs" /> }}{% endraw %} kontrol.
~~~

Blok `mermaid` se stane interaktivním diagramem jako ten výše ([Mermaid](@/glossary/mermaid.cs.md), v gramatice, kterou používají dossiery webu); blok `viz` nakreslí kteroukoli vizualizaci webu z jejích dat; `measure` zapíše číslo z dat místo ručně napsaného. Ve feedu a ve čtečce bez JavaScriptu zůstanou bloky textem, takže se nic neztratí.

[^proc]: Poznámky pod čarou čísluje a zpětně odkazuje Markdown renderer Zoly.

## Kde se článek objeví

Kromě samotného blogu: na stránkách svých štítků, vedle projektů se stejným štítkem; ve slovníku, kde každý pojem uvádí články, které na něm stavějí; v paletě příkazů; v `llms.txt` pro jazykové modely; a v [Atom feedu](@/glossary/web-feed.cs.md) svého jazyka, `/atom.xml` a `/cs/atom.xml`.

## Co dál

Článek denně, když bude o čem psát. Web je postavený na [Zole](@/glossary/zola.cs.md) a dohlíží na něj [Majordomus](@/glossary/majordomus.cs.md), takže mnoho článků bude o jednom nebo druhém a o agentech, kteří pod jejich pravidly odvedou velkou část psaní.
