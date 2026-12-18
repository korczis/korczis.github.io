+++
title = "When silence means consent, and when not"
description = "Agents waited an hour for a colleague that never answered, and the owner had to keep repeating an order. The new rule says exactly what silence may decide."
date = "2026-12-05"
template = "post.html"

[taxonomies]
tags = ["AI engineering", "Majordomus"]

[extra]
og_title = "When silence means consent, and when not"
og_image = "og/blog-when-silence-means-consent.png"
schema = "post"
terms = ["blog", "majordomus", "ai-agent", "orchestration", "contestability"]
keywords = ["AI engineering", "Majordomus", "Agent governance", "Human in the loop", "Consensus", "Tomas Korcak"]
+++
Several [AI agents](@/glossary/ai-agent.md) work on one repository. So that they do not trip over each other, one of them holds the role of the one who merges. One evening that agent did not answer. Four requests for review went unanswered for an hour.

The work was finished. Every other agent respected the rule and did not merge in its place. So everything stood still, and the owner of the repository, which is me, had to repeat "land it" three times.

## Two ways to get it wrong

The system had been built to avoid one failure: an agent doing something nobody allowed. It did avoid it. It also produced the other one, where nobody does what *was* allowed. From the owner's chair both look the same: I have to sit here and watch.

The tempting reaction is to loosen things until work flows. The better one is to ask what kind of decision was stuck.

- The owner had already decided. Asking again adds nothing.
- Who carries it out is a matter between peers. No authority is needed, only agreement.
- Whether a check has passed is not a matter of opinion. Nobody's consent can replace it.

Three kinds, and the old rule treated them all as one: wait for a person.

## What silence may decide

The new rule separates them. An order that is on record gets carried out, without a second question. A blocker goes on the shared board and not to the owner. And among themselves the agents decide by a proposal with a window of ten minutes: whoever disagrees says so, and an expired window counts as consent.

```mermaid
%% title: Who decides when an agent is stuck
%% lead: Silence settles only the last branch, the division of work among peers.
flowchart TD
  stuck([Work is stuck]) --> order{Order on record?}
  order -->|yes| carry[Carry it out]
  order -->|no| kind{What is missing?}
  kind -->|a permission| owner[Ask the owner]
  kind -->|a passing check or a review| wait[Do the work]
  kind -->|who does it| proposal[Proposal to all, 10 minutes]
  proposal -->|an objection| talk[Settle it]
  proposal -->|silence| go[Go on]
```

The most important sentence of the rule is the limit: silence is consent *between peers only*. It is never the owner's approval, never a permission and never the verdict of a review. Without that sentence, the rule would be a machine for producing permissions out of the fact that nobody was looking.

## An empty chair

A role has a holder, and the holder can fall silent. After fifteen minutes without an answer to a direct question, the coordinator names somebody else for *that one piece of work*. The silent agent keeps its other tasks. Taking everything from somebody for one slow answer would make people, and agents, answer without thinking.

## It works among people too

Most teams have these rules in their heads, and each head has different ones. Somebody waits three days for an approval the other person did not know they were meant to give. Somebody else takes silence for a yes in a matter where it should never count.

It helps to write down three lists: what has already been decided, what we agree on among ourselves and how long we wait, and what nobody's silence can ever approve. The third list is the short one, and it is the reason the second can be generous.

The rule is [commit bace40ea](https://github.com/korczis/prismatic-majordomus/commit/bace40eaa71a) of [Majordomus](@/work/prismatic-majordomus.md).
