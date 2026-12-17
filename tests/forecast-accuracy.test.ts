import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";
import { chartData, visibleObservations } from "../lib/chart-data";
import { createDownload } from "../lib/export";
import {
  accuracyMeasures,
  forecastView,
  rawQuantiles,
} from "../lib/forecast-view";
import { columnTitle, type Cell, type Frame, type Result, type Row } from "../lib/types";

const release: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function frame(id: string): Frame {
  const result = release.find((r) => r.id === id);
  assert.ok(result, id);
  const { columns, rows }: { columns: string[]; rows: Row[] } = JSON.parse(
    gunzipSync(readFileSync("data/releases/" + result.blob.file)).toString(
      "utf8",
    ),
  );
  return {
    ...result,
    columns,
    rows,
    defaults: result.default,
    source: result.sources.map((s) => s.path).join(" | "),
    chart: result.x
      ? {
          x: result.x,
          ys: result.ys,
          series: result.series,
          facetBy: result.facetBy,
        }
      : null,
  };
}
function records(f: Frame): Record<string, Cell>[] {
  return f.rows.map((row) =>
    Object.fromEntries(f.columns.map((k, i) => [k, row[i]])),
  );
}
function near(a: Cell, b: Cell) {
  assert.equal(typeof a, "number");
  assert.equal(typeof b, "number");
  assert.ok(
    Math.abs(Number(a) - Number(b)) < 1e-8,
    String(a) + " vs " + String(b),
  );
}

test("Figures 7.2 and G.2 display annual results for every published model, at the same scale as the score table", () => {
  const scores = records(frame("mean-scores"));
  for (const [id, newsCount] of [
    ["annual-baseline", 2],
    ["annual-r2", 3],
  ] as const) {
    const annual = frame(id);
    assert.equal(annual.chart?.facetBy, "model");
    assert.equal(annual.defaults?.model, undefined);
    const points = records(annual);
    assert.equal(points.length, 4 * newsCount * 3);
    assert.deepEqual(
      new Set(points.map((p) => p.model)),
      new Set(["ElasticNet", "RandomForest", "OLS"]),
    );
    for (const r of points) {
      const score = scores.find(
        (s) =>
          s.period === r.period &&
          s.model === r.model &&
          s.variant === r.variant,
      );
      assert.ok(score);
      for (const k of ["n", "OOS_R2", "RMSE", "MAE"]) near(r[k], score[k]);
    }
    const chart = chartData(annual, annual.rows)!;
    assert.deepEqual(chart.categories, ["2021", "2022", "2023", "2024"]);
    assert.equal(chart.series.length, 3 * newsCount);
    const hide = chart.series
      .filter((s) => s.name.endsWith("Without news"))
      .map((s) => s.name);
    const shown = visibleObservations(
      annual,
      annual.rows,
      chart,
      ["2021"],
      hide,
    );
    assert.equal(shown.length, 3 * (newsCount - 1));
    assert.ok(
      shown.every((r) => r[annual.columns.indexOf("variant")] !== "NoNews"),
    );
    const en = points.find(
      (r) =>
        r.period === 2021 &&
        r.variant === "AllMediaNews" &&
        r.model === "ElasticNet",
    )!;
    near(en.RMSE, 6.04308287);
    near(en.MAE, 4.18567435);
  }
});

test("accuracy menus offer populated measures and attach the native unit to each", () => {
  for (const id of ["annual-r2", "annual-baseline", "mean-generation"]) {
    const f = frame(id);
    assert.deepEqual(accuracyMeasures(f), ["RMSE", "MAE", "OOS_R2"]);
    assert.equal(forecastView(f, "RMSE", false).unit, "log percentage points");
    assert.equal(forecastView(f, "OOS_R2", false).unit, "out-of-sample R²");
  }
  for (const [id, field, unit] of [
    ["intervals", "coverage", "fraction of observed returns"],
    ["interval-generation", "coverage", "fraction of observed returns"],
    ["calibration", "coverage_pct", "% of observed returns"],
    ["generation-calibration", "coverage_pct", "% of observed returns"],
  ] as const) {
    const f = frame(id);
    assert.deepEqual(accuracyMeasures(f), [
      field,
      "mean_width",
      "interval_score",
    ]);
    assert.equal(forecastView(f, field, false).unit, unit);
    assert.equal(
      forecastView(f, "mean_width", false).unit,
      "log percentage points",
    );
  }
});

