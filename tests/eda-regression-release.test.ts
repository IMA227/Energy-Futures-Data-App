import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { compareNews } from "../lib/news-comparison";
import type { Cell, Frame, Result } from "../lib/types";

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
    ["weekly-coefs", 300, "Y_L1", "0.0873"],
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

test("saved notebook sample definitions remain distinct from final model diagnostics", () => {
  const diagnostics = release.filter(r => r.title.startsWith("Serial dependence in the input series"));
  assert.equal(diagnostics.length, 12);
  assert.ok(diagnostics.every(r => r.kind.startsWith("Saved notebook EDA") && r.note.includes("Table 7.2")));
  assert.match(get("nb-jkm-9-2").note, /1,760 provider-row returns.*1,695 thesis-eligible returns/);
  assert.match(get("nb-ttf-11-1").note, /148.*147/);
  assert.match(get("nb-wind-9-0").note, /348.*365.*93/);
});

test("Figure G.1 aligns the two distinct sources and screens each complete week", () => {
  const all: Frame = { title: "All", kind: "Thesis result", note: "", unit: "%", source: "all", sha256: "a", columns: ["Date","Value","queried_days"], rows: [["2022-02-14",1,7],["2022-02-21",10,7],["2022-02-28",2,3]] };
  const panel: Frame = { ...all, source: "panel", sha256: "b", rows: [["2022-02-14",null,6],["2022-02-21",20,7],["2022-02-28",3,2]] };
  const result = compareNews("news-comparison-weekly", all, panel);
  assert.deepEqual(result.rows, [["2022-02-14",1,null],["2022-02-21",10,20]]);
  assert.deepEqual(result.chart?.ys, ["All eligible GDELT WEB sources","Selected newspaper panel"]);
  assert.match(result.note, /21 February/);
  assert.equal(result.source, "all (SHA-256 a) | panel (SHA-256 b)");
});
