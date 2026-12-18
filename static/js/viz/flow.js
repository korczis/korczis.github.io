// Architecture (Cytoscape.js laid out by ELK, through static/js/graph-view.js): the parts of a
// repository and how they connect, as its dossier infers them (data/dossiers/<repo>.json
// architecture.mermaid, labelled inferred; source work.architecture). The diagram is read as data,
// never run: the flowchart grammar is scripts/lib/flowchart.mjs, the module the dossier gate parses
// with, loaded here as the bundle KorczisFlowchart. ELK Layered places the parts along the flow with
// orthogonal edges and room for every edge label, the same on every visit.
//
// A simulator: the visitor turns the flow (by itself it takes the diagram's own direction, or the
// other one where that reads larger in the box), spreads or packs the layers, picks a part to trace
// what it feeds, what feeds it or both, shows or hides the edge labels, and zooms. A click on a part
// traces from it; a second click opens its page: the glossary term its label or the stack names,
// else the dossier on this page. The list twin holds every part with what flows in and out of it.
KorczisHub.viz('flow', {
  lib: 'graph',
  async mount(box, source, { palette, colour, go, link, escape, t, param, reflect }) {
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
    const SHAPES = {
      rect: 'rectangle', subroutine: 'rectangle', round: 'round-rectangle', stadium: 'round-rectangle', circle: 'round-rectangle',
      diamond: 'diamond', cylinder: 'barrel', hexagon: 'hexagon', flag: 'tag',
    };

    const DIRS = ['auto', 'LR', 'TD', 'RL', 'BT'];
    const MODES = ['down', 'up', 'both'];
    // Below this scale the diagram's own direction gives way to the one that fits the box better.
    const READABLE = 0.85;
    const state = {
      dir: param.oneOf('dir', DIRS, 'auto'),
      spacing: 1,
      from: param.oneOf('from', ['', ...graph.nodes.map((n) => n.id)], ''),
      mode: param.oneOf('trace', MODES, 'down'),
      labels: true,
    };

    const readout = document.createElement('p');
    readout.className = 'pointer-events-none absolute bottom-2 left-3 z-10 rounded bg-white/85 px-2 py-0.5 text-xs font-medium text-gray-700 dark:bg-gray-800/85 dark:text-gray-200';
    readout.setAttribute('aria-live', 'polite');
    box.append(readout);

    const edgeId = (i) => `e${i}`;
    const setFrom = (id) => {
      state.from = id;
      reflect('from', id);
      mark();
    };
    const view = await KorczisGraph.create(box, {
      limits: [0.5, 3],
      foot: 34,
      tip(el) {
        if (el.isEdge()) {
          const e = graph.edges[el.data('index')];
          return `${escape(name(e.from))} → ${escape(name(e.to))}${e.label ? `<br>${escape(e.label)}` : ''}`;
        }
        const n = byId.get(el.id());
        const note = items().find((x) => x.id === n.id).note;
        return `<b>${escape(n.label)}</b><br>${escape(t(`js_flow_role_${roleOf(n)}`))}${note ? `<br>${escape(note)}` : ''}<br><span class="opacity-75">${escape(t('js_flow_click'))}</span>`;
      },
      // A part traces from itself; clicked again, it opens. An edge traces from its source, and a
      // click on the empty canvas lets the trace go.
      onNode: (id, event) => (state.from === id ? go(url.get(id), event) : setFrom(id)),
      onEdge: (id) => setFrom(graph.edges[view.cy.$id(id).data('index')].from),
      onEmpty: () => { if (state.from) setFrom(''); },
      onZoom: (v) => reflect('zoom', v),
    });

    // The traced path is lit and the rest steps back; the drawing itself stays where it is.
    function mark() {
      const lit = state.from ? trace(graph, state.from, state.mode) : null;
      view.cy.batch(() => {
        view.cy.elements().removeClass('off lit chosen');
        if (!lit) return;
        view.cy.nodes('.card').forEach((n) => { if (!lit.nodes.has(n.id())) n.addClass('off'); });
        view.cy.edges().forEach((e) => { e.addClass(lit.edges.has(e.data('index')) ? 'lit' : 'off'); });
        view.cy.nodes('.text').forEach((n) => { if (!lit.edges.has(view.cy.$id(n.data('edge')).data('index'))) n.addClass('off'); });
        view.cy.$id(state.from).addClass('chosen');
      });
      readout.textContent = lit
        ? t('js_flow_traced', { n: lit.nodes.size, name: name(state.from) })
        : t('js_flow_readout', { nodes: graph.nodes.length, edges: graph.edges.length });
    }

    async function render() {
      const c = palette();
      const font = `600 12px ${c.font}`;
      const fills = Object.fromEntries(ROLES.map((r) => [r, c.art[TONE[r]]]));
      view.legend(roles.map((r) => ({ key: r, label: t(`js_flow_role_${r}`), colour: fills[r] })), c.text);
      // A narrow box takes narrower cards set closer, so the text stays as large as it can.
      const tight = view.room().width < 560;
      const nodes = graph.nodes.map((n) => {
        const role = roleOf(n);
        const lines = KorczisGraph.wrap(n.label, tight ? 76 : 170, font);
        const [w, h] = [Math.max(48, ...lines.map((l) => KorczisGraph.measure(l, font))) + (tight ? 16 : 26), lines.length * 15 + (tight ? 10 : 18)];
        const tint = colour.mix(c.surface, fills[role], 0.16);
        // A diamond holds its text in the middle half of its box.
        const pointed = n.shape === 'diamond';
        return {
          id: n.id, name: n.label, kind: role, text: lines.join('\n'), shape: SHAPES[n.shape], colour: fills[role], tint,
          band: [fills[role], fills[role], tint, tint], pointed,
          width: Math.ceil(pointed ? w * 1.45 : w), height: Math.ceil(pointed ? h * 1.7 : h),
          classes: SHAPES[n.shape].endsWith('rectangle') ? 'band' : '',
        };
      });
      const edges = graph.edges.map((e, index) => ({
        id: edgeId(index), index, from: e.from, to: e.to,
        ...(state.labels && e.label ? { text: e.label, width: Math.ceil(KorczisGraph.measure(e.label, `11px ${c.font}`)) + 8 } : {}),
        classes: [e.arrow ? 'arrow' : '', e.line === 'thick' ? 'thick' : '', e.line === 'dotted' ? 'dashed' : ''].filter(Boolean).join(' '),
      }));
      const { dir, spacing } = state;
      const drawn = await view.draw(KorczisGraph.look(c), async (room) => {
        const along = (d) => KorczisGraph.layered({ nodes, edges, dir: d, spacing, tight });
        let layout = await along(dir === 'auto' ? graph.direction : dir);
        if (dir === 'auto' && KorczisGraph.scale(room, layout) < READABLE) {
          const other = await along({ LR: 'TD', RL: 'BT', TD: 'LR', BT: 'RL' }[graph.direction]);
          if (KorczisGraph.scale(room, other) > KorczisGraph.scale(room, layout)) layout = other;
        }
        return { nodes, edges, layout };
      });
      if (drawn) mark();
    }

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

    await render();
    const fmt = (v) => new Intl.NumberFormat(KorczisHub.locale, { maximumFractionDigits: 1 }).format(v);
    return {
      items,
      controls: () => [
        { key: 'dir', type: 'select', label: t('js_flow_dir'), value: 'auto',
          options: DIRS.map((d) => ({ value: d, label: t(`js_flow_dir_${d.toLowerCase()}`) })),
          set(v) { state.dir = v; render(); } },
        { key: 'spacing', type: 'range', label: t('js_flow_spacing'), min: 0.5, max: 2, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`,
          set(v) { state.spacing = v; render(); } },
        { key: 'from', type: 'select', label: t('js_flow_from'), value: '',
          options: [{ value: '', label: t('js_flow_from_none') }, ...items().map((x) => ({ value: x.id, label: x.label }))],
          set(v) { state.from = v; mark(); } },
        { key: 'trace', type: 'select', label: t('js_flow_trace'), value: 'down',
          options: MODES.map((x) => ({ value: x, label: t(`js_flow_trace_${x}`) })),
          set(v) { state.mode = v; mark(); } },
        { key: 'labels', type: 'toggle', label: t('js_flow_labels'), value: true, set(v) { state.labels = Boolean(v); render(); } },
        { key: 'zoom', type: 'range', label: t('js_flow_zoom'), min: 0.5, max: 3, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`,
          set(v) { view.zoom(v); } },
        { key: 'reset', type: 'action', label: t('js_flow_reset'), icon: 'reset',
          set() {
            Object.assign(state, { dir: 'auto', spacing: 1, from: '', mode: 'down', labels: true });
            for (const [k, v] of [['dir', 'auto'], ['spacing', 1], ['from', ''], ['trace', 'down'], ['labels', true], ['zoom', 1]]) reflect(k, v);
            view.zoom(1);
            render();
          } },
      ],
      // The layout follows the box: a new size may read better in the other direction.
      resize() { view.resize(); return render(); },
      update: render,
    };
  },
});
