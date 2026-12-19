+++
title = "Every flag of masscan, typed"
description = "A fork that gives a port scanner's whole command line an HTTP API, MCP, WebMCP and GraphQL from one contract, checked against its C source."
date = "2026-12-18"
template = "post.html"

[taxonomies]
tags = ["Rust", "MCP", "GraphQL", "OpenAPI", "Security and OSINT"]

[extra]
og_title = "Every flag of masscan, typed"
og_image = "og/blog-every-flag-of-masscan-typed.png"
schema = "post"
terms = ["blog", "rust", "mcp", "graphql", "openapi", "webmcp", "fork"]
keywords = ["Rust", "MCP", "GraphQL", "OpenAPI", "Security", "Tomas Korcak"]
+++
masscan can ask every address on the internet about a port in a few minutes. It is also a program from another time: you start it in a terminal, it reads a line of flags, and it prints text. An agent that wants to use it has to write that line as text, guess from text what went wrong, and hold the right to send raw packets. I wanted a program, an agent or a browser to have all of masscan without any of that, so I [forked it](https://github.com/korczis/masscan). The scanner scans as it did, with some old defects repaired. What is new stands in front of it, and it is shown at <https://korczis.github.io/masscan/>.

## One contract, checked against the C source

The usual way to wrap a command line is to write a function per flag somebody needed. The wrapper covers those flags and falls behind the rest. Here one contract names every option masscan's parser knows and says what becomes of it: an input with a type and a range, an operation of its own, a switch only the operator may set, or a refusal with its reason.

The list cannot quietly be short. A check reads the parser's table in C and compares: a name the source has and the contract lacks fails the build, and so does the opposite. The same question goes to the linker about functions. Every public C function is either reachable from the command line or listed with the reason it is not.

```mermaid
%% title: From a C parser to five surfaces
%% lead: The contract is compared with masscan's own source, and everything a caller sees is generated from it.
flowchart LR
  Source[masscan's C source] --> Check{Nothing missing?}
  Contract[(One contract)] --> Check
  Check --> Server[Server in Rust]
  Server --> Http[HTTP and OpenAPI]
  Server --> Mcp[MCP tools]
  Server --> Web[WebMCP in the browser]
  Server --> Graph[GraphQL]
  Server --> Cli[Command line]
  Contract --> Docs[Reference, examples, site]
```

From there nothing is written twice. [OpenAPI](@/glossary/openapi.md), the [MCP](@/glossary/mcp.md) tools, the [GraphQL](@/glossary/graphql.md) schema, the [WebMCP](@/glossary/webmcp.md) tools a page registers with Chrome, the forms, the help text and the page of each operation are generated. Adding an option to the contract adds it to all of them, typed.

## The plan is what masscan understood

A server that can scan is a server that can be talked into scanning the wrong network. Judging the words of a request is not enough, because masscan has its own opinion of what those words mean. So the server writes a configuration holding only what was asked, gives it to masscan, and has masscan print back what it understood. The policy judges that answer: the ranges, the rate, the number of probes, the time it would take.

```mermaid
%% title: What happens before a packet leaves
%% lead: The request is checked as data, then as the plan masscan itself reports, and only then started.
flowchart TD
  Ask[Request on any surface] --> Types{Types and ranges}
  Types -->|wrong| Error[Error with a code]
  Types --> Echo[masscan reports its plan]
  Echo --> Policy{Inside the operator's network and rate}
  Policy -->|outside| Refused[scope_denied]
  Policy --> Job[(Job with events)]
  Job --> Scan[masscan sends the packets]
  Scan --> Job
```

The operator names the allowed network when starting the server. Without it nothing is sent, and no field of a request can widen it. Only masscan needs the right to send raw packets; the server has none.

## A long scan is a job

A scan may take a minute or a night. A caller can wait for it, start it and come back later, or follow it as a stream. All three are views of one job, with numbered events, a cursor for whoever lost the connection, cancelling that stops the whole process tree, and resuming where masscan left off. The same job can be started by an agent over MCP and watched by a person in the browser.

## One process that stays in the foreground

`masscand --api --mcp --webmcp` starts the surfaces you name, in one process on one address, with one queue and one budget. Any combination works, and `masscan` without these switches is the program it always was. There is no daemon mode. The process stays in the foreground, and systemd keeps it running: `--systemd-unit=user` or `=system` prints the unit, and an agent that starts its own server uses `--mcp --mcp-transport=stdio`.

A start never begins a scan, not even one that a restart interrupted. A stop ends every scan within the time the operator gave, writes down where each one was, and leaves the decision to go on to a person.

## Giving it to an agent

One line builds both programs into your home directory and connects [Claude Code](https://korczis.github.io/masscan/claude/), with the network it may scan:

```sh
curl -fsSL https://korczis.github.io/masscan/install.sh | sh -s -- --claude --allow 10.20.0.0/24
```

The network is part of how the server is started, so no prompt can change it. Left out, the agent can plan and rehearse a scan and send nothing. Several sessions can share one running server over HTTP, with one queue and one rate limit for all of them. The script never asks for root: it says what gives masscan the right to send on your system, and a person decides whether to do it. The [tutorial](https://korczis.github.io/masscan/tutorial/) rehearses a scan before it sends one, which needs no rights at all, and a test runs its steps. The [guide for agents](https://korczis.github.io/masscan/docs/agents/) says when to choose MCP and when WebMCP.

## What each operation has to bring

It is easy to say that everything is covered. The build asks for it by name: each operation needs its types, an example, tests that name it, one call with the same answer on every surface, a benchmark on every surface and a page. The gaps are computed, not remembered, and a gap stops the publication. The [matrix](https://korczis.github.io/masscan/matrix/), the [test results](https://korczis.github.io/masscan/tests/) and the [coverage](https://korczis.github.io/masscan/coverage/) are part of the site, taken from the run that built it. A [technical report](https://korczis.github.io/masscan/docs/paper/) explains the design and what the numbers do not show.

Two findings are worth passing on. masscan exits with 0 after some errors, so an exit code proves nothing and the server reads what was said. And a browser that claims to have an API has to be asked: the tests register the tools with a real Chrome and let Chrome call them, because a stand-in would have proven only that the stand-in works.

Every [feature](https://korczis.github.io/masscan/features/) has a page with a figure you can drive. The project has [its page here](@/work/masscan.md) with the measured facts. Scan only networks you are allowed to scan.
