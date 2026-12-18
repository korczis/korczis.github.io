+++
title = "When the documentation gets the maths wrong"
description = "Porting a Bayesian calculator to a pocket device, the code said 0.988 and its own documentation 0.976. A little arithmetic by hand decides which is right."
date = "2026-11-25"
template = "post.html"

[taxonomies]
tags = ["Security and OSINT", "Testing"]

[extra]
og_title = "When the documentation gets the maths wrong"
og_image = "og/blog-when-the-docstring-is-wrong.png"
schema = "post"
terms = ["blog", "flipper-zero", "risk-assessment", "source-criticism", "decision-support-system"]
keywords = ["Security and OSINT", "Testing", "Bayesian fusion", "Porting code", "Odds form", "Tomas Korcak"]
+++
Three independent sources tell you the same thing. You trust the first at 80 %, the second at 70 %, the third at 90 %. How sure should you be?

An investigation platform of mine has a function for this, and I was porting it to C for a [Flipper Zero](@/glossary/flipper-zero.md), a pocket device with a small screen and a handful of buttons. The function's documentation has exactly this example and gives the answer 0.976. My port printed 0.988.

## The first suspect is the port

When a port and its original disagree, the port is guilty until proven otherwise. The device's processor has only single-precision floating point, so rounding was a tempting explanation. But single precision is good to about seven digits. It does not lose one in the second.

So look at the original. Its code also gives 0.988. The code and the port agreed with each other and disagreed with the sentence above the code.

## Check it by hand

Bayesian updating looks awkward in probabilities and becomes simple multiplication in odds. Start undecided, at odds of one to one. A source you trust at confidence *c* multiplies the odds by *c / (1 − c)*:

| Source | Confidence | Multiplies the odds by |
| --- | --- | --- |
| first | 0.8 | 4 |
| second | 0.7 | 2.333 |
| third | 0.9 | 9 |

The product is 84, so the odds are 84 to 1, and the probability is 84 / 85 = 0.988. The code is right. The documented number was never what this function computes.

The difference looks harmless. Turned around it is not: 0.976 leaves a doubt of 2.4 %, 0.988 leaves 1.2 %. The documentation was wrong about the remaining doubt by a factor of two, and the remaining doubt is the part a decision hangs on.

## What to do with a wrong example

Changing the port to match the documentation would have been the polite mistake. Instead:

- the device follows the code;
- a test pins the value between 0.9882 and 0.9883, with a comment that says the documentation claims otherwise and why it is not followed;
- the port's own documentation states the difference, so the next person does not repeat the search.

An example in documentation is a claim, and the only claims that stay true are those something executes. Several languages can run documented examples as tests. Where that is possible, I see no reason not to.

## A warning on the label

The formula has a condition in its first sentence: *independent* sources. Three newspapers that copied one agency report are a single source in three coats. Multiply them and you will be 98.8 % sure of one person's mistake.

No calculator can check that for you. This is why it sits in the app beside the scales for judging how reliable a source is, and why the belief stays visible on the screen as each source is added. You see a number climb after the second source, and you get to ask whether the second source was really a second one.

The calculator is [commit 30d303a](https://github.com/korczis/prismatic-flipperzero/commit/30d303a) of [Prismatic Pocket](@/work/prismatic-flipperzero.md). The habit behind it has a name in the glossary, [source criticism](@/glossary/source-criticism.md).
