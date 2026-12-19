+++
title = "Každý přepínač masscanu, typovaně"
description = "Fork, který dává celé příkazové řádce skeneru portů HTTP API, MCP, WebMCP a GraphQL z jednoho kontraktu, ověřeného proti zdrojovému kódu v C."
date = "2026-12-18"
template = "post.html"

[taxonomies]
tags = ["Rust", "MCP", "GraphQL", "OpenAPI", "Bezpečnost a OSINT"]

[extra]
og_title = "Každý přepínač masscanu, typovaně"
og_image = "og/cs-blog-every-flag-of-masscan-typed.png"
schema = "post"
terms = ["blog", "rust", "mcp", "graphql", "openapi", "webmcp", "fork"]
keywords = ["Rust", "MCP", "GraphQL", "OpenAPI", "Bezpečnost", "Tomáš Korčák"]
+++
masscan se dokáže za pár minut zeptat na port každé adresy na internetu. Zároveň je to program z jiné doby: spustíte ho v terminálu, přečte řádek přepínačů a vypíše text. Agent, který ho chce použít, musí ten řádek složit jako text, z textu uhodnout, co se pokazilo, a mít právo posílat surové pakety. Chtěl jsem, aby celý masscan mohl používat program, agent i prohlížeč bez toho všeho, a tak jsem si [udělal fork](https://github.com/korczis/masscan). Skener skenuje jako dřív, jen jsem opravil pár starých chyb. Nové je to, co stojí před ním, a ukazuje to <https://korczis.github.io/masscan/>.

## Jeden kontrakt ověřený proti zdrojovému kódu v C

Příkazová řádka se obvykle obaluje tak, že se napíše funkce pro každý přepínač, který zrovna někdo potřeboval. Obal pokryje tyto přepínače a za zbytkem zaostává. Tady jeden kontrakt jmenuje každou volbu, kterou parser masscanu zná, a říká, co se s ní stane: je to vstup s typem a rozsahem, samostatná operace, přepínač jen pro provozovatele, nebo odmítnutí s důvodem.

Seznam nemůže být potichu neúplný. Kontrola přečte tabulku parseru v C a porovná ji: jméno, které zdroj má a kontrakt ne, shodí sestavení, a opačně také. Na funkce se stejně ptáme linkeru. Každá veřejná funkce v C je buď dosažitelná z příkazové řádky, nebo je v seznamu s důvodem, proč není.

```mermaid
%% title: Od parseru v C k pěti rozhraním
%% lead: Kontrakt se porovnává s vlastním zdrojovým kódem masscanu a vše, co volající vidí, se generuje z něj.
flowchart LR
  Source[Zdrojový kód masscanu v C] --> Check{Nic nechybí?}
  Contract[(Jeden kontrakt)] --> Check
  Check --> Server[Server v Rustu]
  Server --> Http[HTTP a OpenAPI]
  Server --> Mcp[Nástroje MCP]
  Server --> Web[WebMCP v prohlížeči]
  Server --> Graph[GraphQL]
  Server --> Cli[Příkazová řádka]
  Contract --> Docs[Reference, příklady, web]
```

Dál už se nic nepíše dvakrát. [OpenAPI](@/glossary/openapi.cs.md), nástroje [MCP](@/glossary/mcp.cs.md), schéma [GraphQL](@/glossary/graphql.cs.md), nástroje [WebMCP](@/glossary/webmcp.cs.md), které stránka registruje v Chromu, formuláře, nápověda i stránka každé operace se generují. Když do kontraktu přibude volba, přibude všude, i s typem.

## Plán je to, co pochopil masscan

Server, který umí skenovat, lze přemluvit, aby skenoval cizí síť. Posuzovat slova požadavku nestačí, protože masscan má vlastní názor na to, co znamenají. Server proto zapíše konfiguraci, ve které je jen to, o co bylo požádáno, předá ji masscanu a nechá ho vypsat, co pochopil. Pravidla provozovatele pak posuzují tuto odpověď: rozsahy, rychlost, počet dotazů a dobu, kterou by sken trval.

```mermaid
%% title: Co se stane, než odejde paket
%% lead: Požadavek se kontroluje jako data, potom jako plán, který ohlásí sám masscan, a teprve pak se spustí.
flowchart TD
  Ask[Požadavek z kteréhokoli rozhraní] --> Types{Typy a rozsahy}
  Types -->|špatně| Error[Chyba s kódem]
  Types --> Echo[masscan ohlásí svůj plán]
  Echo --> Policy{V síti a rychlosti provozovatele}
  Policy -->|mimo| Refused[scope_denied]
  Policy --> Job[(Úloha s událostmi)]
  Job --> Scan[masscan posílá pakety]
  Scan --> Job
```

Povolenou síť jmenuje provozovatel při spuštění serveru. Bez ní se nic neodešle a žádné pole požadavku ji nerozšíří. Právo posílat surové pakety potřebuje jen masscan, server žádné nemá.

## Dlouhý sken je úloha

Sken může trvat minutu nebo celou noc. Volající na něj může počkat, spustit ho a vrátit se později, nebo ho sledovat jako proud. Všechno jsou to pohledy na jednu úlohu. Ta má číslované události, kurzor pro toho, komu spadlo spojení, zrušení, které ukončí celý strom procesů, a pokračování tam, kde masscan skončil. Stejnou úlohu může spustit agent přes MCP a sledovat ji člověk v prohlížeči.

## Jeden proces, který zůstává v popředí

`masscand --api --mcp --webmcp` spustí vybraná rozhraní v jednom procesu na jedné adrese, s jednou frontou a jedním rozpočtem. Funguje každá kombinace a samotný `masscan` bez těchto přepínačů je tím programem, kterým byl vždy. Režim démona neexistuje. Proces zůstává v popředí a o jeho běh se stará systemd: `--systemd-unit=user` nebo `=system` vypíše jednotku a agent, který si server spouští sám, použije `--mcp --mcp-transport=stdio`.

Start nikdy nezačne skenovat, ani to, co přerušil restart. Zastavení ukončí každý sken v čase, který určil provozovatel, zapíše, kde který skončil, a rozhodnutí pokračovat nechá na člověku.

## Když ho dostane agent

Jeden řádek sestaví oba programy do domovského adresáře a připojí [Claude Code](https://korczis.github.io/masscan/claude/) se sítí, kterou smí skenovat:

```sh
curl -fsSL https://korczis.github.io/masscan/install.sh | sh -s -- --claude --allow 10.20.0.0/24
```

Síť je součástí spuštění serveru, takže ji žádný prompt nezmění. Když ji vynecháte, agent umí sken naplánovat a vyzkoušet nanečisto, ale nic neodešle. Jeden běžící server může přes HTTP sdílet víc relací a všechny pak mají jednu frontu a jeden limit rychlosti. Skript nikdy nechce roota: řekne, co na vašem systému dá masscanu právo odesílat, a rozhodnutí nechá na člověku. [Tutoriál](https://korczis.github.io/masscan/tutorial/) sken nejdřív zkusí nanečisto, na což žádná práva nepotřebuje, a jeho kroky spouští test. [Průvodce pro agenty](https://korczis.github.io/masscan/docs/agents/) radí, kdy zvolit MCP a kdy WebMCP.

## Co musí mít každá operace

Říct, že je všechno pokryté, je snadné. Sestavení to chce jmenovitě: každá operace potřebuje své typy, příklad, testy, které ji jmenují, volání se stejnou odpovědí na každém rozhraní, benchmark na každém rozhraní a stránku. Mezery se počítají, nikdo si je nepamatuje, a mezera zastaví publikaci. [Matice](https://korczis.github.io/masscan/matrix/), [výsledky testů](https://korczis.github.io/masscan/tests/) i [pokrytí](https://korczis.github.io/masscan/coverage/) jsou součástí webu a pocházejí z běhu, který ho sestavil. [Technická zpráva](https://korczis.github.io/masscan/docs/paper/) vysvětluje návrh a to, co čísla neukazují.

Dvě zjištění se vyplatí předat dál. masscan po některých chybách končí s kódem 0, takže návratový kód nic nedokazuje a server čte, co program řekl. A prohlížeče, který tvrdí, že má nějaké API, je potřeba se zeptat: testy registrují nástroje ve skutečném Chromu a nechají je Chrome zavolat, protože náhražka by dokázala jen to, že funguje náhražka.

Každá [vlastnost](https://korczis.github.io/masscan/features/) má stránku s obrázkem, který si můžete sami ovládat. Projekt tu má [svou stránku](@/work/masscan.cs.md) se změřenými fakty. Skenujte jen sítě, které skenovat smíte.
