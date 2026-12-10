import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import test from "node:test";
import { axisTitles, chartRange, formatTooltipValue, inChartRange } from "../lib/chart-presentation";
import { eventWindowFrame, type WindowId } from "../lib/event-window";
import { forecastView } from "../lib/forecast-view";
import type { Frame, Result } from "../lib/types";

const results: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
test("tooltip values round for display and retain dates, signs and missing observations", () => {
  assert.deepEqual([1.994999, -12.3456, 8, 0.5, -0.0004, null, "2022-02-24", "0.499999999", [1.32, 3.45678]]
    .map(formatTooltipValue), ["1.99", "-12.35", "8", "0.5", "0", "—", "2022-02-24", "0.5", "1.32 · 3.46"]);
});
function frame(id: string): Frame {
  const r = results.find(item => item.id === id)!;
  const data = JSON.parse(gunzipSync(readFileSync("data/releases/" + r.blob.file)).toString());
  return { ...data, id, unit: r.unit, note: r.note, source: id, title: r.title, kind: r.kind,
    chart: r.x ? { x: r.x, ys: r.ys, series: r.series } : null };
}
test("released charts have both axis titles and temporal controls match their stored observations", () => {
  for (const r of results.filter(r => r.x && r.ys.length)) {
    const f = frame(r.id), titles = axisTitles(f);
    assert.ok(titles.x.trim() && titles.y.trim(), r.id);
    if (r.id.startsWith("seasonal-")) {
      assert.equal(titles.x, "Calendar month");
      assert.equal(chartRange(f)?.type, "number");
    }
    if (r.x === "EventTime" && r.id !== "ttf-hh-horizon")
      assert.equal(chartRange(f)?.label, "event session", r.id);
  }
  const f = frame("calibration"), range = chartRange(f)!;
  assert.equal(range.label, "year");
  assert.ok(f.rows.filter(r => inChartRange(r, range, "2022", "2022")).every(r => String(r[range.index]) === "2022"));
  const historical = frame("mean-path-historicalmean");
  assert.ok(historical.rows.every(r => r[historical.columns.indexOf("prediction")] === r[historical.columns.indexOf("historical_mean")]));
  assert.deepEqual(forecastView(historical, "", false).chart?.ys, ["Target", "prediction"]);
  assert.ok(forecastView(historical, "", false).columns.includes("historical_mean"));
});
test("event window presets keep exact sessions, dates, gaps and reported abnormal returns", () => {
  const f = frame("event-paths"), refs = frame("event-reference"), calendar = frame("event-calendar");
  for (const long of [false, true]) {
    for (const [id, first, last, n] of [
      ["pre_30", -30, -1, 28], ["invasion", 0, 0, 1], ["around_7", -7, 7, 14],
      ["post_7", 0, 7, 8], ["post_30", 0, 30, 31],
    ] as [WindowId, number, number, number][]) {
      const sample = eventWindowFrame(f, refs, calendar, id, long);
      assert.equal(sample.rows.length, last - first + 1);
      assert.equal(sample.rows[0][0], first);
      assert.equal(sample.rows.at(-1)![0], last);
      assert.equal(sample.rows.filter(r => typeof r[2] === "number").length, n);
      if (id === "around_7") {
        assert.equal(sample.rows[0][1], "2022-02-14");
        assert.equal(sample.rows.at(-1)![1], "2022-03-07");
        assert.deepEqual(sample.rows.filter(r => r[2] === null).map(r => r[0]), [-2]);
      }
      for (const r of sample.rows.filter(r => typeof r[2] === "number"))
        assert.ok(Math.abs(Number(r[2]) - Number(r[3]) - Number(r[4])) < 1e-8);
      if (id === "post_7" && !long)
        assert.equal(sample.rows.reduce((a,r) => a + Number(r[4]), 0).toFixed(2), "87.49");
    }
  }
});
