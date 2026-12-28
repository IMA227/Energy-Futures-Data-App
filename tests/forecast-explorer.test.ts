import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { intervalScore } from "../lib/analytics";
import { chartData, visibleObservations } from "../lib/chart-data";
import { evaluationFrame, forecastDisplay, forecastOptions, validationFrame } from "../lib/forecast-explorer";
import { accuracyMeasures, forecastView, rawQuantiles } from "../lib/forecast-view";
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

test("monthly training totals reconcile with the first validation folds and forecast origin", () => {
  const training: Omit<Frame, "rows"> & { rows: [string, number, number, number, number][] } =
    JSON.parse(readFileSync("data/forecast-training.json", "utf8"));
  const rows = training.rows;
  assert.equal(rows.length, 36);
  let sessions = 0, eligible = 0;
  rows.forEach(([month, total, used, cumulative, retained], i) => {
    assert.equal(month, new Date(Date.UTC(2018, i)).toISOString().slice(0, 7));
    assert.ok(used >= 0 && used <= total);
    sessions += total;
    eligible += used;
    assert.deepEqual([cumulative, retained], [sessions, eligible]);
  });
  const plot = chartData(training, rows)!;
  assert.deepEqual(plot.categories, rows.map(r => r[0]));
  assert.deepEqual(plot.series.map(s => s.values.at(-1)), [sessions, eligible]);
  const { columns, rows: [first] } = frame("mean-path-ols");
  assert.equal(first[columns.indexOf("SessionSlot")], sessions);
  assert.equal(first[columns.indexOf("training_n")], eligible);
  assert.equal(first[columns.indexOf("training_last")], "2020-12-31");
  const folds = frame("splits").rows.filter(r => r[0] === "2020-12" && r[1] === "NoNews");
  assert.equal(folds.length, 3);
  folds.forEach((fold, i) => {
    assert.equal(Number(fold[3]) + Number(fold[4]), folds[i + 1]?.[3] ?? eligible);
  });
  assert.equal(folds[2][8], first[columns.indexOf("training_last")]);
});

test("each tuning month plots the three shared validation folds once", () => {
  const source = frame("splits");
  const months = new Set(source.rows.map(r => String(r[0])));
  assert.equal(months.size, 48);
  assert.deepEqual(new Set(frame("grid-qrf").rows.map(r => r[0])), months);
  for (const month of months) {
    const records = source.rows.filter(r => r[0] === month);
    const folds = records.filter(r => r[1] === "NoNews");
    assert.equal(records.length, 6);
    assert.deepEqual(new Set(records.map(r => r[1])), new Set(["NoNews", "AllMediaNews"]));
    for (const r of records) assert.deepEqual(r.slice(2), folds[Number(r[2]) - 1].slice(2));
    const view = validationFrame(source, month);
    const quantile = validationFrame(source, month, true);
    assert.match(quantile.note, /quantile (regression )?forest|QRF/i);
    assert.deepEqual(quantile.rows, folds);
    assert.deepEqual(quantile.chart, view.chart);
    const plot = chartData(view, view.rows)!;
    assert.equal(view.chart?.type, "bar");
    assert.equal(view.rows.length, 3);
    assert.equal(plot.categories.length, 3);
    assert.deepEqual(plot.series.map(s => s.values), [folds.map(r => r[4]), folds.map(r => r[5])]);
    for (const field of ["training_n", "training_last", "validation_first", "validation_last"]) {
      const k = source.columns.indexOf(field);
      assert.deepEqual(view.rows.map(r => r[k]), folds.map(r => r[k]));
    }
  }
});

