import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import * as echarts from "echarts/core";
import { CustomChart, LineChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent } from "echarts/components";
import { SVGRenderer } from "echarts/renderers";
import { chartData, visibleObservations, zoomedCategories } from "../lib/chart-data";
import { regressionChartOptions } from "../lib/regression-plots";
import type { Frame, Result, Row } from "../lib/types";

echarts.use([CustomChart, LineChart, DataZoomComponent, GridComponent, LegendComponent, MarkLineComponent, TooltipComponent, SVGRenderer]);
const release: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function frameFor(id: string): Frame {
  const entry = release.find((r) => r.id === id)!;
  const payload = JSON.parse(gunzipSync(readFileSync("data/releases/" + entry.blob.file)).toString("utf8"));
  return {
    ...payload, ...entry,
    source: entry.sources[0].path,
    chart: { x: entry.x!, ys: entry.ys, series: entry.series, type: entry.chart as "line" | "scatter" },
  };
}
function configure(frame: Frame, rows: Row[]) {
  const data = chartData(frame, rows)!;
  const option = regressionChartOptions(frame, data, {
    animation: false, grid: {}, legend: {}, tooltip: {},
    xAxis: { type: "category", data: data.categories, axisLabel: {} },
    yAxis: { type: "value", axisLabel: {} },
    dataZoom: [{ type: "inside", filterMode: "none" }, { type: "slider", filterMode: "none" }],
    series: data.series.map((s) => ({ type: "line", data: s.values })),
  });
  return { data, option };
}
function svgFor(option: echarts.EChartsCoreOption): string {
  const chart = echarts.init(null, undefined, { renderer: "svg", ssr: true, width: 750, height: 390 });
  try {
    chart.setOption(option);
    return chart.renderToSVGString();
  } finally {
    chart.dispose();
  }
}

test("Figure 7.1 draws the actual H5 coefficients and confidence limits for each selected model", () => {
  const frame = frameFor("h5"), { option, data } = configure(frame, frame.rows);
  const series = option.series as { type: string; data: [number, number, number, number, string, string][] }[];
  assert.equal(series.length, 2);
  assert.equal(series[0].type, "custom");
  const hdd = data.categories.indexOf("HDD");
  assert.deepEqual(series[0].data[hdd].slice(0, 5), [-0.23366295085457872, hdd, -0.36817740158583306, -0.09914850012332438, "+"]);
  const svg = svgFor(option);
  assert.match(svg, /H5 \+/);
  assert.match(svg, /1,000 GWh\/day/);
  assert.match(svg, /Weekly return change/);
  const hddRows = visibleObservations(frame, frame.rows, data, ["HDD"], [data.series[1].name]);
  assert.equal(hddRows.length, 1);
  assert.equal(hddRows[0][frame.columns.indexOf("model")], "weekly_main");
});

test("Figure E.1 spaces residual dates by elapsed time and zooms to the same exported records", () => {
  const frame = frameFor("residuals"), date = frame.columns.indexOf("Date");
  const rows = frame.rows.filter((r) => r[frame.columns.indexOf("frequency")] === "Daily" &&
    String(r[date]) >= "2023-04-28" && String(r[date]) <= "2023-06-01");
  const { option, data } = configure(frame, rows);
  assert.equal((option.xAxis as { type: string }).type, "time");
  const [a, b, c] = (option.series as { data: [number, number][] }[])[0].data;
  assert.equal((b[0] - a[0]) / (c[0] - b[0]), 33);
  const dates = zoomedCategories(frame, data.categories, 90, 100);
  assert.deepEqual(dates, ["2023-05-31", "2023-06-01"]);
  assert.deepEqual(visibleObservations(frame, rows, data, dates, []), rows.slice(1));
  assert.match(svgFor(option), /Calendar date/);
});

test("Figure E.1 draws discrete autocorrelation stems and fills the published pointwise limits", () => {
  const frame = frameFor("residual-acf");
  for (const frequency of ["Daily", "Weekly"]) {
    const rows = frame.rows.filter((r) => r[frame.columns.indexOf("frequency")] === frequency);
    const { option } = configure(frame, rows);
    const [acf, lower, upper] = option.series as {
      data: number[]; markLine: { data: unknown[] }; lineStyle: { opacity: number }; areaStyle?: { origin: number };
    }[];
    assert.equal(acf.lineStyle.opacity, 0);
    assert.equal(acf.markLine.data.length, rows.length + 1);
    assert.deepEqual(acf.markLine.data[1], [{ coord: ["1", 0] }, { coord: ["1", rows[0][frame.columns.indexOf("ACF")]] }]);
    assert.equal(lower.areaStyle?.origin, 0);
    assert.equal(upper.areaStyle?.origin, 0);
    assert.deepEqual(lower.data, rows.map((r) => r[frame.columns.indexOf("lower")]));
    assert.deepEqual(upper.data, rows.map((r) => r[frame.columns.indexOf("upper")]));
    assert.match(svgFor(option), /Autocorrelation/);
  }
});
