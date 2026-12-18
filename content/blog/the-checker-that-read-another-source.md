+++
title = "The checker that read another source"
description = "Every deploy failed because a page and its checker counted differently. Both numbers were correct. They had been read from different files."
date = "2026-11-26"
template = "post.html"

[taxonomies]
tags = ["Majordomus", "Testing"]

[extra]
og_title = "The checker that read another source"
og_image = "og/blog-the-checker-that-read-another-source.png"
schema = "post"
terms = ["blog", "majordomus", "github-actions", "static-site-generator", "json"]
keywords = ["Majordomus", "Testing", "Single source of truth", "Continuous integration", "Verification", "Tomas Korcak"]
+++
The home page of [Majordomus](@/work/prismatic-majordomus.md) shows how much work has been merged and how much released. The number is derived, and a checker compares what the page says with what the data says before every deploy. One day it started to refuse every deploy with this message:

```text
the product view counts the delivery as [merged 4, released 252],
and the inferred delivery gives [merged 2, released 252]
```

Four against two. The natural reading is that the page is wrong. It was not.

## Both were right

Earlier, the build had learned to take its own, fresh reading of the delivery at the moment it runs. When that reading exists, the template shows it. When it does not, the template falls back to the projection committed in the repository.

The checker did not learn this. It still compared the page with the committed projection alone. So the page showed the state of now, the checker expected the state of the last commit, and as soon as two more pieces of work had merged in between, the two disagreed.

```mermaid
%% title: One page, two readings
%% lead: The template preferred the fresh reading; the checker knew only the committed one. Both were correct at their own moment.
flowchart LR
  build[Build] --> fresh[(Fresh reading)]
  repo[Repository] --> committed[(Committed projection)]
  fresh -->|first choice| page[Page]
  committed -.->|fallback| page
  page --> check{Checker}
  committed -->|the only source it knew| check
  check --> refused[Deploy refused]
```

## A correct alarm about the wrong thing

I like this failure because every part behaved well. The page was fresher than before. The checker did refuse a disagreement. And still nothing could be published, and the message pointed at the innocent side.

When a check and the thing it checks derive the same fact, they share an assumption about where the fact lives. Nobody writes that assumption down. The day one of them moves to a better source, the other becomes wrong without changing a letter.

## The fix, and what it must not become

The tempting fix is to loosen the comparison: allow a difference of a few. That would have passed, and the check would have stopped meaning anything.

The actual fix makes the checker choose its source by the same rule as the page: the fresh reading when the build carries one, the projection otherwise. It also names that source in its message. If the same thing ever happens again, the first line of the log says which file each number came from, and there is nothing left to search for.

There is a danger on the other side. A checker that calls the same code as the page checks nothing, because both would be wrong together. So it shares the choice of the source and nothing more. It still reads the page's text as a reader does, and counts for itself.

A test builds the disagreement on purpose. It fails with the old checker on exactly this line and passes with the new one.

## A question for any dashboard

If you have a report and a control total, ask when each of them was read. A "data quality incident" is often two correct numbers from two moments, put next to each other without their dates.

The fix is [commit 6c773ada](https://github.com/korczis/prismatic-majordomus/commit/6c773ada06a6), and it runs in [GitHub Actions](@/glossary/github-actions.md) before every deploy.
