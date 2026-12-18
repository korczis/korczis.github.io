+++
title = "Wait for the thing, not the time"
description = "\"Sleep 300 ms\" in a browser test is a guess about the computer it runs on. Fixed sleeps became questions about the page, and the debt may only shrink."
date = "2026-12-13"
template = "post.html"

[taxonomies]
tags = ["Testing", "JavaScript"]

[extra]
og_title = "Wait for the thing, not the time"
og_image = "og/blog-wait-for-the-thing-not-the-time.png"
schema = "post"
terms = ["blog", "playwright", "web-audio", "javascript"]
keywords = ["Testing", "JavaScript", "Flaky tests", "Polling", "Technical debt", "Tomas Korcak"]
+++
Every browser test suite has a line like this one:

```javascript
await page.click('#play');
await page.waitForTimeout(300);
expect(await level()).toBeGreaterThan(0);
```

Somebody once watched it and saw that the sound starts in about 200 milliseconds. They added a hundred to be safe. On their computer it has worked ever since.

The test says "after 300 ms there is sound". What it means is "there is sound once you press play". The difference shows on a busy build server, where 300 ms is not enough, and the test fails although the program is fine. People learn to press *run again*. From then on a red result means nothing, and that is the real damage.

## Ask what you are waiting for

In [Oscilla](@/work/oscilla.md), a laboratory for acoustics in the browser, twenty of these sleeps went away in one day. The work is not mechanical. For each of them you have to answer what it was waiting *for*, and the answer is nearly always the thing the next line checks:

| The sleep was covering | The test now waits for |
| --- | --- |
| A deep link being opened | the announcement the page makes |
| A switch to the light theme | the theme, and the end of its colour transitions |
| Going back in history | the workspace the address names |
| A reload | a loaded document |
| A tone starting | a tone that sounds |

A wait like this ends the moment the condition holds, so on a fast computer the test gets *faster*. On a slow one it waits as long as it must, up to a limit that is generous, because reaching it now really does mean a failure.

## When time is the point

Some sleeps were right. A measurement that should freeze the picture halfway needs a "halfway". A pause in a melody has to last for something.

But whose time? The audio engine has a clock of its own, driven by the sound card. The test used the clock of the browser's timers, which get delayed when the computer is busy. The two drift apart, and the test then measures the drift. So these waits moved to the audio clock: until the sound has advanced by so much, however long that takes outside.

That is a rule I would not have thought of beforehand. If a test needs a duration, take it from the clock of the thing you are testing.

## A debt that can only fall

There were 212 such findings in the whole suite. Nobody fixes 212 things in an afternoon, and a check that fails 212 times will be switched off by the evening.

So there is a file with the current count for each test file. A new sleep fails the build. An old one is tolerated, and once it is gone, its entry has to go as well, so the number cannot quietly climb back. One change that day brought the count from 212 to 206, and another, on its own branch, from 212 to 189.

It is the least heroic way to handle a debt, and the only one I have seen work: stop it growing first, then pay it off whenever you are in that file anyway.

The changes are [commit c5991fc9](https://github.com/korczis/oscilla/commit/c5991fc94) and [commit 57f551e1](https://github.com/korczis/oscilla/commit/57f551e14). The suite runs in [Playwright](@/glossary/playwright.md).
