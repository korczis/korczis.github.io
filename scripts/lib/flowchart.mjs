// The flowchart grammar of the repository dossiers (data/dossiers/<repo>.json architecture.mermaid,
// rule project.dossiers-inferred) and the layered layout that draws it: one module for the build
// and the browser. scripts/check-dossiers.mjs and scripts/check-flowchart.mjs import it;
// scripts/vendor.mjs bundles it into static/js/vendor/flowchart.min.js as the global
// KorczisFlowchart, which static/js/viz/flow.js loads. No Mermaid runtime: the site reads the
// diagram as data and draws it itself.
//
// The grammar is a subset of Mermaid's flowchart:
//   header     flowchart|graph LR|RL|TD|TB|BT   (the dossier gate allows LR and TD)
//   statement  node (& node)* (link node (& node)*)*      ; ends a statement, as a line does
//   node       id, then an optional shape around its label:
//              [rect] (round) {diamond} [(cylinder)] ([stadium]) [[subroutine]] ((circle))
//              {{hexagon}} >flag]; a label may be "quoted" (then it may hold any bracket)
//   link       --> --- -.-> -.- ==> === (longer forms too), with |label| after it, or the
//              label inline: -- label -->, -. label .->, == label ==>
//   blocks     subgraph id[title] ... end (nodes belong to the innermost one), direction X
//   comments   %% to the end of the line
// Anything else is refused with its line: click, style, classDef, class, linkStyle, :::class,
// arrow heads other than > (x, o, <), an id that is a keyword, an unclosed label.
//
//   parse(text)               -> { direction, nodes: [{ id, label, shape, group }],
//                                  edges: [{ from, to, label, line, arrow }], groups }
//   layout(graph, { sweeps }) -> { layers, breadth, nodes: [{ id, layer, slot }], crossings }
//   trace(graph, from, mode)  -> { nodes: Set, edges: Set }   (mode: down, up, both)
//   neighbours(graph)         -> Map id -> { in: [edge], out: [edge] }

export const DIRECTIONS = ['LR', 'RL', 'TD', 'TB', 'BT'];
const KEYWORDS = new Set(['flowchart', 'graph', 'subgraph', 'end', 'direction', 'click', 'style',
  'classDef', 'class', 'linkStyle']);
const ID = /^[A-Za-z_][\w]*/;
// Opening sequences, longest first, with the closing sequence and the shape they draw.
const SHAPES = [
  ['[(', ')]', 'cylinder'], ['([', '])', 'stadium'], ['[[', ']]', 'subroutine'],
  ['((', '))', 'circle'], ['{{', '}}', 'hexagon'], ['[', ']', 'rect'], ['(', ')', 'round'],
  ['{', '}', 'diamond'], ['>', ']', 'flag'],
];
// A link: its body (solid, dotted, thick) and whether it ends in an arrow head.
const LINKS = [
  [/^-{2,}>/, 'solid', true], [/^-\.+->/, 'dotted', true], [/^={2,}>/, 'thick', true],
  [/^-{3,}/, 'solid', false], [/^-\.+-/, 'dotted', false], [/^={3,}/, 'thick', false],
];
// The opening of an inline label (-- text -->), and the link that closes it, by line style.
const INLINE = [[/^--(?=\s)/, 'solid', /^(.*?)\s(-{2,}>|-{3,})/], [/^-\.(?=\s)/, 'dotted', /^(.*?)\s(\.-+>|\.-+)/],
  [/^==(?=\s)/, 'thick', /^(.*?)\s(={2,}>|={3,})/]];

export class FlowchartError extends Error {
  constructor(line, message) {
    super(`line ${line}: ${message}`);
    this.line = line;
  }
}

