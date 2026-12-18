import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import type { Cell, Frame, Result } from "../lib/types";
import { dailyBenchmarkPanel } from "../lib/benchmark-horizon";
import { chartData, visibleObservations } from "../lib/chart-data";
import { eventChartOptions } from "../lib/event-charts";

const results: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function release(id: string) {
  const result = results.find((r) => r.id === id);
  assert.ok(result, id);
  const { columns, rows }: { columns: string[]; rows: Cell[][] } = JSON.parse(
    gunzipSync(readFileSync("data/releases/" + result.blob.file)).toString(
      "utf8",
    ),
  );
  const records = rows.map((r) =>
    Object.fromEntries(columns.map((c, i) => [c, r[i]])),
  );
  return { result, columns, records };
}
const rounded = (v: Cell) => Number(v).toFixed(2);

test("event estimates, matched estimates and their uncertainty share log-pp units", () => {
  for (const id of [
    "event-estimates",
    "pair-estimates",
    "joint-contrasts",
    "hac-h1",
    "hac-h2",
    "roll-returns",
    "short-references",
  ]) {
    const { result, columns } = release(id);
    assert.ok(
      !columns.some((c) =>
        ["estimate", "CAR", "CI_low", "CI_high", "HAC_SE"].includes(c),
      ),
      id,
    );
    assert.equal(result.units?.CI_low_log_pp, "log percentage points");
    assert.equal(result.units?.CI_high_log_pp, "log percentage points");
  }
  const short = release("short-references").records;
  assert.deepEqual(
    short.map((r) => [
      r.estimation,
      rounded(r.CAR_log_pp),
      rounded(r.CI_low_log_pp),
      rounded(r.CI_high_log_pp),
    ]),
    [
      ["short_180", "87.39", "24.21", "150.58"],
      ["short_120", "88.90", "24.52", "153.28"],
    ],
  );
  const pairs = release("pair-estimates").records.filter(
    (r) =>
      r.pair === "TTF_HenryHub" &&
      r.window === "post_7" &&
      r.measure === "centred_CBR",
  );
  for (const [ref, expected] of [
    ["main", "83.26"],
    ["short_180", "82.59"],
    ["short_120", "80.13"],
    ["long_396", "84.54"],
  ]) {
    assert.equal(
      rounded(pairs.find((r) => r.estimation === ref)!.log_pp),
      expected,
    );
  }
  const joint = release("joint-contrasts");
  assert.deepEqual(joint.result.default, {});
  const h4 = joint.records.filter((r) => r.hypothesis === "H4");
  assert.equal(h4.length, 1);
  assert.deepEqual(
    [
      h4[0].estimation,
      rounded(h4[0].estimate_log_pp),
      rounded(h4[0].CI_low_log_pp),
      rounded(h4[0].CI_high_log_pp),
    ],
    ["not_applicable", "-87.52", "-157.91", "-13.38"],
  );
  const roll = release("roll-returns");
  assert.equal(roll.result.default.HAC_bandwidth_sessions, "3");
  assert.ok(
    roll.result.filters.includes("Contract treatment") &&
      !roll.result.filters.includes("variant"),
  );
  const chosen = roll.records.filter((r) => r.HAC_bandwidth_sessions === 3);
  assert.equal(
    new Set(chosen.map((r) => r.metric + " / " + r["Contract treatment"])).size,
    chosen.length,
  );
});

test("shared historical bins preserve observed statistics, tail windows and exact counts", () => {
  const rows = release("historical-distribution").records;
  const h1 = rows.filter((r) => r.hypothesis === "H1"),
    h2 = rows.filter((r) => r.hypothesis === "H2");
  assert.deepEqual(
    h1.map((r) => r.bin),
    h2.map((r) => r.bin),
  );
  h1.forEach((r, i) => {
    assert.equal(Number(r.lower).toFixed(1), (i * 0.4).toFixed(1));
    assert.equal(Number(r.upper).toFixed(1), ((i + 1) * 0.4).toFixed(1));
  });
  const sum = (records: typeof rows, key: string) =>
    records.reduce((a, r) => a + Number(r[key]), 0);
  assert.deepEqual(
    [
      h1[0].count,
      sum(h1, "count"),
      rounded(h1[0].event_statistic),
      sum(h1, "exceeding_windows"),
    ],
    [180, 612, "4.72", 7],
  );
  assert.deepEqual(
    [
      h2[0].count,
      sum(h2, "count"),
      rounded(h2[0].event_statistic),
      sum(h2, "exceeding_windows"),
    ],
    [193, 555, "5.43", 0],
  );
  for (const r of rows.filter((r) => r.exceeding_windows)) {
    const statistics = String(r.exceeding_statistics).split(", ").map(Number);
    assert.equal(statistics.length, r.exceeding_windows);
    assert.equal(
      String(r.exceeding_window_ends).split(", ").length,
      statistics.length,
    );
    assert.ok(
      statistics.every(
        (x) =>
          x >= Number(r.event_statistic) &&
          x >= Number(r.lower) &&
          x < Number(r.upper),
      ),
    );
  }
});

