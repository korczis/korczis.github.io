+++
title = "A floor you can prove"
description = "Build a quality gate that padding cannot cheat: measure in Rust, judge by a Rhai script, run it in the browser and prove the definition in Lean."
template = "lesson.html"
weight = 3

[extra]
og_title = "Lesson: a quality floor that padding cannot cheat, proved in Lean"
og_image = "og/academy-a-floor-you-can-prove.png"
schema = "lesson"
demo = "depth"
minutes = 30
terms = ["rust", "rhai", "webassembly", "lean", "github-actions"]
keywords = ["Academy", "Tutorial", "Rust", "Rhai", "WebAssembly", "Lean", "Quality gate"]

[[extra.tasks]]
id = "raise"
ask = "In the demonstration, raise the floor of own words for the academy until this page fails. What does the finding tell you?"
answer = "The page, what it has and what it needs. A finding that names all three can be acted on without opening the code of the gate."

[[extra.tasks]]
id = "typo"
ask = "In the policy, misspell a part in the line `let paper`, for example `wrods`. Why is that refused and not ignored?"
answer = "An ignored typo is a floor that nobody checks, and the gate would stay green. A policy that names an unknown part cannot be judged, so the run ends as an error, not as a pass. The gate asks for the floors of every kind it meets, so a line that no page uses stays unread."

[[extra.tasks]]
id = "padding"
ask = "An author copies the same good paragraph to ten thin pages. Which number changes?"
answer = "Words go up and own words do not. Every run inside that paragraph stands on more pages than the limit allows, so none of its words count, whatever stands around it. That is the theorem of this lesson."
+++
"Every page must be worth reading" is a wish. "Every page has at least so many words" is a rule, and a bad one: paste the same paragraph everywhere and it is met. This lesson builds the rule between them, and then proves that the cheap trick is worth nothing.

It is the gate this site stands behind. [The quality page](@/quality.md) shows its last result for every kind of page.

## What you will build

Four small parts, each in the language that suits it:

| Part | Written in | Why |
| --- | --- | --- |
| The measure | Rust | reads the whole site in seconds and compiles for the browser |
| The policy | Rhai | a floor changes without a compiler |
| The laboratory | WebAssembly | a reader checks a page with the gate's own code |
| The meaning | Lean | a proof covers the inputs no test tries |

## Step one: count what is the page's own

Slide a window of five words over every page. A window that stands on more than two pages is repeated: a menu, a footer, a pasted paragraph. A word is the page's **own** when no window over it is repeated.

The first version of this gate said something softer: one unrepeated window was enough. A reviewer pasted a paragraph between unique words and the words at its edges counted. Then they slotted one name into every template sentence, and nearly all of it counted. The definition was wrong, not the code, and no test of the code would have said so.

The idea is old. Search engines look for near copies the same way, and the windows are called [shingles](https://nlp.stanford.edu/IR-book/html/htmledition/near-duplicates-and-shingling-1.html). Here the count is exact, with no sampling, because a site is small.

## Step two: judge by a script

The measure has no opinion. The floors live in a [Rhai](https://rhai.rs/book/) script, a small language that runs inside [Rust](@/glossary/rust.md) and can touch nothing outside it: no file, no network, and a limit on how long it may run.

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

Each kind has a floor of its own, under its thinnest page on the day it was set; a new kind starts from the first line. Written pages stand close to their floor. Pages made from measurements keep about a quarter of room, because a repository measured tonight has no text yet and must not stop the nightly refresh. The rule is that floors only rise.

One thing the script does not decide. A definition from the glossary is quoted on every page that uses the term, so by the letter of the rule it would be repeated text everywhere, the glossary included. Such quotations are marked in the page, and they count only for the page they come from. A page may be excused, but only with a written reason, and when it meets its floor the excuse must go.

## Step three: the same code in the browser

[WebAssembly](@/glossary/webassembly.md) runs compiled code in a page. The [usual way](https://rustwasm.github.io/docs/book/) adds a generator and its glue. For one function there is a smaller one: hand over an address and a length, and get the same back.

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

This is what the demonstration above calls. Edit the policy, measure any page of the site, and you see what the gate would say. An argument about a floor is then about a number both sides can see.

## Step four: prove what it means

Tests try many inputs. The claim here is about all of them: *no word of a repeated run is ever counted, whatever stands around it.* [Lean](https://lean-lang.org/) is a language in which the statement is a type and the proof is a program, and the compiler refuses a proof with a hole.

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

Read only what stands before `:= by`. For every site, every page and every window `x` on more than `s` pages: a word at `j` inside that window is not own. Another theorem says that adding a page never raises the count of another, so nobody gains by publishing more.

Be exact about what is proved. The proof is about the *definition*. That the Rust code follows the definition is tested: a slow version written straight from the definition must agree with the fast one on random sites. Proof for the meaning, properties for the code.

## Step five: run it

```sh
node scripts/check-core.mjs
node scripts/check-proofs.mjs
```

The first runs the tests and refuses a line none of them ran. The second checks the proofs, and also hands Lean a false statement that it must reject, for the reason given in [the lesson before](@/academy/property-that-bites.md).

## Where it breaks

- **It cannot tell whether a text is right.** A confident mistake has plenty of own words. Numbers find a stub; a reader finds a bad page.
- **It can be gamed by effort.** Someone can write long and empty, or change every fifth word of a copy. That costs nearly as much as writing, which is the point.
- **A floor set too high makes padding.** Set it from the pages you have, not from the page you imagine.

## Where to go next

Take the rule you repeat most in reviews and write it as a sentence that can be false. Then ask the questions of these lessons: can it be derived, have you seen it fail, and what does it really mean?
