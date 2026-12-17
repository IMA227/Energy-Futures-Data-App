import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { families, resultMenu } from "../lib/results-menu";
import { tabs } from "../lib/research";
import type { Coverage, Result } from "../lib/types";

const read = (file: string) => JSON.parse(readFileSync("data/" + file + ".json", "utf8"));
const releases: Result[] = read("results");
const coverage: Coverage[] = read("coverage");
const menuFor = (id: string) => resultMenu(id,
  releases.filter(r => r.tab === id), coverage.filter(c => c.tab === id));

test("every exhibit, table panel, source and old result link opens in a visible category", () => {
  let figures = 0, tables = 0, panels = 0;
  for (const { id } of tabs) {
    const menu = menuFor(id);
    const entries = menu.groups.flatMap(g => g.entries);
    const visible = new Set(entries.map(e => e.id));
    assert.equal(visible.size, entries.length);
    for (const group of menu.groups) {
      assert.ok(group.entries.length <= 17, group.name);
      for (const item of group.entries) assert.notEqual(item.id, item.title);
    }
    for (const r of releases.filter(r => r.tab === id))
      assert.ok(menu.routes.has(r.id), r.id);
    for (const e of coverage.filter(c => c.tab === id)) {
      assert.equal(menu.resolve(e.id).id, e.id);
      assert.ok(visible.has(menu.resolve(e.id).parent));
      if (e.kind === "figure") { figures++; continue; }
      tables++;
      for (let n = 0; n < e.panels!; n++) {
        assert.equal(menu.resolve(e.id, n).panel, n);
        panels++;
      }
    }
    assert.equal(menu.resolve("unknown").id, menu.groups[0].entries[0].id);
  }
  assert.deepEqual([figures, tables, panels], [20, 56, 76]);
});

test("shared figures and model selectors keep standalone panel links", () => {
  for (const [tab, source, parent, index] of [
    ["eda", "profile-hydro", "figure-4-4", 2],
    ["eda", "figure-2-1", "raw-ttf", 0],
    ["did", "pretrend-prices", "figure-d-1", 1],
    ["robustness", "historical-counts", "figure-6-6", 1],
    ["robustness", "residual-acf", "figure-e-1", 1],
    ["mean-forecasting", "splits", "generation-folds", 0],
    ["mean-forecasting", "figure-g-2", "figure-7-2", 0],
    ["quantile-forecasting", "interval-generation", "intervals", 0],
    ["event-study", "ttf-car-references", "event-paths", 0],
    ["ols", "table-b-1", "weekly-coefs", 0],
  ] as const) {
    assert.deepEqual(menuFor(tab).resolve(source), { id: source, parent, panel: index });
  }
  for (const family of Object.values(families)) for (const [id] of family.choices)
    assert.ok(coverage.some(e => e.id === id) || releases.some(r => r.id === id), id);
});

test("the second panel of a consolidated figure still selects the cumulative path", () => {
  for (const [tab, id] of [
    ["event-study", "figure-6-1"], ["benchmarks", "figure-6-3"], ["benchmarks", "figure-6-4"],
  ]) {
    const menu = menuFor(tab);
    assert.equal(menu.resolve(id, 1).panel, 1);
    assert.equal(menu.resolve(id, 2).panel, 0);
  }
});

test("direct daily and cumulative gaps in the shared explorer match both original series", () => {
  function records(id: string) {
    const ref = releases.find(r => r.id === id)!.blob;
    const raw = JSON.parse(gunzipSync(readFileSync("data/releases/" + ref.file)).toString());
    return raw.rows.map((r: unknown[]) => Object.fromEntries(raw.columns.map((k: string, i: number) => [k, r[i]]))) as Record<string, unknown>[];
  }
  const direct = records("pair-paths").filter(r => r.comparison === "Direct (reference independent)");
  for (const [name, field, representation] of [
    ["pair-direct-daily", "BR", "Daily"], ["pair-direct-cumulative", "direct_cumulative_from_event0", "Cumulative from session 0"],
  ]) {
    const series = direct.filter(r => r.representation === representation);
    const expected = records(name);
    assert.equal(series.length, expected.length);
    for (const r of expected) {
      const match = series.find(m => m.pair === r.pair && m.EventTime === r.EventTime);
      assert.ok(match);
      assert.deepEqual([match.Date, match.PreviousDate, match.log_pp], [r.Date, r.PreviousDate, r[field]]);
    }
  }
});
