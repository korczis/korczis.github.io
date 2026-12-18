+++
title = "Perfect recall on five punches"
description = "Everything found in a handful of tries is 100 %, and it is hardly evidence. An interval from 1927 says what such a score is worth; an empty class gets none."
date = "2026-12-09"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "TypeScript", "Testing"]

[extra]
og_title = "Perfect recall on a handful of punches"
og_image = "og/blog-perfect-recall-on-five-punches.png"
schema = "post"
terms = ["blog", "source-criticism", "monte-carlo-simulation"]
keywords = ["Science and visualisation", "Testing", "Wilson score interval", "Recall", "Evaluation metrics", "Tomas Korcak"]
+++
A recogniser of punches and exercises is tested on recordings for which it is known what really happened. The result used to be a table of percentages, and some rows said 100 %.

Look closer at such a row and it says: five were thrown, five were found. Is that a perfect recogniser? Toss a coin five times, get five heads, and nobody claims the coin has no other side.

## How much is five of five worth

An American statistician, Edwin Wilson, published an answer in 1927. For a count of successes out of a number of trials it gives a range of true rates that fit what was seen.

| Found | Share | 95 % interval |
| --- | --- | --- |
| 5 of 5 | 100 % | 57 % to 100 % |
| 20 of 20 | 100 % | 84 % to 100 % |
| 100 of 100 | 100 % | 96 % to 100 % |
| 18 of 20 | 90 % | 70 % to 97 % |

The first three rows have the same percentage and mean quite different things. Five of five is compatible with a recogniser that misses four punches out of ten.

The formula from school, the one with plus or minus, breaks exactly here. At 100 % it gives an interval of zero width: absolute certainty from five tries. Wilson's interval stays sensible at the edges and with few samples, which is where my tests live.

In [Prismatic BoxER](@/work/prismatic-boxer.md) every recall now carries this interval. The code is tested against values published in a 1998 paper, to four decimal places, because a formula copied from a web page deserves the same suspicion as anything else on the internet.

## The class that nobody tested

The second change is smaller and, I think, more important. What is the recall for squats in a recording with no squats? Zero found of zero thrown.

The old code said 1, that is, 100 %. It is a common choice, so that the division does not fail. It also means that an exercise nobody tested *raises* the average. Delete the labels from a recording and the results improve.

Now the answer is *undefined*, shown as a dash, and it does not enter any average. And one more rule: if a recall was a number in the last accepted run and is undefined today, the test fails. The recording has lost its labels, and somebody has to look at it.

## What the interval does not know

It describes only chance in picking the samples. The recordings are made by a synthetic athlete, who moves by the same model that says what was correct. So the interval says nothing about how the program copes with a real person in bad light. The documentation says this right beside the numbers.

A narrow interval around the wrong question is the most convincing kind of mistake.

## Before you believe a percentage

Ask three things: out of how many, what happens to the empty groups, and who decided what was correct. A dashboard that says "100 %, 5 of 5" is honest. One that says only "100 %" has left out the part you needed.

The change is [commit 40961322](https://github.com/korczis/prismatic-boxer/commit/40961322).
