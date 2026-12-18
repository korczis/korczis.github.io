---
schema: adr/v1
id: adr-0011
kind: adr
title: Node graphs are Cytoscape.js laid out by ELK through one component, charts stay on ECharts
status: accepted
date: 2026-12-18
tags:
  - ui
  - visualisation
provenance:
  origin: authored
---

# 11. Node graphs are Cytoscape.js laid out by ELK through one component, charts stay on ECharts

## Context

ADR 0005 (point 3) put charts and graphs on Apache ECharts and took Cytoscape out of the bundle. The
two node graphs of this site, the ecosystem network (`graph`) and the architecture of a work page
(`flow`), were ECharts `graph` series: the network was a force simulation whose labels hid when they
overlapped, the architecture was placed by a layout written here, with curved edges.

On 2026-12-18 the owner read the plan graph of Grand Finale
(https://korczis.github.io/grand-finale/jak-to-funguje/), which is Cytoscape.js laid out by ELK, and
wrote in Claude Code session `fcce68d1-5f67-4a63-ad7d-3f73ae8c876d`, verbatim: "tuto knihovnu chci
vsude pouzivat na grafy". Asked where to start, the answer was "Nejdřív hub (Recommended)": the graphs
of this site first, the rules that forbid Cytoscape here included, charts staying on ECharts. In a
parallel session the same day the owner chose "Cytoscape + ELK, vzhled homenet (Recommended)": cards
that link to their page, edges coloured and dashed by kind, a node's edges lit under the pointer, a
layout switch, and no React.

## Decision

1. **Node graphs are Cytoscape.js laid out by ELK**, in one component, `static/js/graph-view.js`
   (`KorczisGraph`, library key `graph` of the layer). A visual describes its nodes and edges and
   chooses a layout; nothing else constructs Cytoscape or ELK.
2. **The architecture uses ELK Layered**: orthogonal edges, a place for every edge label, and by
   itself the direction that reads larger in the box.
3. **The network uses ELK stress** stretched to the box, then ELK's overlap removal, so no card covers
   another. It names as many nodes as read at 10 px and draws the rest as dots, named by the tooltip
   and the list twin. Rings by connections are the second layout.
4. **Gestures follow the map convention.** One finger and a plain wheel belong to the page, also when
   they start on a card; two fingers, Ctrl or Cmd + wheel and a mouse drag belong to the graph.
5. **Loaded on use.** Cytoscape.js, the ELK client and its worker are self-hosted and fetched when the
   first graph nears the viewport; ELK runs in a web worker.
6. **Charts stay on ECharts** (sunburst, sankey, bars, lines). This replaces point 3 of ADR 0005 for
   node graphs only; the rest of that decision holds, and Chart.js stays out.

## Alternatives rejected

- Keeping the ECharts `graph` series: no routed edges, no ports, labels that hide instead of fitting.
- React Flow: it would bring React to a site that has none, and the owner chose Cytoscape over it.
- Copying Grand Finale's `gf-graph.js` as it is: it draws one plan schema; the networks here need a
  layout it does not have. The gestures, the worker and the routed edges follow it.

## Consequences

- `scripts/check-viz-layer.mjs` refuses Cytoscape or ELK outside the component, an animation inside it
  and an ECharts `graph` series; `scripts/audit-ui.mjs` (checks `frames` and `flow`) drives both graphs
  with a mouse and with touch, and refuses cards that cover each other.
- A page with a graph loads about 620 KB more (compressed) than a page without one, most of it the ELK
  worker; a page without a graph loads none of it.
