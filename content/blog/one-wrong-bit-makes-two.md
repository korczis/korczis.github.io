+++
title = "One wrong bit makes two"
description = "FM stations send their name in a trickle of data next to the music. Errors there come in neighbouring pairs, and a decoder that knows it loses far less."
date = "2026-12-14"
template = "post.html"

[taxonomies]
tags = ["Science and visualisation", "Rust"]

[extra]
og_title = "One wrong bit makes a pair"
og_image = "og/blog-one-wrong-bit-makes-two.png"
schema = "post"
terms = ["blog", "software-defined-radio", "rust", "webassembly"]
keywords = ["Science and visualisation", "Rust", "RDS", "Error correction", "Differential coding", "Tomas Korcak"]
+++
A car radio shows the name of the station. The name travels with the music, on a quiet carrier at 57 kHz, far above what anyone can hear. The system is called RDS, it comes from the 1980s, and it sends 1187.5 bits a second, about as much as a modem of that time.

With a cheap software radio you can receive it yourself. The decoder in [algoglyph](@/work/algoglyph.md) could do that, until it met a weak station. On one of them sixty out of about 450 blocks were bad.

## A block that checks itself

Data arrive in blocks of 26 bits: 16 of message and 10 of check. The check bits are the remainder after division by a fixed polynomial, so the receiver can divide again and look. If the remainder is the expected one, the block is fine.

When it is not, the remainder is more than a "no". It depends only on *which bits were wrong*, not on the message. Such a remainder is called a syndrome. Make a table of the syndromes of likely errors, and you can look one up and flip the bits back.

Which errors are likely? The obvious answer is a single wrong bit. The obvious answer is wrong.

## Where the second one comes from

RDS does not send the bits themselves. It sends whether the bit *changed* since the last one, so that the receiver does not need to know which way up the signal is. A practical trick from the time of simple receivers.

It has a consequence. The receiver compares each received bit with the one before. Damage a single one on the way, and two comparisons use it: with its predecessor and with its successor. Both come out wrong.

```text
sent       1 0 0 1 1 0
received   1 0 1 1 1 0     one bit damaged
decoded    . 1 1 0 0 1     two differ from
correct    . 1 0 1 0 1     the right answer
```

So a lone wrong bit practically does not occur. The most common error on the air is a *pair* of neighbours. A decoder that corrects single bits is prepared for an error that the code itself prevents.

There are 51 patterns of one or two neighbouring bits in a block of 26: 26 single ones and 25 pairs. The decoder now knows them all.

## The price of helping

A correction can also be wrong. When three bits are damaged, the syndrome sometimes happens to match one of the 51, and the block gets "repaired" into nonsense. In a test that is about 5 % of such blocks. Corrected blocks are therefore counted separately, so one can see how much of the result was received and how much was inferred.

The start was also too trusting. In pure noise, sooner or later a block comes along whose remainder fits by chance, and the decoder announced a station. It now waits for a second block, exactly where the first one says it should be.

## On the air

Ten seconds on each station, before and after:

| Station | Bad blocks before | After |
| --- | --- | --- |
| first | 60 | 1 |
| second | 172 | 40 |
| third | 22 | 0 |

Two more frequencies used to report a station with 90 % errors. They carry no RDS at all, and the decoder now says so.

If you correct errors in anything, find out first what one fault looks like by the time it reaches you. Between the cause and your table there is usually something that multiplies it.

The change is [commit 93fff5de](https://github.com/korczis/algoglyph/commit/93fff5de). The receiver is a [software-defined radio](@/glossary/software-defined-radio.md), and the same code in [Rust](@/glossary/rust.md) decodes in the browser.
