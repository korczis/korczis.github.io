---
schema: knowledge/v1
id: ai-readers-and-sourcing-tools
kind: knowledge
class: fact
title: "Answer engines and sourcing tools read visible text, JSON-LD and machine files; head comments reach almost none of them"
description: "Before adding a hire, profile or SEO signal to any page or machine file, or deciding where a fact about the owner should live."
status: verified
epistemics: inferred
date: 2026-11-18
tags:
  - seo
  - hire
  - machine-readable
  - profile
provenance:
  origin: authored
---

# Where machine readers of a profile actually look

Verified against the vendors' pages: 2026-12-02. This line and `verified` of `data/crawlers.toml`
are re-checked within `max_age_days` (`node scripts/check-discoverability.mjs --freshness`).

Two kinds of software read this site on a recruiter's behalf. **Answer engines and assistants**
(ChatGPT search, Perplexity, Claude, Gemini, Copilot) fetch a page, turn it into text or markdown
and quote it. **Sourcing and screening tools** (LinkedIn Hiring Assistant, the AI layers of
Greenhouse, Ashby and Lever, Gem, SeekOut, hireEZ, Juicebox) build a candidate record from public
profiles and filter it. What follows is how they behave as their vendors and the extractor
libraries document it; it was not measured from this repository, hence `inferred`. What was
observed on this site is marked so.

## The channels that carry a signal, in order of reach

1. **Visible main text.** Every fetcher keeps it. The h1, the first paragraph and the headings are
   what a summary quotes; a fact that is only in markup or a comment is, for most readers, absent.
2. **JSON-LD.** Search engines and knowledge graphs parse it, and some assistants do. A node that
   states what the page does not show is treated as spam by Google's structured-data policy, so it
   is only worth having in parity with the visible text.
3. **`llms.txt` / `llms-full.txt`.** Read by some agents and answer engines when present, and read
   first-to-last under a token budget: what is not near the top may not be read. Observed here on
   2026-11-18: `## Hire` was the eighth H2, after every category.
4. **A markdown twin per page.** What a fetcher would have produced, minus its extraction errors.
5. **`resume.json` (JSON Resume 1.0.0).** The one open CV format CV tools and registries read
   directly; applicant tracking systems take a file at application time and score its parsed text.

## What is dropped

HTML comments are not text nodes. Readability (Mozilla, used by reader modes and many fetchers),
Trafilatura, Jina Reader and Firecrawl emit the extracted text or markdown and leave comments out,
so a comment in `<head>` reaches almost no reader that matters. ADR 0010 reduced ADR 0007's head
comment to a technical pointer (where the page is generated from, where the machine-readable
profile is): nothing addressed to a model, no hire fact that only a comment would carry.

Hidden or styled-away text (white on white, zero size, off-screen, Unicode tag characters) and
instructions addressed to a model are what screening vendors filter and flag, and what search
engines penalise as cloaking. It is also outside ADR 0007.

## FAQPage

Since August 2023 Google shows FAQ rich results only for well-known government and health sites,
so a FAQPage here earns no search feature. Its remaining value is to LLM readers, and only while it
matches the visible accordion question for question (observed here: five questions in JSON-LD over
four visible ones, because the list was kept in two templates).

## What sourcing tools filter on

Title and seniority, skills (and the span of evidence for each), location and **time zone**, work
**eligibility** (authorisation, visa), **availability** and start date, and the engagement type.
A field missing from every public surface is a filter the candidate silently fails. Only the owner
can state eligibility, notice and start date (ADR 0004); a page must never guess them.

## Consistency across profiles

Sourcing tools index LinkedIn and GitHub more than a personal site, and entity resolution, in
search engines and in LLMs alike, trusts what agrees across sources. One headline, one name
spelling, one location and the same links on the site, GitHub, GitLab and LinkedIn make one
person; four descriptions make four weak candidates. `sameAs` should name only the person's own
profiles: a product among them confuses the resolution. Observed here on 2026-11-18: the home h1,
/about/, /hire/ and the llms.txt summary each named a different role (ADR 0008).

