+++
title = "A grammar from music to picture"
description = "Every mode of a music visualiser had its own idea of loud, bright and on the beat. One shared mapping gives them a common language and the same limits."
date = "2026-11-23"
template = "post.html"

[taxonomies]
tags = ["Media and art", "JavaScript"]

[extra]
og_title = "A grammar from music to picture"
og_image = "og/blog-a-grammar-from-music-to-picture.png"
schema = "post"
terms = ["blog", "webgl", "web-audio", "javascript", "data-visualisation"]
keywords = ["Media and art", "JavaScript", "Music visualisation", "Circle of fifths", "Audio analysis", "Tomas Korcak"]
+++
A music visualiser grows by modes. You write one that draws bars, then one with particles, then a tunnel. Each takes the spectrum and invents its own answers: what counts as loud, what colour this is, what a beat should do. After a dozen the collection feels like a dozen programs, and fixing anything means fixing it a dozen times.

In [Sonic Playground](@/work/sonic-playground.md) I replaced those private answers with one. Between the audio analysis and the drawing code now sits a single mapper, and a mode may draw only with the signals it hands out.

## Loud compared with what?

Raw level is a bad signal. A modern master sits near the ceiling the whole time, and a solo piano recording never gets close to it. Scale by the absolute level and the first is always frantic, the second always asleep.

So every level is compared with its own last few seconds, an idea borrowed from MilkDrop. One means normal for this song; below 0.7 is quiet, above 1.3 is loud. A ballad and a wall of guitars both get to swing, because each is measured against itself.

## What follows what

| In the music | In the picture |
| --- | --- |
| Key | Hue, placed on the circle of fifths |
| How clearly one key sounds | Saturation |
| Brightness of the timbre | Lightness |
| Beat and bar | Pulses, and a slight anticipation |
| Kick, snare, hats | A strong, a medium and a scattered accent |
| A new section | A new variant of the scene, crossfaded |

The hue is my favourite row. On a piano, C and C sharp are neighbours, but to the ear they are far apart. On the circle of fifths the neighbours are keys that share most of their notes. Put hue on that circle and a common modulation moves the colour a little, while an unusual one moves it a lot. The colour follows what the listener feels without being told.

Saturation then works as honesty. When no key stands out, in noise or in a drum solo, the picture goes grey instead of picking a colour at random.

## Time without a frame rate

A level that jumps straight from value to value flickers. Each signal therefore rises quickly and falls slowly, with both speeds given in seconds. That detail matters: a smoothing written "per frame" runs twice as fast on a 120 Hz display, and the same song looks nervous on the better screen.

The slider for how strongly the picture reacts scales only the swing around the resting value. Turned down to zero it leaves a calm picture, and it never leaves a black one.

## Why limits belong in the same place

A shared mapping is also the only sensible place for rules no mode may break. Reduced motion, asked for in the system settings, caps movement and turns impulses into colour. Flashing is limited here too. When each mode computed its own brightness, such a promise could only be checked mode by mode.

The grammar does not make the modes look alike. It removes decisions that were never about style, and what is left to each mode is what it draws.

The mapper is [commit 2af9e198](https://github.com/korczis/sonic-playground/commit/2af9e198). The signals come from the [Web Audio API](@/glossary/web-audio.md), and the heavier modes draw in [WebGL](@/glossary/webgl.md).
