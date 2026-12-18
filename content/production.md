+++
title = "Production"
description = "Every live project: the commit its production serves against its trunk, and whether a check in a real browser passed on that commit."
template = "production.html"
path = "production"

[extra]
article_title = "Merged, deployed, verified, or it does not exist"
terms = ["github-pages", "playwright", "github-actions", "commit", "repository", "majordomus"]
seo_title = "Production: served commits, checked in a browser · Tomas Korcak"
og_title = "Does production serve the trunk, and did a browser check it?"
og_image = "og/production.png"
schema = "about"
keywords = ["production", "deployment", "continuous delivery", "Playwright", "GitHub Pages", "end-to-end testing"]
+++
Work is done only when three things hold: it is on the trunk of its [repository](@/glossary/repository.md), production serves that [commit](@/glossary/commit.md), and a check in a real browser passed against production on that commit. A branch, a green pull request or a green build is not done. This page shows where every live project stands on the last two.

The served commit is read from production itself: each site publishes a `revision.txt` naming the commit it was built from. A site that has none is judged by [GitHub Pages](@/glossary/github-pages.md)' own record of its deploy. That commit is compared with the head of the trunk. A site behind its trunk for more than a day is stale, unless the commits it lacks change only documentation.

The browser check is a job in the project's own [GitHub Actions](@/glossary/github-actions.md) workflow, usually named Verify production. It waits until production serves the commit just deployed, then opens the live site in Chromium through [Playwright](@/glossary/playwright.md) and fails on any broken page, console error or failed request. The verdict shown is the newest run of that job on the served commit. A project with no such job says why, and the number of those may only go down.

The table is measured at every scheduled refresh by `scripts/deployed.mjs` and written to `data/production.json`. The same script runs daily against every project and fails when one is stale or its check is red. It is one of the rules [Majordomus](@/glossary/majordomus.md) holds this repository to.
