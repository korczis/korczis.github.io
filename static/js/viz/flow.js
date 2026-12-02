// Architecture (Apache ECharts graph on a layered layout): the parts of a repository and how they
// connect, as its dossier infers them (data/dossiers/<repo>.json architecture.mermaid, labelled
// inferred; source work.architecture). The diagram is read as data, never run: the flowchart
// grammar and the layered layout are scripts/lib/flowchart.mjs, the module the dossier gate parses
// with, loaded here as the bundle KorczisFlowchart. Layers run along the flow (longest path from
// the sources), the order across them comes from barycentre sweeps, so the drawing reads like the
// diagram its author meant and is the same on every visit.
//
// A simulator: the visitor turns the flow (left to right, top down, and back), spreads or packs the
// layers, picks a part to trace what it feeds, what feeds it or both, shows or hides the edge
// labels, and zooms (Ctrl + wheel, or the control). A click on a part traces from it; a second
// click opens its page: the glossary term its label or the stack names, else the dossier on this
// page. The list twin holds every part with what flows in and out of it.
KorczisHub.viz('flow', {
  lib: 'echarts',
  async mount(box, source, { palette, colour, motion, go, link, escape, t, param, reflect }) {
    await KorczisHub.lib('flowchart');
    const { parse, layout, trace, neighbours } = KorczisFlowchart;
    const graph = parse(source.mermaid);
    const laid = layout(graph);
    const near = neighbours(graph);
    const place = new Map(laid.nodes.map((n) => [n.id, n]));
    const byId = new Map(graph.nodes.map((n) => [n.id, n]));
    const name = (id) => byId.get(id).label;

    // Where a part leads: the term its label names, else a stack technology its label contains,
    // else the dossier card on this page.
    const words = (s) => String(s).toLowerCase().split(/[^\p{L}\p{N}+#.]+/u).filter(Boolean).join(' ');
    const urlOf = (n) => link('term', n.label)
      ?? (source.stack ?? []).filter((s) => ` ${words(n.label)} `.includes(` ${words(s)} `)).map((s) => link('term', s)).find(Boolean)
      ?? source.anchor;
    const url = new Map(graph.nodes.map((n) => [n.id, urlOf(n)]));

    // Roles, coloured from the art palette: where the flow starts, steps, decisions, stores, ends.
    const ROLES = ['source', 'step', 'decision', 'store', 'sink'];
    const roleOf = (n) => {
      if (n.shape === 'cylinder') return 'store';
      if (n.shape === 'diamond') return 'decision';
      if (!near.get(n.id).in.length) return 'source';
      if (!near.get(n.id).out.length) return 'sink';
      return 'step';
    };
    const roles = ROLES.filter((r) => graph.nodes.some((n) => roleOf(n) === r));
    // The art palette's steps, so the two roles every diagram has (inputs, steps) differ most.
    const TONE = { source: 2, step: 0, decision: 1, store: 3, sink: 4 };
    const SYMBOLS = {
      rect: 'rect', subroutine: 'rect', round: 'roundRect', stadium: 'roundRect', circle: 'roundRect', diamond: 'diamond',
      cylinder: 'path://M0 1.6C0-.5 10-.5 10 1.6V8.4C10 10.5 0 10.5 0 8.4Z',
      hexagon: 'path://M2 0H8L10 5L8 10H2L0 5Z',
      flag: 'path://M0 0H10L8 5L10 10H0Z',
    };

    const DIRS = ['LR', 'TD', 'RL', 'BT'];
    const MODES = ['down', 'up', 'both'];
    // The diagram's own direction (the parser reads TB as TD).
    const fallbackDir = graph.direction;
    const state = {
      dir: param.oneOf('dir', DIRS, fallbackDir),
      spacing: 1,
      from: param.oneOf('from', ['', ...graph.nodes.map((n) => n.id)], ''),
      mode: param.oneOf('trace', MODES, 'down'),
      labels: true,
      zoom: 1,
    };

    const readout = document.createElement('p');
    readout.className = 'pointer-events-none absolute bottom-2 left-3 z-10 rounded bg-white/85 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800/85 dark:text-gray-200';
    readout.setAttribute('aria-live', 'polite');
    box.append(readout);

    const chart = echarts.init(box.querySelector('[data-canvas]') || box, null, { renderer: 'canvas' });
    const ruler = document.createElement('canvas').getContext('2d');
    let entered = false;

    // Pixel positions for the box: a cell per layer along the flow (spread by spacing), a slot per
    // node across it, centred. Two invisible corners span the box, so the view is drawn 1:1.
    const PAD = { top: 44, right: 20, bottom: 34, left: 20 };
    const NODE_H = 30;
    function geometry(font) {
      const W = box.clientWidth || 600;
      const H = box.clientHeight || 320;
      const across = state.dir === 'LR' || state.dir === 'RL';
      const flip = state.dir === 'RL' || state.dir === 'BT' ? -1 : 1;
      const mainLen = across ? W - PAD.left - PAD.right : H - PAD.top - PAD.bottom;
      const crossLen = across ? H - PAD.top - PAD.bottom : W - PAD.left - PAD.right;
      const cell = mainLen / laid.layers;
      const slot = crossLen / laid.breadth;
      const centre = [PAD.left + (W - PAD.left - PAD.right) / 2, PAD.top + (H - PAD.top - PAD.bottom) / 2];
      const room = Math.max(48, (across ? cell * state.spacing : slot) - 14);
      ruler.font = `600 12px ${font}`;
      const nodes = new Map(graph.nodes.map((n) => {
        const p = place.get(n.id);
        const main = flip * (p.layer - (laid.layers - 1) / 2) * cell * state.spacing;
        const cross = p.slot * slot;
        const width = Math.min(room, Math.max(56, ruler.measureText(n.label).width + 22));
        const size = n.shape === 'diamond' ? [width + 12, NODE_H + 12] : [width, NODE_H];
        return [n.id, { x: centre[0] + (across ? main : cross), y: centre[1] + (across ? cross : main), width, size }];
      }));
      // The flow's unit vector: an edge down the flow leaves its node's downstream side and enters
      // the next one's upstream side.
      const flow = across ? [flip, 0] : [0, flip];
      return { W, H, nodes, flow };
    }

    // Where an edge meets a node: the middle of the side facing the flow, or, for an edge within a
    // layer or against the flow, where the line between the centres crosses the outline.
    function port(g, n, toward, side) {
      const [hw, hh] = [g.size[0] / 2, g.size[1] / 2];
      if (side) return [g.x + side[0] * hw, g.y + side[1] * hh];
      const [dx, dy] = [toward.x - g.x, toward.y - g.y];
      const reach = n.shape === 'diamond' ? Math.abs(dx) / hw + Math.abs(dy) / hh : Math.max(Math.abs(dx) / hw, Math.abs(dy) / hh);
      return [g.x + dx / reach, g.y + dy / reach];
    }

    function option() {
      const c = palette();
      const m = motion();
      const geo = geometry(c.font);
      const fills = Object.fromEntries(ROLES.map((r) => [r, c.art[TONE[r]]]));
      const lit = state.from ? trace(graph, state.from, state.mode) : null;
      const on = (id) => !lit || lit.nodes.has(id);
      const ink = (fill) => colour.ink(fill, [c.strong, c.page]).ink;
      const data = graph.nodes.map((n) => {
        const g = geo.nodes.get(n.id);
        const fill = fills[roleOf(n)];
        const chosen = n.id === state.from;
        return {
          id: n.id,
          name: n.label,
          x: g.x,
          y: g.y,
          category: roles.indexOf(roleOf(n)),
          symbol: SYMBOLS[n.shape],
          symbolSize: g.size,
          itemStyle: { color: fill, opacity: on(n.id) ? 1 : 0.22, borderColor: chosen ? c.strong : c.alpha(c.page, 0.6), borderWidth: chosen ? 3 : 1 },
          label: { color: ink(fill), width: g.width - 12, opacity: on(n.id) ? 1 : 0.35 },
        };
      });
      // Points with no symbol, label or tooltip: the corners of the box and the ports of the edges.
      const point = (id, [x, y]) => data.push({ id, name: '', x, y, symbolSize: 1, itemStyle: { opacity: 0 }, label: { show: false }, tooltip: { show: false }, emphasis: { disabled: true } });
      point('\u0000a', [0, 0]);
      point('\u0000b', [geo.W, geo.H]);
      // Parallel edges and edges that skip a layer or run against the flow bend, each its own way.
      const seen = new Map();
      const links = graph.edges.map((e, i) => {
        const pair = [e.from, e.to].sort().join('\u0000');
        const k = seen.get(pair) ?? 0;
        seen.set(pair, k + 1);
        const span = place.get(e.to).layer - place.get(e.from).layer;
        const traced = lit?.edges.has(i);
        const [a, b] = [geo.nodes.get(e.from), geo.nodes.get(e.to)];
        const down = span > 0;
        point(`\u0001${i}`, port(a, byId.get(e.from), b, down ? geo.flow : null));
        point(`\u0002${i}`, port(b, byId.get(e.to), a, down ? geo.flow.map((x) => -x) : null));
        return {
          source: `\u0001${i}`,
          target: `\u0002${i}`,
          index: i,
          symbol: ['none', e.arrow ? 'arrow' : 'none'],
          symbolSize: 8,
          lineStyle: {
            color: traced ? c.strong : c.muted,
            width: (e.line === 'thick' ? 3 : 1.5) + (traced ? 1 : 0),
            type: e.line === 'dotted' ? 'dashed' : 'solid',
            opacity: !lit || traced ? 0.9 : 0.12,
            curveness: (span === 1 ? 0 : 0.25) + 0.2 * k,
          },
          label: { show: state.labels && Boolean(e.label), formatter: () => e.label },
        };
      });
      readout.textContent = lit
        ? t('js_flow_traced', { n: lit.nodes.size, name: name(state.from) })
        : t('js_flow_readout', { nodes: graph.nodes.length, edges: graph.edges.length });
      const open = `<br><span style="opacity:.7">${escape(t('js_flow_click'))}</span>`;
      return {
        animation: m.enter > 0,
        animationDuration: entered ? 0 : m.enter,
        animationEasing: m.easing,
        animationDurationUpdate: m.update,
        animationEasingUpdate: m.easing,
        aria: { enabled: true, label: { description: box.getAttribute('aria-label') || '' } },
        textStyle: { fontFamily: c.font },
        tooltip: {
          confine: true,
          backgroundColor: c.surface,
          borderColor: c.grid,
          textStyle: { color: c.strong, fontSize: 12 },
          formatter: (p) => {
            if (p.dataType === 'edge') {
              const e = graph.edges[p.data.index];
              return `${escape(name(e.from))} → ${escape(name(e.to))}${e.label ? `<br>${escape(e.label)}` : ''}`;
            }
            const n = byId.get(p.data.id);
            const note = items().find((x) => x.id === n.id).note;
            return `<b>${escape(n.label)}</b><br>${escape(t(`js_flow_role_${roleOf(n)}`))}${note ? `<br>${escape(note)}` : ''}${open}`;
          },
        },
        legend: {
          data: roles.map((r) => t(`js_flow_role_${r}`)),
          top: 6,
          left: 8,
          right: 132,
          icon: 'roundRect',
          itemWidth: 12,
          itemHeight: 10,
          textStyle: { color: c.text, fontSize: 12 },
          inactiveColor: c.grid,
        },
        series: [{
          id: 'flow',
          type: 'graph',
          layout: 'none',
          left: 0,
          top: 0,
          right: 0,
          bottom: 0,
          // A drag pans and the page keeps its wheel; Ctrl + wheel (or a pinch) zooms, see onWheel.
          roam: 'move',
          scaleLimit: { min: 0.5, max: 3 },
          categories: roles.map((r) => ({ name: t(`js_flow_role_${r}`), itemStyle: { color: fills[r] } })),
          data,
          links,
          label: { show: true, position: 'inside', fontSize: 12, fontWeight: 600, overflow: 'truncate', ellipsis: '…' },
          edgeLabel: { fontSize: 11, color: c.text, backgroundColor: c.alpha(c.page, 0.85), padding: [1, 4], borderRadius: 3 },
          // Hover marks the part or the edge itself; the trace is what lights a path.
          emphasis: { itemStyle: { borderColor: c.strong, borderWidth: 2 }, lineStyle: { width: 3, opacity: 1 } },
        }],
      };
    }

    function render() {
      chart.setOption(option(), { replaceMerge: ['series'] });
      entered = true;
    }

    const zoomBy = (factor, originX, originY) => {
      const next = Math.min(3, Math.max(0.5, state.zoom * factor));
      if (next === state.zoom) return;
      chart.dispatchAction({ type: 'graphRoam', seriesId: 'flow', zoom: next / state.zoom, originX, originY });
      state.zoom = next;
    };
    const onWheel = (event) => {
      if (!event.ctrlKey) return;
      event.preventDefault();
      const rect = box.getBoundingClientRect();
      zoomBy(Math.exp(-event.deltaY / 300), event.clientX - rect.left, event.clientY - rect.top);
      reflect('zoom', Math.round(state.zoom * 10) / 10);
    };
    box.addEventListener('wheel', onWheel, { passive: false });

    const setFrom = (id) => {
      state.from = id;
      reflect('from', id);
      render();
    };
    // A click that ends a drag is not a click. A part traces from itself; clicked again, it opens.
    let down = null;
    chart.getZr().on('mousedown', (e) => { down = [e.offsetX, e.offsetY]; });
    const dragged = (e) => down && e && Math.hypot(e.offsetX - down[0], e.offsetY - down[1]) > 4;
    chart.on('click', (p) => {
      if (dragged(p.event)) return;
      if (p.dataType === 'edge') { setFrom(graph.edges[p.data.index].from); return; }
      if (state.from === p.data.id) go(url.get(p.data.id), p.event?.event);
      else setFrom(p.data.id);
    });
    // A click on the empty canvas lets the trace go.
    chart.getZr().on('click', (e) => { if (!e.target && state.from && !dragged(e)) setFrom(''); });

    // The list twin: every part in reading order (layer, then slot), with what flows in and out.
    function items() {
      return [...graph.nodes].sort((a, b) => place.get(a.id).layer - place.get(b.id).layer || place.get(a.id).slot - place.get(b.id).slot)
        .map((n) => {
          const side = (edges, end) => edges.map((e) => (e.label ? `${name(e[end])} (${e.label})` : name(e[end]))).join(', ');
          const { in: ins, out } = near.get(n.id);
          const note = [ins.length ? t('js_flow_in', { list: side(ins, 'from') }) : '', out.length ? t('js_flow_out', { list: side(out, 'to') }) : ''].filter(Boolean).join(' · ');
          return { id: n.id, label: n.label, url: url.get(n.id), note };
        });
    }

    render();
    const fmt = (v) => new Intl.NumberFormat(KorczisHub.locale, { maximumFractionDigits: 1 }).format(v);
    return {
      items,
      controls: () => [
        { key: 'dir', type: 'select', label: t('js_flow_dir'), value: fallbackDir,
          options: DIRS.map((d) => ({ value: d, label: t(`js_flow_dir_${d.toLowerCase()}`) })),
          set(v) { state.dir = v; render(); } },
        { key: 'spacing', type: 'range', label: t('js_flow_spacing'), min: 0.5, max: 2, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`,
          set(v) { state.spacing = v; render(); } },
        { key: 'from', type: 'select', label: t('js_flow_from'), value: '',
          options: [{ value: '', label: t('js_flow_from_none') }, ...items().map((x) => ({ value: x.id, label: x.label }))],
          set(v) { state.from = v; render(); } },
        { key: 'trace', type: 'select', label: t('js_flow_trace'), value: 'down',
          options: MODES.map((x) => ({ value: x, label: t(`js_flow_trace_${x}`) })),
          set(v) { state.mode = v; render(); } },
        { key: 'labels', type: 'toggle', label: t('js_flow_labels'), value: true, set(v) { state.labels = Boolean(v); render(); } },
        { key: 'zoom', type: 'range', label: t('js_flow_zoom'), min: 0.5, max: 3, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`,
          set(v) { zoomBy(v / state.zoom, box.clientWidth / 2, box.clientHeight / 2); } },
        { key: 'reset', type: 'action', label: t('js_flow_reset'), icon: 'reset',
          set() {
            Object.assign(state, { dir: fallbackDir, spacing: 1, from: '', mode: 'down', labels: true, zoom: 1 });
            for (const [k, v] of [['dir', fallbackDir], ['spacing', 1], ['from', ''], ['trace', 'down'], ['labels', true], ['zoom', 1]]) reflect(k, v);
            chart.clear();
            entered = false;
            render();
          } },
      ],
      // The layout is fitted to the box: a new size lays it out again.
      resize() { chart.resize(); render(); },
      update() { render(); },
    };
  },
});
