+++
title = "Guess first, then run both"
description = "Dijkstra or A*? An interactive experiment asks for your guess before it runs. On one map A* saves almost half the work, and on another it saves nothing."
date = "2026-12-06"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "TypeScript", "Rust"]

[extra]
og_title = "Guess first, then run both"
og_image = "og/blog-guess-first-then-run-both.png"
schema = "post"
terms = ["blog", "rust", "webassembly", "data-visualisation"]
keywords = ["Science and visualisation", "Rust", "Dijkstra", "A* search", "Interactive learning", "Tomas Korcak"]
+++
Ask somebody who has taken an algorithms course which is better, Dijkstra or A\*, and you will hear "A\*, it is faster". It is the kind of answer that ends thinking. Faster where? By how much? Always?

[algoglyph](@/work/algoglyph.md) has a page where you find out on your own map, and it begins with a question you have to answer before anything moves.

## The two searches in one paragraph

Both look for the shortest path on a grid and keep a queue of cells to visit. Dijkstra always takes the cell nearest to the start. A\* adds an estimate of the distance that remains and takes the cell with the smallest sum. The estimate pulls it towards the goal. If it never overestimates, the path is still the shortest.

## Four maps

The unit is a processed cell, that is, a cell taken from the queue and accepted.

| Map | Dijkstra | A\* |
| --- | --- | --- |
| A wall with a passage off to the side | 219 | 125 |
| The passage on the straight line | 187 | 17 |
| The wall closed, no path | 130 | 130 |
| The estimate switched off | 219 | 219 |

In the second row, A\* is almost embarrassing: it walks straight to the goal and looks at nothing else. In the third, the estimate is worthless. To prove that no path exists, you have to visit everything you can reach, and no cleverness shortens that. In the fourth, A\* without its estimate *is* Dijkstra, cell for cell.

So the honest answer is: A\* is better by as much as your estimate knows about the map.

## Why the guess comes first

You can look at an animation for a minute and learn only that it was pretty. If you first have to say which search will visit fewer cells, you have something to lose, and you watch differently. The page then compares each guess with the measurement and explains the difference.

Three decisions keep the guess honest:

- The guess locks once the run starts. Otherwise everyone would turn out to be right.
- "Not sure" is a full answer. Without it people would click at random and the page would praise luck.
- Changing the map clears the guess and the result. A link you share carries the map, never your guess.

## The speed you see is not the speed

Both animations move one cell per step, so it is easy to think the one that ends first is the faster program. It is not a stopwatch. A\* does more work per cell, since it has to compute the estimate. The page says this next to the result, because an honest picture can still teach something false if one sentence is missing.

## One implementation

The search runs in [Rust](@/glossary/rust.md) compiled to [WebAssembly](@/glossary/webassembly.md), and the same code answers on the command line, over HTTP and to AI agents. The page replays the trace the real code produced. It has no second version of the algorithm written for the animation, and so the picture cannot drift away from the thing it explains.

The numbers in the table are claims in the page's source, and a test recomputes them on every build. If somebody changes the tie-breaking, the table is refused before a reader can see it.

The experiment is [commit 3a4660a0](https://github.com/korczis/algoglyph/commit/3a4660a0).
