+++
title = "The sound that survives a change of page"
description = "In a browser acoustics lab, leaving a page used to silence everything. Now the tone plays on and only a measurement stops. One table says which and why."
date = "2026-11-24"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "JavaScript"]

[extra]
og_title = "The sound that survives a change of page"
og_image = "og/blog-the-sound-that-survives-a-page.png"
schema = "post"
terms = ["blog", "web-audio", "javascript", "alpine-js", "playwright"]
keywords = ["Science and visualisation", "JavaScript", "Audio routing", "State ownership", "Policy table", "Tomas Korcak"]
+++
[Oscilla](@/work/oscilla.md) is an acoustics laboratory that runs in the browser: a generator, a synthesiser, a sequencer, measurements. Its parts live on separate pages of one application, and until this day, moving between them silenced whatever was playing.

It was a safe choice and an annoying one. You set a tone, go to the analyser to look at it, and the thing you wanted to look at is gone.

## Two kinds of sound

The obvious fix, "keep playing", is wrong in one case. A measurement plays a signal too, and listens to the room at the same time. If the sound stays on while you wander off to another page and start something there, the recording is spoiled, and the result still looks like a result. A tone that stops is a nuisance. A measurement that silently measures the wrong thing is a lie.

So the question was not whether sound survives but whose sound survives. My answer fits in one sentence: whatever plays keeps playing, the strip always shows it and stops it, and a measurement still stops when you leave it, to protect the integrity of the run.

## A policy you can read

Before, the rule was spread over the code that handled leaving each page. Now it is one table. A row names who owns the sound, what happens on leaving, how to tell whether it is sounding, and the sentence the interface says:

| Owner | On leaving |
| --- | --- |
| Measurement, reference level | stops, unless you go to another measuring page |
| Tone, sequence, studio | plays on |
| Synthesiser, held notes | play on |
| Laboratory microphone | stays on |

The table is what the program runs; it is not documentation beside the program. A new source of sound has to add a row, and the row makes its author answer the question. Two functions that used to handle leaving had no callers left and were deleted.

## A promise needs an off switch

"Plays on" is only acceptable if it is always obvious how to stop it. There was a gap: the status bar did not count held notes as sound, so with a note ringing it would still have offered *Play*. So the same change made the bar's idea of "is something sounding" include them. Its button then reads *Stop*, and it stops them, wherever you are.

I would not ship the first half without the second. Every bit of state that outlives its page needs a visible owner and one way to end it.

## Testing what you can hear

None of this shows in a screenshot. The browser test holds a key on the synthesiser, navigates to the analyser, and reads the peak from the engine's own analyser node. If there is a peak, there is sound. Then it presses stop in the status bar and looks again. For the opposite rule, it starts a measurement, leaves, and requires that the measurement ended.

The unit tests were rewritten to the new contract and were first run against the old code, where they fail. A test that passes on both sides of a change is testing something else.

The change is [commit a6d66725](https://github.com/korczis/oscilla/commit/a6d667252). The sound comes from the [Web Audio API](@/glossary/web-audio.md) and the tests run in [Playwright](@/glossary/playwright.md).