test("the event panels preserve reference coverage, original session axes and matched-return gaps", () => {
  const timeline = release("ttf-window-timeline").records;
  assert.equal(timeline.length, 5);
  const ref = timeline.find((r) => r.window === "Estimation")!;
  assert.deepEqual(
    [ref.first_slot, ref.last_slot, ref.valid_n, ref.nominal_n],
    [-250, -31, 216, 220],
  );
  const { records, result } = release("ttf-ar-references");
  assert.deepEqual(result.default, {});
  assert.deepEqual(
    [...new Set(records.map((r) => r.reference))],
    ["Original", "Longer"],
  );
  assert.deepEqual(result.ys, ["AR"]);
  assert.equal(
    rounded(
      records.find((r) => r.reference === "Original" && r.EventTime === 0)!.AR,
    ),
    "40.48",
  );
  const car = release("ttf-car-references");
  assert.ok(car.records.every((r) => Number(r.EventTime) >= 0));
  assert.equal(
    rounded(
      car.records.find((r) => r.reference === "Original" && r.EventTime === 7)!
        .CAR_from_event0,
    ),
    "87.49",
  );
  const pre = release("pretrend-path").records.filter(
    (r) => r.pair === "TTF_HenryHub",
  );
  assert.equal(pre.length, 30);
  assert.deepEqual(
    pre.filter((r) => r.BR === null).map((r) => [r.EventTime, r.Date]),
    [
      [-26, "2022-01-18"],
      [-2, "2022-02-22"],
    ],
  );
  assert.deepEqual(release("pair-direct-daily").result.ys, ["BR"]);
  assert.deepEqual(release("pair-direct-cumulative").result.ys, [
    "direct_cumulative_from_event0",
  ]);
  for (const id of [
    "event-paths",
    "event-cumulative",
    "ttf-ar-references",
    "ttf-car-references",
    "pair-paths",
    "pair-direct-daily",
    "pair-direct-cumulative",
    "pretrend-path",
    "pretrend-prices",
  ]) {
    assert.equal(release(id).result.x, "EventTime", id);
  }
});

test("Figure 6.2 displays the paired direct and centred endpoint ledger", () => {
  const { result, records } = release("ttf-hh-horizon");
  const views = JSON.parse(readFileSync("data/figure-views.json", "utf8"));
  assert.deepEqual(views["ttf-hh"], ["pair-direct-daily", result.id]);
  assert.deepEqual(result.ys, ["direct_cumulative_log_pp", "centred_cumulative_log_pp"]);
  assert.deepEqual(records.map(r => r.EventTime), Array.from({ length: 31 }, (_, i) => i));
  assert.ok(records.every((r,i) => r.matched === 1 && r.matched_count === i + 1 && r.reference_count === 214));
  const evidence = (i: number) => result.ys.map(k => rounded(records[i][k]));
  assert.deepEqual(evidence(7), ["89.40", "83.26"]);
  assert.deepEqual(evidence(30), ["-15.64", "-39.43"]);
  assert.equal(records[7].Date, "2022-03-07");
  assert.equal(records[30].Date, "2022-04-07");
  let total = 0;
  for (const [i, row] of records.entries()) {
    total += Number(row.daily_gap_log_pp);
    assert.equal(row.reference_mean_log_pp, records[0].reference_mean_log_pp);
    assert.ok(Math.abs(total - Number(row.direct_cumulative_log_pp)) < 1e-10);
    assert.ok(Math.abs(total - (i + 1) * Number(row.reference_mean_log_pp) - Number(row.centred_cumulative_log_pp)) < 1e-10);
  }
});

