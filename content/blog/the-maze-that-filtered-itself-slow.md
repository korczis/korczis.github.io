+++
title = "The maze that filtered itself to a halt"
description = "Wilson's algorithm draws every possible maze with equal chance. One tidy line made a million cells hopeless, and shuffling once put it right."
date = "2026-12-16"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "Rust"]

[extra]
og_title = "The maze that filtered itself to a halt"
og_image = "og/blog-the-maze-that-filtered-itself-slow.png"
schema = "post"
terms = ["blog", "rust", "rand", "monte-carlo-simulation"]
keywords = ["Science and visualisation", "Rust", "Wilson's algorithm", "Uniform spanning tree", "Complexity", "Tomas Korcak"]
+++
Most maze generators have a handwriting. Some like long corridors, others lots of short dead ends, and after a while you can tell which program drew the maze.

Wilson's algorithm has none. It picks, with equal probability, from *all* the perfect mazes that fit the grid. Mathematicians call the result a uniform spanning tree. [maze-rs](@/work/maze-rs.md) has it among its generators, and for a small maze it was fine. Ask for a thousand by a thousand and you could go and make dinner.

## How it works

Put one cell into the maze. Then repeat:

1. Choose a cell that is not in the maze yet.
2. Walk from it at random until you hit the maze. If you cross your own path, cut the loop off.
3. Add the path to the maze.

The beginning is slow, because a random walk takes a long time to find a single cell. That is a property of the method. But the slowness we had was at the *end*, when nearly everything was done.

## The tidy line

Step one was written in the obvious way. Keep a list of the remaining cells, choose one at random, and after the walk filter out the cells that were just added:

```rust
remaining.retain(|cell| !in_maze(cell));
```

It is readable and correct. And it goes through the whole list after each walk. Near the end a walk adds one or two cells, and for those the program inspects everything that is left. With a million cells there are hundreds of thousands of walks. Multiply the two and you have your dinner.

## Shuffle once

The fix is to shuffle all the cells at the start, then go through them in order and skip the ones already in the maze. Every cell is looked at once. The whole bookkeeping costs as much as one single filtering did before.

But is it still Wilson's algorithm? Before, the next start was drawn at random from what remained. Now the order is settled in advance. If the result were to depend on it, we would have swapped a slow, fair generator for a fast one with a handwriting.

It does not. The proof of Wilson's algorithm holds for *any* order of the starting cells: first to last would do too. The randomness that matters is in the steps of the walk. I would not have dared to make the change on a feeling, because a slight bias in a maze is invisible. You can look at a thousand of them and see nothing.

## The same maze again

On the same day the generators got a seed. With `--seed 42` you always receive the same maze, on every platform, since the generator behind it, ChaCha8, is defined down to the bit.

It sounds like a toy and it is the opposite. When somebody reports that a maze is broken, the seed is the whole bug report. And when you rewrite a loop, a seed lets you compare the result instead of admiring it.

## Where else this hides

Look for `filter` or `retain` inside a loop. One pass is cheap. One pass per step is quadratic, and you will not notice it on test data, because ten thousand squared still fits into a coffee break.

The changes are [commit 75fc3d5](https://github.com/korczis/maze-rs/commit/75fc3d5) and [commit 0209789](https://github.com/korczis/maze-rs/commit/0209789), written in [Rust](@/glossary/rust.md).
