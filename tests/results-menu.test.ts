import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { chartData, visibleObservations } from "../lib/chart-data";
import { chartChoices, evidenceSlice, families, hypothesisResults, resultMenu, selectedEvidence } from "../lib/results-menu";
import { tabs } from "../lib/research";
import { canonicalResultId, legacyDestination } from "../lib/exhibit-ids";
import exhibits from "../data/exhibit-ids.json";
import type { Coverage, Frame, Result } from "../lib/types";

const read = (file: string) => JSON.parse(readFileSync("data/" + file + ".json", "utf8"));
const releases: Result[] = read("results");
const coverage: Coverage[] = read("coverage");
const menuFor = (id: string) => resultMenu(id,
  releases.filter(r => r.tab === id), coverage.filter(c => c.tab === id));

function evidenceFrame(id: string): Frame & { id: string } {
  const result = releases.find(r => r.id === id);
  assert.ok(result?.x && result.chart === "bar");
  const { columns, rows } = JSON.parse(gunzipSync(readFileSync("data/releases/" + result.blob.file)).toString());
  return {
    ...result, columns, rows, defaults: result.default, sha256: result.blob.sha256,
    source: result.sources.map(s => s.path).join(" | "),
    chart: { x: result.x, ys: result.ys, series: result.series, type: result.chart },
  };
}

test("chart choices and hypothesis links cover each main findings menu without duplicate actions", () => {
  for (const id of ["event-study", "benchmarks", "did", "ols"]) assert.ok(chartChoices[id], id);
  for (const key of ["did-estimates", "30", "all"]) assert.ok(chartChoices.did.options.some(([id]) => id === key));
  for (const { id, hypotheses } of tabs.filter(tab => chartChoices[tab.id])) {
    const options = chartChoices[id].options;
    const keys = options.map(([key]) => key);
    assert.equal(new Set(keys).size, options.length, id);
    assert.equal(new Set(options.map(([, label]) => label)).size, options.length, id);
    const choices = keys.map(key => id === "did" && ["30", "all"].includes(key) ? "did-estimates" : key);
    const links = hypotheses.map(h => hypothesisResults[h]);
    const main = menuFor(id).groups[0].entries.map(item => item.id);
    assert.deepEqual(new Set([...choices, ...links]), new Set(main), id);
  }
});

test("H2–H4 select only their prescribed contrast rows and all restores the five estimates", () => {
  const source = evidenceFrame("joint-contrasts");
  const hypothesis = source.columns.indexOf("hypothesis");
  for (const [key, count] of [["H2", 2], ["H3", 2], ["H4", 1], ["", 5]] as const) {
    const slice = evidenceSlice(source.id, key);
    assert.equal(slice, key);
    const view = selectedEvidence(source, slice);
    assert.equal(view.rows.length, count);
    assert.deepEqual(view.rows, source.rows.filter(row => !key || row[hypothesis] === key));
    const plot = chartData(view, view.rows)!;
    assert.equal(plot.categories.length, count);
    assert.deepEqual(plot.series.map(s => s.values),
      ["estimate_log_pp", "CI_low_log_pp", "CI_high_log_pp"].map(k => view.rows.map(r => r[source.columns.indexOf(k)])));
  }
  assert.equal(evidenceSlice(source.id, "H1", "30"), "");
  assert.equal(evidenceSlice("pair-estimates", "H2"), "");
});

