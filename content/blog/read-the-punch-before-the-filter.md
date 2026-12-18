+++
title = "Read the punch before the filter"
description = "A filter that calms a camera's jitter also flattened the fastest thing in the picture. The way out was to read each moment twice, not better tuning."
date = "2026-12-08"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "TypeScript"]

[extra]
og_title = "Read the punch before the filter"
og_image = "og/blog-read-the-punch-before-the-filter.png"
schema = "post"
terms = ["blog", "mediapipe", "webassembly"]
keywords = ["Science and visualisation", "One Euro filter", "Pose estimation", "Signal processing", "Tomas Korcak"]
+++
[Prismatic BoxER](@/work/prismatic-boxer.md) is a boxing coach in the browser. A camera watches, a model estimates the body's joints on every frame, and the program names what you threw and what your guard did meanwhile.

The joints tremble. Stand still, and the estimated wrist still dances by a centimetre or two. So there is a filter between the model and the coach, the One Euro filter, a good one: it smooths a lot when you move slowly and little when you move fast.

And straight punches thrown at the camera were disappearing.

## Why that punch

A punch from the side crosses the picture. The wrist travels a long way in a few frames, and even after filtering plenty of movement is left.

A punch thrown at the lens barely moves *in the picture*. It moves in depth, which the model estimates worst, and it is over in a moment. What is left is a short, sharp peak, which to a filter looks exactly like the noise it is there to remove. After filtering, the peak was lower than anything the analyser accepts as a punch.

## The knob that has no right position

You can loosen the filter. The punch comes back, and the guard, the stance and the footwork start to tremble, and the coach scolds you for lowering a hand you did not lower. Tighten it, and the guard is calm and the punch is gone.

It is tempting to keep looking for the right value. There is none, because these are two questions with opposite needs. "Was there a sudden movement?" wants the raw signal. "Where is the hand held?" wants a calm one.

```mermaid
%% title: Two readings of one moment
%% lead: The same pose goes two ways: raw to what is fast, filtered to what is slow.
flowchart LR
  camera([Camera frame]) --> model[Pose model]
  model -->|raw pose| punches[Punches]
  model --> filter[One Euro filter]
  filter -->|calm pose| guard[Guard, stance, footwork]
  filter -->|calm pose| grade[Grade of the punch]
  punches --> coach[Coach]
  guard --> coach
  grade --> coach
```

So the analyser now receives both: the pose before the filter and after it. Punches are found in the first. Everything slower, and the assessment of how the punch was thrown, is read from the second.

## What the filter had been hiding

Raw data brought back what the filter had covered up. On its way home the fist stops at the chin, and there the tremor alone can lift it above the height that marks an uppercut. False uppercuts appeared out of nowhere.

Two rules hold them off, and both come from boxing, not from statistics:

- An uppercut is thrown by *one* hand. When the other rises with it, it is a block, a raised guard or an arm circle.
- A fist just coming home from a punch must clear the height in the filtered reading as well.

That second rule shows how the two readings work together. The raw one proposes. Where it is known to be unreliable, the calm one has to agree.

## Elsewhere

The same knot is in monitoring, where a five-minute average hides the ten-second outage, and in accounts, where a monthly total hides the day the money left. The cure is not a better average. Keep the raw signal for the sudden events and the smoothed one for the state, and for each question say which of them you are reading.

The change is [commit 08ecc21c](https://github.com/korczis/prismatic-boxer/commit/08ecc21c).