// A label between `open` and `close`, at the start of `rest`: its text and what follows it.
function label(rest, close, at) {
  const body = rest.trimStart();
  if (body.startsWith('"')) {
    const end = body.indexOf('"', 1);
    if (end < 0) throw new FlowchartError(at, 'a quoted label is not closed');
    const after = body.slice(end + 1).trimStart();
    if (!after.startsWith(close)) throw new FlowchartError(at, `a quoted label is not followed by ${close}`);
    return { text: body.slice(1, end), rest: after.slice(close.length) };
  }
  const end = rest.indexOf(close);
  if (end < 0) throw new FlowchartError(at, `a label is not closed with ${close}`);
  return { text: rest.slice(0, end).trim(), rest: rest.slice(end + close.length) };
}

// The statements of a line: split at ; outside quotes and brackets, comments dropped.
function statements(line) {
  const out = [];
  let depth = 0;
  let quote = false;
  let start = 0;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') quote = !quote;
    else if (quote) continue;
    else if (ch === '%' && line[i + 1] === '%') { out.push(line.slice(start, i)); return out.map((s) => s.trim()).filter(Boolean); }
    else if ('[({'.includes(ch)) depth += 1;
    else if (')]}'.includes(ch)) depth = Math.max(0, depth - 1);
    else if (ch === ';' && !depth) { out.push(line.slice(start, i)); start = i + 1; }
  }
  out.push(line.slice(start));
  return out.map((s) => s.trim()).filter(Boolean);
}

export function parse(text) {
  const lines = String(text ?? '').split('\n');
  const head = lines[0].trim().replace(/;$/, '').split(/\s+/);
  if (!['flowchart', 'graph'].includes(head[0]) || !DIRECTIONS.includes(head[1]) || head.length !== 2) {
    throw new FlowchartError(1, `"${lines[0].trim()}" is not a flowchart header (flowchart ${DIRECTIONS.join('|')})`);
  }
  const direction = head[1] === 'TB' ? 'TD' : head[1];
  const nodes = new Map();
  const edges = [];
  const groups = [];
  const stack = [];

  const node = (rest, at) => {
    const id = rest.match(ID)?.[0];
    if (!id) throw new FlowchartError(at, `expected a node id at "${rest.slice(0, 24)}"`);
    if (KEYWORDS.has(id)) throw new FlowchartError(at, `${id} is not a node id here (an unsupported directive)`);
    rest = rest.slice(id.length);
    if (rest.startsWith(':::')) throw new FlowchartError(at, 'a :::class is not allowed');
    const shape = SHAPES.find(([open]) => rest.startsWith(open));
    const known = nodes.get(id);
    const entry = known ?? { id, label: id, shape: 'rect', group: stack.at(-1) ?? null };
    if (shape) {
      const { text: t, rest: after } = label(rest.slice(shape[0].length), shape[1], at);
      entry.label = t || id;
      entry.shape = shape[2];
      rest = after;
    }
    if (!known) nodes.set(id, entry);
    return { id, rest: rest.trimStart() };
  };
  // node (& node)*
  const group = (rest, at) => {
    const ids = [];
    for (;;) {
      const n = node(rest, at);
      ids.push(n.id);
      if (!n.rest.startsWith('&')) return { ids, rest: n.rest };
      rest = n.rest.slice(1).trimStart();
    }
  };
  const link = (rest, at) => {
    if (/^(?:-{2,}|-\.+-|={2,})[xo](?!\w)/.test(rest)) throw new FlowchartError(at, 'only the > arrow head is allowed');
    for (const [open, line, close] of INLINE) {
      if (!open.test(rest)) continue;
      const m = rest.slice(rest.match(open)[0].length).match(close);
      if (!m) throw new FlowchartError(at, 'an inline link label is not closed');
      const arrow = m[2].endsWith('>');
      return { line, arrow, label: m[1].trim(), rest: rest.slice(rest.match(open)[0].length + m[0].length).trimStart() };
    }
    for (const [re, line, arrow] of LINKS) {
      const m = rest.match(re);
      if (!m) continue;
      rest = rest.slice(m[0].length).trimStart();
      let text = '';
      if (rest.startsWith('|')) {
        const end = rest.indexOf('|', 1);
        if (end < 0) throw new FlowchartError(at, 'an edge label is not closed with |');
        text = rest.slice(1, end).trim().replace(/^"(.*)"$/, '$1');
        rest = rest.slice(end + 1).trimStart();
      }
      return { line, arrow, label: text, rest };
    }
    return null;
  };

  lines.slice(1).forEach((raw, i) => {
    const at = i + 2;
    for (const st of statements(raw)) {
      const word = st.match(/^\w+/)?.[0];
      if (word === 'subgraph') {
        const rest = st.slice(8).trim();
        const m = rest.match(/^"([^"]*)"$/) ?? rest.match(/^([A-Za-z_]\w*)\s*(?:\[\s*"?([^"\]]*)"?\s*\])?$/);
        if (!m) throw new FlowchartError(at, `"${st}" is not subgraph id, subgraph id[title] or subgraph "title"`);
        const quoted = m.length === 2;
        const g = { id: quoted ? `subgraph${groups.length + 1}` : m[1], label: (quoted ? m[1] : m[2] || m[1]).trim() };
        if (nodes.has(g.id) || groups.some((x) => x.id === g.id)) throw new FlowchartError(at, `subgraph ${g.id} reuses an id`);
        groups.push({ ...g, parent: stack.at(-1) ?? null });
        stack.push(g.id);
        continue;
      }
      if (word === 'end' && st === 'end') {
        if (!stack.length) throw new FlowchartError(at, 'end without a subgraph');
        stack.pop();
        continue;
      }
      if (word === 'direction') {
        if (!DIRECTIONS.includes(st.slice(9).trim())) throw new FlowchartError(at, `"${st}" names no direction`);
        continue;
      }
      if (st.startsWith('<')) throw new FlowchartError(at, 'only the > arrow head is allowed');
      let { ids: from, rest } = group(st, at);
      while (rest) {
        if (rest.startsWith('<')) throw new FlowchartError(at, 'only the > arrow head is allowed');
        const l = link(rest, at);
        if (!l) throw new FlowchartError(at, `unexpected "${rest.slice(0, 24)}"`);
        const to = group(l.rest, at);
        for (const a of from) for (const b of to.ids) edges.push({ from: a, to: b, label: l.label, line: l.line, arrow: l.arrow });
        from = to.ids;
        rest = to.rest;
      }
    }
  });
  if (stack.length) throw new FlowchartError(lines.length, `subgraph ${stack.at(-1)} is not closed with end`);
  return { direction, nodes: [...nodes.values()], edges, groups };
}

