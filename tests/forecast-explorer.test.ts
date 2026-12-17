import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { chartData, visibleObservations } from "../lib/chart-data";
import { forecastDisplay, forecastOptions } from "../lib/forecast-explorer";
import { accuracyMeasures } from "../lib/forecast-view";
import type { Frame, Result, Row } from "../lib/types";

const release: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function frame(id: string): Frame {
  const entry = release.find((item) => item.id === id);
  assert.ok(entry, id);
  const { columns, rows }: { columns: string[]; rows: Row[] } = JSON.parse(
    gunzipSync(readFileSync("data/releases/" + entry.blob.file)).toString(),
  );
  return {
    ...entry,
    columns,
    rows,
    defaults: entry.default,
    source: entry.sources.map((s) => s.path).join(" | "),
    sha256: entry.blob.sha256,
    chart: entry.x ? { x: entry.x, ys: entry.ys, series: entry.series, facetBy: entry.facetBy } : null,
  };
}

test("the two generation variants share the same chronological validation calendar", () => {
  const primary = frame("splits"), alternate = frame("generation-folds");
  assert.equal(primary.rows.length, 432);
  assert.deepEqual(primary.columns, alternate.columns);
  assert.deepEqual(primary.rows, alternate.rows);
});

test("one annual explorer opens either figure and preserves its archive and model panels", () => {
  const short = forecastOptions("annual-baseline"), long = forecastOptions("annual-r2");
  assert.equal(short.initial, "baseline");
  assert.equal(long.initial, "both");
  const a = frame(long.source("baseline"));
  const b = frame(short.source("both"));
  assert.equal(a.id, "annual-baseline");
  assert.equal(b.id, "annual-r2");
  assert.equal(a.rows.length, 24);
  assert.equal(b.rows.length, 36);
  assert.deepEqual(b.rows.filter((r) => r[b.columns.indexOf("variant")] !== "PanelNews"), a.rows);
  for (const f of [a, b]) {
    assert.equal(f.chart?.facetBy, "model");
    assert.deepEqual(accuracyMeasures(f), ["RMSE", "MAE", "OOS_R2"]);
  }
});

test("baseline, omission and comparison views keep the reported scores and detailed diagnostics", () => {
  for (const [id, otherId] of [
    ["mean-scores", "mean-generation"],
    ["intervals", "interval-generation"],
    ["calibration", "generation-calibration"],
    ["score-comparisons", "generation-interval-comparison"],
  ]) {
    const options = forecastOptions(id);
    const base = frame(options.source("baseline"));
    const source = frame(options.source("both"));
    assert.equal(base.id, id);
    assert.equal(source.id, otherId);
    assert.equal(forecastOptions(otherId).initial, "both");
    assert.equal(options.source("omit"), otherId);
    assert.equal(forecastDisplay(base, "baseline"), base);
    const both = forecastDisplay(source, "both");
    const omit = forecastDisplay(source, "omit");
    assert.equal(both.sha256, source.sha256);
    assert.equal(omit.sha256, source.sha256);
    assert.equal(both.rows.length, 2 * base.rows.length);
    assert.equal(omit.rows.length, base.rows.length);
    assert.ok(omit.rows.every((row) => row[source.columns.indexOf("version")] === "Omit_wind_hydro"));
    assert.ok(!both.filters?.includes("version"));
    assert.deepEqual(accuracyMeasures(both), accuracyMeasures(base));
    if (id === "mean-scores" || id === "intervals") {
      const indices = base.columns.map((key) => both.columns.indexOf(key));
      const baselineRows = both.rows.filter((row) => row[both.columns.indexOf("version")] === "Baseline_generation");
      assert.deepEqual(baselineRows.map((row) => indices.map((i) => row[i])), base.rows);
    }
    const selected = both.rows.filter((row) => Object.entries(both.defaults ?? {}).every(
      ([key, value]) => String(row[both.columns.indexOf(key)]) === value,
    ));
    const plot = chartData(both, selected)!;
    assert.equal(plot.series.length, 2 * both.chart!.ys.length);
    const hidden = plot.series.slice(0, both.chart!.ys.length).map((s) => s.name);
    assert.equal(visibleObservations(both, selected, plot, null, hidden).length, selected.length / 2);
    if (id === "calibration") assert.ok(base.columns.includes("upper_misses"));
    if (id === "score-comparisons") assert.ok(base.columns.includes("benchmark_score"));
  }
});

test("benchmark paths show every date once, retaining historical means and the zero reference", () => {
  const history = frame("mean-path-historicalmean");
  for (const id of ["mean-path-historicalmean", "mean-path-zeroreturn", "quantile-path-historicalquantiles"]) {
    const source = frame(forecastOptions(id).source("baseline"));
    const path = forecastDisplay(source, "baseline");
    assert.deepEqual(path.filters, ["year"]);
    assert.equal(new Set(path.rows.map((r) => r[0])).size, 898);
    assert.equal(path.rows.length, 898);
    const k = path.columns.indexOf("generation_inputs");
    const withoutGroup = (row: Row) => row.filter((_, j) => j !== k);
    assert.deepEqual(path.rows.map(withoutGroup), source.rows.filter((row) => row[k] === "Excluded").map(withoutGroup));
    if (id.startsWith("mean-path")) {
      const plot = chartData(path, path.rows)!;
      assert.ok(plot.series.find((s) => s.name === "Zero return")?.values.every((v) => v === 0));
      assert.deepEqual(path.rows.map((r) => [r[0], r[path.columns.indexOf("historical_mean")]]),
        history.rows.slice(0, 898).map((r) => [r[0], r[history.columns.indexOf("prediction")]]));
    }
  }
});