test("paired targets and interval miss distances agree on every common forecast date", () => {
  const path = records(frame("quantile-path-historicalquantiles"));
  const targets = new Map(path.map((r) => [r.Date, r.Target]));
  const paired = records(frame("paired-daily-scores"));
  assert.equal(paired.length, 898);
  for (const r of paired) {
    near(r.Target, targets.get(r.Date)!);
    for (const prefix of ["Historical", "NoNews", "AllMedia"]) {
      const distance = Math.max(
        Number(r[prefix + "_lower"]) - Number(r.Target),
        Number(r.Target) - Number(r[prefix + "_upper"]),
        0,
      );
      near(distance, r[prefix + "_miss_distance"]);
    }
  }
});

test("the linear quantile archive preserves raw crossings and their scored rearrangement", () => {
  const linear = frame("quantile-path-linearqr");
  assert.match(linear.source, /convergence_and_crossings\.csv/);
  assert.deepEqual(forecastView(linear, "", true).chart?.ys, [
    "Target",
    ...rawQuantiles,
  ]);
  assert.deepEqual(forecastView(linear, "", false).chart?.ys, [
    "Target",
    "q10",
    "q50",
    "q90",
  ]);
  const linearRecords = records(linear);
  assert.equal(linearRecords.length, 2 * 2694);
  const baselineCrossings: Record<string, number> = {};
  for (const r of linearRecords) {
    const raw = rawQuantiles.map((q) => Number(r[q]));
    const sorted = [...raw].sort((a, b) => a - b);
    ["q10", "q50", "q90"].forEach((q, i) => near(r[q], sorted[i]));
    const crossed = raw.some((n, i) => n !== sorted[i]);
    assert.equal(r["Raw quantiles crossed"], crossed ? "Yes" : "No");
    if (r.generation_inputs === "Included" && crossed) {
      const variant = String(r.variant);
      baselineCrossings[variant] = (baselineCrossings[variant] ?? 0) + 1;
    }
  }
  assert.deepEqual(baselineCrossings, {
    NoNews: 4,
    PanelNews: 2,
    AllMediaNews: 2,
  });
  assert.match(linear.note, /8 of 2,694/);
});

test("field-specific export units take precedence and describe only exported columns", async () => {
  const f: Frame = {
    title: "Source units",
    kind: "Thesis result",
    note: "",
    source: "Notebook",
    unit: "score",
    columns: ["RMSE"],
    rows: [[0.06]],
    units: { RMSE: "decimal log return", MAE: "log percentage points" },
  };
  const csv = await (
    await createDownload("csv", f, f.rows, "Displayed observations")
  ).blob.text();
  assert.match(csv, /RMSE = decimal log return/);
  assert.doesNotMatch(csv, /MAE = /);
});

test("calibration tables and downloads distinguish observed coverage from scores", async () => {
  const f = frame("calibration");
  assert.match(columnTitle(f, "coverage_pct"), /\(%\)$/);
  assert.match(columnTitle(f, "interval_score"), /\(log pp\)$/);
  const observations = f.rows.slice(0, 1);
  const csv = await createDownload("csv", f, observations, "First row");
  const book = await createDownload("xlsx", f, observations, "First row");
  const files = unzipSync(new Uint8Array(await book.blob.arrayBuffer()));
  const metadata = strFromU8(files["xl/sharedStrings.xml"] ?? files["xl/worksheets/sheet2.xml"]);
  for (const text of [await csv.blob.text(), metadata]) {
    assert.match(text, /coverage_pct = % of observed returns/);
    assert.match(text, /interval_score = log percentage points/);
    assert.match(text, /mean_width = log percentage points/);
  }
});
