import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { eventSeries, functionalFormTests, groupBaselineModels } from "../lib/research-views";
import type { Frame, Result } from "../lib/types";

const results: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function frame(id: string): Frame {
  const item = results.find(r => r.id === id);
  assert.ok(item);
  const data = JSON.parse(gunzipSync(readFileSync("data/releases/" + item.blob.file)).toString());
  return { ...data, id, source: item.sources[0].path, sha256: item.blob.sha256, verifiedOn: item.verifiedOn };
}

test("the shared event explorer retains both TTF references, dates and Figure 6.1 limits", () => {
  for (const [preset, target] of [
    ["ttf-ar-references", "event-paths"],
    ["ttf-car-references", "event-cumulative"],
  ]) {
    assert.equal(eventSeries(preset), target);
    assert.equal(eventSeries(target), target);
    const printed = frame(preset);
    const markets = frame(target);
    const ttf = markets.rows.filter(r => r[markets.columns.indexOf("market")] === "TTF");
    const retained = ttf.map(r => printed.columns.map(k => r[markets.columns.indexOf(k)]));
    assert.deepEqual(retained, printed.rows);
  }
});

test("only exactly equivalent OLS models share a selector entry and all aliases are exported", () => {
  for (const [id, main, hac, common, count] of [
    ["daily-coefs", "daily_main", "daily_HAC7", "daily_common_baseline", 19],
    ["weekly-coefs", "weekly_main", "weekly_HAC4", "weekly_common_one_lag", 18],
  ] as const) {
    const raw = frame(id);
    const grouped = groupBaselineModels(raw);
    const model = raw.columns.indexOf("model");
    assert.equal(grouped.rows.length, raw.rows.length - 2 * count);
    assert.deepEqual(grouped.rows, raw.rows.filter(r => r[model] !== hac && r[model] !== common));
    for (const alias of [main, hac, common]) assert.ok(grouped.source.includes(alias));

    // Future revisions must keep a separate choice if even one limit changes.
    const revision = structuredClone(raw);
    const first = revision.rows.find(r => r[model] === hac)!;
    first[revision.columns.indexOf("CI_high")] = null;
    assert.ok(groupBaselineModels(revision).rows.includes(first));
  }
});

test("functional-form detail retains both original diagnostic records with their digests", () => {
  const daily = frame("daily-specification-check");
  const weekly = frame("weekly-specification-check");
  const detail = functionalFormTests(daily, weekly);
  assert.deepEqual(detail.rows, [["Daily", ...daily.rows[0]], ["Weekly", ...weekly.rows[0]]]);
  for (const part of [daily, weekly]) assert.ok(detail.source.includes(part.sha256!));
});

test("the original matching results are the main-reference slice of the combined table", () => {
  const short = frame("matching");
  const full = frame("matching-references");
  const main = full.rows.filter(r => r[full.columns.indexOf("estimation")] === "main");
  assert.deepEqual(main.map(r => short.columns.map(k => r[full.columns.indexOf(k)])), short.rows);
  assert.ok(full.rows.every(r => r[full.columns.indexOf("sample")] === "all six markets"));
});
