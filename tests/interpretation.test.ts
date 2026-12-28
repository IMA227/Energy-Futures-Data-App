import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { chartData, visibleObservations } from "../lib/chart-data";
import { interpretSelection } from "../lib/interpretation";
import { forecastView } from "../lib/forecast-view";
import { selectedEvidence } from "../lib/results-menu";
import { summaryFrame } from "../lib/analytics";
import type { Frame, Result, Row } from "../lib/types";

const releases: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function load(id: string): Frame {
  const m = releases.find(r => r.id === id)!;
  const { columns, rows } = JSON.parse(gunzipSync(readFileSync("data/releases/" + m.blob.file)).toString());
  return {
    ...m, columns, rows, defaults: m.default, source: m.blob.file,
    chart: m.x ? { x: m.x, ys: m.ys, series: m.series } : null,
  };
}
function selected(f: Frame, filters = f.defaults || {}) {
  return f.rows.filter(row => Object.entries(filters).every(([k, v]) => String(row[f.columns.indexOf(k)]) === v));
}
function read(f: Frame, rows: Row[] = selected(f)) {
  return interpretSelection(f, rows) ?? "";
}

test("all plotted releases have a reading, with no stale reading for an empty selection", () => {
  for (const item of releases.filter(m => m.x && m.ys.length)) {
    const frame = load(item.id);
    const message = read(frame);
    assert.ok(message, item.id);
    assert.doesNotMatch(message, /NaN|undefined|\bnull\b|Infinity/, item.id);
    assert.equal(interpretSelection(frame, []), null);
    for (const row of [frame.rows[0], frame.rows.at(-1)!]) {
      assert.doesNotMatch(read(frame, [row]), /NaN|undefined|\bnull\b|Infinity/, item.id);
    }
  }
});

test("analytical tables use their own observations and leave text-only material alone", () => {
  for (const item of releases.filter(m => !m.x && m.id !== "headlines")) {
    const frame = load(item.id);
    const message = read(frame, frame.rows);
    assert.ok(message, item.id);
    assert.doesNotMatch(message, /NaN|undefined|\bnull\b|Infinity/, item.id);
  }
  const f = { ...load("event-reference"), id: undefined, columns: ["Term", "Definition"] };
  assert.equal(interpretSelection(f, [["AR", "Abnormal return"]]), null);
});

test("date selection preserves units, skips missing values and handles a genuine zero", () => {
  const f: Frame = {
    title: "Series", unit: "EUR/MWh", note: "", kind: "test", source: "",
    columns: ["Date", "Level"], chart: { x: "Date", ys: ["Level"] },
    rows: [["2020-01-01", 0], ["2020-01-02", null], ["2020-01-03", 15]],
  };
  assert.match(read(f), /0 to 15 EUR\/MWh/);
  assert.match(read(summaryFrame(f, "Observations", "", "2020-01-02")), /0 EUR\/MWh/);
  assert.match(read(summaryFrame(f, "Missing-data coverage", "", "")), /2 observations.*1 .*missing/);
  assert.equal(interpretSelection(f, [f.rows[1]]), null);
  assert.match(read(load("nb-ttf-10-0")), /Mean return/);
});

test("event readings distinguish daily, cumulative and compounded changes", () => {
  assert.match(read(load("event-paths")), /40.48 log pp on 2022-02-24/);
  assert.match(read(load("event-cumulative")), /−8.38 log pp/);
  const event = load("event-estimates");
  assert.match(read(event), /87.49 log pp.*139.86%/);
  assert.match(read(event, selected(event, { window: "post_30", estimation: "main" })), /−8.38 log pp/);
});

test("zoom and legend visibility honour the matched horizon and omit hidden series", () => {
  const f = load("ttf-hh-horizon");
  const plot = chartData(f, f.rows)!;
  const zoom = Array.from({ length: 8 }, (_, i) => String(i));
  const visible = (hidden: string[]) => visibleObservations(f, f.rows, plot, zoom, hidden);
  assert.match(read(f), /\+30.*−15.64.*−39.43/);
  assert.match(read(f, visible([])), /\+7.*83.26/);
  assert.doesNotMatch(read(f, visible([plot.series[1].name])), /centred|83.26/);
  assert.equal(interpretSelection(f, visible(plot.series.map(r => r.name))), null);
  assert.match(read(f), /−39.43/);
});

