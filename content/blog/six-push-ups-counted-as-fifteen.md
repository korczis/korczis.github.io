+++
title = "Six push-ups counted as fifteen"
description = "A camera measures the elbow and a counter watches a single line. Noise crosses it again and again. A pair of lines and a memory, an idea from 1938, count right."
date = "2026-12-07"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "TypeScript"]

[extra]
og_title = "The push-ups that were counted twice"
og_image = "og/blog-six-push-ups-counted-as-fifteen.png"
schema = "post"
terms = ["blog", "data-visualisation", "mediapipe"]
keywords = ["Science and visualisation", "Schmitt trigger", "Hysteresis", "Pose estimation", "Tomas Korcak"]
+++
Counting push-ups with a camera sounds solved. A model finds the shoulder, the elbow and the wrist, three points give an angle, the angle goes down and comes back up. One dip, one push-up.

On a synthetic set in [algoglyph](@/work/algoglyph.md), six full repetitions and a little noise on the angle, the obvious counter says fifteen.

## The line that gets crossed too often

The obvious counter draws a line at 125° and counts every time the angle falls through it. With perfect data this is right.

A real camera is off by a few degrees on every frame. While the arm passes the line, the noise carries the angle back above it, below it, above it. One descent, two or three crossings. With 4° of noise the counter gave between 10 and 18 for the same six push-ups, depending only on the random seed.

## Smooth it, then?

That is everybody's first idea. A moving average calms the signal and makes false crossings rarer. Rarer is not never: the smoothed counter still said nine. And smoothing has a price, because every count now comes later. You tune it stronger, the delay grows, and the number is still not right.

## Two lines and a memory

In 1938 Otto Schmitt built a circuit for exactly this problem. Not one line but two, and a state in between. The same thing for push-ups:

- above 150° the arms are locked out: the state is UP;
- below 100° the body is down: the state is DOWN;
- **between them nothing happens**, whatever the angle does there;
- a count is the step from DOWN back to UP.

Noise of a few degrees cannot carry an angle across a band fifty degrees wide. The trigger counts six, for every seed I tried, with no smoothing and no added delay.

| Counter, 4° of noise | Counts for 6 done |
| --- | --- |
| One line | 15 |
| One line, smoothed | 9 |
| Two lines, 50° apart | 6 |
| Two lines, 2° apart | 9 |

The last row is the important one. Two lines close together are one line again. The band has to be wider than the noise, about four standard deviations in these runs, and narrower than the movement.

## The lines mean something

What I like most is that the thresholds stop being magic numbers. 150° means the arms were locked out. 100° means the body went down properly. Change them and you have changed the *definition* of a push-up, which is something you can discuss with a coach.

It also sorts out the cheating. A dip that starts, turns back halfway and never reaches the lower line is a partial repetition. The trigger notices it and reports it separately. The single line at 125° counts it as a full one.

## Not only push-ups

A thermostat does this, or the boiler would click on and off all evening. So should an alert on a server's load, a "user is online" indicator, and an automatic scaling rule. Whenever something flickers around a limit, people reach for an average. First try giving it a second line.

The page where you can drag both lines yourself is [commit aa43cb4a](https://github.com/korczis/algoglyph/commit/aa43cb4a).
