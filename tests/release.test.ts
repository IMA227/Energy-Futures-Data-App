import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { bcomFile, datasets, relatedEdaNotebooks } from "../lib/eda";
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
test("all manuscript exhibits have a verified route, source and underlying panel", () => {
  const m = read("manuscript.json"),
    views = read("figure-views.json");
  assert.equal(m.pages, 121);
  assert.equal(
    m.sha256,
    "d5668a0015e3f83b711e1774f32a641d85d52a9c323822c89e58f4f252529f07",
  );
  assert.equal(m.numberedFigures, 20);
  assert.equal(m.numberedTables, 56);
  assert.equal(coverage.filter((c) => c.kind === "figure").length, m.numberedFigures);
  assert.equal(
    coverage.filter((c) => c.kind === "table" && c.number !== "notation")
      .length,
    m.numberedTables + 1, // Table E.7 was added in the revised manuscript.
  );
  assert.equal(coverage.length, 78);
  assert.equal(new Set(coverage.map(c => c.id)).size, coverage.length);
  assert.equal(new Set(coverage.map(c => c.origin.latexLabel)).size, coverage.length);
  let panels = 0, rows = 0;
  const ids = new Set([
    "method",
    "news-comparison-daily",
    "news-comparison-weekly",
    ...datasets.map((d) => "raw-" + d.id),
    ...releases.map((r) => r.id),
  ]);
  for (const c of coverage) {
    assert.ok(c.origin.pdfPage && c.origin.pdfPage <= m.pages);
    assert.equal(c.route, `/analysis/${c.tab}?result=${c.id}`);
    if (c.kind === "figure") {
      assert.ok(
        views[c.view].every((id: string) => ids.has(id)),
        c.id,
      );
      continue;
    }
    const t = table(c.number);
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
  assert.equal(panels, 80);
  assert.equal(rows, 474);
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
function table(number: string): PrintedTable {
  const entry = coverage.find((c) => c.kind === "table" && c.number === number);
  assert.ok(entry, number);
  return contexts[entry.id] ?? payload(entry.blob!);
}
test("Table D.6 keeps both BCOM models and all four bandwidths per hypothesis", () => {
  const entry = coverage.find(c => c.id === "table-d-6")!;
  assert.equal(entry.tab, "robustness");
  assert.equal(entry.origin.latexLabel, "tab:bcom-market-model");
  assert.equal(entry.origin.pdfPage, 111);
  const { panels: [models, estimates], notes } = table("D.6");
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

test("event endpoints and weekly HDD timing match Tables D.2 F and E.7", () => {
  const panel = table("D.2").panels[5];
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
test("the December manuscript maps new and renumbered exhibits to their source labels", () => {
  for (const [id, label, page, tab] of [
    ["table-d-5", "tab:ttf-contract-gains", 110, "robustness"],
    ["table-e-6", "tab:weekly-influence", 115, "robustness"],
    ["table-e-7", "tab:hdd-timing", 109, "robustness"],
    ["figure-g-1", "fig:news-source-comparison", 119, "eda"],
    ["table-g-1", "tab:news-source-statistics", 119, "eda"],
    ["table-g-2", "tab:panel-reg", 120, "ols"],
    ["table-g-3", "tab:panel-forecasts", 121, "mean-forecasting"],
    ["figure-g-2", "fig:panel-annual-r2", 121, "mean-forecasting"],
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
  const [point, distribution, crossings] = table("G.3").panels;
  assert.deepEqual(point.columns, ["Method", "RMSE", "MAE", "Out-of-sample R²"]);
  assert.equal(point.rows.length, 3);
  assert.deepEqual(distribution.columns, ["Method", "Coverage (%)", "Mean width", "Interval score"]);
  assert.deepEqual(distribution.rows, [
    ["Linear quantile regression", "75.50", "12.9197", "22.0703"],
    ["Quantile regression forest", "74.72", "11.8302", "22.1850"],
  ]);
  assert.deepEqual(crossings.rows, [
    ["None", "898", "4", "0"],
    ["Newspaper panel", "898", "2", "0"],
    ["All media", "898", "2", "0"],
    ["Total", "2,694", "8", "0"],
  ]);
  const [fits] = table("G.2").panels;
  assert.deepEqual(fits.rows[0].filter((_, i) => i === 2 || i === 4), ["0.0734", "0.2423"]);
  assert.deepEqual(fits.rows.slice(-6)[0], ["Observations", "1,649", "", "147", ""]);
  assert.ok(fits.rows.slice(-6).every((r) => r[2] === "" && r[4] === ""));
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
});
test("panel-specific inference, measurement units, citations and PDF locations survive transcription", () => {
  const [fit, hac] = table("7.3").panels;
  assert.match(fit.heading!, /147-week fits/);
  assert.deepEqual(fit.notes, []);
  assert.match(hac.heading!, /bandwidth sensitivity/);
  assert.match(hac.notes!.join(" "), /Only the bandwidth varies/);
  const robust = table("D.2").panels;
  assert.deepEqual(robust.map(p => p.rows.length), [12, 22, 6, 8, 2, 6]);
  const welch = robust[4];
  assert.match(welch.heading!, /Unequal-variance sensitivity/);
  assert.deepEqual(welch.columns, ["Hypothesis","Ref. n","Event n","Estimate","SE","df","95% interval","p"]);
  assert.deepEqual(welch.rows.map(r => [r[3], r[4], r[7]]), [["87.49","66.50","0.2296"],["83.26","63.35","0.2300"]]);
  const summary = table("8.1").notes.join(" ");
  assert.match(summary, /Assuming independent observations, the supplementary Welch tests for the mean-adjusted estimates/);
  assert.ok(summary.includes("p=" + welch.rows[0][7] + " for H1 and p=" + welch.rows[1][7] + " for H2 (Appendix Table D.2, Panel E)."));
  assert.match(table("D.3").panels[1].heading!, /Linear trends/);
  assert.match(table("8.1").notes.join(" "), /confidence intervals for H1 and H2.*projection intervals for H3 and H4.*exclude zero.*three and five.*include zero.*zero and one/);
  assert.match(table("2.1").notes.join(" "), /Rogge \(2024\).*Geyer-Klingeberg and Rathgeber \(2021\)/);
  assert.match(table("4.1").panels[0].rows[0][0], /n\.d\.-e/);
  const settings = table("C.1");
  assert.doesNotMatch(JSON.stringify(settings), /Equation \(21\)/);
  assert.match(settings.panels[0].rows.flat().join(" "), /\{0\.1, 0\.5, 0\.9, 1\.0\}/);
  assert.match(table("6.1").notes.join(" "), /Section 5\.7\.2/);
  assert.match(table("E.4").notes.join(" "), /break date of 24 February 2022.*on or after 7 March.*2018–2021 means/);
  assert.equal(coverage.find((c) => c.id === "table-a-6")?.origin.pdfPage, 102);
  assert.equal(coverage.find((c) => c.id === "table-8-1")?.origin.pdfPage, 79);
  for (const c of coverage.filter((c) => c.kind === "table"))
    assert.doesNotMatch(JSON.stringify(table(c.number)), /ref_yahoo_|app:supporting-data|eq:elastic|sec:|Table Table|enlargethispage/);
});
test("source coverage distinguishes outlet days, affected forecasts and news shares", () => {
  const [outlets, joint] = table("A.3").panels;
  assert.equal(outlets.rows.length, 6);
  assert.deepEqual(joint.rows, [
    ["2018–2024", "All 12 outlets on 398 days"],
    ["2022", "Eight outlets on 357 days and seven on the remaining eight days"],
  ]);
  const [, origins] = table("A.5").panels;
  assert.match(origins.columns[0], /898/);
  assert.deepEqual(origins.rows, [
    ["Interpolation", "4", "3", "2", "5"],
    ["Adjustment for incomplete coverage", "574", "0", "0", "574"],
  ]);
  assert.match(table("A.7").panels[0].rows.at(-1)![3], /3\.819 CNY\/m³ does not imply a 381\.9% return/);
  const [shares, correlations] = table("G.1").panels;
  assert.deepEqual(shares.rows, [
    ["Newspaper panel", "3,513,346", "53,134", "1.5123", "27.7607"],
    ["All media", "959,716,007", "13,002,709", "1.3548", "14.5017"],
  ]);
  assert.deepEqual(correlations.rows, [["Between sources", "0.9779", "0.5476", "0.9929", "0.9221"]]);
});
test("D.5 reconciles compounded abnormal gains with the three contract treatments", () => {
  const [daily, gains] = table("D.5").panels;
  assert.equal(daily.rows.length, 4);
  assert.match(daily.notes!.join(" "), /\+1\.3595/);
  assert.match(gains.columns[2], /Compounded abnormal gain \(%\)/);
  assert.match(gains.rows[0][0], /Equation \(20\)/);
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
  assert.equal(loss.rows.length, 7);
  assert.match(paired.heading!, /56-day HAC/);
  assert.deepEqual(paired.rows, [
    ["Historical quantiles", "[0.9347, 2.3345]"],
    ["Forest without news", "[0.1804, 0.7527]"],
  ]);
  const [, , improvement, generation] = table("F.4").panels;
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
  assert.equal(Object.keys(sources).length, 17);
  const benchmark = sources[bcomFile];
  assert.equal(benchmark.url, "https://masterthesisdata2026.blob.core.windows.net/thesis-data/" + bcomFile);
  assert.equal(benchmark.sha256, "2fd7ceb9ba52baaf69e0b15c7a0f9cd712a057b0fcc465a26ca2b20660cb3f2c");
  assert.equal(benchmark.variables[0].analysis, coverage.find(c => c.id === "table-d-6")?.route);
  assert.equal(datasets.length, 17);
  for (const d of datasets) {
    const raw = sources[d.file],
      url = new URL(raw.url);
    assert.equal(url.hostname, "masterthesisdata2026.blob.core.windows.net");
    assert.equal(url.search, "");
    assert.match(raw.sha256, /^[a-f0-9]{64}$/);
    const meta = raw.variables.find((v: { id: string }) => v.id === d.id);
    assert.ok(meta.archivedNotebook);
    assert.deepEqual(meta.relatedNotebooks, relatedEdaNotebooks(d.group === "News indicators" ? "news" : d.id));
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
  const gaps = records("storage-reference").map((r) => Number(r.StorageGap));
  assert.equal(gaps.length, 52);
  assert.equal(Math.min(...gaps).toFixed(2), "-20.16");
  assert.equal(Math.max(...gaps).toFixed(2), "11.24");
});
test("pooled model comparisons preserve the common dates and published news result", () => {
  const mean = records("mean-scores").filter((r) => r.period === "All");
  for (const model of ["OLS", "ElasticNet", "RandomForest"]) {
    const modelSet = mean.filter((r) => r.model === model);
    for (const r of modelSet) assert.equal(r.n, 898);
    const a = modelSet.find((r) => r.variant === "NoNews")!,
      b = modelSet.find((r) => r.variant === "AllMediaNews")!,
      p = modelSet.find((r) => r.variant === "PanelNews")!;
    assert.ok(
      Number(b.RMSE) >= Number(a.RMSE) && Number(p.RMSE) >= Number(a.RMSE),
    );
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
