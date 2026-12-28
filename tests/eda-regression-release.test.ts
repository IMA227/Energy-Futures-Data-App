import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { datasets } from "../lib/eda";
import { newsLabel, prettify, type Cell, type Result } from "../lib/types";

const release: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
function get(id: string) {
  const entry = release.find(r => r.id === id);
  assert.ok(entry, id);
  return entry;
}
function records(id: string): Record<string, Cell>[] {
  const data = JSON.parse(gunzipSync(readFileSync("data/releases/" + get(id).blob.file)).toString());
  return data.rows.map((r: Cell[]) => Object.fromEntries(data.columns.map((k: string, i: number) => [k, r[i]])));
}

test("Table E.4 keeps dimensionless persistence and one copy of each coefficient", () => {
  for (const [id, count, term, expected] of [
    ["daily-coefs", 246, "Return_lag1", "0.0178"],
    ["weekly-coefs", 318, "Y_L1", "0.0873"],
  ] as const) {
    const rows = records(id);
    assert.equal(rows.length, count);
    assert.equal(new Set(rows.map(r => JSON.stringify([r.model, r.term]))).size, count);
    const lag = rows.find(r => r.term === term);
    assert.ok(lag);
    assert.equal(Number(lag.coefficient).toFixed(4), expected);
    assert.match(String(lag["Coefficient unit"]), /dimensionless/);
  }
  const fit = records("fit");
  assert.equal(Number(fit.find(r => r.model === "D0")?.residual_RMSE).toFixed(4), "5.1614");
  assert.equal(Number(fit.find(r => r.model === "W0")?.residual_RMSE).toFixed(4), "9.0668");
  assert.match(String(records("weekly-coefs").find(r => r.model === "weekly_common_no_seasonality")?.["Specification detail"]), /omitted/);
  assert.match(String(records("weekly-coefs").find(r => r.model === "weekly_current_weather_generation")?.["Specification detail"]), /Current-week/);
});

test("Table E.7 changes only HDD timing on the common weekly sample", () => {
  const rows = records("weekly-coefs");
  const terms = (model: string) => rows.filter(r => r.model === model).map(r => r.term);
  const isolated = "weekly_current_HDD_only";
  assert.deepEqual(terms(isolated), terms("weekly_robust_common_baseline").map(t => t === "HDD_L1" ? "HDD" : t));
  assert.equal(terms(isolated).length, 18);
  const hdd = rows.find(r => r.model === isolated && r.term === "HDD");
  assert.ok(hdd);
  assert.match(String(hdd["Specification detail"]), /135 common weeks/);
  assert.deepEqual(
    ["coefficient", "HAC_SE", "CI_low", "CI_high", "p_two_sided"].map(k => Number(hdd[k]).toFixed(4)),
    ["0.0778", "0.0864", "-0.0915", "0.2471", "0.3680"],
  );
});

test("saved notebook sample definitions remain distinct from final model diagnostics", () => {
  const diagnostics = release.filter(r => r.title.startsWith("Serial dependence in the input series"));
  assert.equal(diagnostics.length, 12);
  assert.ok(diagnostics.every(r => r.kind.startsWith("Saved notebook EDA") && r.note.includes("Table 7.2")));
  assert.match(get("nb-jkm-9-2").note, /1,760 provider-row returns.*1,695 thesis-eligible returns/);
  assert.match(get("nb-ttf-11-1").note, /148.*147/);
  const wind = release.filter(r => r.id.startsWith("nb-wind-"));
  assert.equal(wind.length, 18);
  for (const { id, note } of wind) {
    for (const count of [348, 365, 93, 147])
      assert.match(note, new RegExp(`\\b${count}\\b`), id);
    assert.doesNotMatch(note, /fitted weekly model has 365/i, id);
  }
});

test("mixed-unit releases distinguish decimal log returns, percentages, fractions and log pp", () => {
  for (const id of ["matching", "matching-references"])
    assert.equal(get(id).units?.estimate, "decimal log return", id);
  const roll = get("roll-prices").units!;
  for (const key of ["Yahoo_Close", "March_SET", "April_SET"])
    assert.equal(roll[key], "EUR/MWh", key);
  for (const key of ["AuditedReturn", "April_return"])
    assert.equal(roll[key], "decimal log return", key);
  for (const id of ["event-estimates", "short-references", "roll-returns"]) {
    assert.equal(get(id).units?.compounded_percent, "%", id);
    assert.match(get(id).note, /compounded abnormal gain/i, id);
  }
  for (const id of ["calibration", "generation-calibration"]) {
    const units = get(id).units!;
    assert.equal(units.coverage_pct, "% of observed returns", id);
    for (const key of ["interval_score", "mean_width", "miss_penalty"])
      assert.equal(units[key], "log percentage points", id + " " + key);
  }
  assert.equal(get("interval-generation").units?.coverage, "fraction of observed returns");
  assert.equal(get("influence-summary").unit, "log pp per model increment");
});

test("Daily and weekly news comparisons retain the conflict news indicator and common samples", () => {
  const news = datasets.filter(d => d.group === "Conflict news indicator");
  assert.deepEqual(news.map(d => d.name), ["Conflict-news share · daily", "Conflict-news share · weekly"]);
  assert.equal(newsLabel("AllMedia", "nb-news-annual-shares"), "Conflict news indicator");
  assert.equal(newsLabel("AllMedia", "calibration"), "With news");
  assert.equal(prettify("OLS · AllMediaNews"), "OLS · With news");
  assert.equal(prettify("OLS · NoNews"), "OLS · No news");
  assert.equal(newsLabel("AllMedia_score"), "With news · score");
  assert.equal(newsLabel("NoNews_score"), "No news · score");
  assert.deepEqual(news.map(d => [d.id, d.file]), [
    ["media", "daily_all_media_no_Panel_2018-01-01_2024-12-31.csv"],
    ["media-week", "weekly_all_media_no_Panel_2018-01-01_2024-12-31.csv"],
  ]);
  assert.deepEqual(records("fit").map(r => [r.model, Number(r.n)]), [
    ["D0", 1649], ["DAll", 1649], ["W0", 147], ["WAll", 147],
  ]);
  const terms = records("news-models-coefs").filter(r => String(r.term).startsWith("News"));
  assert.deepEqual(terms.map(r => prettify(String(r.term))), ["Conflict-news share", "Lagged conflict-news share"]);
  assert.deepEqual(terms.map(r => [r.model, r.term, Number(r.coefficient).toFixed(4)]), [
    ["DAll", "NewsAllMediaShare", "-0.3191"],
    ["WAll", "NewsAllMediaShare_L1", "-1.9323"],
  ]);
});