test("common-sample contrasts and DiD windows follow the selected labels", () => {
  const f = load("joint-contrasts");
  assert.match(read(selectedEvidence(f, "H2")), /83.26.*84.54/);
  assert.match(read(selectedEvidence(f, "H3")), /TTF–NBP.*smaller.*82.92/);
  assert.match(read(selectedEvidence(f, "H4")), /Brent–WTI.*smaller.*87.52/);
  const did = load("did-estimates");
  assert.match(read(selectedEvidence(did, "7")), /11.28.*excludes zero/);
  assert.match(read(selectedEvidence(did, "30")), /−0.4.*includes zero/);
  assert.match(read(selectedEvidence(did, "all")), /11.28.*−0.4/);
});

test("conditional associations, HAC sensitivity and historical counts use separate qualifications", () => {
  assert.match(read(load("weekly-coefs")), /HDD L1.*−0.23/);
  assert.match(read(load("news-models-coefs")), /all-media news.*includes zero/);
  assert.match(read(load("h5")), /3 of 6.*0 of 6/);
  const check = load("inference-comparison");
  assert.match(read(check), /87.49.*2 of 5.*HAC 3, HAC 5/);
  assert.match(read(check, selected(check, { hypothesis: "H2" })), /83.26.*2 of 5/);
  assert.match(read(check, [check.rows[0]]), /HAC 0.*includes zero/);
  assert.match(read(load("historical-distribution")), /7 of 612.*descriptive/);
});

test("accuracy follows the score, model, input variant and evaluation period", () => {
  const mean = load("mean-scores");
  assert.match(read(mean), /0 of 6.*RMSE/);
  const one = selected(mean, { model: "OLS", variant: "NoNews", period: "2022" });
  assert.match(read(forecastView(mean, "MAE", false), one), /2022.*OLS.*Without news.*MAE/);
  assert.doesNotMatch(read(mean, mean.rows), /lowest|highest/);
  const intervals = load("intervals");
  assert.match(read(intervals), /22.01.*74.94%/);
  const coverage = forecastView(intervals, "coverage", false);
  assert.match(read(coverage, selected(coverage, { model: "QRF", variant: "AllMediaNews", period: "All" })), /74.94%/);
  assert.match(read(load("calibration")), /65% to 90.91%/);
  assert.match(read(load("interval-generation")), /without wind and B11.*21.64/);
  assert.match(read(load("quantile-path-qrf")), /673 of 898.*74.94%/);
  assert.match(read(load("score-comparisons")), /paired 95%.*conditional/);
  assert.doesNotMatch(read(load("quantile-path-historicalquantiles")), /wind/);
});

test("forecast paths count target dates once and do not pool named errors across specifications", () => {
  for (const [id, term] of [["mean-path-randomforest", "0.000"], ["quantile-path-qrf", "0.567"]]) {
    const f = load(id);
    assert.match(read(f, f.rows), /898 distinct target dates/);
    assert.match(read(f, selected(f, { year: "2022" })), /216 distinct target dates/);
    const mixed = selected(f, { generation_inputs: "Included" })
      .filter(r => r.some(v => String(v ?? "").includes(term)));
    const message = read(f, mixed);
    assert.match(message, /specifications and .* distinct target dates/);
    assert.doesNotMatch(message, /covered|absolute forecast error/);
  }
});

test("forecast precision, ties and calibration preserve the original comparison", () => {
  const f = load("mean-scores");
  const metric = (key: string) => forecastView(f, key, false);
  assert.match(read(metric("RMSE"), selected(f, { period: "All", variant: "Common" })), /6.2156/);
  assert.match(read(metric("RMSE")), /6.2162/);
  assert.match(read(metric("OOS_R2"), selected(f, { period: "2024", model: "ElasticNet" })), /2 specifications share.*0.0051/);
  assert.match(read(load("calibration")), /74.94%.*3 of 4 years/);
  const comparison = load("generation-calibration");
  assert.match(read(comparison, selected(comparison, { model: "Historical" })), /69.6%.*3 of 4 years/);
  assert.match(read(comparison, selected(comparison, { model: "Historical", period: "2022" })), /Historical quantiles covered 52.78%/);
  const qr = load("quantile-path-linearqr");
  const baseline = selected(qr, { generation_inputs: "Included" });
  assert.match(read(forecastView(qr, "", true), baseline), /6 of 1,796.*crossed/);
  const paths = load("mean-path-zeroreturn");
  const sample = selected(paths);
  const plot = chartData(paths, sample)!;
  const hidden = plot.series.filter(s => s.measure === "prediction").map(s => s.name);
  assert.match(read(paths, visibleObservations(paths, sample, plot, null, hidden)), /historical mean.*4.3240/i);
});

