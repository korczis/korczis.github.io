+++
title = "An installer that runs what it installs"
description = "An installer reported success on an old ARM board and left a program that could not start. Checksums prove what arrived, not that it runs here."
date = "2026-11-29"
template = "post.html"

[taxonomies]
tags = ["Systems and infrastructure", "Shell"]

[extra]
og_title = "An installer that runs what it installs"
og_image = "og/blog-an-installer-that-runs-what-it-installs.png"
schema = "post"
terms = ["blog", "shell", "majordomus", "rust", "ubuntu"]
keywords = ["Systems and infrastructure", "Shell", "glibc", "musl", "Software distribution", "Tomas Korcak"]
+++
The installer of [Majordomus](@/work/prismatic-majordomus.md) did everything an installer is told to do. It recognised the processor, downloaded the matching archive, checked its size, its digest and its provenance, unpacked it and said it was done.

On an older ARM board, the kind people keep in a cupboard as a small server, the installed program would not start.

## What the checks had proved

Every check had passed, and every check was honest. They prove that the file is the one that was published and that nobody changed it on the way. None of them says the file can run on this machine.

The published build needed version 2.32 of glibc, the C library that nearly every Linux program leans on. The board ran Ubuntu 18.04 with version 2.27. The dynamic loader looked for symbols that were not there and gave up before the first line of the program.

There had even been a final check that runs the installed command. But the command is a small [shell](@/glossary/shell.md) launcher, and the launcher worked. The check ended one step before the thing that was broken.

## Ask the machine, not a table

The usual answer is a compatibility table: read the glibc version, compare, choose. It works until a build starts to need a newer symbol and nobody updates the table.

The installer now does something simpler. It unpacks the archive in a temporary directory and *runs the native program there*. If it starts, it fits. If it does not, the installer says why, quoting the loader's own error, and fetches the second build of the same release, which is linked statically against musl and needs no system library.

```mermaid
%% title: Try it before it is installed
%% lead: Everything happens in a temporary directory; the installation is touched only by a build that has already run here.
flowchart TD
  fetch[Download the glibc build] --> verify{Verified?}
  verify -.->|no| stop[Nothing installed]
  verify -->|yes| run{Starts here?}
  run -->|yes| install[Install]
  run -.->|no, the loader says why| musl[Download the musl build]
  musl --> again{Starts?}
  again -->|yes| install
  again -.->|no| stop
```

The second build goes through the same verification as the first. A fallback that skips a check is a way round the check.

## Order is a feature

All of this now happens before the installer creates its directory or takes its lock. Two consequences, both worth the rearranging:

- When neither build runs, nothing is installed, and an existing installation stays as it was. Before, a failed upgrade could replace a working version with a broken one.
- A second installer started at the same time does not wait for somebody else's slow download.

There is a smaller trap in the same place. In shell, a function called as the condition of an `if` runs with "stop at the first error" switched off, so a failure inside it is quietly skipped. The download is therefore called as a plain command, where an error still ends the script.

## Tested without the board

The test does not need an old computer. It builds fake releases whose program refuses to start, and requires the fallback, then the refusal when both fail, then the refusal when the second archive has a wrong digest. One more case holds the opposite: when the first build runs, the word musl must not appear at all.

Success should be reported by the thing that was installed, not by the thing that installed it. The change is [commit 6b014b56](https://github.com/korczis/prismatic-majordomus/commit/6b014b567219).
