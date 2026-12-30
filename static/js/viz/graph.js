// Ecosystem graph (Cytoscape.js laid out by ELK, through static/js/graph-view.js): the curated projects
// (data/projects.toml), the technologies in their stacks, and which of them Majordomus supervises.
// "Supervised" is measured (a .ai/manifest.yaml on the default branch, scripts/fetch-github.mjs),
// never typed by hand, and so is the hub: the repository Majordomus releases from (source.hub).
//
// The visitor drives the model: the layout (a network that keeps related nodes together, or rings
// with the best connected in the middle), its spread, a grouping (category or primary language) that
// adds a node per group, how many links a technology needs to be drawn, every name or as many as
// read in the box, and the zoom; a node can be dragged. The layout has no random start, so the same data draws the same
// way on every visit. A large graph opens on its best connected technologies, as many as the box can
// show at a readable size. A project opens its catalogue entry (?project=), a language or technology
// its glossary term, a category its page; the list twin holds every node with the same link.
// The services graph (services.graph) is the same model: services as projects, their skills as cut
// cards (each opening its skill page) and the technologies behind them.
// On a term's page (source.focus, the source term.evidence) the same model is that term's reference
// graph: the term, every repository that uses it (its work page, else the repository) and the other
// languages and technologies those repositories use with it.
// On the landing's #latest (source recent.related) it is how the most recently active repositories
// relate: source.marked are those repositories (ringed), source.links the pairs their dossiers
// relate in either direction (inferred), one undirected edge each, and every project opens its work
// page.
KorczisHub.viz('graph', {
  lib: 'graph',
  async mount(box, source, { palette, colour, go, link, escape, t, reflect }) {
    const { projects, measured = {} } = source;
    const hub = source.hub || null;
    const marked = new Set(source.marked ?? []);
    const names = source.categories || null;
    // Every address through ctx.link: the catalogue entry, a term (else the index searched for it),
    // a category page (else the catalogue filtered to it).
    const catalogue = (repo) => link('filter', { page: 'projects', project: repo });
    const termUrl = (name) => link('term', name) ?? link('filter', { page: 'repositories', q: name.toLowerCase() });
    const categoryUrl = (key) => link('category', key) ?? link('filter', { page: 'projects', category: key });

    // --- Colour (ctx.colour): group hues derived from the theme's primary (its weight, a golden
    // angle apart), each moved toward the page's ink until it keeps 3:1 on the card (WCAG 1.4.11).
    const legible = (fill, ground, ink, floor = 3) => {
      let out = fill;
      for (let step = 1; step <= 10 && colour.contrast(out, ground) < floor; step += 1) out = colour.mix(fill, ink, step / 10);
      return out;
    };
    const groupColours = (c, n) => {
      const [h, s, l] = colour.toHsl(c.primary);
      return Array.from({ length: n }, (_, i) => legible(colour.fromHsl((h + i * 137.508) % 360, Math.max(s, 0.55), l), c.surface, c.strong));
    };

    // --- The model: nodes and links for one grouping. A language group is the language's own node
    // (the same id as the technology in a stack), so a project written in Rust that also lists Rust
    // is linked to one Rust, not two.
    // Category groups need their names (the catalogue's source carries them); without, the
    // grouping starts at none and offers no category option.
    const GROUPS = names && Object.keys(names).length ? ['category', 'language', 'none'] : ['language', 'none'];
    // A term's reference graph starts ungrouped: the term itself is the centre the eye should find.
    const state = { group: GROUPS[0] === 'category' && !source.focus ? 'category' : 'none', layout: 'network', spread: 1, least: 1, names: false };
    let model = null;

    function build(group) {
      const nodes = new Map();
      const links = [];
      const groupOf = (p) => (group === 'category' ? p.category : group === 'language' ? measured[p.repo]?.language || null : null);
      const node = (id, props) => {
        if (!nodes.has(id)) nodes.set(id, { id, degree: 0, uses: 0, ...props });
        return nodes.get(id);
      };
      const edge = (from, to, kind) => {
        // A relation is undirected: A relates B and B relates A are one edge.
        if (links.some((l) => (l.source === from && l.target === to) || (kind === 'related' && l.source === to && l.target === from))) return;
        links.push({ source: from, target: to, kind });
        nodes.get(from).degree += 1;
        nodes.get(to).degree += 1;
        if (kind === 'uses') nodes.get(to).uses += 1;
      };
      for (const p of projects) {
        // A project of a term's reference graph opens its work page, else its repository; a service
        // of the services graph its service page.
        const url = p.kind === 'service' ? link('service', p.repo) : p.work ? link('work', p.repo) ?? p.url : p.url ?? catalogue(p.repo);
        node(`p:${p.repo}`, { kind: 'project', label: p.name, repo: p.repo, group: groupOf(p), facts: measured[p.repo] || {}, url });
      }
      for (const p of projects) {
        // Skills (the services graph): a node of their own, opening the skill's page.
        for (const k of p.skills ?? []) {
          node(`s:${k.key}`, { kind: 'tech', skill: true, label: k.name, group: null, url: link('skill', k.key) });
          edge(`p:${p.repo}`, `s:${k.key}`, 'uses');
        }
        for (const tech of p.stack ?? []) {
          node(`t:${tech}`, { kind: 'tech', label: tech, group: null, url: termUrl(tech) });
          edge(`p:${p.repo}`, `t:${tech}`, 'uses');
        }
        const g = groupOf(p);
        if (group === 'category' && g) {
          node(`g:${g}`, { kind: 'category', label: names?.[g] || g, group: g, url: categoryUrl(g) });
          edge(`g:${g}`, `p:${p.repo}`, 'member');
        } else if (group === 'language' && g) {
          node(`t:${g}`, { kind: 'tech', label: g, group: null, url: termUrl(g) }).group = g;
          edge(`t:${g}`, `p:${p.repo}`, 'member');
        }
        if (hub && measured[p.repo]?.supervised && p.repo !== hub && nodes.has(`p:${hub}`)) edge(`p:${hub}`, `p:${p.repo}`, 'supervises');
      }
      // Repositories a dossier relates (source.links, inferred), between projects of this graph.
      for (const [a, b] of source.links ?? []) if (nodes.has(`p:${a}`) && nodes.has(`p:${b}`)) edge(`p:${a}`, `p:${b}`, 'related');
      // Groups by size, largest first, so the first hues go to the groups that hold the most.
      const counts = new Map();
      for (const n of nodes.values()) if (n.kind === 'project' && n.group) counts.set(n.group, (counts.get(n.group) || 0) + 1);
      const groups = [...counts].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([g]) => g);
      const loose = [...nodes.values()].some((n) => n.kind === 'project' && !n.group);
      return { nodes: [...nodes.values()], links, groups, loose };
    }

    // What is drawn: every project, group and the page's own node, and the technologies with at least
    // `least` links. The list twin always holds them all.
    const drawn = (least) => model.nodes.filter((n) => n.kind !== 'tech' || n.group || n.id === source.focus || n.degree >= least);
    const MOST = 8;
    const READABLE = 0.85;
    const nodeOf = (id) => model.nodes.find((n) => n.id === id);

    const view = await KorczisGraph.create(box, {
      limits: [0.3, 4],
      grab: true,
      tip(el) {
        if (el.isEdge()) {
          const kind = { supervises: 'js_graph_supervises', member: 'js_graph_member', related: 'js_graph_related' }[el.data('relation')] ?? 'js_graph_uses';
          return escape(t(kind, { a: nodeOf(el.data('source')).label, b: nodeOf(el.data('target')).label }));
        }
        const n = nodeOf(el.id());
        const facts = [];
        if (n.kind === 'project') {
          facts.push(names?.[projects.find((x) => x.repo === n.repo)?.category], n.facts.language);
          if (marked.has(n.repo)) facts.push(t('js_graph_latest'));
          if (n.facts.supervised) facts.push(t('js_graph_supervised'));
          if (n.facts.live) facts.push(t('js_live'));
        } else if (n.uses) {
          facts.push(t('js_graph_used_by', { n: n.uses }));
        }
        facts.push(t('js_graph_links', { n: n.degree }));
        return `<b>${escape(n.label)}</b><br>${facts.filter(Boolean).map(escape).join(' · ')}<br><span class="opacity-75">${escape(t('js_click_to_open'))}</span>`;
      },
      onNode: (id, event) => go(nodeOf(id).url, event),
      onZoom: (v) => reflect('zoom', v),
    });

    async function render() {
      const c = palette();
      const font = `600 12px ${c.font}`;
      const groupName = (g) => (state.group === 'category' ? names?.[g] || g : g);
      // Legend order: the groups, then ungrouped projects (if any), then the technologies.
      const hues = groupColours(c, model.groups.length);
      const quiet = legible(c.muted, c.surface, c.strong);
      const own = legible(c.primary, c.surface, c.strong);
      const kinds = [
        ...model.groups.map((g, i) => ({ key: `group:${g}`, label: groupName(g), colour: hues[i] })),
        ...(model.loose ? [{ key: 'projects', label: t('js_graph_projects'), colour: own }] : []),
        { key: 'technologies', label: t('js_graph_technologies'), colour: quiet },
      ];
      const kindOf = (n) => kinds.find((k) => k.key === `group:${n.group}`) ?? kinds.find((k) => k.key === (n.kind === 'project' ? 'projects' : 'technologies'));
      view.legend(kinds, c.text);

      // Who is named first when there is no room for every name: the page's own node, the marked
      // ones, then the best connected. The rest are dots, named by the tooltip and the list twin.
      const width = (n) => Math.ceil(KorczisGraph.measure(n.label, font)) + 22;
      const first = (n) => (n.id === source.focus ? 2 : marked.has(n.repo) ? 1 : 0);
      const visible = drawn(state.least);
      const ranked = [...visible].sort((a, b) => first(b) - first(a) || b.degree - a.degree || (a.id < b.id ? -1 : 1));
      const describe = (named) => visible.map((n) => {
        const kind = kindOf(n);
        const focus = n.id === source.focus;
        const plain = n.kind === 'tech' && !n.group && !focus;
        const dot = !named.has(n.id);
        const ink = focus ? own : kind.colour;
        const tint = dot && !plain ? ink : focus || n.kind === 'category' ? colour.mix(c.surface, ink, 0.3) : plain ? c.surface : colour.mix(c.surface, ink, 0.12);
        return {
          id: n.id, name: n.label, kind: kind.key, rank: n.degree, text: dot ? '' : n.label, colour: ink, tint,
          band: [ink, ink, tint, tint],
          shape: dot ? 'ellipse' : n.skill ? 'cut-rectangle' : 'round-rectangle',
          width: dot ? 14 : width(n),
          height: dot ? 14 : 26,
          classes: [n.kind === 'project' && !dot ? 'band' : '', plain ? 'plain' : '', marked.has(n.repo) ? 'marked' : ''].filter(Boolean).join(' '),
        };
      });
      const shown = new Set(visible.map((n) => n.id));
      const STYLE = { supervises: 'dashed arrow own', member: 'dotted', related: 'own', uses: '' };
      const edges = model.links.map((l, i) => ({ id: `e${i}`, from: l.source, to: l.target, relation: l.kind, classes: STYLE[l.kind] }))
        .filter((e) => shown.has(e.from) && shown.has(e.to));
      await view.draw(
        [
          ...KorczisGraph.look(c),
          { selector: 'node.plain', style: { 'font-weight': 400, 'border-width': 1 } },
          // A repository of the latest activity is ringed in the page's ink.
          { selector: 'node.marked', style: { 'border-color': c.strong, 'border-width': 2.5 } },
          { selector: 'edge', style: { width: 1, opacity: 0.45 } },
          { selector: 'edge.own', style: { width: 1.5, 'line-color': own, 'target-arrow-color': own, opacity: 0.8 } },
          { selector: 'edge.near', style: { width: 2, 'line-color': c.strong, 'target-arrow-color': c.strong, opacity: 1 } },
        ],
        async (room) => {
          // Fewer names until the drawing reads (a name at 10 px or more), at least eight.
          for (let count = ranked.length; ; count = Math.floor(count * 0.75)) {
            const nodes = describe(new Set(ranked.slice(0, count).map((n) => n.id)));
            const layout = await KorczisGraph.network({ nodes, edges, box: room, spread: state.spread, kind: state.layout });
            if (state.names || count <= 8 || KorczisGraph.scale(room, layout) * state.spread >= READABLE) return { nodes, edges, layout };
          }
        },
      );
    }

    // The list twin: the projects, then every technology, language and group by connections.
    const list = () => [
      ...model.nodes.filter((n) => n.kind === 'project')
        .map((n) => ({ label: n.label, url: n.url, note: projects.find((p) => p.repo === n.repo)?.stack?.join(', ') || t('js_graph_links', { n: n.degree }) })),
      ...model.nodes.filter((n) => n.kind !== 'project')
        .sort((a, b) => b.degree - a.degree || a.label.localeCompare(b.label))
        .map((n) => ({ label: n.label, url: n.url, note: n.uses ? t('js_graph_used_by', { n: n.uses }) : t('js_graph_links', { n: n.degree }) })),
    ];

    const fmt = (v) => new Intl.NumberFormat(KorczisHub.locale, { maximumFractionDigits: 1 }).format(v);
    model = build(state.group);
    // A box has room for so many nodes: the technologies with the fewest links wait for the visitor
    // to ask for them.
    const room = view.room();
    const start = { group: state.group, layout: 'network', spread: 1, names: false, least: 1 };
    const capacity = Math.max(24, Math.round((room.width * room.height) / 8000));
    while (start.least < MOST && drawn(start.least).length > capacity) start.least += 1;
    Object.assign(state, start);
    await render();

    return {
      items: list,
      controls: () => [
        { key: 'layout', type: 'select', label: t('js_graph_layout'), value: 'network',
          options: ['network', 'rings'].map((v) => ({ value: v, label: t(`js_graph_layout_${v}`) })),
          set(v) { state.layout = v; render(); } },
        { key: 'group', type: 'select', label: t('js_graph_group'), value: start.group,
          options: GROUPS.map((g) => ({ value: g, label: t(`js_graph_group_${g}`) })),
          set(v) { state.group = v; model = build(v); render(); } },
        { key: 'least', type: 'range', label: t('js_graph_least'), min: 1, max: MOST, step: 1, value: start.least, format: fmt,
          set(v) { state.least = v; render(); } },
        { key: 'spread', type: 'range', label: t('js_graph_spread'), min: 0.6, max: 2, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`,
          set(v) { state.spread = v; render(); } },
        { key: 'labels', type: 'toggle', label: t('js_graph_labels'), value: start.names, set(v) { state.names = Boolean(v); render(); } },
        { key: 'zoom', type: 'range', label: t('js_graph_zoom'), min: 0.3, max: 4, step: 0.1, value: 1, format: (v) => `${fmt(v)}×`, set(v) { view.zoom(v); } },
        { key: 'reset', type: 'action', label: t('js_graph_reset'), icon: 'reset',
          set() {
            Object.assign(state, start);
            model = build(state.group);
            for (const [k, v] of [['layout', 'network'], ['group', start.group], ['least', start.least], ['spread', 1], ['labels', start.names], ['zoom', 1]]) reflect(k, v);
            view.zoom(1);
            render();
          } },
      ],
      // The drawing takes the shape of its box, so a new size is laid out again.
      resize() { view.resize(); return render(); },
      update: render,
    };
  },
});
