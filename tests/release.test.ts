import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { bcomFile, datasets, relatedEdaNotebooks } from "../lib/eda";
import { canonicalResultId } from "../lib/exhibit-ids";
import type { BlobRef, Coverage, Result, Cell } from "../lib/types";
const read = (file: string) => JSON.parse(readFileSync("data/" + file, "utf8"));
const releases: Result[] = read("results.json"),
  coverage: Coverage[] = read("coverage.json");
const contexts = read("context.json");
function payload(ref: BlobRef) {
  const bytes = gunzipSync(readFileSync("data/releases/" + ref.file));
  assert.equal(bytes.length, ref.bytes);
  assert.equal(createHash("sha256").update(bytes).digest("hex"), ref.sha256);
  return JSON.parse(bytes.toString("utf8"));
}
function records(id: string): Record<string, Cell>[] {
  const r = releases.find((r) => r.id === id);
  assert.ok(r);
  const p = payload(r.blob);
  return p.rows.map((row: Cell[]) =>
    Object.fromEntries(p.columns.map((k: string, i: number) => [k, row[i]])),
  );
}
test("every registered output is checksum-pinned, rectangular and uses available fields and defaults", () => {
  assert.equal(releases.length, 280);
  assert.equal(new Set(releases.map((x) => x.id)).size, releases.length);
  for (const r of releases) {
    const p = payload(r.blob);
    assert.equal(p.rows.length, r.count, r.id);
    for (const row of p.rows) assert.equal(row.length, p.columns.length, r.id);
    for (const k of [...r.ys, ...r.filters, r.x, r.series].filter(Boolean))
      assert.ok(p.columns.includes(k), r.id + " " + k);
    for (const [key, value] of Object.entries(r.default))
      assert.ok(
        p.rows.some(
          (row: Cell[]) => String(row[p.columns.indexOf(key)]) === value,
        ),
        r.id + " " + key,
      );
    for (const src of r.sources) {
      assert.match(src.sha256, /^[a-f0-9]{64}$/);
      assert.doesNotMatch(src.path, /^[A-Za-z]:|^\/|\.\.\//);
    }
    assert.doesNotMatch(
      JSON.stringify(p),
      /(?:[?&]sig=|AccountKey=|SharedAccessSignature=|[A-Za-z]:\\\\Users\\\\)/i,
      r.id,
    );
  }
});
test("the catalogue matches the final PDF and separates additional app exhibits", () => {
  const m = read("manuscript.json"),
    views = read("figure-views.json");
  assert.equal(m.pages, 107);
  assert.equal(
    m.sha256,
    "4dda1356b135ac9a6a9b7878b2f6b6f32b05812dc491d9b5c9a0e0d1c89201b5",
  );
  assert.equal(m.verifiedOn, "2026-12-29");
  assert.equal(m.supplement, undefined);
  assert.equal(m.numberedFigures, 16);
  assert.equal(m.numberedTables, 48);
  const manuscript = coverage.filter(c => c.number !== null);
  assert.equal(manuscript.filter(c => c.kind === "figure").length, m.numberedFigures);
  assert.equal(manuscript.filter(c => c.kind === "table" && c.number !== "notation").length, m.numberedTables);
  assert.equal(new Set(manuscript.map(c => c.origin.latexLabel)).size, manuscript.length);
  const extra = coverage.filter(c => c.number === null);
  assert.deepEqual(new Set(extra.map(c => c.id)), new Set([
    "figure-framework", "figure-dispersion", "table-policy", "table-weekly-sample",
    "table-diagnostics", "table-historical-windows", "table-annual-means",
  ]));
  for (const c of extra) {
    assert.deepEqual(c.origin, { latexLabel: null, pdfPage: null }, c.id);
    assert.equal(c.source, "Additional app " + c.kind, c.id);
  }
  // Physical PDF pages from the lists of figures and tables, in order within each chapter.
  const pages = {
    figure: {
      2: [15], 4: [30, 31, 32, 34], 5: [36], 6: [50, 51, 52, 54, 57, 58],
      7: [63, 68], D: [100], E: [104],
    },
    table: {
      2: [15], 3: [23], 4: [25, 27, 29, 30, 33], 5: [39, 44],
      6: [49, 51, 52, 53, 55, 56, 59], 7: [61, 64, 65, 67, 67, 68, 69, 69], 8: [71],
      A: [93, 93, 94, 95, 95], B: [96], C: [96, 96], D: [97, 99, 100, 101, 101],
      E: [102, 102, 103, 103, 104, 104, 105], F: [105, 105, 106],
    },
  };
  for (const [kind, chapters] of Object.entries(pages)) {
    for (const [chapter, locations] of Object.entries(chapters)) {
      for (const [index, page] of locations.entries()) {
        const number = chapter + "." + (index + 1);
        const id = canonicalResultId(kind + "-" + chapter.toLowerCase() + "-" + (index + 1));
        const entry = manuscript.find(c => c.id === id);
        assert.ok(entry?.origin.latexLabel, id);
        assert.equal(entry.kind, kind, id);
        assert.equal(entry.number, number, id);
        assert.equal(entry.origin.pdfPage, page, id);
      }
    }
  }
  assert.equal(manuscript.find(c => c.id === "notation" && c.number === "notation")?.origin.pdfPage, 9);
  assert.equal(coverage.length, 72);
  assert.equal(new Set(coverage.map(c => c.id)).size, coverage.length);
  let panels = 0, rows = 0;
  const ids = new Set([
    "method",
    ...datasets.map((d) => "raw-" + d.id),
    ...releases.map((r) => r.id),
  ]);
  for (const c of coverage) {
    assert.equal(c.route, `/analysis/${c.tab}?result=${c.id}`);
    if (c.kind === "figure") {
      assert.ok(
        views[c.view].every((id: string) => ids.has(id)),
        c.id,
      );
      continue;
    }
    const t = tableData(c);
    assert.equal(t.panels.length, c.panels, c.id);
    assert.equal(t.panels.length, c.panelTitles?.length, c.id);
    for (const p of t.panels) {
      panels++;
      rows += p.rows.length;
      assert.ok(p.rows.length > 0 && p.columns.length > 1);
      assert.ok(p.rows.every((r: Cell[]) => r.length === p.columns.length));
      assert.doesNotMatch(JSON.stringify(p), /\\\\[a-zA-Z]+/);
    }
  }
  assert.equal(panels, 71);
  assert.equal(rows, 421);
  const glossary = table("notation").panels[0].rows;
  const index = glossary.findIndex(row => row[0] === "BCOM");
  assert.deepEqual(glossary[index], ["BCOM", "Bloomberg Commodity Index"]);
  assert.equal(glossary[index + 1][0], "BP");
});
type PrintedTable = {
  title: string;
  notes: string[];
  panels: { columns: string[]; rows: string[][]; heading?: string; notes?: string[] }[];
};
function tableData(entry: Coverage): PrintedTable {
  return contexts[entry.id] ?? payload(entry.blob!);
}
function table(number: string): PrintedTable {
  const entry = coverage.find((c) => c.kind === "table" && c.number === number);
  assert.ok(entry, number);
  return tableData(entry);
}
test("Table D.5 keeps both BCOM models and all four bandwidths per hypothesis", () => {
  const entry = coverage.find(c => c.id === "table-bcom-market-model")!;
  assert.equal(entry.tab, "robustness");
  assert.equal(entry.origin.latexLabel, "tab:bcom-market-model");
  assert.equal(entry.origin.pdfPage, 101);
  const { panels: [models, estimates], notes } = table("D.5");
  assert.deepEqual(models.rows, [
    ["H1 — TTF", "216", "0.678135", "1.115510", "0.031667"],
    ["H2 — TTF minus Henry Hub", "214", "0.798982", "-0.309175", "0.002490"],
  ]);
  assert.deepEqual(estimates.rows, [
    ["H1", "0", "73.36", "62.44", "[-49.03, 195.75]", "0.2401"],
    ["H1", "1", "73.36", "50.43", "[-25.48, 172.20]", "0.1458"],
    ["H1", "3", "73.36", "28.88", "[16.75, 129.97]", "0.0111"],
    ["H1", "5", "73.36", "27.00", "[20.44, 126.27]", "0.0066"],
    ["H2", "0", "87.18", "64.75", "[-39.72, 214.08]", "0.1781"],
    ["H2", "1", "87.18", "51.78", "[-14.30, 188.67]", "0.0922"],
    ["H2", "3", "87.18", "29.97", "[28.43, 145.93]", "0.0036"],
    ["H2", "5", "87.18", "29.68", "[29.00, 145.36]", "0.0033"],
  ]);
  assert.match(notes.join(" "), /eight event returns.*do not test the difference between benchmarks/);
});

test("event endpoints and weekly HDD timing match Table D.1, Panel F and Table E.7", () => {
  const panel = table("D.1").panels[5];
  assert.match(panel.heading!, /Panel F.*H1 and H2/);
  assert.match(panel.notes![0], /24 February 2022.*three TTF sessions/);
  assert.deepEqual(panel.rows, [
    ["+5", "3 March", "54.52", "[-1.99, 111.04]", "52.57", "[1.08, 104.05]"],
    ["+6", "4 March", "71.73", "[11.05, 132.42]", "63.77", "[11.96, 115.57]"],
    ["+7", "7 March", "87.49", "[24.68, 150.29]", "83.26", "[27.03, 139.50]"],
    ["+8", "8 March", "80.97", "[15.32, 146.62]", "83.31", "[28.86, 137.75]"],
    ["+9", "9 March", "48.22", "[-64.59, 161.04]", "50.62", "[-46.33, 147.56]"],
    ["+10", "10 March", "26.47", "[-123.09, 176.03]", "26.59", "[-111.95, 165.13]"],
  ]);
  const timing = table("E.7");
  assert.match(timing.title, /135 common weeks/);
  assert.match(timing.notes[0], /one-week lag.*four calendar weeks/);
  const weekly = records("weekly-coefs");
  const models = ["weekly_robust_common_baseline", "weekly_current_HDD_only", "weekly_current_weather_generation"];
  assert.equal(timing.panels[0].rows.length, models.length);
  models.forEach((model, i) => {
    const row = weekly.find(r => r.model === model && r.term === (i ? "HDD" : "HDD_L1"));
    assert.ok(row);
    const fixed = (key: string) => Number(row[key]).toFixed(4);
    assert.deepEqual(timing.panels[0].rows[i].slice(1), [
      fixed("coefficient"), "[" + fixed("CI_low") + ", " + fixed("CI_high") + "]", fixed("p_two_sided"),
    ]);
  });
});
test("renumbered exhibits retain their source labels and analysis destinations", () => {
  for (const [id, label, page, tab] of [
    ["figure-gas-supply-indicators", "fig:4-3", 31, "eda"],
    ["figure-weather-and-generation", "fig:4-4", 32, "eda"],
    ["figure-conflict-news-shares", "fig:4-5", 34, "eda"],
    ["table-physical-data-coverage", "tab:physical-source-coverage", 94, "eda"],
    ["table-physical-variable-units", "tab:4-3", 95, "eda"],
    ["table-literature-comparison", "tab:3-2", 95, "eda"],
    ["table-weekly-physical-means", "tab:B-2", 96, "ols"],
    ["table-news-stationarity", "tab:news-level-stationarity", 96, "robustness"],
    ["table-primary-window-sensitivity", "tab:D-1", 97, "robustness"],
    ["table-matched-differences", "tab:6-8", 99, "did"],
    ["table-cme-price-matches", "tab:6-10", 100, "robustness"],
    ["table-contract-treatment-returns", "tab:ttf-contract-gains", 101, "robustness"],
    ["table-weekly-influence", "tab:weekly-influence", 104, "robustness"],
    ["table-hdd-timing", "tab:hdd-timing", 105, "robustness"],
    ["table-forecasts-without-generation", "tab:forecast-generation-omission", 106, "mean-forecasting"],
  ] as const) {
    const entry = coverage.find(c => c.id === id);
    assert.ok(entry, id);
    assert.equal(entry.tab, tab, id);
    assert.deepEqual(entry.origin, { latexLabel: label, pdfPage: page }, id);
  }
});
test("statistical blocks retain their published headings, values and observation identities", () => {
  for (const n of ["6.2", "6.4"]) {
    const { columns } = table(n).panels[0];
    assert.match(columns[2], /^Direct gap/);
    assert.match(columns[3], /^Centred gap/);
  }
  const [contrast, markets] = table("6.3").panels;
  assert.equal(contrast.columns[2], "95% projection interval");
  assert.equal(contrast.rows[0][2], "[-153.05, -12.79]");
  assert.equal(markets.columns[2], "Mean reference return");
  assert.deepEqual(markets.rows.map((r) => [r[0], r[2]]), [
    ["TTF", "0.843"], ["Henry Hub", "0.151"], ["NBP", "0.829"],
  ]);
  for (const [id, n] of [["7.4", 3], ["7.5", 2]] as const) {
    const rows = table(id).panels[0].rows;
    const ci = rows.filter((r) => r[0].endsWith(" · 95% confidence interval"));
    assert.equal(ci.length, n);
    for (const r of ci)
      assert.equal(r[0], rows[rows.indexOf(r) - 1][0] + " · 95% confidence interval");
  }
  const flow = table("4.5");
  assert.equal(flow.panels[0].columns[0], "Section");
  assert.equal(flow.panels[0].rows.length, 15);
  assert.equal(new Set(flow.panels[0].rows.map((r) => r[0])).size, 4);
  assert.match(flow.notes.join(" "), /match both endpoints/);
  assert.match(flow.notes.join(" "), /Section 5\.9\.1/);
  assert.doesNotMatch(flow.notes.join(" "), /Table B\.1/);
  assert.match(table("3.1").notes.join(" "), /Table A\.4 defines the physical increments.*Table B\.1 reports their sample means/);
  assert.deepEqual(table("B.1").panels[0].columns, ["Control and unit", "Mean"]);
  const weeklySample = coverage.find(c => c.id === "table-weekly-sample")!;
  assert.deepEqual(tableData(weeklySample).panels[0].rows, [["147", "147", "0"]]);
});
test("panel-specific inference, measurement units, citations and PDF locations survive transcription", () => {
  const [fit, hac] = table("7.3").panels;
  assert.match(fit.heading!, /147-week fits/);
  assert.deepEqual(fit.notes, []);
  assert.match(hac.heading!, /bandwidth sensitivity/);
  assert.match(hac.notes!.join(" "), /Only the bandwidth varies/);
  const robust = table("D.1").panels;
  assert.deepEqual(robust.map(p => p.rows.length), [12, 22, 6, 8, 2, 6]);
  const welch = robust[4];
  assert.match(welch.heading!, /Unequal-variance sensitivity/);
  assert.deepEqual(welch.columns, ["Hypothesis","Ref. n","Event n","Estimate","SE","df","95% interval","p"]);
  assert.deepEqual(welch.rows.map(r => [r[3], r[4], r[7]]), [["87.49","66.50","0.2296"],["83.26","63.35","0.2300"]]);
  const summary = table("8.1").notes.join(" ");
  assert.match(summary, /Assuming independent observations, the supplementary Welch tests for the mean-adjusted estimates/);
  assert.ok(summary.includes("p=" + welch.rows[0][7] + " for H1 and p=" + welch.rows[1][7] + " for H2 (Appendix Table D.1, Panel E)."));
  assert.match(table("D.2").panels[1].heading!, /Linear trends/);
  assert.match(table("8.1").notes.join(" "), /confidence intervals for H1 and H2.*projection intervals for H3 and H4.*exclude zero.*three and five.*include zero.*zero and one/);
  assert.match(table("2.1").notes.join(" "), /Rogge \(2024\).*Geyer-Klingeberg and Rathgeber \(2021\)/);
  assert.match(table("4.1").panels[0].rows[0][0], /n\.d\.-e/);
  const settings = table("C.1");
  assert.doesNotMatch(JSON.stringify(settings), /Equation \(21\)/);
  assert.match(settings.panels[0].rows.flat().join(" "), /\{0\.1, 0\.5, 0\.9, 1\.0\}/);
  assert.match(table("6.1").notes.join(" "), /Section 5\.7\.2/);
  assert.match(table("E.4").notes.join(" "), /break date of 24 February 2022.*on or after 7 March.*2018–2021 means/);
  for (const c of coverage.filter((c) => c.kind === "table"))
    assert.doesNotMatch(JSON.stringify(tableData(c)), /ref_yahoo_|app:supporting-data|eq:elastic|sec:|Table Table|enlargethispage/);
});
test("source coverage preserves affected forecast counts and price-unit guidance", () => {
  const [, origins] = table("A.3").panels;
  assert.match(origins.columns[0], /898/);
  assert.deepEqual(origins.rows, [
    ["Interpolation", "4", "3", "2", "5"],
    ["Adjustment for incomplete coverage", "574", "0", "0", "574"],
  ]);
  assert.match(table("A.5").panels[0].rows.at(-1)![3], /3\.819 CNY\/m³ does not imply a 381\.9% return/);
});
test("D.4 reconciles compounded abnormal gains with the three contract treatments", () => {
  const [daily, gains] = table("D.4").panels;
  assert.equal(daily.rows.length, 4);
  assert.match(daily.notes!.join(" "), /\+1\.3595/);
  assert.match(gains.columns[2], /Compounded abnormal gain \(%\)/);
  assert.match(gains.rows[0][0], /Equation \(19\)/);
  const prices = records("roll-prices");
  const change = prices.find(r => r.Date === "2022-02-28")!;
  assert.equal((100 * (Number(change.April_return) - Number(change.AuditedReturn))).toFixed(4), "1.3595");
  const observed = 100 * (Number(prices.at(-1)!.Yahoo_Close) / Number(prices[0].Yahoo_Close) - 1);
  assert.equal(observed.toFixed(2), "155.60");
  assert.equal(table("6.6").panels[0].rows[2][2], observed.toFixed(2));
  const estimates = records("roll-returns").filter(r => r.metric === "H1 TTF" && r.HAC_bandwidth_sessions === 3);
  assert.deepEqual(gains.rows.map(r => r.slice(1)), [
    ["87.49", "139.86"], ["88.85", "143.14"], ["88.12", "141.39"],
  ]);
  for (const [i, treatment] of ["Original Yahoo", "Single-roll replacement", "Fixed April event"].entries()) {
    const r = estimates.find(r => r["Contract treatment"] === treatment)!;
    const car = Number(r.estimate_log_pp), gain = 100 * Math.expm1(car / 100);
    assert.deepEqual(gains.rows[i].slice(1), [car.toFixed(2), gain.toFixed(2)]);
    assert.equal(Number(r.compounded_percent).toFixed(2), gain.toFixed(2));
  }
});
test("E.1 and E.3 use decimal logarithms while E.6 reports omitted-sample estimates in log pp", () => {
  for (const [n, count] of [["E.1", 18], ["E.3", 19]] as const) {
    const t = table(n);
    assert.match(t.title, /decimal log units/);
    assert.equal(t.panels[0].rows.length, count);
    assert.match(JSON.stringify(t), /relative to January/);
  }
  const [influence] = table("E.6").panels;
  assert.deepEqual(influence.rows[0], ["HDD range (log pp)", "-0.2569 to -0.1974", "-0.3192 to -0.1870"]);
  const hdd = records("influence-summary").filter(r => r.term === "HDD_L1");
  for (const [i, kind] of ["leave_one_week", "leave_one_quarter"].entries()) {
    const r = hdd.find(r => r.kind === kind)!;
    assert.ok(influence.columns[i + 1].includes(`${r.refits} checks`));
    const range = [r.min_estimate, r.max_estimate].map(x => Number(x).toFixed(4));
    assert.equal(influence.rows[0][i + 1], range.join(" to "));
  }
});
test("paired forecast comparisons retain 56-day intervals and generation sensitivity", () => {
  const [loss, paired] = table("F.1").panels;
  assert.deepEqual(loss.rows.map(row => row[1]), ["Benchmark", "None", "With news", "None", "With news"]);
  assert.match(table("F.1").notes.join(" "), /4 of 898.*2 of 898.*no crossings/);
  assert.match(paired.heading!, /56-day HAC/);
  assert.deepEqual(paired.rows, [
    ["Historical quantiles", "[0.9347, 2.3345]"],
    ["Forest without news", "[0.1804, 0.7527]"],
  ]);
  const [mean, quantile, improvement, generation] = table("F.3").panels;
  for (const forecast of [mean, quantile])
    assert.deepEqual(forecast.rows.map(row => row[0]), ["None", "With news"]);
  assert.deepEqual(improvement.rows, [
    ["Historical quantiles", "2.0039", "8.47", "[0.9811, 3.0268]", "[1.0879, 2.9199]"],
    ["Forest without news", "0.5874", "2.64", "[0.1068, 1.0681]", "[0.1552, 1.0197]"],
  ]);
  assert.deepEqual(generation.rows, [
    ["Wind and B11", "22.0107", "74.94", "68.06"],
    ["Neither", "21.6414", "75.84", "67.13"],
  ]);
});
test("raw source URLs and the saved EDA validation retain their release fingerprints", () => {
  const sources = read("sources.json");
  assert.equal(Object.keys(sources).length, 15);
  const benchmark = sources[bcomFile];
  assert.equal(benchmark.url, "https://masterthesisdata2026.blob.core.windows.net/thesis-data/" + bcomFile);
  assert.equal(benchmark.sha256, "2fd7ceb9ba52baaf69e0b15c7a0f9cd712a057b0fcc465a26ca2b20660cb3f2c");
  assert.equal(benchmark.variables[0].analysis, coverage.find(c => c.id === "table-bcom-market-model")?.route);
  assert.equal(datasets.length, 15);
  for (const d of datasets) {
    const raw = sources[d.file],
      url = new URL(raw.url);
    assert.equal(url.hostname, "masterthesisdata2026.blob.core.windows.net");
    assert.equal(url.search, "");
    assert.match(raw.sha256, /^[a-f0-9]{64}$/);
    const meta = raw.variables.find((v: { id: string }) => v.id === d.id);
    assert.ok(meta.archivedNotebook);
    assert.deepEqual(meta.relatedNotebooks, relatedEdaNotebooks(d.group === "Conflict news indicator" ? "news" : d.id));
    assert.ok(
      raw.variables.some(
        (v: { id: string; units: string }) =>
          v.id === d.id && v.units === d.unit,
      ),
    );
  }
  assert.ok(
    read("eda-notebooks.json").every(
      (n: { annualMeansMatchFinalSeries: boolean }) =>
        n.annualMeansMatchFinalSeries,
    ),
  );
  assert.equal(read("eda-notebooks.json").length, 12);
});
test("reported event estimates, reference sensitivity and historical comparison agree with the manuscript", () => {
  const h = records("hac-h1").filter((r) => r.estimation === "main");
  assert.deepEqual(
    h.map((r) => r.HAC_bandwidth_sessions),
    [0, 1, 3, 5],
  );
  assert.equal(new Set(h.map((r) => r.estimate_log_pp)).size, 1);
  const primary = h.find((r) => r.HAC_bandwidth_sessions === 3)!;
  assert.equal(Number(primary.estimate_log_pp).toFixed(2), "87.49");
  assert.equal(Number(primary.CI_low_log_pp).toFixed(2), "24.68");
  assert.equal(Number(primary.CI_high_log_pp).toFixed(2), "150.29");
  assert.equal(Number(records("headlines")[1].Estimate).toFixed(2), "83.26");
  assert.deepEqual(records("headlines").slice(0, 2).map(row => row.Link), [
    "/analysis/event-study?result=table-primary-market-returns#results",
    "/analysis/benchmarks?result=table-matched-gas-returns#results",
  ]);
  const gaps = records("storage-reference").map((r) => Number(r.StorageGap));
  assert.equal(gaps.length, 52);
  assert.equal(Math.min(...gaps).toFixed(2), "-20.16");
  assert.equal(Math.max(...gaps).toFixed(2), "11.24");
});
test("pooled model comparisons preserve the common dates and published news result", () => {
  const mean = records("mean-scores").filter((r) => r.period === "All");
  for (const model of ["OLS", "ElasticNet", "RandomForest"]) {
    const modelSet = mean.filter((r) => r.model === model);
    assert.deepEqual(new Set(modelSet.map(r => r.variant)), new Set(["NoNews", "AllMediaNews"]));
    for (const r of modelSet) assert.equal(r.n, 898);
    const a = modelSet.find((r) => r.variant === "NoNews")!,
      b = modelSet.find((r) => r.variant === "AllMediaNews")!;
    assert.ok(Number(b.RMSE) >= Number(a.RMSE));
  }
  const intervals = records("intervals");
  const pooled = intervals.find(
    (r) =>
      r.period === "All" && r.model === "QRF" && r.variant === "AllMediaNews",
  )!;
  assert.equal(pooled.n, 898);
  assert.equal((100 * Number(pooled.coverage)).toFixed(2), "74.94");
  const single = intervals.find(
    (r) =>
      r.period === 2021 && r.model === "QRF" && r.variant === "AllMediaNews",
  )!;
  assert.equal(single.n, 240);
  assert.equal(Number(single.coverage), 0.65);
});
