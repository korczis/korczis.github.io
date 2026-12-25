+++
title = "Obrázek, který nikdo nekreslí"
description = "Udělejte z textu jeho vlastní obrázek: přečtěte diagram, tabulku nebo kód, nakreslete ho jako SVG a odmítněte obrázek, který už neodpovídá slovům."
template = "lesson.html"
weight = 1

[extra]
og_title = "Lekce: obrázek, který nikdo nekreslí, vzniká z textu, vedle něhož stojí"
og_image = "og/cs-academy-picture-from-text.png"
schema = "lesson"
demo = "picture"
minutes = 20
terms = ["markdown", "mermaid", "open-graph", "nodejs", "javascript"]
keywords = ["Akademie", "Tutoriál", "SVG", "Náhledový obrázek", "Markdown", "Odvozený obsah"]

[[extra.tasks]]
id = "swap"
ask = "V ukázce nahraďte čísla v tabulce slovy. Co se z obrázku stane a proč?"
answer = "Ze sloupců se stanou dvojice. Slova nemají délku, která by se dala nakreslit, a tak tabulka ukazuje, co stojí vedle čeho. Volbu dělá jediná funkce a rozhoduje jen text."

[[extra.tasks]]
id = "richest"
ask = "Přidejte pod tabulku vývojový diagram v bloku mermaid. Co se nakreslí?"
answer = "Diagram. Pořadí je pevné: vývojový diagram, tabulka s čísly, jiná tabulka, kód a nakonec osnova z nadpisů. Díky pevnému pořadí dostane stejný text vždy stejný obrázek."

[[extra.tasks]]
id = "twins"
ask = "Dva články obsahují stejnou tabulku. Co má sestavení udělat?"
answer = "Odmítnout je a vypsat jejich jména. Obrázek společný dvěma článkům neřekne čtenáři nic ani o jednom. Kontrola porovnává obsah obrázku, ne soubory, takže dvojníka neskryje ani jiná barva."
+++
Sdílený odkaz ukáže obrázek dřív než první slovo. Většina webů má jeden obrázek pro všechno, nebo chce po autorovi, aby ke každé stránce nějaký vyrobil. Ten první neříká nic. Na ten druhý se po třetí úpravě zapomene a obrázek pak textu odporuje.

Existuje třetí cesta. Text už obrázek obsahuje: diagram, tabulku, kus kódu, přinejmenším seznam nadpisů. V této lekci ho z textu vyndáme a nakreslíme.

## Co postavíte