test("Figure 6.2 keeps original daily sessions and exposes the same endpoint fields in both panels", () => {
  function frame(id: string): Frame {
    const { result, columns, records } = release(id);
    return { ...result, source: result.sources[0].path, columns, rows: records.map((r) => columns.map((c) => r[c])),
      chart: { x: "EventTime", ys: result.ys, type: "line" } };
  }
  const horizon = frame("ttf-hh-horizon");
  const daily = dailyBenchmarkPanel(frame("pair-direct-daily"), horizon);
  assert.equal(daily.rows.length, 61);
  assert.deepEqual(daily.rows.filter((r) => r[3] === null).map((r) => r[0]), [-26, -2]);
  const commonColumns = ["EventTime", "Date", "daily_gap_log_pp", "direct_cumulative_log_pp", "centred_cumulative_log_pp", "matched_count"];
  const fields = (f: Frame) => f.rows.filter((r) => Number(r[f.columns.indexOf("EventTime")]) >= 0)
    .map((r) => commonColumns.map((k) => r[f.columns.indexOf(k)]));
  const actual = fields(daily), expected = fields(horizon);
  for (const [i, row] of actual.entries()) {
    for (const [j, value] of row.entries()) {
      if (typeof value === "number") assert.ok(Math.abs(value - Number(expected[i][j])) < 1e-10);
      else assert.equal(value, expected[i][j]);
    }
  }
  const data = chartData(horizon, horizon.rows.slice(0, 8))!;
  const opts = eventChartOptions(horizon, data, { textStyle: {color: "#222"}, series: data.series.map(s => ({name:s.name, type:"line"})) });
  const tooltip = opts.tooltip as { formatter: (items: { axisValue: string; seriesName: string; value: number }[]) => string };
  const contents = tooltip.formatter(data.series.map(s => ({axisValue: "7", seriesName:s.name, value:s.values[7]!})));
  assert.match(contents, /Session \+7 · 2022-03-07/);
  assert.match(contents, /Direct cumulative difference: 89\.40 log pp/);
  assert.match(contents, /Centred cumulative difference: 83\.26 log pp/);
});

function comparisonChart({ result, columns, records }: ReturnType<typeof release>) {
  const frame: Frame = {
    ...result, source: result.sources[0].path, columns,
    rows: records.map(r => columns.map(c => r[c])),
    chart: { x: result.x!, ys: result.ys, type: result.chart === "bar" ? "bar" : "line" },
  };
  const plot = chartData(frame, frame.rows)!;
  const base = {
    xAxis: { data: plot.categories }, yAxis: { scale: true }, textStyle: { color: "#222" },
    grid: {}, dataZoom: [], tooltip: { trigger: "axis" },
    series: plot.series.map(s => ({ name: s.name, data: s.values })),
  };
  return { base, options: eventChartOptions(frame, plot, base) };
}

test("the 16 single-bandwidth HAC views share a scale that contains zero and both limits", () => {
  const scales = new Set<string>();
  for (const id of ["hac-h1", "hac-h2"]) {
    const source = release(id);
    assert.equal(source.records.length, 8);
    for (const record of source.records) {
      const { options } = comparisonChart({ ...source, records: [record] });
      const { min, max } = options.xAxis as { min: number; max: number };
      scales.add(min + "/" + max);
      assert.ok(min < Math.min(0, Number(record.CI_low_log_pp)));
      assert.ok(max > Math.max(0, Number(record.CI_high_log_pp)));
    }
    const wider = { ...source.records[0], CI_low_log_pp: -350, CI_high_log_pp: 450 };
    const { options } = comparisonChart({ ...source, records: [wider] });
    const axis = options.xAxis as { min: number; max: number };
    assert.ok(axis.min < wider.CI_low_log_pp && axis.max > wider.CI_high_log_pp);
  }
  assert.equal(scales.size, 1);
});

test("comparison bars include zero and shorten only the axis labels", () => {
  for (const id of ["joint-contrasts", "did-estimates"]) {
    const source = release(id);
    const joint = id === "joint-contrasts";
    const records = joint ? source.records : source.records.filter(r => r.post_endpoint === 7);
    const { base, options } = comparisonChart({ ...source, records });
    const x = options.xAxis as { data: string[]; axisLabel: { interval: number; formatter: (v: string) => string } };
    const y = options.yAxis as { name: string; scale: boolean };
    assert.equal(y.scale, false);
    assert.match(y.name, joint ? /log pp\)/ : /log pp\/session/);
    assert.equal(x.axisLabel.interval, 0);
    assert.deepEqual(x.data, records.map(r => r[source.result.x!]));
    assert.deepEqual(x.data.map(x.axisLabel.formatter), joint
      ? ["H2\nOriginal", "H3\nOriginal", "H2\nLonger", "H3\nLonger", "H4\nDirect"]
      : ["TTF −\nHenry Hub", "TTF −\nNBP", "TTF −\nJKM", "Brent −\nWTI"]);
    assert.deepEqual(options.series, base.series);
    assert.deepEqual(options.tooltip, base.tooltip);
  }
});

