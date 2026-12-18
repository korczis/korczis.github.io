+++
title = "The gate that demanded the leak"
description = "A fix took private network addresses out of a public repository, and the build refused it: an older check required at least one address to be there."
date = "2026-12-15"
template = "post.html"

[taxonomies]
tags = ["Security and OSINT", "Testing"]

[extra]
og_title = "The gate that demanded the leak"
og_image = "og/blog-the-gate-that-demanded-the-leak.png"
schema = "post"
terms = ["blog", "policy-as-code", "attack-surface", "github-actions", "yaml", "javascript"]
keywords = ["Security and OSINT", "Testing", "Negative controls", "Configuration leaks", "Policy gates", "Tomas Korcak"]
+++
Configuration is published too. People guard passwords and forget that a settings file in a public repository can describe the network behind it: which machines exist, what they are called, where they listen. None of that opens a door, but it draws the map of the building.

The repository of this site had such a file. It declares which of my machines cooperate, and it listed addresses where they could find each other. The rule is clear, a private address is never published, so a change removed them.

The build turned red.

## Two rules, one file

An older check read the same file and required at least one such address. When it was written, it made sense: without a meeting point the machines would not find each other. So the check guarded it.

Nobody saw the contradiction, because the two rules were written at different times and with different things in mind. One said *never*. The other said *at least one*. The file could satisfy only one of them, and the one enforced by a machine won.

That is the uncomfortable part. An automatic check does not know whether it is right. It will defend an old decision against a new one, with the same confidence and at any hour.

## Turn it round

There were three options. Grant an exception: then the rule holds everywhere except in the one place it was about. Delete the check: then nothing guards the file. Or turn the check round.

It now requires three things:

- the machines look for each other through a private network that has its own discovery, so a meeting point need not be written down;
- the list of addresses is *empty*;
- no line, not even a comment, carries an address or an internal host name.

The last one matters more than it seems. When a value is removed, it tends to live on in a comment: "was previously at…".

The purpose of the old check is preserved, by the way. The machines still have to be able to find each other, and the first point sees to that. Only the means has changed.

## Does it refuse what it should?

A check that passes proves little. It might be passing because it checks nothing. So each of the three conditions was given a broken copy of the file: one with an address added, one with discovery switched off, one with a host name in a comment. All three were refused.

It is little work, and I consider a check without such a counter-example unfinished.

## When a rule changes

A new rule rarely lands on empty ground. Before you announce it, look for what already enforces the opposite:

1. Search the checks, not only the documents, for the thing the rule is about.
2. Where a check demands it, invert the check in the *same change* that applies the rule.
3. Do it in every project that copied the check, because it was certainly copied.

And if the value has already been published, deleting it from the newest version does not take it out of history. Treat it as known, and change what can be changed.

The change is [commit cf41dd9a](https://github.com/korczis/korczis.github.io/commit/cf41dd9a) of [this site](@/work/korczis-github-io.md).
