// The ECharts the site ships: only what static/js/viz/ uses, drawn on canvas -
//   skillset.js   a sunburst with a tooltip;
//   languages.js  horizontal bars on a grid, with a title naming the years counted;
//   experience.js a sankey of engagements by capability, with a tooltip;
//   ratchet.js    lines of the quality metrics over time, with a legend and an axis tooltip.
// Node graphs are not here: they are Cytoscape.js laid out by ELK (static/js/graph-view.js).
// Every visual turns on aria (a description of the chart from its box's aria-label).
// scripts/vendor.mjs bundles it into static/js/vendor/echarts.min.js as the same global `echarts`
// the full build defines; add a chart or component here when a visual needs it, and
// check-viz-layer.mjs fails a visual whose series type is missing.
import * as echarts from 'echarts/core';
import { BarChart, LineChart, SankeyChart, SunburstChart } from 'echarts/charts';
import { AriaComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  BarChart,
  LineChart,
  SankeyChart,
  SunburstChart,
  AriaComponent,
  GridComponent,
  LegendComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
]);
globalThis.echarts = echarts;
