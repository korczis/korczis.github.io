+++
title = "Seznam, který se jen zkracuje"
description = "Zaveďte přísné pravidlo v projektu, který ho na sto místech porušuje: starý dluh tolerujte jmenovitě, nový odmítněte a denní data do seznamu nepouštějte."
template = "lesson.html"
weight = 4

[extra]
og_title = "Lekce: přísné pravidlo ve starém projektu, a to od prvního dne"
og_image = "og/cs-academy-a-list-that-only-shrinks.png"
schema = "lesson"
demo = "ratchet"
minutes = 15
terms = ["javascript", "github-actions", "policy-as-code"]
keywords = ["Akademie", "Tutoriál", "Baseline", "Technický dluh", "Brána kvality", "Průběžná integrace"]

[[extra.tasks]]
id = "gone"
ask = "Ukázka začíná odmítnutím, i když se nenašlo nic nového. Proč bráně vadí položka, kterou už nikdo nenašel?"
answer = "Protože je to omluvenka připravená k použití. Kdyby se stejná chyba za měsíc vrátila, seznam by ji pustil. Když chyba zmizí, musí s ní zmizet i její položka."

[[extra.tasks]]
id = "write"
ask = "Přidejte řádek vlevo a stiskněte tlačítko, které seznam zapíše zpět. Pustí vás pak brána?"
answer = "Ne. Zápis zachová jen to, co v seznamu už bylo a co brána pořád nachází. Nový nález zůstane odmítnutý, takže k zelenému výsledku vede oprava, ne zápis."

[[extra.tasks]]
id = "data"
ask = "Každý řádek s cards je jméno ze seznamu, který se obnovuje každou noc. Co se stane tu noc, kdy jedno jméno zmizí?"
answer = "Brána odmítne sestavení, ve kterém nikdo nezměnil kód. Položka závisí na datech a data se mění sama. Opravte to, co takové nálezy vyrábí, aby v seznamu žádné takové jméno být nemuselo."
+++
Máte dobré pravidlo a starý projekt. Kontrola najde sto míst, která ho porušují. Když je nejdřív všechna opravíte, pravidlo začne platit za půl roku. Když kontrolu přepnete na varování, nikdo je nečte. Existuje třetí cesta a funguje od prvního dne: **těch sto míst sepište, tolerujte přesně je a všechno ostatní odmítněte.**

Takovému seznamu se často říká baseline. Celá myšlenka se vejde do jedné věty. Smí se zkracovat a nikdy prodloužit.

## Co se naučíte

- zavést přísné pravidlo, aniž se zastaví práce;
- pochopit, proč se musí odmítnout i položka, která už není potřeba;
- poznat nález, který do takového seznamu nikdy nepatří.

## Krok první: dva seznamy, dvě odmítnutí

Brána má to, co najde teď, a to, co toleruje. Porovnáním vzniknou dva rozdíly a oba znamenají selhání.

<!-- code: scripts/lib/demos.mjs :: export function ratchet -->
```javascript
export function ratchet(found, tolerated) {
  const added = found.filter((x) => !tolerated.includes(x));
  const stale = tolerated.filter((x) => !found.includes(x));
  return { ok: !added.length && !stale.length, added, stale };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export function ratchet`
<!-- /code -->

První rozdíl je jasný: někdo porušil pravidlo na novém místě. Druhý lidi překvapí. Proč by mělo sestavení selhat, když se něco *zlepšilo*? Protože položka, která zůstane, je povolení. Omluví dalšího, kdo na stejném místě udělá stejnou chybu, a nikdo se to nedozví.

## Krok druhý: zápis, který neumí podvádět

Takový seznam nechce nikdo upravovat ručně, a tak ho zapisuje příkaz. Ten je slabým místem. Kdyby prostě uložil, co brána najde teď, jediné spuštění by z každé nové chyby udělalo tolerovanou a pravidlo by skončilo.