## Crawlers and fetchers, by vendor (verified 2026-12-02)

Read from each vendor's own page on the date of the Verified line above; the machine-readable copy is
`data/crawlers.toml`, which `templates/robots.txt` renders and `scripts/check-discoverability.mjs`
holds the built robots.txt to. Three kinds matter for a candidate: a **search** crawler builds the
index an answer engine cites (block it and the site is absent from that engine's answers), a
**user** fetcher reads a page a person asked about (often outside robots.txt), and a **training**
crawler or **control** token decides whether the text may shape future models.

| Token | Vendor | Kind | What the vendor says | Source |
| --- | --- | --- | --- | --- |
| OAI-SearchBot | OpenAI | search | ChatGPT search draws on it; opting out removes a site from ChatGPT search answers | <https://developers.openai.com/api/docs/bots> |
| ChatGPT-User | OpenAI | user | Fetches when a ChatGPT user or a GPT action asks; not used for search inclusion | same |
| GPTBot | OpenAI | training | Content that may train OpenAI's foundation models | same |
| Claude-SearchBot | Anthropic | search | Indexes content to improve Claude's search results | <https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler> |
| Claude-User | Anthropic | user | Fetches when a Claude user's question calls for it | same |
| ClaudeBot | Anthropic | training | Public web content that may train Anthropic's models | same |
| PerplexityBot | Perplexity | search | Surfaces and links sites in Perplexity results; not for training | <https://docs.perplexity.ai/guides/bots> |
| Perplexity-User | Perplexity | user | User-initiated fetches; generally ignores robots.txt | same |
| Googlebot | Google | search | Google Search, including AI Overviews built on the index | <https://developers.google.com/search/docs/crawling-indexing/google-common-crawlers> |
| Google-Extended | Google | control | No crawler of its own: governs Gemini training and grounding with Search content; no effect on ranking | same |
| bingbot | Microsoft | search | Bing's index, which Copilot and ChatGPT search partners draw on | <https://www.bing.com/webmasters/help/which-crawlers-does-bing-use-8c184ec0> |
| Applebot | Apple | search | Spotlight, Siri and Safari search; may also train Apple's models | <https://support.apple.com/en-us/119829> |
| Applebot-Extended | Apple | control | Does not crawl; opts content out of Apple model training only | same |
| DuckDuckBot | DuckDuckGo | search | DuckDuckGo's crawler; respects robotstxt.org | <https://duckduckgo.com/duckduckgo-help-pages/results/duckduckbot> |
| DuckAssistBot | DuckDuckGo | user | Real-time fetches for cited AI answers; not used for training | <https://duckduckgo.com/duckduckgo-help-pages/results/duckassistbot> |
| Amzn-SearchBot | Amazon | search | Alexa and other Amazon search experiences; not for training | <https://developer.amazon.com/amazonbot> |
| Amzn-User | Amazon | user | Live fetches on a user action; may not follow every directive | same |
| Amazonbot | Amazon | training | Amazon products; content may train Amazon models | same |
| meta-webindexer | Meta | search | Meta AI search results and citations | <https://developers.facebook.com/docs/sharing/webmasters/web-crawlers/> |
| meta-externalfetcher | Meta | user | Single links a user asks for; may bypass robots.txt | same |
| meta-externalagent | Meta | training | Trains Meta's models or indexes content | same |
| facebookexternalhit | Meta | preview | Title, description and image of a shared link | same |
| MistralAI-Index | Mistral AI | search | Indexing for Mistral's search; not for training | <https://docs.mistral.ai/robots> |
| MistralAI-User | Mistral AI | user | Fetches on a Vibe user's question | same |
| YouBot | You.com | search | You.com's search crawler; respects robots.txt | <https://docs.you.com/youbot> |
| CCBot | Common Crawl | training | The open crawl many model builders train on | <https://commoncrawl.org/ccbot> |
| LinkedInBot | LinkedIn | preview | Link previews of a shared URL; LinkedIn publishes no crawler page, verified through Cloudflare's verified-bot directory | <https://radar.cloudflare.com/bots/directory/linkedin> |

Dropped on 2026-12-02 for want of a vendor page: `cohere-ai` (no Cohere documentation of a
crawler token). `User-agent: *` still admits every agent not named.

## Search-index discovery

ChatGPT search and Copilot answer from Bing's index as well as their own crawlers, so being in
Bing early matters as much as being admitted. **IndexNow** (<https://www.indexnow.org/documentation>)
tells Bing, Seznam (the Czech engine), Yandex, Naver and the other participants which URLs changed,
with one POST to `api.indexnow.org` carrying a key the site serves as `/<key>.txt`. The deploy
submits the pages whose sitemap `lastmod` changed (`scripts/indexnow.mjs`, after the production
verify, never failing it). `lastmod` is only worth sending when it is real: a page's last commit, a
tag's newest page, the measurement a profile page shows; a page with no known date carries none.

Google does not take IndexNow: Search Console (and, for Bing, Bing Webmaster Tools) needs the
owner's own login to verify the domain and submit the sitemap; README lists it as an owner task.

## What a reader-mode extractor keeps

Mozilla Readability drops comments, scripts, styles, `nav`, `footer`, `aside`, form controls and
buttons, and every element hidden by the `hidden` attribute, `aria-hidden="true"` or an inline
`display: none` (its `_isProbablyVisible`), then keeps the main text in order. Trafilatura and Jina
Reader behave alike. So the first sentence after the h1 is what a summary quotes: on /hire/ it is
one plain sentence with role, stack and availability (`partials/hire-lead.html`), followed by the
proof. `scripts/lib/extract.mjs` reproduces that extraction on the built HTML, `scripts/build-twins.mjs`
publishes it as `/hire/index.md`, and the browser audit (`hire-reader`) checks it in Chromium.

## Strategies

One line per channel of `scripts/check-discoverability.mjs`; `--report` prints the line of the
weakest channel at the start of every session.

- `robots`: name every search, user and training agent of the vendors that answer recruiters' questions, one group per vendor, `Allow: /`; never a `Disallow` that reaches /hire/, the machine files or the twin.
- `sitemap`: give every page whose content has a real date a `lastmod` (derive it in the generator that writes the page's front matter); never a build time.
- `indexnow`: submit only what changed, after production serves it; keep the key file in `static/`.
- `head`: title and description in the form a sourcer types: name, role noun, core skills, remote, availability; one dedicated OG card per language.
- `jsonld`: every property mirrors a visible element (the `[[parity]]` table of `data/discoverability.toml`); add a property only together with its visible twin.
- `extractor`: keep the h1, the lead sentence and the first proof links within the extractor budget; move anything else below them.
- `llms`: the lead sentence and the links to /hire/, its twin, /hire/machines/ and resume.json before any section.
- `twin`: declare a twin only where a page is read by machines on its own (today /hire/); it is derived after the build, never written by hand.
- `resume`: `basics.label` the headline, `basics.summary` the lead sentence, `basics.profiles` the JSON-LD `sameAs`.
- `entity`: one name spelling, one headline and one link set on the site, llms.txt, resume.json and the owner's GitHub, GitLab and LinkedIn profiles.

## Next strategies

The next improvements, in order, once every channel is whole:

1. Owner: verify the domain in Google Search Console and Bing Webmaster Tools and submit the sitemap (README, "Owner tasks: search engines").
2. Owner: make the GitLab profile agree with the site (bio, job title, location, website) and add LinkedIn and GitLab to the GitHub profile's social accounts.
3. Derive a real `lastmod` for the glossary, service, skill and case pages from the dates of the work they list.
4. Declare a markdown twin for /about/ and the home page once their extraction leads with the same lead sentence.

## Where this is enforced

Rule `project.hire-surfaces` (one positioning, every page links /hire/, nothing hidden), rule
`project.seo-derived` (structured data in parity with the page) and rule
`project.bot-discoverability` (crawlers admitted, real dates, IndexNow, the reader extraction,
llms.txt hire first, the twin, one entity; `scripts/check-discoverability.mjs`, its `--freshness`
in the daily Monitor) turn the above into gates.
