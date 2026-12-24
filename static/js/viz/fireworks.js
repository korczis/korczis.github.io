// The New Year sky (canvas), /pf/: every live project is a firework, in the colour its category
// has on the card, going off at its own moment of a shared round. A simulator of being late: the parameter is how many
// minutes after ten the visitor arrives, and every minute the show loses its share of fireworks, until
// nobody is left at an hour. The other parameter is the tempo of the round. Hover or tap a firework to
// read its project, click it to open the project's work page; the list twin holds the same links.
// Under reduced motion every firework stands still in full bloom.
// Source (viz-grid, catalogue.live): { fireworks: [{ repo, name, category, colour, url }], categories }.
KorczisHub.viz('fireworks', {
  mount(box, source, { palette, reducedMotion, motion, go, link, escape, hash, t }) {
    if (!source?.fireworks?.length) return { empty: true, items: () => [] };
    const HOUR = 60;
    const ROUND = motion().enter * 10;
    const tip = KorczisHub.tooltip(box);
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'width:100%;height:100%;display:block';
    box.appendChild(canvas);
    const g = canvas.getContext('2d');
    const part = (name, salt) => (hash(`${salt}:${name}`) % 1000) / 1000;
    // The order in which the show empties: the same on every visit.
    const all = source.fireworks
      .map((f) => ({ ...f, order: hash(f.repo), rays: 12 + (hash(f.name) % 6), url: link('work', f.repo) ?? f.url }))
      .sort((a, b) => a.order - b.order);
    let late = 0;
    let tempo = 1;
    let clock = 0;
    let last = 0;
    let frame = 0;
    let visible = false;
    let colours = null;
    let hovered = null;
    let width = 0;
    let height = 0;

    const shown = () => all.slice(0, Math.ceil(all.length * (1 - late / HOUR)));

    // A grid with a seeded nudge: no two fireworks share a cell, at any size of the box.
    const layout = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = box.clientWidth;
      height = box.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = Math.max(1, Math.round(Math.sqrt((all.length * width) / height)));
      const rows = Math.ceil(all.length / cols);
      const cell = { w: width / cols, h: (height * 0.9) / rows };
      all.forEach((f, i) => {
        f.x = ((i % cols) + 0.35 + part(f.repo, 'x') * 0.3) * cell.w;
        f.y = (Math.floor(i / cols) + 0.4 + part(f.repo, 'y') * 0.25) * cell.h;
        f.r = Math.min(cell.w, cell.h) * (0.36 + part(f.repo, 'r') * 0.12);
      });
    };

    // One firework at a moment of its life: 0 to 0.25 the rocket climbs, then it opens and fades.
    const paint = (f, life) => {
      const lit = f === hovered;
      if (life < 0.25) {
        const y = height - (height - f.y) * (life / 0.25);
        g.strokeStyle = colours.alpha(colours.night.dust, 0.7);
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(f.x, y + 14);
        g.lineTo(f.x, y);
        g.stroke();
        return;
      }
      const open = Math.min(1, (life - 0.25) / 0.2);
      const fade = lit ? 1 : Math.min(1, (1 - life) / 0.35);
      const r = f.r * (1 - (1 - open) ** 3) * (lit ? 1.15 : 1);
      g.strokeStyle = colours.alpha(f.colour, fade * 0.85);
      g.fillStyle = colours.alpha(f.colour, fade);
      g.lineWidth = Math.max(1.5, r * 0.04);
      for (let i = 0; i < f.rays; i += 1) {
        const a = (i / f.rays) * Math.PI * 2 + part(f.repo, 'turn');
        const [c, s] = [Math.cos(a), Math.sin(a)];
        g.beginPath();
        g.moveTo(f.x + c * r * 0.35, f.y + s * r * 0.35);
        g.lineTo(f.x + c * r * 0.82, f.y + s * r * 0.82);
        g.stroke();
        g.beginPath();
        g.arc(f.x + c * r, f.y + s * r, Math.max(1.5, r * 0.06), 0, Math.PI * 2);
        g.fill();
      }
    };

    const draw = () => {
      g.clearRect(0, 0, width, height);
      const list = shown();
      for (const f of list) paint(f, ROUND && f !== hovered ? (clock / ROUND + part(f.repo, 'at')) % 1 : 0.6);
      if (list.length) return;
      g.fillStyle = colours.night.text;
      g.font = `600 18px ${colours.font}`;
      g.textAlign = 'center';
      g.fillText(t('js_pf_missed'), width / 2, height / 2);
    };

    const loop = (time) => {
      clock += Math.min(64, time - (last || time)) * tempo;
      last = time;
      draw();
      frame = visible ? requestAnimationFrame(loop) : 0;
    };
    const run = (on) => {
      visible = on;
      last = 0;
      if (on && !frame && !reducedMotion()) frame = requestAnimationFrame(loop);
    };

    const find = (event) => {
      const rect = canvas.getBoundingClientRect();
      const [x, y] = [event.clientX - rect.left, event.clientY - rect.top];
      hovered = shown().find((f) => Math.hypot(f.x - x, f.y - y) < f.r * 1.1) ?? null;
      canvas.style.cursor = hovered ? 'pointer' : '';
      if (hovered) tip.show(`<b>${escape(hovered.name)}</b><br>${escape(source.categories[hovered.category])}<br><span class="opacity-75">${escape(t('js_click_to_open'))}</span>`, event);
      else tip.hide();
      draw();
    };
    const leave = () => {
      hovered = null;
      tip.hide();
      draw();
    };
    const open = (event) => {
      find(event);
      go(hovered?.url, event);
    };
    canvas.addEventListener('pointermove', find);
    canvas.addEventListener('pointerleave', leave);
    canvas.addEventListener('click', open);

    const ink = () => { colours = palette(); };
    const sight = new IntersectionObserver(([entry]) => run(entry.isIntersecting));
    ink();
    layout();
    draw();
    sight.observe(box);

    return {
      items: () => shown().map((f) => ({ label: f.name, url: f.url, note: source.categories[f.category] })),
      controls: () => [
        {
          key: 'late', type: 'range', label: t('js_pf_late'), min: 0, max: HOUR, step: 1, value: 0,
          format: (v) => (Number(v) === 0 ? t('js_pf_sharp') : t('js_pf_minutes').replace('{n}', v)),
          set(v) { late = Number(v); draw(); },
        },
        {
          key: 'tempo', type: 'range', label: t('js_pf_tempo'), min: 0, max: 3, step: 0.5, value: 1,
          format: (v) => `${Number(v).toLocaleString(KorczisHub.locale)}×`,
          set(v) { tempo = Number(v); },
        },
      ],
      resize() { layout(); draw(); },
      update() { ink(); draw(); },
    };
  },
});
