+++
title = "The property nobody waited for"
description = "Every post here now draws its picture from its own text. Its property tests passed at once, and most of the defects planted to test them passed too."
date = "2026-12-25"
template = "post.html"

[taxonomies]
tags = ["Testing", "JavaScript", "Web"]

[extra]
og_title = "The property nobody waited for"
og_image = "og/blog-the-property-nobody-waited-for.png"
schema = "post"
terms = ["blog", "javascript"]
keywords = ["Testing", "JavaScript", "Web", "Tomas Korcak"]
+++
A [property test](https://fast-check.dev/) does not check one example. It states something that must hold for every input, and a generator then tries to break it with hundreds of them. When all of them pass, you believe the statement. That belief is what this story is about.

## A picture nobody draws

Every post on this blog now has a picture made from its own text. If the post holds a flowchart, the picture is that flowchart. Otherwise it is the first table, the first piece of code, or an outline in which each section is as long as its share of the words. Change the text and the picture follows.

Before that, every post did have an image, and each was a different file. They all showed the same drawing of a window with a few bars, whose heights were the digits of the date. The check compared files, so it was satisfied.

A drawing made by a program needs rules a program can check. Three of them mattered to me:

- nothing is drawn outside the canvas;
- a label is never cut in the middle;
- a bar is as long as its number.

These are properties, so I wrote them as properties, over generated posts with odd words, long labels and negative numbers.

## Green at once

They passed on the first run. Code that draws text into boxes does not work the first time, so I did not believe it and planted three defects, one for each rule.

| Planted defect | Before | After |
| --- | --- | --- |
| Nodes wider than the picture | passed | refused |
| Labels cut short | passed | refused |
| A bar as long as the root of its number | refused | refused |

Two of three got through. The third was caught, and only because the same test also held a plain comparison next to the property.

## A promise is not an answer

The library had moved to a new major version, and in it the function that checks a property answers with a *promise*. The call returns at once and the verdict comes later. My tests called it and did not wait, so each of them ended before anything was decided.

```javascript
check(property);        // starts the question, throws the answer away
await check(property);  // waits for the answer
```

It is one word. No error, no warning, a row of green ticks.

With the word in place, the correct code still passed and all three defects were refused, each by the test that names it.

## Test the test, and keep it

It would be easy to add the word and move on. The next person who writes a property here will forget it just as I did, so the suite now starts with a statement that is false: every number is smaller than zero. If that one ever passes, the whole suite is asleep. A second line refuses any property that is not awaited.

I would do this before trusting any new kind of test. Break the thing it guards, on purpose, and watch it turn red. A test you have only ever seen green has told you nothing yet.

You can reproduce it in [a lesson of the academy](@/academy/property-that-bites.md): switch the defect on, leave the await out, and see the test pass.

The change is [commit 48f3e471](https://github.com/korczis/korczis.github.io/commit/48f3e471). It adds the pictures, their checks and the rule that keeps them in this [Zola](@/glossary/zola.md) site.
