+++
title = "The locomotive that could run but not be bought"
description = "A transport bot picked the fastest engine that can run on the rail. Once electric engines appeared, it could buy none, and finished lines stood empty."
date = "2026-11-21"
template = "post.html"

[taxonomies]
tags = ["Learning and experiments", "Testing"]

[extra]
og_title = "The locomotive that could run but not be bought"
og_image = "og/blog-the-locomotive-without-power.png"
schema = "post"
terms = ["blog", "squirrel", "decision-support-system", "open-source"]
keywords = ["Learning and experiments", "Testing", "OpenTTD", "Game AI", "A/B testing", "Tomas Korcak"]
+++
I keep a fork of OpenTTD, the open-source transport game, as a laboratory for decisions. Bots run companies against each other for twenty game years, every match is recorded, and a change to a bot has to show its effect on replays of the same games.

One configuration finished a match last. The replay showed a railway line of 320 tiles: track laid, stations built, money spent, no train. For years.

## Two questions that sound the same

The bot picks the fastest locomotive for the line's type of rail. The game's scripting interface offers a check for that, and the code used it: can this engine run on this rail?

For an electric locomotive on plain track the answer is yes. It can run there, in the sense that it fits the rails. It has no power there. And a depot on plain track refuses to build one.

So the code was right for decades of game time. Then electric engines were invented, they were the fastest, the bot chose one, and the purchase failed. The error that comes back to a script in this case is "unknown".

```squirrel
} else if (!AIEngine.HasPowerOnRail(e, railtype)) {
    continue;
}
```

Two lines, and the right question: does it have *power* on this rail?

## A failure that repeats is still one failure

The bot had a safety net. When a train is lost, a loop buys a replacement. After this bug that loop asked for the same impossible locomotive on every heartbeat. In one replay it failed 774 times.

The log was full, and full logs hide things. An error that happens 774 times looks like noise, while it was one decision repeated, with one cause. Repeated failures are worth sorting by their distinct reasons first, and only then by their number.

## What the replays said

Here is the honest part. I replayed seven games with the original line-ups, the old bot against the new one:

| Replay | Change in company value |
| --- | --- |
| 1 | +27.5 % |
| 2 | −5.2 % |
| 3 | −4.2 % |
| 4 | −5.7 % |
| 5, 6, 7 | 0 |

The geometric mean is about +1.3 %. The configuration from the last-place game went from 1.02 to 1.89 million on that map, yet three games got a little worse: a company that buys different trains changes everything that follows, including what its rivals do.

If I had shown only the first row, it would have looked like a triumph. If I had shown only the mean, it would have looked like nothing. The fix is right because the old behaviour was a defect, and the table says how much the defect cost in practice: a lot in a few games, nothing in most.

## The lesson travels

"Can it run here" and "can I have it here" are different questions in every system with a catalogue: a library that compiles but is not licensed, a machine type that exists but not in your region, a supplier who could deliver but is blocked. The check that passes for years is the one to read again when the catalogue grows.

The fix is [commit 05aa9a18](https://github.com/korczis/OpenTTD/commit/05aa9a18c3) in my fork. All numbers above come from its message.
