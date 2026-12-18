+++
title = "A count that agrees with its word"
description = "Generated pages get a plural wrong the day the data drops to one. A gate over the built site reads the text and refuses it, in English and in Czech."
date = "2026-11-19"
template = "post.html"

[taxonomies]
tags = ["Web", "JavaScript", "Testing"]

[extra]
og_title = "A count that agrees with its word"
og_image = "og/blog-a-count-that-agrees-with-its-word.png"
schema = "post"
terms = ["blog", "i18n", "static-site-generator", "nodejs"]
keywords = ["Web", "JavaScript", "Testing", "Plural forms", "Number agreement", "Localisation", "Tomas Korcak"]
+++
Every figure on this site is read from data when the page is built. That keeps the figures honest and makes the sentences fragile. A template that says `{n} pages` reads well at seven, and wrong on the day a project has exactly one. Nobody edits anything, nobody reviews anything, and the mistake ships.

In English the damage is small. In Czech it is not, because the noun has three forms: *1 stránka*, *3 stránky*, *7 stránek*. And when a preposition governs the phrase, the form changes again: *ze 3 stránek* is correct while *3 stránek* is not.

## Check the page, not the template

The first idea is to lint the translation strings. It misses most cases, because a sentence is assembled in the template: the count comes from one place, the noun from another, a link wraps one of them. What a reader sees exists only in the built HTML, so that is what the gate reads.

It strips scripts, styles and code, closes a phrase at the end of every link, cell and button, and then looks for a number followed by a word:

- in English, `1` followed by a plural noun;
- in Czech, `1` followed by a genitive or locative plural;
- in Czech, two to four followed by a genitive plural, unless a preposition before the number explains it.

There is no dictionary and no parser. Czech genitive plurals mostly end in *-ů*, *-ých* or *-ích*, and a list of prepositions covers the exceptions. A linguist would find words it misses. It does not need them all: a gate that is certain about what it refuses is worth more than one that guesses.

## What had to be left out

Most of the work was in the exclusions, because a false alarm teaches people to ignore the gate.

- A version, a date or a decimal is not a count of the next word.
- In a tag cloud, "Arduino 1" stands next to "astronomers 1". The number belongs to the word on its left, so a link has to end the phrase.
- A commit subject quoted on a page is somebody's text. The site does not correct quotations, so a quoted element is marked as verbatim and skipped.
- English has plenty of words that end in *s* and are not plural: *status*, *process*, *analysis*.

## Two ways to fix a finding

The message names both. Either the string gets its plural forms, one key for each, or the sentence is rewritten so that no form depends on the number: "Pages that build on it: 1" is right for every value.

The second is often the better one. It is shorter, it translates without a plural table, and it cannot break when the data changes, which is the failure this gate exists for.

The general point is about where to test. A template is correct or incorrect only together with the data that fills it, and the data here changes every day. So the check runs on the output, on every build, against whatever the numbers are that morning.

The gate is [commit cd94bf50](https://github.com/korczis/korczis.github.io/commit/cd94bf50) of [this site](@/work/korczis-github-io.md). Its rule belongs to the same family as the rest of the [internationalisation](@/glossary/i18n.md) checks: every text exists in both languages, and both read as if a person wrote them.
