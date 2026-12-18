+++
title = "Three programs called awk"
description = "A link checker that passed on a laptop crashed on the build server. Both ran awk, only not the same one. A check that refuses the construct fixed it."
date = "2026-12-01"
template = "post.html"

[taxonomies]
tags = ["Systems and infrastructure", "Shell", "Testing"]

[extra]
og_title = "Several programs called awk"
og_image = "og/blog-three-programs-called-awk.png"
schema = "post"
terms = ["blog", "shell", "majordomus", "github-actions", "ubuntu", "markdown"]
keywords = ["Systems and infrastructure", "Shell", "Testing", "awk", "mawk", "Portability", "Tomas Korcak"]
+++
A checker in [Majordomus](@/work/prismatic-majordomus.md) reads the [Markdown](@/glossary/markdown.md) files of the repository and refuses a link that leads nowhere. It is written in awk, because awk is on every machine and needs no installation. The trouble is in the word "awk".

On the laptop where it was written, it passed. On the Linux build server it did not report a bad link. It crashed while compiling the program.

## One name, several programs

`awk` is a language with several implementations, and each system decides which one answers to the name. macOS ships the one descended from the original. Many Linux systems carry mawk, which is small and very fast. Others have gawk, the GNU one, with the most features.

The checker had to recognise a heading, which in Markdown may be indented by up to three spaces. The natural way to write that is an interval:

```awk
line ~ /^ {0,3}(=+|-+)[ \t]*$/
```

"Zero to three spaces, then either of two things." It is a legal expression, and two of the three accept it. Version 1.3.4 of mawk, the one on the server, panics when an interval is followed by a group with alternatives.

## The plainer spelling

The same thing can be said without an interval:

```awk
line ~ /^ ? ? ?(=+|-+)[ \t]*$/
```

Three spaces, each optional. It looks a bit silly, and it compiles everywhere. I do not think of it as a workaround. A program that must run under several implementations is written in the language they share, and that language is smaller than any of the manuals.

## The fix that lasts

Changing four expressions would have repaired that day. Next month somebody writes another interval on a laptop, all the tests pass, and the server crashes again.

So the test for the checker got one more line: it searches the scanners for any interval in a regular expression and fails if it finds one. This check does not depend on which awk is installed. It refuses the construct on the laptop, where the crash cannot be seen.

That is the useful trick in general. When a fault appears only elsewhere, do not try to reproduce elsewhere at home. Find the cause in the text of the program and refuse the text.

## Before you write a portable script

- Find out what the name points to on the target: `awk`, `sed`, `date`, `mkdir` and `sh` are all families.
- Run the tests under the poorest member of the family, not the best one.
- When a construct burns you, ban it by name in a test, with a comment saying who cannot read it.

The fix is in [commit 54dfc235](https://github.com/korczis/prismatic-majordomus/commit/54dfc235acba).