test("evaluation charts align observed returns, issued forecasts and historical means on all common dates", () => {
  const calendar = frame("forecast-chronology").rows;
  assert.equal(calendar.length, 898);
  for (const model of ["ols", "elasticnet", "randomforest"]) {
    const source = frame("mean-path-" + model);
    assert.deepEqual(new Set(source.rows.map(r => r[source.columns.indexOf("variant")])), new Set(["NoNews", "AllMediaNews"]));
    for (const variant of ["NoNews", "AllMediaNews"]) {
      const col = (key: string) => source.columns.indexOf(key);
      const expected = source.rows.filter(r => r[col("variant")] === variant && r[col("generation_inputs")] === "Included");
      const view = evaluationFrame(source, variant);
      assert.deepEqual(view.rows, expected);
      const plot = chartData(view, view.rows)!;
      assert.deepEqual(plot.categories, calendar.map(r => r[0]));
      const series = ["Target", "prediction", "historical_mean"];
      assert.deepEqual(plot.series.map(s => s.values), series.map(k => expected.map(r => r[col(k)])));
    }
  }
});

test("quantile evaluation uses the shared training calendar and preserves ordered and raw paths", () => {
  const calendar = frame("forecast-chronology").rows.map(r => r.slice(0, 4));
  for (const model of ["qrf", "linearqr", "historicalquantiles"]) {
    const source = frame("quantile-path-" + model);
    const col = (key: string) => source.columns.indexOf(key);
    const variants = model === "historicalquantiles" ? ["Common"] : ["NoNews", "AllMediaNews"];
    assert.deepEqual(new Set(source.rows.map(r => r[col("variant")])), new Set(variants));
    for (const variant of ["NoNews", "AllMediaNews"]) {
      const news = model === "historicalquantiles" ? "Common" : variant;
      const view = evaluationFrame(source, variant);
      const expected = source.rows.filter(r => r[col("variant")] === news && r[col("generation_inputs")] === "Included");
      assert.equal(view.rows.length, calendar.length);
      assert.deepEqual(view.rows, expected);
      assert.deepEqual(view.rows.map(r => [r[0], r[1], r[col("training_n")], r[col("training_last")]]), calendar);
      const plot = chartData(view, view.rows)!;
      const measures = ["Target", "q10", "q50", "q90"];
      assert.deepEqual(plot.categories, calendar.map(r => r[0]));
      assert.deepEqual(plot.series.map(s => s.measure), measures);
      assert.deepEqual(plot.series.map(s => s.values), measures.map(k => expected.map(r => r[col(k)])));
      if (model === "linearqr") {
        assert.deepEqual(forecastView(view, "", true).chart?.ys, ["Target", ...rawQuantiles]);
      }
    }
  }
});

test("the chart for the forest with news reproduces pooled interval coverage and score", () => {
  const view = evaluationFrame(frame("quantile-path-qrf"), "AllMediaNews");
  let hits = 0, score = 0;
  for (const row of view.rows) {
    const [target, lower, median, upper] = ["Target", "q10", "q50", "q90"].map(k => Number(row[view.columns.indexOf(k)]));
    assert.ok(lower <= median && median <= upper);
    if (lower <= target && target <= upper) hits++;
    score += intervalScore(lower, upper, target);
  }
  assert.equal((100 * hits / view.rows.length).toFixed(2), "74.94");
  assert.equal((score / view.rows.length).toFixed(4), "22.0107");
});

test("the two generation variants share the same chronological validation calendar", () => {
  const primary = frame("splits"), alternate = frame("generation-folds");
  assert.equal(primary.rows.length, 48 * 2 * 3);
  assert.deepEqual(primary.columns, alternate.columns);
  assert.deepEqual(primary.rows, alternate.rows);
});

test("the annual explorer preserves the Figure 7.2 archive and model panels", () => {
  const options = forecastOptions("annual-baseline");
  assert.equal(options.initial, "baseline");
  assert.equal(options.generation, false);
  const annual = frame(options.source(options.initial));
  assert.equal(annual.id, "annual-baseline");
  assert.equal(annual.rows.length, 24);
  assert.equal(annual.chart?.facetBy, "model");
  assert.deepEqual(accuracyMeasures(annual), ["RMSE", "MAE", "OOS_R2"]);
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
