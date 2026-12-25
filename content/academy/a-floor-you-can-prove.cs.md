+++
title = "Práh, který se dá dokázat"
description = "Postavte bránu kvality, kterou neošidí vata: měří ji Rust, soudí skript v Rhai, běží i v prohlížeči a její definici dokazuje Lean."
template = "lesson.html"
weight = 3

[extra]
og_title = "Lekce: práh kvality, který neošidí vata, dokázaný v jazyce Lean"
og_image = "og/cs-academy-a-floor-you-can-prove.png"
schema = "lesson"
demo = "depth"
minutes = 30
terms = ["rust", "rhai", "webassembly", "lean", "github-actions"]
keywords = ["Akademie", "Tutoriál", "Rust", "Rhai", "WebAssembly", "Lean", "Brána kvality"]

[[extra.tasks]]
id = "raise"
ask = "V ukázce zvyšujte práh vlastních slov pro akademii, dokud tato stránka nepropadne. Co vám nález řekne?"
answer = "O kterou stránku jde, kolik má a kolik potřebuje. Nález se všemi třemi údaji lze vyřešit bez otevření kódu brány."

[[extra.tasks]]
id = "typo"
ask = "Udělejte v pravidlech překlep na řádku `let paper`, třeba `wrods`. Proč se odmítne, a ne přeskočí?"
answer = "Přeskočený překlep je práh, který nikdo nekontroluje, a brána by zůstala zelená. Podle pravidel s neznámou položkou nejde soudit, takže běh končí chybou, ne úspěchem. Brána se ptá na prahy každého druhu, který potká, takže řádek, který žádná stránka nepoužije, zůstane nepřečtený."

[[extra.tasks]]
id = "padding"
ask = "Autor zkopíruje stejný dobrý odstavec na deset chudých stránek. Které číslo se změní?"
answer = "Přibudou slova, ale ne vlastní slova. Každý úsek uvnitř odstavce stojí na více stránkách, než limit dovoluje, takže se z něj nepočítá ani slovo, ať kolem něj stojí cokoli. Přesně to říká věta z této lekce."
+++
„Každá stránka musí stát za přečtení“ je přání. „Každá stránka má aspoň tolik slov“ je pravidlo, ale špatné: stačí všude vložit stejný odstavec. V této lekci postavíme pravidlo mezi nimi a pak dokážeme, že laciný trik nemá žádnou cenu.

Je to brána, za kterou stojí tento web. Její poslední výsledek pro každý druh stránky ukazuje [stránka o kvalitě](@/quality.cs.md).

## Co postavíte

Čtyři malé části, každou v jazyce, který se na ni hodí:

| Část | Jazyk | Proč |
| --- | --- | --- |
| Měření | Rust | přečte celý web za pár vteřin a přeloží se i pro prohlížeč |
| Pravidla | Rhai | práh se změní bez překladače |
| Laboratoř | WebAssembly | čtenář změří stránku kódem samotné brány |
| Význam | Lean | důkaz pokryje vstupy, které žádný test nezkusí |

## Krok první: spočítejte, co je stránce vlastní

Posouvejte po každé stránce okno o pěti slovech. Okno, které stojí na více než dvou stránkách, se opakuje: nabídka, patička, vložený odstavec. Slovo je stránce **vlastní**, když se neopakuje žádné okno, které přes něj vede.

První verze brány byla mírnější: stačilo jediné neopakované okno. Recenzent vložil odstavec mezi jedinečná slova a slova na jeho okrajích se počítala. Pak do každé šablonové věty dosadil jedno jméno a počítalo se skoro všechno. Chybná byla definice, ne kód, a žádný test kódu by to neřekl.

