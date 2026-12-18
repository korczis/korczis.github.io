// The one node-graph component of the site (rules project.viz-component-layer and
// project.viz-ergonomics): Cytoscape.js draws, ELK lays out in a web worker. static/js/viz/flow.js
// and graph.js describe their nodes and edges and choose a layout; everything a graph shares lives
// here, and no other file constructs Cytoscape (scripts/check-viz-layer.mjs).
//
//   const view = await KorczisGraph.create(box, { tip, onNode, onEdge, onEmpty, onZoom, limits });
//   view.legend([{ key, label, colour }], ink)   HTML legend; a button hides or shows its kind
//   await view.draw(style, async (room) => ({ nodes, edges, layout }))   describe, then lay out
//   KorczisGraph.layered(...)  ELK Layered: orthogonal edges, room for every edge label
//   KorczisGraph.network(...)  ELK stress (or rings by connections), stretched to the box, then
//                              ELK's overlap removal, so cards stay readable and never overlap
//
// Gestures follow the map convention: one finger and a plain wheel belong to the page; two
// fingers, Ctrl or Cmd + wheel, a mouse drag and the zoom control belong to the graph.
(() => {
  const views = new WeakMap();
  const laid = new Map();
  let elk = null;

  async function libs() {
    await Promise.all([KorczisHub.lib('cytoscape'), KorczisHub.lib('elk')]);
    elk ??= new ELK({ workerUrl: `${KorczisHub.base}js/vendor/elk-worker.min.js` });
  }

  // The same input has the same layout: a theme change or a return to a setting asks ELK nothing.
  function solve(graph) {
    const key = JSON.stringify(graph);
    if (!laid.has(key)) {
      laid.set(key, elk.layout(graph).catch((error) => {
        laid.delete(key);
        throw error;
      }));
    }
    return laid.get(key);
  }

  const ruler = document.createElement('canvas').getContext('2d');
  function measure(text, font) {
    ruler.font = font;
    return ruler.measureText(text).width;
  }

  // Words wrapped to a width, as the lines Cytoscape will draw.
  function wrap(text, width, font) {
    const lines = [];
    for (const word of String(text).split(/\s+/)) {
      const last = lines.at(-1);
      if (last !== undefined && measure(`${last} ${word}`, font) <= width) lines[lines.length - 1] = `${last} ${word}`;
      else lines.push(word);
    }
    return lines;
  }

  const centre = (n) => ({ x: n.x + n.width / 2, y: n.y + n.height / 2 });

  // Cytoscape's segment weights and distances of ELK's bend points, relative to the end points.
  function segments(s, t, points) {
    const [dx, dy] = [t.x - s.x, t.y - s.y];
    const len2 = dx * dx + dy * dy || 1;
    return {
      weights: points.map((p) => ((p.x - s.x) * dx + (p.y - s.y) * dy) / len2),
      distances: points.map((p) => ((p.y - s.y) * dx - (p.x - s.x) * dy) / Math.sqrt(len2)),
    };
  }

  const DIRECTION = { LR: 'RIGHT', RL: 'LEFT', TD: 'DOWN', BT: 'UP' };
  const SIDES = { RIGHT: ['WEST', 'EAST'], LEFT: ['EAST', 'WEST'], DOWN: ['NORTH', 'SOUTH'], UP: ['SOUTH', 'NORTH'] };

  // A directed diagram. A node with `pointed` (a diamond) has one port in the middle of each side
  // of the flow, so every edge meets its outline; the others take edges along the whole side.
  async function layered({ nodes, edges, dir, spacing = 1, tight = false }) {
    const direction = DIRECTION[dir];
    const [inSide, outSide] = SIDES[direction];
    const pointed = new Set(nodes.filter((n) => n.pointed).map((n) => n.id));
    const port = (id, side) => ({ id, width: 0, height: 0, layoutOptions: { 'elk.port.side': side } });
    const out = await solve({
      id: 'root',
      layoutOptions: {
        'elk.algorithm': 'layered',
        'elk.direction': direction,
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.edgeLabels.inline': 'true',
        'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        'elk.spacing.nodeNode': tight ? '8' : '22',
        'elk.spacing.edgeNode': tight ? '8' : '14',
        'elk.layered.spacing.nodeNodeBetweenLayers': String(Math.round((tight ? 26 : 44) * spacing)),
        'elk.layered.spacing.edgeNodeBetweenLayers': tight ? '8' : '14',
      },
      children: nodes.map(({ id, width, height }) => ({
        id, width, height,
        ...(pointed.has(id) ? {
          layoutOptions: { 'elk.portConstraints': 'FIXED_SIDE', 'elk.portAlignment.default': 'CENTER' },
          ports: [port(`${id}>in`, inSide), port(`${id}>out`, outSide)],
        } : {}),
      })),
      edges: edges.map((e) => ({
        id: e.id,
        sources: [pointed.has(e.from) ? `${e.from}>out` : e.from],
        targets: [pointed.has(e.to) ? `${e.to}>in` : e.to],
        ...(e.text ? { labels: [{ id: `${e.id}>text`, text: e.text, width: e.width, height: 18 }] } : {}),
      })),
    });
    const at = new Map(out.children.map((c) => [c.id, centre(c)]));
    const ends = new Map(edges.map((e) => [e.id, e]));
    const routes = new Map();
    const texts = new Map();
    for (const e of out.edges) {
      const { startPoint: s, endPoint: t, bendPoints = [] } = e.sections[0];
      const { from, to } = ends.get(e.id);
      const offset = (p, id) => `${p.x - at.get(id).x}px ${p.y - at.get(id).y}px`;
      routes.set(e.id, { ...segments(s, t, bendPoints), se: offset(s, from), te: offset(t, to), bent: bendPoints.length > 0 });
      if (e.labels?.length) texts.set(e.id, centre(e.labels[0]));
    }
    return { at, routes, texts, width: out.width, height: out.height };
  }

  // Rings by connections: the best connected in the middle, each ring holding more than the last.
  function rings(nodes) {
    const ranked = [...nodes].sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : 1));
    const at = new Map();
    let ring = 0;
    let placed = 0;
    while (placed < ranked.length) {
      const holds = Math.min(ranked.length - placed, ring === 0 ? 1 : ring * 8);
      for (let i = 0; i < holds; i += 1) {
        const angle = (i / holds) * 2 * Math.PI + ring * 0.4;
        at.set(ranked[placed + i].id, { x: ring * Math.cos(angle), y: ring * Math.sin(angle) });
      }
      placed += holds;
      ring += 1;
    }
    return at;
  }

  // An undirected network: stress keeps related nodes near each other but draws a square, so its
  // centres are stretched to the box before the overlaps are removed.
  async function network({ nodes, edges, box, spread = 1, kind = 'network' }) {
    const sizes = nodes.map(({ id, width, height }) => ({ id, width, height }));
    let at;
    // Stress sees equal nodes, so naming more or fewer of them never moves the network.
    if (kind === 'rings') at = rings(nodes);
    else {
      const out = await solve({
        id: 'root',
        layoutOptions: { 'elk.algorithm': 'stress', 'elk.stress.desiredEdgeLength': '110' },
        children: nodes.map(({ id }) => ({ id, width: 80, height: 26 })),
        edges: edges.map((e) => ({ id: e.id, sources: [e.from], targets: [e.to] })),
      });
      at = new Map(out.children.map((c) => [c.id, centre(c)]));
    }
    const range = (axis) => {
      const all = [...at.values()].map((p) => p[axis]);
      return [Math.min(...all), Math.max(...all)];
    };
    const [x0, x1] = range('x');
    const [y0, y1] = range('y');
    const kx = (Math.max(200, box.width - 120) * spread) / (x1 - x0 || 1);
    const ky = (Math.max(160, box.height - 40) * spread) / (y1 - y0 || 1);
    const out = await solve({
      id: 'root',
      layoutOptions: { 'elk.algorithm': 'sporeOverlap', 'elk.spacing.nodeNode': '6' },
      children: sizes.map((n) => ({
        ...n,
        x: Math.round((at.get(n.id).x - x0) * kx - n.width / 2),
        y: Math.round((at.get(n.id).y - y0) * ky - n.height / 2),
      })),
      edges: [],
    });
    const span = (low, high) => Math.max(...out.children.map(high)) - Math.min(...out.children.map(low));
    return {
      at: new Map(out.children.map((c) => [c.id, centre(c)])), routes: new Map(), texts: new Map(),
      width: span((c) => c.x, (c) => c.x + c.width), height: span((c) => c.y, (c) => c.y + c.height),
    };
  }

  // The look both graphs share: a node is a card in its kind's colour, an edge says its kind by
  // colour and dash, a node's edges light up under the pointer. A visual adds its own rules.
  function look(c) {
    const text = { 'font-family': c.font, 'font-size': 12, color: c.strong };
    return [
      { selector: 'node.card', style: {
        ...text, shape: 'data(shape)', width: 'data(width)', height: 'data(height)', label: 'data(text)',
        'font-weight': 600, 'text-wrap': 'wrap', 'text-valign': 'center', 'text-halign': 'center', 'line-height': 1.25,
        'background-color': 'data(tint)', 'border-width': 1.5, 'border-color': 'data(colour)',
      } },
      { selector: 'node.band', style: {
        'background-fill': 'linear-gradient', 'background-gradient-direction': 'to-right',
        'background-gradient-stop-colors': (n) => n.data('band'), 'background-gradient-stop-positions': [0, 4, 4, 100],
      } },
      { selector: 'node.text', style: {
        ...text, width: 1, height: 1, 'background-opacity': 0, label: 'data(text)', 'font-size': 11, color: c.text,
        'text-valign': 'center', 'text-halign': 'center', 'text-background-color': c.page, 'text-background-opacity': 0.9,
        'text-background-padding': 2, events: 'no',
      } },
      { selector: 'edge', style: {
        width: 1.5, 'line-color': c.muted, 'curve-style': 'straight', opacity: 0.8,
        'target-arrow-shape': 'none', 'target-arrow-color': c.muted, 'arrow-scale': 0.9,
      } },
      { selector: 'edge.arrow', style: { 'target-arrow-shape': 'triangle' } },
      { selector: 'edge.dashed', style: { 'line-style': 'dashed', 'line-dash-pattern': [6, 4] } },
      { selector: 'edge.dotted', style: { 'line-style': 'dotted' } },
      { selector: 'edge.thick', style: { width: 3 } },
      { selector: 'edge.routed', style: { 'source-endpoint': 'data(se)', 'target-endpoint': 'data(te)' } },
      { selector: 'edge.bent', style: {
        'curve-style': 'segments', 'edge-distances': 'endpoints', 'segment-weights': 'data(weights)', 'segment-distances': 'data(distances)',
      } },
      { selector: '.off', style: { opacity: 0.18 } },
      { selector: 'edge.near, edge.lit', style: { width: 2.5, 'line-color': c.strong, 'target-arrow-color': c.strong, opacity: 1 } },
      { selector: 'node.card.near', style: { 'border-width': 2.5 } },
      { selector: 'node.chosen', style: { 'border-width': 3, 'border-color': c.strong } },
      { selector: '.gone', style: { display: 'none' } },
    ];
  }

  async function create(box, { tip, onNode, onEdge = () => {}, onEmpty = () => {}, onZoom = () => {}, limits: [least, most], grab = false }) {
    await libs();
    const host = box.querySelector('[data-canvas]') || box;
    const mouse = window.matchMedia('(pointer: fine)').matches;
    const cy = cytoscape({
      container: host, elements: [], style: [], minZoom: 0.02, maxZoom: 12,
      userZoomingEnabled: false, userPanningEnabled: false, boxSelectionEnabled: false,
      autounselectify: true, autoungrabify: !(grab && mouse),
    });
    const hidden = new Set();
    const bubble = document.createElement('div');
    bubble.className = 'viz-tip';
    const key = document.createElement('ul');
    key.className = 'graph-legend';
    // The box is role="img" and may hold no controls: the legend goes beside it, into the frame.
    (box.closest('[data-viz-frame]') || box).append(key);
    box.append(bubble);
    let home = 1;
    let level = 1;
    let run = 0;

    const room = () => {
      // Clear of the tool buttons above and of the legend below, which takes as many lines as it needs.
      const top = box.closest('[data-viz-frame]') ? 48 : 8;
      key.style.left = `${box.offsetLeft}px`;
      key.style.width = `${box.offsetWidth}px`;
      const below = key.childElementCount ? key.offsetHeight + 4 : 0;
      key.style.top = `${box.offsetTop + box.offsetHeight - key.offsetHeight}px`;
      return { width: Math.max(120, (host.clientWidth || 600) - 16), height: Math.max(120, (host.clientHeight || 400) - top - below - 8), top };
    };
    // The whole drawing in the room the tools and the legend leave, never larger than life; zoom 1 is this view.
    function fit() {
      const shown = cy.elements(':visible');
      if (shown.empty()) return;
      const b = shown.boundingBox();
      const r = room();
      home = Math.min(r.width / b.w, r.height / b.h, 1.2);
      const z = home * level;
      cy.viewport({ zoom: z, pan: { x: 8 + r.width / 2 - (z * (b.x1 + b.x2)) / 2, y: r.top + r.height / 2 - (z * (b.y1 + b.y2)) / 2 } });
    }
    function zoom(next, at = { x: host.clientWidth / 2, y: host.clientHeight / 2 }) {
      level = Math.min(most, Math.max(least, next));
      cy.zoom({ level: home * level, renderedPosition: at });
      return level;
    }
    const byHand = (next, at) => {
      const before = level;
      if (zoom(next, at) !== before) onZoom(Math.round(level * 10) / 10);
    };

    // A kind the legend switched off leaves the drawing with its edges and their texts.
    function showKinds() {
      cy.batch(() => {
        cy.nodes('.card').forEach((n) => n.toggleClass('gone', hidden.has(n.data('kind'))));
        cy.nodes('.text').forEach((n) => {
          const e = cy.$id(n.data('edge'));
          n.toggleClass('gone', e.source().hasClass('gone') || e.target().hasClass('gone'));
        });
      });
    }
    function legend(entries, ink) {
      key.style.color = ink;
      key.replaceChildren(...entries.map((entry) => {
        const li = document.createElement('li');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'tap-box';
        b.dataset.kind = entry.key;
        b.setAttribute('aria-pressed', String(!hidden.has(entry.key)));
        const dot = document.createElement('span');
        dot.style.background = entry.colour;
        b.append(dot, entry.label);
        b.addEventListener('click', () => {
          if (!hidden.delete(entry.key)) hidden.add(entry.key);
          b.setAttribute('aria-pressed', String(!hidden.has(entry.key)));
          showKinds();
        });
        li.append(b);
        return li;
      }));
    }

    function elements(nodes, edges, { at, routes, texts }) {
      const els = nodes.map(({ classes = '', ...data }) => ({ group: 'nodes', data, position: { ...at.get(data.id) }, classes: `card ${classes}` }));
      for (const { classes = '', from, to, ...data } of edges) {
        const route = routes.get(data.id);
        els.push({
          group: 'edges',
          data: { ...data, source: from, target: to, ...route },
          classes: `${classes}${route ? ' routed' : ''}${route?.bent ? ' bent' : ''}`,
        });
        if (texts.has(data.id)) els.push({ group: 'nodes', data: { id: `${data.id}>text`, text: data.text, edge: data.id }, position: { ...texts.get(data.id) }, classes: 'text', grabbable: false });
      }
      return els;
    }

    // Draw a description. The drawing on screen stays until its successor is laid out, and a result
    // that a later call overtook is dropped. box.dataset.graph says which of the two it is.
    async function draw(style, describe) {
      run += 1;
      const mine = run;
      box.dataset.graph = 'laying-out';
      try {
        const { nodes, edges, layout } = await describe(room());
        if (mine !== run) return false;
        cy.batch(() => {
          cy.elements().remove();
          cy.style(style);
          cy.add(elements(nodes, edges, layout));
        });
        showKinds();
        cy.resize();
        fit();
        box.dataset.graph = 'ready';
        return true;
      } catch (error) {
        if (mine === run) box.dataset.graph = 'error';
        throw error;
      }
    }

    // --- the pointer ---
    const point = (e) => {
      const r = host.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    cy.on('mouseover', '.card, edge', (ev) => {
      const el = ev.target;
      host.style.cursor = 'pointer';
      (el.isNode() ? el.closedNeighborhood() : el.union(el.connectedNodes())).addClass('near');
      bubble.innerHTML = tip(el);
      const p = ev.renderedPosition;
      const b = box.getBoundingClientRect();
      bubble.style.left = `${Math.max(4, Math.min(p.x + 14, b.width - bubble.offsetWidth - 4))}px`;
      bubble.style.top = `${Math.max(4, Math.min(p.y + 14, b.height - bubble.offsetHeight - 4))}px`;
      bubble.classList.add('is-on');
    });
    cy.on('mouseout', '.card, edge', () => {
      host.style.cursor = '';
      cy.elements().removeClass('near');
      bubble.classList.remove('is-on');
    });
    let touched = null;
    let strayed = false;
    cy.on('tap', (ev) => {
      if (strayed) return;
      if (ev.target === cy) onEmpty();
      else if (ev.target.isNode()) onNode(ev.target.id(), ev.originalEvent);
      else onEdge(ev.target.id(), ev.originalEvent);
    });

    const onWheel = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      byHand(level * Math.exp(-e.deltaY / 300), point(e));
    };
    let pinch = null;
    const onTouch = (e) => {
      // One finger scrolls the page, also from a card: Cytoscape would claim the move (its handler
      // is on the window), so it never hears of it, and a finger that has moved is no longer a tap.
      if (e.touches.length === 1) {
        const p = point(e.touches[0]);
        if (e.type === 'touchstart') [touched, strayed] = [p, false];
        if (e.type === 'touchmove') {
          e.stopPropagation();
          strayed ||= Math.hypot(p.x - touched.x, p.y - touched.y) > 8;
        }
      }
      if (e.touches.length !== 2) { pinch = null; return; }
      e.preventDefault();
      const [a, b] = [...e.touches].map(point);
      const now = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, span: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
      if (pinch) {
        cy.panBy({ x: now.x - pinch.x, y: now.y - pinch.y });
        byHand((level * now.span) / pinch.span, { x: now.x, y: now.y });
      }
      pinch = now;
    };
    // A mouse or pen drag pans, unless it moves a node (grab).
    let from = null;
    let moving = false;
    cy.on('grab', () => { moving = true; });
    const onDown = (e) => {
      if (e.pointerType === 'touch') return;
      strayed = false;
      if (e.button === 0) from = point(e);
    };
    const onMove = (e) => {
      if (!from) return;
      const p = point(e);
      if (!moving) cy.panBy({ x: p.x - from.x, y: p.y - from.y });
      from = p;
    };
    const onUp = () => { from = null; moving = false; };
    host.addEventListener('wheel', onWheel, { passive: false });
    for (const name of ['touchstart', 'touchmove', 'touchend']) host.addEventListener(name, onTouch, { passive: false });
    host.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const view = {
      cy, draw, fit, legend, zoom, room,
      resize() { cy.resize(); fit(); },
    };
    views.set(host, view);
    return view;
  }

  // The scale a drawing gets in a room: 1 and more reads at full size.
  const scale = (room, { width, height }) => Math.min(room.width / width, room.height / height);

  window.KorczisGraph = { create, scale, layered, network, look, measure, wrap, of: (host) => views.get(host) };
})();
