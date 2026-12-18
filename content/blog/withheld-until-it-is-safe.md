+++
title = "Withheld until it is safe"
description = "A visualiser mode flashed up to 3.5 times a second on the default setting, above the accessibility limit. It went offline first and gets fixed after."
date = "2026-12-02"
template = "post.html"

[taxonomies]
tags = ["Media and art", "JavaScript", "Testing"]

[extra]
og_title = "Withheld until it is safe"
og_image = "og/blog-withheld-until-it-is-safe.png"
schema = "post"
terms = ["blog", "wcag", "webgl", "javascript", "playwright", "risk-assessment"]
keywords = ["Media and art", "JavaScript", "Testing", "Photosensitivity", "Accessibility", "Flash detection", "Tomas Korcak"]
+++
Flashing light can trigger a seizure in people with photosensitive epilepsy, some of whom do not know they have it until it happens. The web accessibility guidelines, [WCAG](@/glossary/wcag.md), therefore set a hard limit: nothing on a page may flash more than three times in any second.

A music visualiser is close to the worst case. Its whole job is to react to a beat, and dance music has about two beats a second before you count anything between them.

## Counting a flash

"It does not seem to flash much" is not a measurement. The guideline defines a flash exactly: a pair of opposing changes in relative luminance of at least 10 %, where the darker of the two states is below 0.8. And it must cover a large enough part of the field of view.

The measurement in [Sonic Playground](@/work/sonic-playground.md) follows the definition. The picture is reduced to a small grid of cells. Each cell's luminance is a signal over time, and so is the average of each region. The reading is the largest number of flashes in any sliding second.

One detail decides everything. Luminance has to be averaged in *linear* light. The bytes of an image are gamma-encoded, and averaging those makes sparse bright detail look much darker than it is. A cell that was one quarter white read as 0.051 instead of 0.25. The wrong average is wrong in the dangerous direction.

## Three runs of one mode

The mode called *rave*, at the ordinary setting, read in three runs:

| Run | Local flashes a second | Whole-field flashes a second |
| --- | --- | --- |
| 1 | 3 | 3.5 |
| 2 | 2.5 | 3.5 |
| 3 | 2.5 | 2.5 |

The third run alone would pass. That is why one run is not enough, and why the bar for letting a mode back in is 2.5 and not 3. A reading of exactly three has no room for the noise of the measurement.

It also has to hold at 60, 44 and 30 frames a second. A slower computer draws fewer frames, so each change between two frames is bigger, and something smooth on a fast machine can become a strobe on a slow one.

## Block first

There is an order of steps here, a rule I had set two days earlier: block first, fix after. A mode over the limit is withdrawn the same day. It is not offered in the menu, in the cycle or at random. An old link that names it still works and opens a safe mode, so nobody lands on an error.

It costs something. The most spectacular modes are the ones that flash, and the list of withheld ones got long. The alternative is to leave it running while somebody looks for a nice fix, and during that time the person at risk is a visitor who agreed to nothing.

The change itself is five lines in a data file. The fix comes later at the source, in the mode's own drawing, and has to earn its way back by measurement.

## If your page moves

You do not need a visualiser to have this problem. Autoplaying video, an animated banner, a loading effect or a glitch in a transition will do. Measure the worst second and not the average one, measure it on a slow machine, and decide in advance what happens when the number is too high. Deciding it afterwards, you will be looking at something beautiful.

The change is [commit f7a91edd](https://github.com/korczis/sonic-playground/commit/f7a91edd).
