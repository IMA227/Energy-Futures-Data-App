import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { datasets } from "../lib/eda";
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
  assert.equal(m.pages, 123);
  assert.equal(
    m.sha256,
    "cd9a546e9da2481c89371803bb46616c97487fd5877f1965cc6eeede31225acc",
  );
  assert.equal(coverage.filter((c) => c.kind === "figure").length, 20);
  assert.equal(
    coverage.filter((c) => c.kind === "table" && c.number !== "notation")
      .length,
    52,
  );
  assert.equal(coverage.length, 73);
  assert.equal(
    coverage.reduce((n, c) => n + (c.panels ?? 0), 0),
    65,
  );
  const ids = new Set([
    "method",
    "news-comparison-daily",
    "news-comparison-weekly",
    ...datasets.map((d) => "raw-" + d.id),
    ...releases.map((r) => r.id),
  ]);
  for (const c of coverage) {
    assert.ok(c.origin.pdfPage && c.origin.pdfPage <= m.pages);
    assert.match(c.route, /^\/analysis\//);
    if (c.kind === "figure") {
      assert.ok(
        views[c.view].every((id: string) => ids.has(id)),
        c.id,
      );
      continue;
    }
    const t = contexts[c.id] ?? payload(c.blob!);
    assert.equal(t.panels.length, c.panels, c.id);
    for (const p of t.panels) {
      assert.ok(p.rows.length > 0 && p.columns.length > 1);
      assert.ok(p.rows.every((r: Cell[]) => r.length === p.columns.length));
      assert.doesNotMatch(JSON.stringify(p), /\\\\[a-zA-Z]+/);
    }
  }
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
test("statistical blocks retain their published headings, values and observation identities", () => {
  const [contrast, markets] = table("6.3").panels;
  assert.equal(contrast.columns[2], "95% projection interval");
  assert.equal(contrast.rows[0][2], "[-153.05, -12.79]");
  assert.equal(markets.columns[2], "Mean reference return");
  assert.deepEqual(markets.rows.map((r) => [r[0], r[2]]), [
    ["TTF", "0.843"], ["Henry Hub", "0.151"], ["NBP", "0.829"],
  ]);
  const [point, distribution] = table("G.2").panels;
  assert.deepEqual(point.columns, ["Method", "RMSE", "MAE", "Out-of-sample R²"]);
  assert.equal(point.rows.length, 3);
  assert.deepEqual(distribution.columns, ["Method", "Coverage (%)", "Mean width", "Interval score"]);
  assert.deepEqual(distribution.rows, [
    ["Linear quantile regression", "75.50", "12.9197", "22.0703"],
    ["Quantile regression forest", "74.72", "11.8302", "22.1850"],
  ]);
  const [fits] = table("G.1").panels;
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
});
test("panel-specific inference, measurement units, citations and PDF locations survive transcription", () => {
  const [fit, hac] = table("7.3").panels;
  assert.match(fit.heading!, /147-week fits/);
  assert.deepEqual(fit.notes, []);
  assert.match(hac.heading!, /bandwidth sensitivity/);
  assert.match(hac.notes!.join(" "), /Only the bandwidth varies/);
  const robust = table("D.2").panels;
  assert.match(robust[0].notes!.join(" "), /Section 5\.7\.2/);
  assert.doesNotMatch(robust[0].notes!.join(" "), /All rows use three-session/);
  assert.match(robust[1].notes!.join(" "), /All rows use three-session/);
  const welch = robust[4];
  assert.match(welch.heading!, /Unequal-variance sensitivity/);
  assert.deepEqual(welch.columns, ["Hypothesis","Ref. n","Event n","Estimate","SE","df","95% interval","p"]);
  assert.deepEqual(welch.rows.map(r => [r[3], r[4], r[7]]), [["87.49","66.50","0.2296"],["83.26","63.35","0.2300"]]);
  assert.match(welch.notes!.join(" "), /estimated t degrees of freedom/);
  assert.match(table("D.3").panels[1].heading!, /Linear trends/);
  assert.match(table("D.4").notes.join(" "), /EUR\/MWh.*CME SPAN.*unrounded Yahoo/);
  assert.match(table("2.1").notes.join(" "), /Rogge \(2024\).*Geyer-Klingeberg and Rathgeber \(2021\)/);
  assert.match(table("4.1").panels[0].rows[0][0], /n\.d\.-e/);
  const settings = table("C.1");
  assert.match(settings.notes.join(" "), /Equation \(21\)\. Appendix A/);
  assert.match(settings.panels[0].rows.flat().join(" "), /\{0\.1, 0\.5, 0\.9, 1\.0\}/);
  assert.match(table("6.1").notes.join(" "), /Section 5\.7\.2/);
  assert.match(table("E.4").notes.join(" "), /Section 5\.6/);
  assert.equal(coverage.find((c) => c.id === "table-a-6")?.origin.pdfPage, 102);
  for (const c of coverage.filter((c) => c.kind === "table"))
    assert.doesNotMatch(JSON.stringify(table(c.number)), /ref_yahoo_|app:supporting-data|eq:elastic|sec:|Table Table|enlargethispage/);
});
test("raw source URLs and the saved EDA validation retain their release fingerprints", () => {
  const sources = read("sources.json");
  assert.equal(Object.keys(sources).length, 16);
  assert.equal(datasets.length, 17);
  for (const d of datasets) {
    const raw = sources[d.file],
      url = new URL(raw.url);
    assert.equal(url.hostname, "masterthesisdata2026.blob.core.windows.net");
    assert.equal(url.search, "");
    assert.match(raw.sha256, /^[a-f0-9]{64}$/);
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
