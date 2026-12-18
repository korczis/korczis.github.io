+++
title = "Unknown is not silence"
description = "A plan that acts when you stop responding has to tell your silence from its own deafness. A week counts only if somebody was listening all along."
date = "2026-12-17"
template = "post.html"

[taxonomies]
tags = ["Systems and infrastructure", "Grand Finale", "Rust"]

[extra]
og_title = "Unknown is not silence"
og_image = "og/blog-unknown-is-not-silence.png"
schema = "post"
terms = ["blog", "rust", "webassembly", "rhai", "risk-assessment", "audit-trail"]
keywords = ["Systems and infrastructure", "Grand Finale", "Rust", "Dead man's switch", "Deterministic engine", "Event replay", "Tomas Korcak"]
+++
Imagine a journalist who wants their documents to reach colleagues if something happens to them. They check in every two weeks. If they go silent, a week's window opens, then friends are asked, and only then does anything happen.

[Grand Finale](@/work/grand-finale.md) is an engine for such plans. Today it is a *simulation*: you write a plan, run scenarios and see what would happen. Every channel is simulated, and the program cannot be made to perform a real effect, because the adapters for real ones refuse to exist.

The hard question of the whole idea turned up early: what exactly is silence?

## The week nobody was listening

The simple version counts from the last sign of life. Nothing for seven days, the window has passed, go on.

Now suppose that on the second day the mail server that receives the check-ins goes down. The journalist checks in every day, and nothing arrives. On the seventh day the plan concludes that the author is silent.

The author was not silent. The plan was deaf.

Both look the same in the data, an empty log. To tell them apart, the plan must also keep evidence about *itself*: which channels were working, and when that was last verified. And the rule then reads:

> A window elapses only if enough channels were verifiably healthy for the whole of it. Otherwise the state is *unknown*, and unknown pauses the plan.

```mermaid
%% title: What an empty log means
%% lead: The same emptiness leads to two different states, depending on whether anyone could have heard.
flowchart TD
  empty([No sign of life]) --> healthy{Channels healthy?}
  healthy -->|yes| silence[Silence]
  healthy -.->|no, or not known| unknown[Unknown]
  unknown --> pause[The plan pauses]
  silence --> window{Window over?}
  window -->|yes| friends[Ask the friends]
  window -->|no| wait[Keep waiting]
```

## The same input, the same answer

A thing like this has to be verifiable. So the core is a single pure function: it takes the plan, the log of events and the current time, and returns a decision with its reasons. It does not look at the clock, it draws no random numbers, it does not read the disk or the network.

It has nice consequences. A restart is nothing special, you replay the log and you are where you were. A duplicated message changes nothing. A dispute about "why did it do that" can be settled by anyone who has the log, because they get the same output to the last byte. And the same code runs on the command line and in your browser.

Fifteen scenarios come with it: an outage, a split network, a late confirmation, a cancellation that arrives at the last moment, a restart in the middle. Each one says what must happen, and each change to the engine has to pass them all.

## The cost of caution

Pausing is not free. A plan that stops at every uncertainty may not act when it should. Somebody who wanted to prevent it from running could keep breaking the channels.

I think this is still the right way round. An act that cannot be taken back has to wait for evidence, and a missing act can be noticed by people. But it must be *visible*: a paused plan has to say loudly that it is paused and why.

## In ordinary systems

You do not need a will for this. A monitor that shows green because it stopped receiving data is making the same mistake in the other direction. Give "I don't know" its own state and its own colour, and decide what happens in it. If you do not, it will quietly be treated as one of the other two.

The engine is [commit a1c45e7](https://github.com/korczis/grand-finale/commit/a1c45e7), in [Rust](@/glossary/rust.md) compiled to [WebAssembly](@/glossary/webassembly.md).