<!-- code: scripts/lib/demos.mjs :: export const shrink -->
```javascript
export const shrink = (found, tolerated) => tolerated.filter((x) => found.includes(x));
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export const shrink`
<!-- /code -->

Zachová jen to, co v seznamu už bylo a co se pořád nachází. Vlastnost to říká pro jakékoli dva seznamy: nic nového nevstoupí, druhý zápis nic nezmění a co bylo odmítnuté, zůstane odmítnuté. Takové věty znáte z [druhé lekce](@/academy/property-that-bites.cs.md).

```sh
node --test scripts/check-academy.mjs
```

## Krok třetí: co do seznamu nepatří

Teď chyba, kvůli které tato lekce vznikla. [Jiný můj veřejný web](https://korczis.github.io/homenet-public/) má bránu proti jménům, která nejsou odkazem. Její seznam měl 108 položek a 35 z nich byla jména repozitářů na jediné stránce. Tu stránku plní data, která úloha každé ráno obnovuje.

Dne 20. prosince jeden repozitář z dat zmizel. Jeho položku už nikdo nenašel, brána udělala, co říká první krok, a web se přestal nasazovat. V kódu se nezměnilo nic. Brána měla pravdu, chyba byla v seznamu: **obsahoval data.**

| Položka jmenuje | Mění se, když | Patří do seznamu? |
| --- | --- | --- |
| místo v kódu | ho někdo upraví | ano |
| hodnotu z denních dat | se data změní, v noci a sama | ne |
| jednu věc z mnoha, které vyrábí stejná šablona | přibude další věc | ne, opravte šablonu |

Smazat ten jeden řádek by pomohlo do příští změny. Oprava patřila do šablony: jméno na každé kartě se stalo odkazem a stejně tak nadpisy, které se opakují na stránce každého stroje. Seznam klesl ze 108 položek na 38 a čerstvá data ani nový stroj už ho takhle nerozbijí.

## Krok čtvrtý: zaveďte to u sebe

1. Ať kontrola vypisuje nálezy po jednom na řádek, seřazené a bez čísel řádků. Číslo řádku se posune s každou úpravou nad ním.
2. Jednou je uložte jako seznam a přečtěte si ho. Položky, které se liší jen jménem, ukazují na jednu šablonu.
3. V [průběžné integraci](@/glossary/github-actions.cs.md) odmítněte oba rozdíly a vypište řádky.
4. Dejte kontrole sestavení, které musí odmítnout, a podívejte se, že ho odmítne.

Stejný tvar mají i hotové nástroje. ESLint má [hromadná potlačení](https://eslint.org/docs/latest/use/suppressions) a PHPStan má [baseline](https://phpstan.org/user-guide/baseline). Přečtěte si, jak který zachází s položkou, kterou už nikdo nenašel, protože právě v tom se liší.

Tento web myšlenku používá pro [odkazy mezi svými stránkami](https://github.com/korczis/korczis.github.io/blob/master/scripts/link-graph.mjs): výjimka potřebuje napsaný důvod, a když už není potřeba, sestavení selže. Její seznam je dnes prázdný.

## Kde se to láme

- **Skrývá velikost dluhu.** Zelený výsledek neříká nic o stovce tolerovaných chyb. Vypisujte jejich počet při každém běhu.
- **Umí stát roky na místě.** Ke zkracování seznam nic nenutí. Když sáhnete na soubor, opravte i jeho položky.
- **Nehodí se na nebezpečí.** Uniklé heslo nebo bezpečnostní díra není dluh, který se splatí později. Takové nálezy se opravují dřív, než pravidlo začne platit.

## Kam dál

Podívejte se ve svém projektu na jednu kontrolu, která jen varuje. Spočítejte její nálezy, seskupte je podle toho, co je vyrobilo, a zjistěte, kolik šablon za tím číslem stojí. Obvykle jich je mnohem méně, než jste se báli.
