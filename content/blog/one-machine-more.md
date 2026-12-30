+++
title = "One machine more"
description = "A site stopped deploying although nobody had touched its code. Two things in it were typed by hand, and the data outgrew both of them."
date = "2026-12-26"
template = "post.html"

[taxonomies]
tags = ["Testing", "Web", "Systems and infrastructure"]

[extra]
og_title = "One machine more: how data outgrew a site nobody had changed"
og_image = "og/blog-one-machine-more.png"
schema = "post"
terms = ["blog", "github-actions", "policy-as-code", "data-visualisation"]
keywords = ["Testing", "Web", "Systems and infrastructure", "Tomas Korcak"]
+++
The [public site of my home network](https://korczis.github.io/homenet-public/) is built from data. A job refreshes the data every morning, the build turns it into pages, and hundreds of tests decide whether the result may go out. For five days it did not go out. The pages were built by the same code as on the day it last worked.

## What stood in the way

There were two causes, and the second hid behind the first. The build stops at the first check that fails, so nobody could see that another one was waiting.

| Typed by hand | What outgrew it | What the reader saw |
| --- | --- | --- |
| a list of tolerated names | a repository left the data | an old site |
| the height of a drawing | a machine joined the network | an old site |

Both checks were right. Both things they stumbled over had been true on the day somebody wrote them.

## A list that held data

A gate looks for names shown without a link. The site had many of them when the gate arrived, so the old ones went into a list and only new ones were refused. An entry that nobody finds any more is refused as well. That part is important: a forgotten entry would excuse the same mistake later.

Then I looked at what the list contained. A third of it were names of repositories on one page, and that page is filled from the daily data. On 20 December one repository left. Its entry was found no more, and the gate refused the build, exactly as it should.

Deleting the line would have taken a minute and would have helped until the next change. The page was the thing to correct. Every card there now links to its repository, so none of those names needs an excuse. The list fell from 108 entries to 38, and what is left are places in the code.

## A frame that held a number

With the first check satisfied, the build went further than it had in days and stopped at a drawing. The network is drawn as a tree. When its names would be too small to read, the page takes a tighter arrangement, made for a laptop. The test says that a large screen gets the large one.

The frame was 544 pixels high. Somebody had typed that number, and it was a good number for the network of that week. On 24 December one more machine was added, and the tree needed 581. A desktop quietly got the drawing for a laptop.

Raising the number to 600 would have passed the test. It would also have waited for the next machine. The height now comes from the drawing itself, and a new machine makes the frame taller. While writing that, I found the formula already in the code, used for smaller graphs, with a defect that had left empty space under them on narrow screens.

## The question I ask now

Both repairs had a quick version that looks like a repair: delete the line, raise the number. Each would have turned the build green, and each would have failed again on some morning when nobody was at the keyboard.

So before I type a value next to data, I ask one question. **Who changes this when the data changes?** If the answer is a person who remembers, the value is in the wrong place.

- A number that follows from the data is computed from it.
- A list of exceptions names places in the code, never values from the data.
- A check that stops at the first failure is followed to the end, because the second failure is already there.

The first repair became [a lesson with a live demonstration](@/academy/a-list-that-only-shrinks.md). You can put a finding on one side, an exception on the other, and watch the gate decide. The picture above this post follows the same rule: nobody drew it, it is the table you have just read.
