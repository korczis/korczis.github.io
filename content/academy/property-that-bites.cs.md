+++
title = "Test, který umí selhat"
description = "Řekněte, co musí platit pro každý vstup, nechte stroj hledat protipříklad a dokažte, že váš test umí selhat, než mu začnete věřit."
template = "lesson.html"
weight = 2

[extra]
og_title = "Lekce: test, který umí selhat, a test, který to nikdy neuměl"
og_image = "og/cs-academy-property-that-bites.png"
schema = "lesson"
demo = "property"
minutes = 20
terms = ["javascript", "nodejs", "github-actions"]
keywords = ["Akademie", "Tutoriál", "Testování vlastností", "Zmenšování protipříkladu", "async await", "Kvalita testů"]

[[extra.tasks]]
id = "silent"
ask = "Spusťte ukázku se zapnutou chybou a vypnutým čekáním. Co říká test a co našla kontrola?"
answer = "Test prošel a kontrola našla protipříklad. Platí obojí najednou: test skončil dřív, než kontrola odpověděla. Horší stav u testu není, protože hlásí bezpečí."

[[extra.tasks]]
id = "seed"
ask = "Zapněte čekání a vyzkoušejte několik semínek. Co se mění a co zůstává?"
answer = "Mění se první text, který selhal. Ten nejmenší má vždy o jeden znak víc než limit. Zmenšování odstraní náhodu jednoho běhu a nechá jen hranici, na které chyba leží."

[[extra.tasks]]
id = "weak"
ask = "Někdo funkci opraví tak, že vrací prázdný řetězec. Všimne si toho vlastnost?"
answer = "Ne. Prázdný text nikdy není moc dlouhý. Vlastnost říká, co musí platit, ne všechno, co chcete. Přidejte druhou: výsledek bez výpustky je začátkem původního textu a text v limitu se vrací beze změny."
+++
Test s příkladem se ptá: dá tento vstup tento výstup? Vstup vybíráte vy, takže zkoušíte to, co vás už napadlo. Vlastnost se ptá šířeji: **co platí pro každý vstup?** Stroj pak hledá takový, který ji poruší.

Lekce má i druhé téma a to je důležitější. Web, který právě čtete, takové testy měl, všechny byly zelené a nějakou dobu žádný z nich nemohl selhat. Příběh vypráví [článek na blogu](@/blog/the-property-nobody-waited-for.cs.md). Tady si ho zopakujete.

## Co se naučíte

- popsat vlastnost funkce jednou větou;
- přečíst protipříklad a vědět, proč je tak krátký;
- dokázat, že test umí selhat.

## Krok první: jedna věta

Vezměte funkci, která zkracuje text do náhledu. Co musí platit, ať je text jakýkoli? *Výsledek není nikdy delší než limit.* Ta věta je celý test. Neobsahuje žádný příklad, takže se nemůže schovat za šťastnou volbu.

Chyba v ukázce je skutečná a napsalo ji už mnoho lidí: text se uřízne na limitu a pak se přidá výpustka. Výsledek je o znak delší. Příklad s krátkým textem by ji nikdy neukázal.

## Krok druhý: náhodné vstupy, malé odpovědi

Běh vyrobí mnoho náhodných textů a zastaví se u prvního, který větu poruší. Surový nález je šum, dlouhý řádek náhodných písmen. Proto se *zmenšuje*: znak po znaku se ubírá, dokud text ještě selhává.

<!-- code: scripts/lib/demos.mjs :: export function property -->
```javascript
export function property(cut, { seed, runs, max = 20 }) {
  const next = random(seed);
  const fails = (text) => cut(text, max).length > max;
  for (let run = 1; run <= runs; run += 1) {
    let text = textOf(next);
    if (!fails(text)) continue;
    const first = text;
    while (fails(text.slice(0, -1))) text = text.slice(0, -1);
    return { ok: false, run, first, smallest: text, got: cut(text, max), max };
  }
  return { ok: true, run: runs, max };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export function property`
<!-- /code -->

Co zbude, leží přesně na hranici a obvykle samo pojmenuje chybu. Náhodná čísla vznikají ze semínka. Zapište ho do hlášení a selhání zopakuje kdokoli.

Tento nástroj je malý, abyste ho přečetli celý. Na skutečnou práci použijte knihovnu. Testy tohoto repozitáře běží na [fast-check](https://fast-check.dev/) a myšlenka pochází z nástroje [QuickCheck](https://hackage.haskell.org/package/QuickCheck) pro Haskell. Jeho [původní článek](https://dl.acm.org/doi/10.1145/351240.351266) se pořád dobře čte.

## Krok třetí: test, který na nic nečekal

Kontrola, která pracuje se soubory nebo sítí, odpoví později. V [JavaScriptu](@/glossary/javascript.cs.md) vrací příslib a test na něj musí počkat jediným slovem: `await`. Bez něj nic neselže. Test skončí, nástroj vypíše fajfku a kontrola běží dál sama.

<!-- code: scripts/lib/demos.mjs :: export async function report -->
```javascript
export async function report(cut, { awaited, ...options }) {
  const check = Promise.resolve().then(() => property(cut, options));
  if (!awaited) return { passed: true, found: await check };
  const found = await check;
  return { passed: found.ok, found };
}
```

[`scripts/lib/demos.mjs`](https://github.com/korczis/korczis.github.io/blob/master/scripts/lib/demos.mjs): `export async function report`
<!-- /code -->

Vyzkoušejte v ukázce všechny čtyři kombinace. Tři z nich mluví pravdu. Čtvrtá chybu má, najde ji, a přesto projde.

| Funkce | Test | Co najde kontrola | Co hlásí test |
| --- | --- | --- | --- |
| je správná | čeká | nic | prošel |
| je správná | nečeká | nic | prošel |
| má chybu | čeká | protipříklad | selhal |
| má chybu | nečeká | protipříklad | **prošel** |

## Krok čtvrtý: otestujte test

Jak si toho všimnout? Čtení nepomůže, chybějící slovo se hledá těžko. Nepomůže ani pokrytí, protože každý řádek opravdu proběhl. Pomáhá jediné: **dejte testu něco, co musí odmítnout.**

Každý z těchto souborů obsahuje tvrzení, které zjevně neplatí, a test, který vyžaduje, aby selhalo. Kdyby nástroj přestal čekat, zčervená jako první:

```sh
node --test scripts/check-posts.mjs
node --test scripts/check-academy.mjs
node --test scripts/check-papers.mjs
```

Stejný zvyk funguje u každé kontroly. Linter dostane soubor s chybou. Brána před nasazením dostane sestavení, které ven nesmí. Kontrola, kterou jste nikdy neviděli selhat, je jen naděje.

## Kde se to láme

- **Vlastnost, která opakuje kód.** Když test počítá výsledek stejně jako funkce, mýlí se obě strany společně. Popište důsledek, ne postup.
- **Příliš krotké vstupy.** Náhodná písmena neobsahují emoji ani háčky. Ptejte se, co váš generátor nikdy nevyrobí.
- **Selhání bez semínka.** Nedá se zopakovat, a tak ho někdo prohlásí za náhodu.

## Kam dál

Náhodné vstupy najdou protipříklad, ale nikdy nedokážou, že žádný není. U malé definice můžete mít i důkaz a ten vznikne v [poslední lekci](@/academy/a-floor-you-can-prove.cs.md).