// Every node's incoming and outgoing edges, in declaration order.
export function neighbours(graph) {
  const map = new Map(graph.nodes.map((n) => [n.id, { in: [], out: [] }]));
  for (const e of graph.edges) {
    map.get(e.from).out.push(e);
    map.get(e.to).in.push(e);
  }
  return map;
}

// The nodes and edges on a path from `from`: downstream (what it feeds), upstream (what feeds it),
// or both. Edge membership is by index into graph.edges.
export function trace(graph, from, mode = 'down') {
  const nodes = new Set();
  const edges = new Set();
  if (!graph.nodes.some((n) => n.id === from)) return { nodes, edges };
  nodes.add(from);
  const walk = (forward) => {
    const seen = new Set([from]);
    const queue = [from];
    while (queue.length) {
      const id = queue.shift();
      graph.edges.forEach((e, i) => {
        const [a, b] = forward ? [e.from, e.to] : [e.to, e.from];
        if (a !== id) return;
        edges.add(i);
        nodes.add(b);
        if (!seen.has(b)) { seen.add(b); queue.push(b); }
      });
    }
  };
  if (mode !== 'up') walk(true);
  if (mode !== 'down') walk(false);
  return { nodes, edges };
}

// Layered layout (Sugiyama, small): cycles broken by reversing the back edges of a depth-first
// walk in declaration order, layers by longest path from the sources, a virtual node on every layer
// a long edge passes, then barycentre sweeps (down, up) keeping the order with the fewest
// crossings. Ties keep declaration order, so the same diagram is laid out the same way every time.
// slot is the position across the layer, centred on 0 (virtual nodes take room too).
export function layout(graph, { sweeps = 4 } = {}) {
  const ids = graph.nodes.map((n) => n.id);
  const out = new Map(ids.map((id) => [id, []]));
  for (const e of graph.edges) if (e.from !== e.to) out.get(e.from).push(e.to);

  // Depth-first: an edge to a node still on the stack is a back edge, laid out reversed.
  // Parallel edges (and an edge against a reversed one) are one pair for the layout.
  const state = new Map();
  const pairs = new Map();
  const add = (a, b) => pairs.set(`${a}\u0000${b}`, [a, b]);
  const visit = (id) => {
    state.set(id, 'open');
    for (const to of out.get(id)) {
      if (state.get(to) === 'open') add(to, id);
      else {
        add(id, to);
        if (!state.has(to)) visit(to);
      }
    }
    state.set(id, 'done');
  };
  for (const id of ids) if (!state.has(id)) visit(id);
  const dag = [...pairs.values()];

  // Longest path from the sources (a node with no incoming edge of the acyclic graph).
  const layer = new Map(ids.map((id) => [id, 0]));
  for (let changed = true; changed;) {
    changed = false;
    for (const [a, b] of dag) {
      if (layer.get(b) < layer.get(a) + 1) { layer.set(b, layer.get(a) + 1); changed = true; }
    }
  }

  // Virtual nodes split every edge that spans more than one layer into unit segments.
  const segments = [];
  let virtual = 0;
  const rank = new Map(layer);
  for (const [a, b] of dag) {
    let prev = a;
    for (let l = layer.get(a) + 1; l < layer.get(b); l += 1) {
      const v = `\u0000${virtual += 1}`;
      rank.set(v, l);
      segments.push([prev, v]);
      prev = v;
    }
    segments.push([prev, b]);
  }
  const depth = Math.max(...rank.values()) + 1;
  let rows = Array.from({ length: depth }, () => []);
  for (const [id, l] of rank) rows[l].push(id);

  const up = new Map([...rank.keys()].map((id) => [id, []]));
  const down = new Map([...rank.keys()].map((id) => [id, []]));
  for (const [a, b] of segments) { down.get(a).push(b); up.get(b).push(a); }

  const position = (order) => new Map(order.flatMap((row) => row.map((id, i) => [id, i])));
  const crossings = (order) => {
    const pos = position(order);
    let n = 0;
    for (let l = 0; l + 1 < order.length; l += 1) {
      const pairs = order[l].flatMap((a) => down.get(a).map((b) => [pos.get(a), pos.get(b)]));
      for (let i = 0; i < pairs.length; i += 1) {
        for (let j = i + 1; j < pairs.length; j += 1) {
          if ((pairs[i][0] - pairs[j][0]) * (pairs[i][1] - pairs[j][1]) < 0) n += 1;
        }
      }
    }
    return n;
  };
  const sweep = (order, adjacent, range) => {
    const next = order.map((row) => [...row]);
    for (const l of range) {
      const pos = position(next);
      const bary = (id, i) => {
        const near = adjacent.get(id);
        return near.length ? near.reduce((s, x) => s + pos.get(x), 0) / near.length : i;
      };
      next[l] = next[l].map((id, i) => [id, bary(id, i), i]).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map(([id]) => id);
    }
    return next;
  };
  let best = { order: rows, crossings: crossings(rows) };
  const forward = [...Array(depth).keys()].slice(1);
  const backward = [...Array(depth).keys()].reverse().slice(1);
  for (let s = 0; s < sweeps && best.crossings > 0; s += 1) {
    rows = sweep(sweep(rows, up, forward), down, backward);
    const c = crossings(rows);
    if (c < best.crossings) best = { order: rows, crossings: c };
  }
  const breadth = Math.max(...best.order.map((row) => row.length));
  const slot = new Map(best.order.flatMap((row) => row.map((id, i) => [id, i - (row.length - 1) / 2])));
  return {
    layers: depth,
    breadth,
    crossings: best.crossings,
    nodes: ids.map((id) => ({ id, layer: layer.get(id), slot: slot.get(id) })),
  };
}
