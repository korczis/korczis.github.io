+++
title = "Ask git before you ask the API"
description = "A nightly check asked a shared, limited API about every live site, even when nothing had changed. One git command answers the same question for free."
date = "2026-12-11"
template = "post.html"

[taxonomies]
tags = ["Tools", "JavaScript"]

[extra]
og_title = "Ask git before you ask the API"
og_image = "og/blog-ask-git-before-the-api.png"
schema = "post"
terms = ["blog", "git", "github-api", "github-actions", "javascript"]
keywords = ["Tools", "JavaScript", "git ls-remote", "API rate limits", "Deployment monitoring", "Tomas Korcak"]
+++
A monitor of [this site](@/work/korczis-github-io.md) asks one question about each of my live projects: does production serve the newest commit of its main branch? A project that has fallen behind for more than a day fails the run. Without it, a site can go on showing an old build for months and nobody will tell you.

The question has two halves. What is deployed is written in a small file on each site. What is newest used to come from the [GitHub API](@/glossary/github-api.md), a request for every project.

## A quota with many guests

The API allows an account a fixed number of requests an hour. That number does not belong to the monitor. It belongs to everything running under the account: other workflows, scripts, and the agents that open pull requests and read the results of checks.

The monitor is not a big eater. But it asked whether or not anything had changed, and a monitor that hits the limit fails. A failed monitor looks exactly like a stale site, so the thing meant to bring calm would be sending out alarms about itself.

## The other door

Git has a command that asks a remote repository for its branches and downloads nothing else:

```bash
git ls-remote https://github.com/korczis/algoglyph refs/heads/main
```

The answer is a single line with the commit the branch points to. It goes over the git protocol, the one `git fetch` uses, and does not draw on the API quota. For a public repository it does not even need a token.

Now the two halves are compared first. If they are equal, the project is up to date, and there is nothing more to ask. Only when they differ does the API get a question, and a better one: when was that commit made, and how far behind are we?

| State of a project | Before | Now |
| --- | --- | --- |
| Up to date | API request | no API request |
| Behind its source | API request | API request |

On a good day, when everything is current, the whole run makes no API call at all. The cost of the check now follows the number of problems, not the number of projects.

## Cheap question first

I like this order for more than quotas. A check usually has a cheap part that settles nearly everything and an expensive part that explains the rest. Compare two hashes before you compare two files. Ask whether the version changed before downloading the list of changes. Read the file's size before reading the file.

It only works when the cheap question is *exact*. Two equal commit identifiers mean the same content, with no probably about it. If the cheap question could be wrong, a saving would turn into a blind spot, and I would rather pay.

## What to look at in your own jobs

Find the scheduled job that talks to somebody's API and ask what it does when nothing has happened since yesterday. If the answer is "the same as always", it is spending most of its budget on learning that nothing happened. And check who else lives on the same limit. A shared quota is a shared failure: one greedy script stops ten others, and the error message shows up at the tenth.

The change is [commit 7106c00b](https://github.com/korczis/korczis.github.io/commit/7106c00b). The monitor runs as a [GitHub Actions](@/glossary/github-actions.md) workflow.