test("OLS distinguishes absolute returns, mixed models, lag slopes and fit with and without news", () => {
  const d = load("daily-coefs"), w = load("weekly-coefs"), fit = load("fit");
  assert.match(read(d, selected(d, { model: "daily_absolute_returns" })), /absolute daily returns.*17.01/);
  assert.doesNotMatch(read(d, d.rows), /17.01|conditional estimate/);
  assert.match(read(d, selected(d, { term: "Return_lag1" })), /0.0178.*dimensionless/);
  assert.match(read(w, selected(w, { term: "Y_L1" })), /0.0873.*dimensionless/);
  assert.match(read(w, selected(w, { model: "weekly_current_HDD_only", term: "HDD" })), /current week’s HDD anomaly/);
  assert.match(read(fit, selected(fit, { frequency: "daily" })), /Daily without news 0\.0304, Daily with all-media news 0\.0354/);
  assert.match(read(fit, selected(fit, { frequency: "weekly" })), /0.1050/);
});

test("inference readings keep estimates with their own visible reference and complete limits", () => {
  const check = load("inference-comparison"), rows = selected(check);
  const plot = chartData(check, rows)!;
  const partial = visibleObservations(check, rows, plot, null, [plot.series[1].name]);
  assert.match(read(check, partial), /87.49/);
  assert.doesNotMatch(read(check, partial), /ranged|Peak|excludes? zero/);
  const joint = load("joint-projections"), h3 = selected(joint);
  const chart = chartData(joint, h3)!;
  const mixed = visibleObservations(joint, h3, chart, null, [0, 4, 5].map(i => chart.series[i].name));
  assert.match(read(joint, mixed), /Original reference.*2 of 4/);
  assert.doesNotMatch(read(joint, mixed), /84.02/);
  const roll = load("roll-returns");
  assert.match(read(roll), /9 of 12/);
  assert.match(read(roll, selected(roll, { HAC_bandwidth_sessions: "0" })), /0 of 12/);
});

test("Table D.2 uses event-time bounds for shortened references, not start offsets as lengths", () => {
  for (const [id, expected] of [["event-estimates", ["87.39", "88.9"]], ["pair-estimates", ["82.59", "80.13"]]] as const) {
    const f = load(id);
    for (const [i, start] of ["180", "120"].entries()) {
      const sample = selected(f, { ...f.defaults, estimation: "short_" + start });
      const message = read(f, sample);
      assert.ok(message.includes(`[−${start}, −31]`) && message.includes(expected[i]));
      assert.doesNotMatch(message, /(?:120|180)-session reference/);
    }
    const pooled = read(f, f.rows);
    assert.match(pooled, /selected windows and references/);
    assert.doesNotMatch(pooled, /Anticipation/);
  }
});

test("mixed market calendars and daily versus cumulative gaps keep their own scopes", () => {
  const f = load("event-paths"), pair = load("pair-paths");
  const market = read(f, selected(f, { reference: "Original" }));
  assert.match(market, /selected markets.*40.48.*TTF/);
  assert.doesNotMatch(market, /63 eligible dates/);
  const paths = selected(pair, { pair: "TTF_HenryHub", comparison: "Direct (reference independent)" });
  assert.match(read(pair, paths), /Daily gaps.*−37.67 to 42.48.*Cumulative gaps.*−15.64 to 90.21/);
});

test("VIF excludes the intercept, and only repeated omission fits support stability statements", () => {
  for (const [id, pattern] of [["daily-vif", /1.05 to 8.36/], ["weekly-vif", /1.29 to 4.45/]] as const) {
    const f = load(id);
    assert.match(read(f), pattern);
    assert.doesNotMatch(read(f, selected(f, { term: "const" })), /228.68|738.97/);
  }
  const checks = load("influence-summary");
  assert.match(read(checks), /6 of 6.*147 refits.*3 of 6.*12 refits/);
  assert.doesNotMatch(read(checks, selected(checks, { kind: "baseline" })), /refits/);
  const bins = load("historical-distribution");
  assert.match(read(bins, selected(bins, { hypothesis: "H1", count: "0" })), /No eligible/);
});
