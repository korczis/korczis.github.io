+++
title = "Projects"
description = "Every project in the catalogue: what it is, what it is built with, whether it is live, and whether Majordomus supervises it."
template = "projects.html"
# Category pages carry a weight (build-categories): ordered by it, each links its neighbours.
sort_by = "weight"

[extra]
article_title = "How the catalogue is organised"
terms = ["repository", "open-source", "ai-agent", "osint", "gis", "data-visualisation"]
og_title = "Projects: live, public, measured."
og_image = "og/projects.png"
schema = "collection"
keywords = ["Tomas Korcak projects", "Majordomus", "Oscilla", "algoglyph", "Kompendium", "open source", "portfolio"]
[[extra.viz]]
kind = "graph"
source = "catalogue.graph"
title = "viz_graph_title"
lead = "viz_graph_lead"
span = 3
height = "lg"
+++
The catalogue has two layers. A handful of projects are featured: chosen by the owner and described in their own words. Everything else is classified automatically, so the catalogue grows with the work and never needs tending.

The order is a rule too. A project earns points for being finished, such as a live site whose production a browser checks, and for being interesting, such as the posts written about it. Attack tools, politics and books on manipulation stand last, whatever they earn.

Each category is a rule rather than a folder. A [repository](@/glossary/repository.md) lands in a category when its name, description or topics match the rule's keywords, otherwise its primary language decides. That is how supervision of [AI agents](@/glossary/ai-agent.md), [OSINT](@/glossary/osint.md) cases, [GIS](@/glossary/gis.md) catalogues and [data visualisation](@/glossary/data-visualisation.md) end up side by side without anyone sorting them.

Each category page explains itself in the same way, and every project links to its [open-source](@/glossary/open-source.md) code.
