+++
title = "A proof with a hole in it is a goal"
description = "A catalogue called an algorithm proved when a proof file existed. Some of the files said \"sorry\", which is how Lean spells \"to be done\". The count went down."
date = "2026-12-10"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "Testing"]

[extra]
og_title = "A proof with a hole in it is a goal"
og_image = "og/blog-a-proof-with-a-hole-is-a-goal.png"
schema = "post"
terms = ["blog", "lean", "rhai", "rust"]
keywords = ["Science and visualisation", "Testing", "Formal verification", "Theorem proving", "Honest metrics", "Tomas Korcak"]
+++
Some algorithms in [algoglyph](@/work/algoglyph.md) come with a machine-checked proof. The statement is written in [Lean](@/glossary/lean.md), and the compiler accepts the proof only if every step follows. It is the strongest thing a catalogue can say about a sort: not "we tried many lists" but "for every list".

The catalogue also counts. An entry is *backed* when it has both an executable version and a Lean file, and entries without one sit in a to-do list. One day two of the backed entries turned out to contain this word:

```lean
theorem sort_is_sorted (xs : List Nat) : Sorted (sort xs) := by
  sorry
```

## A very polite hole

`sorry` is a legitimate part of Lean. It means "accept this for now, I will prove it later". The compiler gives a warning, not an error, and the rest of the file can be developed as if the theorem were true. It is how people work on long proofs, from the outline inwards.

So the file existed, it compiled, and the theorem in it had a fine name. The only thing missing was the proof.

Our check asked whether the file was there. That had been a reasonable question on the day it was written, when a proof file appeared only with a finished proof. Then the way of working changed, and the question did not.

## Look for the hole

The check now opens the file. If it holds `sorry`, or its sibling `admit`, the entry is not backed: it goes back to its to-do list until the theorem is proved. Odd-even sort and circle sort went back that day. The number on the page fell by two, and it became true.

One detail decides whether such a check is any good. The word may appear in a *comment*, such as "no sorry left here", and that is not a hole. So comments are removed first, and since Lean allows a comment inside a comment, they have to be matched in pairs. A plain text search would have accused finished proofs, and people stop listening to a check that accuses the innocent.

```mermaid
%% title: When an algorithm counts as backed
%% lead: A file is evidence only when it says what it claims to say.
flowchart LR
  entry([Catalogue entry]) --> exec{Runs?}
  exec -.->|no| todo[To-do list]
  exec -->|yes| file{Lean file?}
  file -.->|no| todo
  file -->|yes| hole{Any hole?}
  hole -.->|yes| todo
  hole -->|no| backed[Backed]
```

## The list is allowed to be long

The two did not vanish. They stand in the list of open goals under their own names, where a visitor can see them. I think an open goal is worth showing. It says what we believe and have not proved, and nobody can mistake it for the other thing.

## Files that stand in for facts

The same pattern is everywhere once you look for it:

- a test file exists, and every test in it is skipped;
- a policy document exists, and its third section says "TBD";
- a backup file exists, and it has zero bytes.

In each case somebody checks that the file is there, because that is easy to check, and the result is reported as the fact itself. When a number depends on files existing, open a few of them. Then teach the check to do it for you.

The change is [commit b4d921cf](https://github.com/korczis/algoglyph/commit/b4d921cf).
