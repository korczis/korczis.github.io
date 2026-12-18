+++
title = "The lock that forgot who was alive"
description = "A lock recorded when the computer had booted. On macOS that time moves whenever the clock is corrected, so a living process suddenly looked long dead."
date = "2026-11-27"
template = "post.html"

[taxonomies]
tags = ["Systems and infrastructure", "Rust"]

[extra]
og_title = "The lock that forgot who was alive"
og_image = "og/blog-the-lock-that-forgot-who-was-alive.png"
schema = "post"
terms = ["blog", "rust", "majordomus", "git"]
keywords = ["Systems and infrastructure", "Rust", "File locking", "Process identity", "macOS", "Tomas Korcak"]
+++
A lock file answers one question: is whoever took this still alive? If yes, wait. If not, the lock was left behind by a crash and can be taken over.

The usual answer is the process number. It has a well-known hole. Numbers are reused, and after a restart the number 4821 belongs to something else entirely. The usual patch is to write down, next to the number, which boot of the machine it belongs to. Same boot and the process exists: alive. Different boot: certainly dead.

That is what the worktree lock in [Majordomus](@/work/prismatic-majordomus.md) did, and it was wrong on a Mac.

## A boot time that moves

Linux gives every boot a random identifier. macOS has a value called `kern.boottime`, and the name sounds like the same thing. It is the wall-clock time at which the machine started.

Wall clocks get corrected. The computer wakes from sleep, asks a time server, and steps the clock by a fraction of a second. The system then recomputes the boot time, because "now minus uptime" has changed. The machine did not restart, and its boot has a new name.

For the lock this meant: the boot I have written down is not the boot I see, therefore the holder is dead, therefore I may take over. The holder was alive and working. Two processes held a lock whose only purpose is that one does.

```mermaid
%% title: How a living holder was declared dead
%% lead: No restart happened anywhere on this path; only the clock was corrected.
flowchart LR
  take[Holder takes the lock] --> note[Writes pid and boot time]
  note --> ntp[Clock corrected]
  ntp --> moved[Boot time recomputed]
  moved --> compare{Same boot?}
  compare -->|no, the text differs| dead[Holder judged dead]
  dead --> two[Two holders]
```

## Use an identity, not a measurement

The same system offers `kern.bootsessionuuid`: a random value drawn once per boot. It does not say when anything happened. It only says which boot this is, and that was the question.

This is the distinction worth keeping. A time is a *measurement* of something, and measurements get corrected. An identity is a *name*, and a name must never change. Using a measurement as a name works until somebody improves the measurement.

It also explains why the bug was rare. It needed a clock correction between two people touching the same lock, which happens mostly on laptops that sleep. That is the kind of fault that shows up on a laptop now and then and never in a test.

## Old locks in the drawer

A fix like this has a second half that is easy to forget. Locks written by the previous version are still on disk, with a boot time inside. The new code must not compare that text with an identifier, because they always differ and every old lock would look abandoned: the same bug again, this time on purpose. An old lock is recognised by its shape and judged by its process number only.

The test for the Mac does not trust my reading of the manual either. It asks the system for the value with its own command and compares.

## Where else to look

Search your code for identities built from times: a "unique" file name from a timestamp, a session keyed by when it started, a cache entry named by a modification date. Each is a name that somebody's clock can change.

The fix is [commit cb00b23f](https://github.com/korczis/prismatic-majordomus/commit/cb00b23fef32), written in [Rust](@/glossary/rust.md).