Funkci, která dostane [Markdown](@/glossary/markdown.cs.md) a vrátí [SVG](https://developer.mozilla.org/en-US/docs/Web/SVG), a kontrolu, která odmítne zastaralý výsledek. Stejným kódem prochází každý článek [tohoto blogu](@/blog/_index.cs.md). A také ukázka nahoře: běží v ní modul ze sestavení, jen zabalený pro prohlížeč.

## Krok první: vyberte předlohu

Hledejte v textu to nejbohatší, co obsahuje, a vždy ve stejném pořadí. Žádné nastavení v hlavičce, žádný seznam výjimek. Kdo chce jiný obrázek, změní text.

<!-- code: scripts/lib/post-art.mjs :: export function figureOf -->
```javascript
export function figureOf(body, { lang = 'en', title = '', intro = title } = {}) {
  const { fences, tables, sections } = blocks(body);
  // The first flowchart short enough to read at a glance, else the first.
  const flows = fences.filter((f) => f.info === 'mermaid').map(flow).filter(Boolean);
  if (flows.length) return flows.find((f) => layout(f.graph).layers <= LAYERS) ?? flows[0];
  const read = tables.map((rows) => table(rows, lang)).filter(Boolean);
  const chosen = read.find((t) => t.kind === 'bars') ?? read[0];
  if (chosen) return chosen;
  const code = fences.find((f) => !['mermaid', 'viz'].includes(f.info) && f.lines.some((l) => l.trim()));
  if (code) return { kind: 'code', title: code.section || title, lines: code.lines.map((l) => l.replace(/\t/g, '  ').trimEnd()) };
  const named = sections.filter((s) => s.title || s.words).map((s) => ({ ...s, title: s.title || intro }));
  return { kind: 'outline', title, sections: (named.length ? named : [{ title: intro, words: 0 }]).slice(0, ROWS + 1) };
}
```

[`scripts/lib/post-art.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/post-art.mjs): `export function figureOf`
<!-- /code -->

Funkce vrací data, ne kresbu. Předloha druhu `bars` obsahuje popisky a hodnoty. To se později hodí dvakrát: ze stejných dat vznikne textový popis a dva články lze porovnat podle toho, co říkají.

## Krok druhý: řekněte to slovy

Obrázek bez textového popisu pro nevidomého čtenáře neexistuje a [doporučení W3C](https://www.w3.org/WAI/tutorials/images/) jasně říká, že popis nese stejnou informaci. Tady ho nikdo nepíše. Čte se ze stejné předlohy, takže se od kresby nemůže rozejít.

<!-- code: scripts/lib/post-art.mjs :: export function describe -->
```javascript
export function describe(figure) {
  const items = {
    flow: () => figure.graph.nodes.map((n) => plain(n.label)),
    bars: () => figure.labels.map((l, i) => `${l}: ${figure.series.map((s) => s.values[i].text).join(' / ')}`),
    pairs: () => figure.rows.map(([a, b]) => `${a}: ${b}`),
    code: () => figure.lines.filter((l) => l.trim()),
    outline: () => figure.sections.map((s) => s.title),
  }[figure.kind]();
  return { kind: figure.kind, title: figure.title, n: items.length, items };
}
```

[`scripts/lib/post-art.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/post-art.mjs): `export function describe`
<!-- /code -->

## Krok třetí: nakreslete to

Kreslení je počítání. Nejdelší sloupec zabere šířku, která zbyla po popisku, a text dostane největší velikost, při které se celý vejde. SVG nepotřebuje plátno ani prohlížeč, takže ho při sestavení zapíše [Node.js](@/glossary/nodejs.cs.md).

Všechno drží jedno pravidlo: **ošetřete každý znak, který přišel z textu**. Nadpis se znakem `<` by jinak kresbu ukončil a zlomyslný nadpis by dokázal víc. Ukázka jde ještě o krok dál a výsledek zobrazuje jako obrázek, ve kterém se skript nikdy nespustí.

## Krok čtvrtý: odmítněte zastaralý

Na vygenerovaný soubor v repozitáři se dá zapomenout. Sestavení má proto druhý režim, který nic nezapisuje. Každý obrázek nakreslí znovu a porovná.

Vyzkoušejte si to:

```sh
npm run posts
node scripts/build-posts.mjs --check
```

Změňte v článku jedno číslo, spusťte jen druhý příkaz a vypíše vám jméno souboru. Kontrola běží před každým odesláním a znovu před každým nasazením. Článek se včerejším obrázkem ven nejde.

## Kde se to láme

- **Předloha větší než plocha.** Dlouhý diagram se zmenšuje, až ho nikdo nepřečte. Kód dává přednost prvnímu dost krátkému a dlouhý vezme, jen když jiný není.
- **Písma.** Server bez písma, kterým jste měřili, posune každé slovo. Měřte podle tabulky šířek v repozitáři, ne podle toho, co je zrovna nainstalované.
- **Dva jazyky.** Český článek má vlastní tabulku, a tedy i vlastní obrázek. Obrázky vznikají podle textu, nikdy podle tématu.

## Kam dál

Hotový obrázek je jen tak dobrý jako kontrola za ním, a kontrola může procházet, aniž by cokoli ověřila. Tady se to stalo a [další lekce](@/academy/property-that-bites.cs.md) ukazuje jak. Specifikace náhledových značek je krátká a stojí za jedno přečtení: [protokol Open Graph](https://ogp.me/).
