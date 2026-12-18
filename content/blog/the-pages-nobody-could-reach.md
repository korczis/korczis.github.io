+++
title = "The thirty-two pages nobody could reach"
description = "No link on this site was broken, yet 32 pages were nearly unreachable. A link checker asks where links lead. Nobody had asked where they come from."
date = "2026-12-18"
template = "post.html"

[taxonomies]
tags = ["Web", "JavaScript", "Testing"]

[extra]
og_title = "The pages nobody could reach"
og_image = "og/blog-the-pages-nobody-could-reach.png"
schema = "post"
terms = ["blog", "json", "static-site-generator", "javascript"]
keywords = ["Web", "JavaScript", "Testing", "Orphan pages", "Internal linking", "Information architecture", "Tomas Korcak"]
+++
This site checks its links on every build. None of them is broken, which sounds like the whole story.

Then count the other direction. Of 1,234 pages, 32 could be reached from a single place only: the index of tags. No article, no project and no term linked to them. A reader who was interested in exactly that subject had practically no chance to come across them.

## Two different questions

A link checker goes through the links that *exist* and asks whether they lead somewhere. A page that no link points to does not bother it at all, since there is nothing to check.

The second question starts from the pages: for each of them, how many other pages mention it, and how many does it send you on to? For that you have to take the whole site as a graph and count the edges going in and out of every node.

## What counts as a link

If you count everything, the result is excellent and worthless. The menu and the footer are on every page, so whatever is in them has over a thousand links. They say nothing about the content.

So only links inside the main part of the page count, the ones somebody or something put there because the two things are related. The limits are modest:

- at least **2** pages link to each page;
- each page links to at least **3** others.

They live in a data file together with the list of exceptions. An exception needs a reason, and one that is no longer needed is refused as well. Otherwise the list turns into a place where problems go to be forgotten.

## Thirty-two from one omission

It looks like a job of writing a lot of links. It was a change in one template.

All 32 were tag pages. Skills, services, case studies and glossary terms do have tags in their data. The template of those pages just never showed them, so the tags that occurred only there had nowhere to be linked from. Once every page shows its tags, all 1,234 pass, with no exception.

This is why I prefer to measure before I start fixing. Thirty-two individual findings look like thirty-two tasks. Next to each other they had one cause, and adding links by hand would have covered it up.

## The check must be able to fail

A check that passes on the whole site is suspicious until it has refused something. So it has its own test on small planted sites, each with a single defect: a page nobody links to, a page that leads nowhere, an unnecessary exception, a page without a main part. It must find each, and must stay quiet on the healthy one.

## Try it on yours

You need a list of pages, which your sitemap has, and the built HTML. Collect the links inside the main content, turn them round, and sort the pages by how many lead to them. Look at the bottom of the list. It usually holds either things that should be deleted or things you were proud of and forgot to mention anywhere.

The change is [commit 3ce1e37a](https://github.com/korczis/korczis.github.io/commit/3ce1e37a) of [this site](@/work/korczis-github-io.md). The idea was borrowed from a sister project, [Grand Finale](@/work/grand-finale.md), which had the check first.
