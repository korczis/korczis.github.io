+++
title = "Agents that leave records, not messages"
description = "Several agents in one repository need more than a chat. Typed, signed records with an owner, a revision and an expiry answer what is still true."
date = "2026-11-20"
template = "post.html"

[taxonomies]
tags = ["AI engineering", "Majordomus", "Rust"]

[extra]
og_title = "Agents that leave records, not messages"
og_image = "og/blog-agents-that-leave-records.png"
schema = "post"
terms = ["blog", "majordomus", "ai-agent", "orchestration", "audit-trail", "rust", "mcp"]
keywords = ["AI engineering", "Majordomus", "Rust", "Multi-agent coordination", "Compare-and-swap", "Blackboard", "Tomas Korcak"]
+++
Put two [AI agents](@/glossary/ai-agent.md) on one repository and they will soon want to tell each other things. "I think the timeout is the cause." "I am taking the installer." "Blocked until the release is out." The obvious tool is a message board, and for an afternoon it works.

Then somebody joins in the evening and reads the board from the top. Which of those sentences still hold? The hypothesis may have been disproved an hour later in a message that does not mention it. The blocker may be gone. A message says what somebody once thought. It has no way to stop being true.

## A record has a type

In [Majordomus](@/work/prismatic-majordomus.md) the things agents coordinate through became records. There are seven kinds: observation, hypothesis, plan, decision, blocker, handoff and outcome. Each one carries the task and the paths it is about, a status, the sources it rests on with their versions, an expiry, a revision number, and the record it replaces, if it replaces one.

That is enough to derive what a reader needs. A record whose source has moved on is stale, and says why. A superseded record points to its successor. Two records that claim opposite things show up as a conflict and not as two paragraphs a screen apart.

```mermaid
%% title: The life of a coordination record
%% lead: A write is admitted or refused; what a reader sees is derived from the whole journal, never stored by hand.
flowchart LR
  agent([Agent writes a record]) --> admit{Admission}
  admit -.->|stale revision, foreign author, missing evidence| refused[Refused with a reason]
  admit -->|accepted| journal[(Signed journal)]
  journal --> fold[Fold]
  fold --> current[Current records]
  fold --> stale[Stale, with the reason]
  fold --> conflict[Conflicts]
```

## Only the author revises

A record belongs to the session that wrote it. Its author may revise it, but only at the revision they last read. This is the old compare-and-swap: if the record changed since, the write is refused and the author has to look again. Everybody else can only supersede it with a record of their own.

The rule looks strict, and it removes the worst failure of shared notes, where two workers edit the same line and the slower one silently wins.

Retries needed care too. An agent whose connection dropped sends the same write again. The journal answers with the first write and does not create a second, so a flaky network does not turn into duplicated decisions.

## No second store

A separate blackboard with its own storage was the other option. It lost, because the mesh already had a journal that is signed, replicated between machines and folded into a current state. A record is one more kind of event in it. Older versions that do not know the kind pass it along untouched.

One more thing followed the same day. A record has free text, and people and agents paste things into free text. A command with a token in it would have been signed and replicated to every machine. So the text goes through the redaction of secrets before it is admitted, because after signing it is too late.

## What I took from it

The distinction worth keeping is whether a thing can expire. If it can, it is not a message. Give it an owner, a way to be replaced and a date, and the question "is this still so?" can be answered by a program.

The change is [commit 92b817ca](https://github.com/korczis/prismatic-majordomus/commit/92b817cabd60), and [the redaction](https://github.com/korczis/prismatic-majordomus/commit/b127de10b342) followed it the same day.
