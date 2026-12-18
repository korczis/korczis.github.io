+++
title = "A receptionist that cites and waits"
description = "An assistant that drafts replies from your files can leak them politely. This one cites a file for every fact, keeps to its audience and never sends."
date = "2026-12-12"
template = "post.html"

[taxonomies]
tags = ["AI engineering", "SIG", "Rust"]

[extra]
og_title = "A receptionist that cites and waits"
og_image = "og/blog-a-receptionist-that-cites-and-waits.png"
schema = "post"
terms = ["blog", "ai-agent", "rhai", "rust", "source-criticism"]
keywords = ["AI engineering", "Rust", "Draft approval", "Information flow", "Knowledge base", "Tomas Korcak"]
+++
Somebody writes: are you free in January, and do you take on this kind of work? The answer is in your files. Finding it and phrasing it takes ten minutes, and it comes every week. It looks like a perfect job for an assistant.

It is also a perfect way to leak. The same files hold notes about clients, prices and people. An assistant that reads everything and writes fluently will one day put the wrong sentence into a friendly reply.

[SIG](@/work/sig.md) got a command and a first use of it that week, and the design started from that worry.

## Every fact with its file

`sig ask` takes a question and an audience. It does not compose prose. It returns facts, ranked, each with the file it comes from. If you do not believe one, you open the file.

The audience is the important argument. Every layer of knowledge belongs to a domain, and a rule says which domain may flow to whom. If you do not name an audience, it is the public, the strictest one. A layer that may not flow there is never read, so a forgotten argument gives you a poorer answer and not a leak.

What was refused is reported as well: which domain, why, how much. "I found nothing" and "I found something I may not tell you" are different answers, and an owner needs to tell them apart.

## A draft is not a message

The first use is called a receptionist. It takes a question, asks for facts suitable for the audience of the reply, and fills in the owner's own template, one numbered line for each fact, each ending with its file. The result lands in an outbox with the field `approved: false`.

```mermaid
%% title: From a question to a draft
%% lead: The path ends in the outbox. Nothing on it can send a message.
flowchart LR
  question([Question]) --> ask[Ask the knowledge base]
  ask --> flow{Allowed?}
  flow -.->|no| refused[Refused, with the reason]
  flow -->|yes| facts[Facts with files]
  facts --> any{Any fact?}
  any -.->|none| fail[The run fails]
  any -->|yes| draft[Draft from the template]
  draft --> outbox[(Outbox, approved: false)]
  outbox --> person([A person decides])
```

There is no branch in which it sends. This is not a switch that happens to be off. The program has no such step, and that is a much easier thing to check than a promise.

## No facts, no reply

If there is no readable fact for the question, the run *fails*. It does not write a nice general reply. This is the case where a language model is at its most dangerous: the question is clear, the tone is easy, and nothing in the files supports an answer. An error is less elegant. It also does not promise anybody January on your behalf.

## Where the rules live

The steps are written in a small scripting language, [Rhai](@/glossary/rhai.md), so they are easy to read and change. The rules are not in the script. Reading facts and composing the reply are functions of the host program, written in [Rust](@/glossary/rust.md), and they check the flow again, each time they are called. Whoever edits the script can change the order and the wording. They cannot change who may learn what.

If you are building something similar, I would start with these three: a source for every fact, an audience that defaults to the strictest, and a last step that belongs to a person.

The two changes are [commit 34071b9](https://github.com/korczis/sig/commit/34071b9) and [commit 83d8d99](https://github.com/korczis/sig/commit/83d8d99).