Myšlenka je stará. Vyhledávače tak hledají téměř shodné kopie a oknům se říká [shingles](https://nlp.stanford.edu/IR-book/html/htmledition/near-duplicates-and-shingling-1.html). Tady se počítá přesně a bez vzorkování, protože web je malý.

## Krok druhý: nechte soudit skript

Měření nemá názor. Prahy jsou ve skriptu v jazyce [Rhai](https://rhai.rs/book/). Je to malý jazyk, který běží uvnitř [Rustu](@/glossary/rust.cs.md) a na nic venku nedosáhne: na soubory ani na síť, a má omezenou i dobu běhu.

<!-- code: data/page-depth.rhai :: fn floors(kind) -->
```rust
fn floors(kind) {
    let paper = #{ words: 120, own: 20, sections: 4, sources: 1, figures: 1 };
    switch kind {
        "home" => paper + #{ words: 6500, own: 5500, sections: 30, sources: 80, figures: 15 },
        "about" => paper + #{ words: 1500, own: 1300, sections: 12, sources: 15 },
        "hire" => paper + #{ words: 1300, own: 1100, sections: 10, sources: 12 },
        "stack" => paper + #{ words: 850, own: 750, sections: 8, sources: 12 },
        "quality" => paper + #{ words: 1100, own: 1000, sections: 8, sources: 15 },
        "interfaces" => paper + #{ words: 8000, own: 8000, sections: 6, sources: 150 },
        "repositories" => paper + #{ words: 3000, own: 2500, sources: 300 },
        "production" => paper + #{ words: 700, own: 600, sources: 50 },
        "pf" => paper + #{ words: 400, own: 330, sections: 8, sources: 10 },
        "work" => paper + #{ words: 320, own: 50, sections: 6, sources: 4 },
        "blog" => paper + #{ words: 630, own: 400, sections: 8, sources: 4, figures: 5 },
        "academy" => paper + #{ words: 400, own: 330, sections: 8, sources: 7 },
        "services" => paper + #{ words: 850, own: 410, sections: 15, sources: 12 },
        "skills" => paper + #{ words: 190, own: 22, sections: 5, sources: 2 },
        "tags" => paper + #{ words: 130, sources: 6 },
        "cases" => paper + #{ words: 400, own: 200, sources: 10 },
        "projects" => paper + #{ words: 230, own: 70, sources: 8 },
        "glossary" => paper + #{ words: 210, own: 95, sections: 5 },
        _ => paper
    }
}
```

[`data/page-depth.rhai`](https://github.com/korczis/korczis.github.io/blob/master/data/page-depth.rhai): `fn floors(kind)`
<!-- /code -->

Každý druh stránky má vlastní práh, pod nejchudší stránkou v den, kdy vznikl. Nový druh začíná na prvním řádku. Psané stránky stojí těsně nad prahem. Stránky vzniklé z měření mají asi čtvrtinu rezervy, protože repozitář změřený dnes v noci ještě žádný text nemá a nesmí kvůli tomu zastavit obnovu dat. Pravidlo zní, že se prahy jen zvyšují.

Jednu věc skript nerozhoduje. Definici ze slovníku cituje každá stránka, která pojem používá, takže by podle litery pravidla byla opakovaným textem všude, i ve slovníku samotném. Takové citace jsou ve stránce označené a počítají se jen té, ze které pocházejí. Stránku lze omluvit, ale jen s napsaným důvodem, a jakmile práh splní, omluva musí zmizet.

## Krok třetí: stejný kód v prohlížeči

[WebAssembly](@/glossary/webassembly.cs.md) spouští na stránce přeložený kód. [Obvyklý postup](https://rustwasm.github.io/docs/book/) přidá generátor a spojovací kód. Na jednu funkci stačí méně: předejte adresu a délku a totéž dostanete zpátky.

<!-- code: crates/page-depth/src/wasm.rs :: pub unsafe extern "C" fn measure_page -->
```rust
pub unsafe extern "C" fn measure_page(at: *const u8, len: usize) -> Answer {
    let answer = match serde_json::from_slice::<serde_json::Value>(std::slice::from_raw_parts(at, len)) {
        Ok(q) => {
            let text = |key: &str| q[key].as_str().unwrap_or_default();
            page_json(text("path"), text("lang"), q["own"].as_u64().unwrap_or(0) as usize, text("site"), text("html"), text("policy"))
        }
        Err(e) => json!({ "error": e.to_string() }).to_string(),
    };
    let bytes = answer.into_bytes().into_boxed_slice();
    let len = bytes.len();
    Answer(Box::into_raw(bytes).cast(), len)
}
```

[`crates/page-depth/src/wasm.rs`](https://github.com/korczis/korczis.github.io/blob/master/crates/page-depth/src/wasm.rs): `pub unsafe extern "C" fn measure_page`
<!-- /code -->

Tohle volá ukázka nahoře. Upravte pravidla, změřte libovolnou stránku webu a uvidíte, co by řekla brána. Spor o práh se pak vede o číslo, které vidí obě strany.

## Krok čtvrtý: dokažte, co to znamená

Testy zkusí mnoho vstupů. Tady ale tvrdíme něco o všech: *žádné slovo opakovaného úseku se nikdy nepočítá, ať kolem něj stojí cokoli.* [Lean](https://lean-lang.org/) je jazyk, ve kterém je tvrzení typem a důkaz programem. Překladač odmítne důkaz, ve kterém něco chybí.

<!-- code: crates/page-depth/lean/PageDepth.lean :: theorem repeated_run_is_worth_nothing -->
```text
theorem repeated_run_is_worth_nothing (k s : Nat) (site : List (List α)) (page : List α)
    (x : Nat × List α) (hx : x ∈ runs k page) (hs : s < shared k site x.2)
    (j : Nat) (hj : x.1 ≤ j ∧ j < x.1 + k) : isOwn k s site page j = false := by
  rw [Bool.eq_false_iff]
  intro h
  simp only [isOwn, Bool.and_eq_true, List.all_eq_true, decide_eq_true_eq] at h
  exact absurd (h.2 x hx hj) (Nat.not_le.mpr hs)
```

[`crates/page-depth/lean/PageDepth.lean`](https://github.com/korczis/korczis.github.io/blob/master/crates/page-depth/lean/PageDepth.lean): `theorem repeated_run_is_worth_nothing`
<!-- /code -->

Čtěte jen to, co stojí před `:= by`. Pro každý web, každou stránku a každé okno `x` na více než `s` stránkách: slovo na místě `j` uvnitř toho okna není vlastní. Jiná věta říká, že přidaná stránka nikdy nezvýší počet u jiné, takže vydáváním dalších stránek nikdo nic nezíská.

Buďte přesní v tom, co je dokázané. Důkaz mluví o *definici*. Že se jí kód v Rustu drží, je otestované: pomalá verze napsaná přímo podle definice se musí s rychlou shodnout na náhodných webech. Důkaz pro význam, vlastnosti pro kód.

## Krok pátý: spusťte to

```sh
node scripts/check-core.mjs
node scripts/check-proofs.mjs
```

První příkaz spustí testy a odmítne řádek, který žádný z nich neprovedl. Druhý zkontroluje důkazy a předloží Leanu i nepravdivé tvrzení, které musí odmítnout. Důvod znáte z [předchozí lekce](@/academy/property-that-bites.cs.md).

## Kde se to láme

- **Nepozná, jestli je text pravdivý.** Sebejistý omyl má vlastních slov dost. Čísla najdou prázdnou stránku, špatnou najde čtenář.
- **Dá se ošidit námahou.** Někdo může psát dlouze a prázdně nebo v kopii změnit každé páté slovo. Stojí to ale skoro stejně jako psát, a o to jde.
- **Příliš vysoký práh vyrábí vatu.** Nastavte ho podle stránek, které máte, ne podle té vysněné.

## Kam dál

Vezměte pravidlo, které při revizích opakujete nejčastěji, a napište ho jako větu, která může být nepravdivá. Pak si položte otázky z těchto lekcí: dá se odvodit, viděli jste ho selhat a co doopravdy znamená?