test("DiD switches windows without losing a market pair, coefficient or interval", () => {
  const source = evidenceFrame("did-estimates");
  const pair = source.columns.indexOf("pair"), endpoint = source.columns.indexOf("post_endpoint");
  assert.deepEqual(source.defaults, { post_endpoint: "7" });
  for (const window of ["7", "30", "all"]) {
    const slice = evidenceSlice(source.id, undefined, window);
    assert.equal(slice, window === "7" ? "" : window);
    const view = selectedEvidence(source, slice);
    assert.deepEqual(view.defaults, {});
    assert.deepEqual(view.filters, []);
    assert.equal(view.rows.length, window === "all" ? 8 : 4);
    assert.deepEqual(view.rows, source.rows.filter(row => window === "all" || String(row[endpoint]) === window));
    const plot = chartData(view, view.rows)!;
    assert.deepEqual(plot.categories, ["TTF_HenryHub", "TTF_NBP", "TTF_JKM", "Brent_WTI"]);
    assert.equal(plot.series.length, window === "all" ? 6 : 3);
    for (const [i, row] of view.rows.entries()) {
      const x = plot.categories.indexOf(String(row[pair]));
      assert.deepEqual(plot.rowKeys[i].map(key => plot.series.find(s => s.name === key)!.values[x]),
        ["coefficient", "CI_low", "CI_high"].map(k => row[source.columns.indexOf(k)]));
    }
    if (window === "all") {
      assert.equal(view.chart?.series, "post_endpoint");
      const short = view.rows.findIndex(row => row[endpoint] === 7);
      assert.deepEqual(visibleObservations(view, view.rows, plot, null, plot.rowKeys[short]),
        source.rows.filter(row => row[endpoint] === 30));
    }
  }
  assert.equal(evidenceSlice(source.id, "H4", "31"), "");
});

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
  assert.deepEqual([figures, tables, panels], [18, 54, 71]);
  const alternatives = menuFor("robustness").groups.find(g => g.name === "Alternatives");
  assert.ok(alternatives?.entries.some(item => item.id === "table-bcom-market-model"));
  assert.ok(alternatives?.entries.some(item => item.id === "table-hdd-timing"));
});

test("descriptive IDs keep all published bookmarks, selections and source labels", () => {
  const numbered = coverage.filter(c => c.number !== null && c.number !== "notation");
  assert.deepEqual(new Set(Object.keys(exhibits)), new Set(numbered.map(e => e.id)));
  for (const [id, { legacyId, latexLabel, tab }] of Object.entries(exhibits)) {
    const exhibit = numbered.find(e => e.id === id)!;
    assert.equal(exhibit.origin.latexLabel, latexLabel);
    assert.equal(exhibit.tab, tab);
    assert.match(id, /^(figure|table)-[a-z][a-z0-9-]+$/);
    assert.ok(id.length <= 90);
    assert.equal(canonicalResultId(legacyId), id);
    assert.equal(legacyDestination(tab, { result: legacyId }), exhibit.route);
    assert.equal(legacyDestination(tab, { result: id }), null);
    assert.ok(!releases.some(r => r.id === id));
    if (exhibit.blob) assert.equal(exhibit.blob.file, id + "-" + exhibit.blob.sha256.slice(0, 16) + ".json.gz");
    const options = { result: legacyId, panel: "2", hypothesis: "H2", window: "30", tag: ["a", "b"] };
    assert.equal(legacyDestination(tab, options), exhibit.route + "&panel=2&hypothesis=H2&window=30&tag=a&tag=b");
  }
  assert.equal(legacyDestination("eda", { result: "raw-ttf" }), null);
  assert.equal(legacyDestination("eda", {}), null);
});

test("shared figures and model selectors keep standalone panel links", () => {
  for (const [tab, source, parent, index] of [
    ["eda", "profile-hydro", "figure-weather-and-generation", 2],
    ["eda", "figure-ttf-price-history", "raw-ttf", 0],
    ["did", "pretrend-prices", "figure-pre-event-assessment", 1],
    ["robustness", "historical-counts", "figure-scaled-event-returns", 1],
    ["robustness", "residual-acf", "figure-residual-diagnostics", 1],
    ["mean-forecasting", "splits", "generation-folds", 0],
    ["mean-forecasting", "annual-baseline", "figure-annual-forecast-accuracy", 0],
    ["quantile-forecasting", "interval-generation", "intervals", 0],
    ["event-study", "ttf-car-references", "event-paths", 0],
    ["ols", "table-weekly-sample", "weekly-coefs", 0],
    ["ols", "table-weekly-physical-means", "table-weekly-physical-means", 0],
  ] as const) {
    assert.deepEqual(menuFor(tab).resolve(source), { id: source, parent, panel: index });
  }
  for (const family of Object.values(families)) for (const [id] of family.choices)
    assert.ok(coverage.some(e => e.id === id) || releases.some(r => r.id === id), id);
});

test("the second panel of a consolidated figure still selects the cumulative path", () => {
  for (const [tab, id] of [
    ["event-study", "figure-ttf-abnormal-returns"], ["benchmarks", "figure-ttf-nbp-paths"], ["benchmarks", "figure-brent-wti-paths"],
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
