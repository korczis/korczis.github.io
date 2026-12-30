+++
title = "Quality"
description = "The site's quality, measured from its data and its build: every metric with the bar it may not fall below, enforced by a gate and raised by every refresh."
template = "quality.html"
path = "quality"

[extra]
article_title = "Why the site may only get better"
terms = ["majordomus", "github-actions", "commit", "repository", "json-ld", "open-graph", "i18n", "apache-echarts", "policy-as-code", "rust", "rhai", "lean"]
seo_title = "Quality: measured, never below its bar · Tomas Korcak"
og_title = "Measured quality, and a bar it may not fall below."
og_image = "og/quality.png"
schema = "about"
keywords = ["quality ratchet", "quality gate", "continuous integration", "metrics", "JSON-LD", "Open Graph"]
[[extra.viz]]
id = "ratchet"
kind = "ratchet"
source = "quality.history"
title = "quality_viz_title"
lead = "quality_viz_lead"
span = 3
height = "lg"
+++
A ratchet turns one way. This site keeps a ledger of what can be measured about its own quality, and the best value each metric has ever reached becomes its bar. A change that makes a hard metric worse than its bar, beyond a small tolerance, fails the gate that every [commit](@/glossary/commit.md) passes before it lands; a change that makes one better fails as well until the bar is raised in the same change. So the bar can only stay where it is or rise.

The metrics are read from the [repository](@/glossary/repository.md)'s own data and from the built site, never typed: how many original repositories have a dossier and how fresh those dossiers are, how densely the work pages link to the rest of the site and whether any page is an orphan, how many pages carry [JSON-LD](@/glossary/json-ld.md) and an [Open Graph](@/glossary/open-graph.md) card of their own, and whether every page exists in every language ([internationalisation](@/glossary/i18n.md)).

Some metrics move without any change here: a repository commits and its dossier ages, a project site goes down, a new public repository arrives before anyone has read it. Those only warn; the table says for each metric why. The scheduled refresh in [GitHub Actions](@/glossary/github-actions.md) measures again, writes the ledger and then runs every gate, so each run keeps or raises the bar, and the chart above draws the history with [Apache ECharts](@/glossary/apache-echarts.md). The rule is one of the rules [Majordomus](@/glossary/majordomus.md) holds this repository to.
