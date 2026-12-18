+++
title = "One paragraph on sixty pages"
description = "A reference book on the web repeated 94 paragraphs across its pages. Moving each into one shared template had to leave every page the same, byte for byte."
date = "2026-11-22"
template = "post.html"

[taxonomies]
tags = ["Knowledge", "Python"]

[extra]
og_title = "One paragraph on many pages"
og_image = "og/blog-one-paragraph-on-sixty-pages.png"
schema = "post"
terms = ["blog", "zola", "tera", "markdown", "static-site-generator"]
keywords = ["Knowledge", "Duplicate content", "Refactoring content", "Templates", "Tomas Korcak"]
+++
I maintain a reference work of several hundred pages about manipulation techniques and how to recognise them. Pages of one family share their framing: what the family is, how it differs from its neighbours, who the text is for. Over time that framing was copied.

A checker counted it: 94 paragraphs that stood on three pages or more, 1,271 occurrences on 252 pages. One of them was on sixty.

## An editor's question first

A duplicate is not automatically a mistake. Some of those paragraphs carried the book's most important sentence, that the text has no operational use and serves only to recognise and defend. A reader who arrives from a search engine lands in the middle of the book and needs to see it there.

A tool cannot decide that. So it counted, and I had to choose, with the numbers in front of me: should the framing live on one page, with links to it, or stay on every page but come from one source? I let it stay. The reader keeps the same page, and the maintainer gets one place to edit.

That order matters. A gate can measure repetition; it cannot know which repetition is a service.

## Proof by bytes

Moving a thousand passages by hand would introduce a thousand chances to change a word, and in this book a changed word matters. So a script does it, in a fixed order:

1. Take exactly the blocks the checker charges. Nothing else is touched.
2. Write each block to a partial file as it stood.
3. Put an include in its place on every page that carried it.
4. Expand every page again, in memory, and compare it with the original.

Step four is the whole idea. Nothing is written unless **every** page expands back to its previous text, byte for byte. A second run finds nothing to do.

The comparison failed at first, and not because of the text. [Tera](@/glossary/tera.md), the template language of [Zola](@/glossary/zola.md), lets a comment eat the whitespace around it, and my expansion did not. The script's idea of a page and the generator's idea of a page differed by blank lines. Teaching the expansion that rule made the proof exact. Without it I would have had to write "equal except for whitespace", and that exception is where real changes hide.

## What the tool refused to do

Some blocks looked the same and were not: each contained the code of its own page. The script leaves those alone and reports them. It would have been possible to pass the code in as a parameter, but then the shared text would have a hole in it, and somebody reading the partial would have to guess what goes there. Those stay for a person.

## When to reach for this

The pattern fits any large set of documents where wording is a commitment: terms, product sheets, safety notices.

- Let a program find the repetition, and a person decide whether it belongs there.
- Move the text mechanically, and prove that nothing moved for the reader.
- Report what does not fit, and do not bend it until it does.

The tool is [commit f601b1a5](https://github.com/korczis/kompendium-epistemicke-anihilace/commit/f601b1a5) of the [Kompendium](@/work/kompendium-epistemicke-anihilace.md).