test("Welch sensitivity uses two-sided inference on the original samples", () => {
  const { records } = release("welch-event");
  assert.deepEqual(records.map(r => [r.hypothesis,r.reference_n,r.event_n]), [["H1",216,8],["H2",214,8]]);
  assert.deepEqual(records.map(r => rounded(r.estimate_log_pp)), ["87.49","83.26"]);
  for (const r of records) {
    assert.ok(Number(r.ci95_low_log_pp) < 0 && Number(r.ci95_high_log_pp) > 0);
    assert.ok(Number(r.p_two_sided) > 0.22 && Number(r.p_two_sided) < 0.24);
  }
});

test("the inference comparison plots and exports the five original-reference procedures for each hypothesis", () => {
  const { columns, records, result } = release("inference-comparison");
  const frame: Frame = {
    ...result, source: result.sources.map(s => s.path).join(" | "), columns,
    rows: records.map(r => columns.map(c => r[c])),
    chart: { x: result.x!, ys: result.ys, series: result.series },
  };
  const expected = {
    H1: [[-42.85,217.83,.1883],[-19.34,194.32,.1085],[24.68,150.29,.0063],[28.64,146.34,.0036],[-69.61,244.59,.2296]],
    H2: [[-40.90,207.43,.1887],[-15.35,181.88,.0980],[27.03,139.50,.0037],[27.40,139.12,.0035],[-66.39,232.91,.2300]],
  };
  for (const hypothesis of ["H1","H2"] as const) {
    const subset = records.filter(r => r.hypothesis === hypothesis);
    const rows = subset.map(r => columns.map(c => r[c]));
    const plot = chartData(frame, rows)!;
    assert.deepEqual(plot.categories, ["HAC 0","HAC 1","HAC 3","HAC 5","Welch"]);
    assert.deepEqual(subset.map(r => [
      Number(rounded(r.CI_low_log_pp)), Number(rounded(r.CI_high_log_pp)), Number(Number(r.p_two_sided).toFixed(4)),
    ]), expected[hypothesis]);
    const welch = release("welch-event").records.find(r => r.hypothesis === hypothesis)!;
    assert.equal(subset[4].CI_low_log_pp, welch.ci95_low_log_pp);
    assert.equal(subset[4].df, welch.df);
    assert.equal(subset[4].se_log_pp, welch.se_log_pp);
    assert.ok(subset.every(r => r.event_n === 8 && r.reference_n === (hypothesis === "H1" ? 216 : 214)));
    assert.ok(subset.every(r => rounded(r.estimate_log_pp) === (hypothesis === "H1" ? "87.49" : "83.26")));
    assert.deepEqual(visibleObservations(frame,rows,plot,["Welch"],[]),[rows[4]]);
    const options = eventChartOptions(frame,plot,{
      xAxis:{data:plot.categories}, yAxis:{}, tooltip:{}, legend:{}, textStyle:{color:"#222"},
      grid:{}, dataZoom:[], series:plot.series.map(s => ({name:s.name})),
    });
    const [points,lower,upper] = options.series as {
      data: {symbol?:string; value?:number[]}[] | number[][]; markLine:{data:unknown[]};
    }[];
    assert.deepEqual(points.markLine.data,[{xAxis:0}]);
    assert.deepEqual((points.data as {symbol:string}[]).map(d => d.symbol),["circle","circle","circle","circle","diamond"]);
    assert.equal((lower.data as number[][])[4][0],welch.ci95_low_log_pp);
    assert.equal((upper.data as number[][])[4][0],welch.ci95_high_log_pp);
    const tip = options.tooltip as {formatter:(p:{seriesName:string;value:number[]})=>string};
    assert.match(tip.formatter({seriesName:plot.series[0].name,value:[Number(welch.estimate_log_pp),4]}),
      hypothesis === "H1" ? /p ≈ 0\.23\nEstimated df 7\.03/ : /p ≈ 0\.23\nEstimated df 7\.04/);
  }
});
