// The quality ratchet over time (Apache ECharts lines), a simulator of data/quality.json. Source:
//   quality.history  {metrics: [{id, label, unit, better, gate}], bar: {id: value},
//                     history: [{at, commit, url, values: {id: value}}]}
// The visitor picks a metric (or every share at once, in per cent), how many of the latest
// measurements are drawn, and whether the bar (the best value written, which the gate holds) is
// drawn beside the measured line. A point opens the commit it was measured on; the list twin names
// every drawn measurement with its value and that commit.
KorczisHub.viz('ratchet', {
  lib: 'echarts',
  mount(box, source, { palette, motion, go, escape, t }) {
    const metrics = Array.isArray(source?.metrics) ? source.metrics : [];
    const history = Array.isArray(source?.history) ? source.history : [];
    const bars = source?.bar ?? {};
    const SHARES = '_shares';
    const shares = metrics.filter((m) => m.unit === 'share');
    const state = { metric: SHARES, last: history.length, bar: true };
    const day = new Intl.DateTimeFormat(KorczisHub.locale, { dateStyle: 'medium', timeStyle: 'short' });
    const number = new Intl.NumberFormat(KorczisHub.locale, { maximumFractionDigits: 2 });
    const when = (at) => day.format(new Date(at));
    const chosen = () => (state.metric === SHARES ? shares : metrics.filter((m) => m.id === state.metric));
    const percent = () => chosen().every((m) => m.unit === 'share');
    const scale = (v) => (v === null || v === undefined ? null : percent() ? Math.round(v * 10000) / 100 : v);
    const show = (v) => (v === null ? '–' : percent() ? `${number.format(v)} %` : number.format(v));
    const drawn = () => history.slice(Math.max(0, history.length - state.last));

    const chart = echarts.init(box.querySelector('[data-canvas]') || box, null, { renderer: 'canvas' });
    let first = true;
    const render = () => {
      chart.setOption(option(), { notMerge: true });
      first = false;
    };
    chart.on('click', (p) => {
      const h = drawn()[p.dataIndex];
      if (h?.url) go(h.url, p.event?.event);
    });

    function option() {
      const c = palette();
      const m = motion();
      const rows = drawn();
      const series = chosen().flatMap((metric, i) => {
        const ink = state.metric === SHARES ? c.art[i % c.art.length] : c.primary;
        const line = {
          id: metric.id,
          name: metric.label,
          type: 'line',
          data: rows.map((h) => scale(h.values?.[metric.id] ?? null)),
          symbolSize: 7,
          cursor: 'pointer',
          // Past the palette's inks the lines repeat a colour, so they change their dash instead.
          lineStyle: { color: ink, width: 2, type: i >= c.art.length ? 'dashed' : 'solid' },
          itemStyle: { color: ink },
          emphasis: { focus: 'series' },
        };
        if (!state.bar || state.metric === SHARES) return [line];
        return [line, {
          id: `${metric.id}-bar`,
          name: t('js_ratchet_bar'),
          type: 'line',
          data: rows.map(() => scale(bars[metric.id] ?? null)),
          symbol: 'none',
          silent: true,
          lineStyle: { color: c.muted, width: 1.5, type: 'dashed' },
        }];
      });
      return {
        animation: m.enter > 0,
        animationDuration: first ? m.enter : 0,
        animationEasing: m.easing,
        animationDurationUpdate: m.update,
        aria: { enabled: true, label: { description: box.getAttribute('aria-label') || '' } },
        textStyle: { fontFamily: c.font },
        legend: { top: 0, left: 0, right: 48, type: 'plain', textStyle: { color: c.text, fontSize: 11 } },
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: c.surface,
          borderColor: c.grid,
          textStyle: { color: c.strong, fontSize: 12 },
          formatter: (items) => {
            const h = rows[items[0]?.dataIndex];
            if (!h) return '';
            const lines = items.map((it) => `${escape(it.seriesName)}: <b>${escape(show(it.value))}</b>`).join('<br>');
            return `<b>${escape(when(h.at))}</b><br>${lines}<br><span class="opacity-75">${escape(t('js_ratchet_open'))}</span>`;
          },
        },
        grid: { left: 4, right: 24, top: state.metric === SHARES ? 72 : 40, bottom: 4, containLabel: true },
        // The newest measurement, drawn at the grid's corner, is half outside it, where the axis
        // tooltip does not answer: the points sit inside bands, and the value axis keeps headroom
        // above the highest value and below the lowest (its unrounded ends are not labelled).
        xAxis: {
          type: 'category',
          boundaryGap: true,
          data: rows.map((h) => when(h.at)),
          axisLabel: { color: c.muted, fontSize: 11 },
          axisLine: { lineStyle: { color: c.grid } },
        },
        yAxis: {
          type: 'value',
          scale: true,
          max: (e) => e.max + (e.max - e.min || Math.abs(e.max) || 1) * 0.1,
          min: (e) => e.min - (e.max - e.min || Math.abs(e.min) || 1) * 0.1,
          splitLine: { lineStyle: { color: c.grid } },
          axisLabel: { color: c.muted, fontSize: 11, formatter: (v) => show(v), showMaxLabel: false, showMinLabel: false },
        },
        series,
      };
    }

    const handle = {
      empty: !history.length || !metrics.length,
      // The list twin: every drawn measurement, newest first, with its values and its commit.
      items: () => drawn().slice().reverse().map((h) => ({
        label: when(h.at),
        url: h.url,
        note: chosen().map((metric) => `${metric.label}: ${show(scale(h.values?.[metric.id] ?? null))}`).join(' · '),
      })),
      controls: () => [
        {
          key: 'metric',
          type: 'select',
          label: t('js_ratchet_metric'),
          options: [{ value: SHARES, label: t('js_ratchet_shares') }, ...metrics.map((m) => ({ value: m.id, label: m.label }))],
          value: state.metric,
          set(v) { state.metric = v; render(); },
        },
        {
          key: 'last', type: 'range', label: t('js_ratchet_last'), min: 1, max: Math.max(1, history.length), step: 1,
          value: state.last, format: String, set(v) { state.last = v; render(); },
        },
        {
          key: 'bar', type: 'toggle', label: t('js_ratchet_show_bar'), value: state.bar,
          set(v) { state.bar = Boolean(v); render(); },
        },
      ],
      resize() { chart.resize(); },
      update() { render(); },
      destroy() { chart.dispose(); },
    };
    render();
    return handle;
  },
});
