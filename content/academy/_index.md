+++
title = "Academy"
description = "Short lessons on how this site checks itself, each with a live demonstration, the code as the repository has it, and tasks with answers."
template = "academy.html"
page_template = "lesson.html"
sort_by = "weight"

[extra]
og_title = "Academy: lessons on software that checks itself, with live demonstrations"
og_image = "og/academy.png"
schema = "collection"
terms = ["markdown", "javascript", "rust", "rhai", "webassembly", "lean"]
keywords = ["Academy", "Tutorials", "Property-based testing", "Rust", "WebAssembly", "Lean", "Tomas Korcak"]
article_title = "How these lessons are kept true"
+++
A tutorial starts to age on the day it is published. The code moves on, the page keeps the old version, and the reader is the one who finds out. These lessons are built so that this cannot happen quietly.

**The code is not copied.** A lesson names a file and the line where a block begins, and [a script](https://github.com/korczis/korczis.github.io/blob/master/scripts/build-academy.mjs) writes the block in. When the file changes and the lesson does not, the build stops. It stops as well when a lesson tells you to run a command or open a file that no longer exists.

**The demonstration is the real thing.** What you try on a page is the module this site is built and checked with, bundled for your browser. Nothing is sent anywhere, and there is no recording.

**Every task has its answer.** Try first, then open it. The tasks are chosen so that the demonstration can settle them.

## Who it is for

You write software and can read [JavaScript](@/glossary/javascript.md). The third lesson adds [Rust](@/glossary/rust.md), [Rhai](@/glossary/rhai.md) and [Lean](@/glossary/lean.md); you need to know none of them, because each is explained where it appears. Take the lessons in order the first time: each one ends with the question the next one answers.

## What connects them

One idea in four sizes. First a file that is made from its source instead of by hand. Then a test you have seen fail. Then a rule whose meaning is proved, not only tried. Last, a way to bring such a rule to a project that does not meet it yet.

| Lesson | You try | You can say afterwards |
| --- | --- | --- |
| A picture nobody draws | a text that becomes its own picture | this file cannot be out of date |
| A test that can fail | a defect the test misses until you make it wait | I have seen this check refuse |
| A floor you can prove | a page measured by rules you may change | I know what this number means |
| A list that only shrinks | an old debt that a gate lets fall and never grow | this rule holds from today |

The [blog](@/blog/_index.md) tells what went wrong on the way, [the quality page](@/quality.md) shows every check with its last result, and [the interfaces](@/interfaces.md) serve the same data to a program.

Found a mistake? The source of every lesson is linked under it, and a correction is welcome as [an issue](https://github.com/korczis/korczis.github.io/issues).
