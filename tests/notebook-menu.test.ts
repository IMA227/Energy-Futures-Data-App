import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Scenario from "../components/Scenarios";
import { annualSubsets, notebookChoices } from "../lib/notebook-menu";
import type { Frame, Result } from "../lib/types";

const release: Result[] = JSON.parse(readFileSync("data/results.json", "utf8"));
const saved = release.filter(r => r.group.startsWith("Notebook · "));
const groups = [...new Set(saved.map(r => r.group))];
const menus = groups.map(group => notebookChoices(saved.filter(r => r.group === group)));

function payload(id: string): Pick<Frame, "columns" | "rows"> {
  const record = saved.find(r => r.id === id);
  assert.ok(record, id);
  return JSON.parse(gunzipSync(readFileSync("data/releases/" + record.blob.file)).toString());
}

test("each hidden annual comparison is fully reproduced by the retained table", () => {
  for (const [subset, full] of Object.entries(annualSubsets)) {
    const source = payload(full);
    const reduced = payload(subset);
    const fields = reduced.columns.map(k => source.columns.indexOf(k));
    assert.ok(fields.every(i => i >= 0));
    assert.deepEqual(source.rows.map(row => fields.map(i => row[i])), reduced.rows);
  }
});

test("saved analyses keep all distinct results and remove previews from selectors", () => {
  const ids = menus.flat().flatMap(c => c.variants.map(v => v.id));
  const expected = saved.filter(r =>
    !/^(First |Last |Final twelve |Boundary observations)/.test(r.title) &&
    !(r.id in annualSubsets)
  );
  assert.deepEqual(ids.sort(), expected.map(r => r.id).sort());
  for (const menu of menus) {
    assert.equal(new Set(menu.map(c => c.title)).size, menu.length);
    for (const { variants } of menu) {
      assert.equal(new Set(variants.map(v => v.title)).size, variants.length);
      assert.ok(variants.every(v => !v.label.startsWith("nb-")));
    }
  }
  const periods = menus.flat().filter(c => c.title === "Period comparisons");
  assert.equal(periods.length, 12);
  for (const choice of periods) {
    assert.equal(choice.selector, "Frequency");
    const [daily, weekly] = choice.variants;
    assert.equal(daily.label, "Daily");
    assert.equal(weekly.label, "Weekly · complete weeks");
    assert.match(String(payload(weekly.id).rows[0][1]), /complete weeks/);
  }
});

test("the price example calculates both returns and retains the data exports", () => {
  const html = renderToStaticMarkup(createElement(Scenario, { tab: "eda" }));
  assert.match(html, /30\.00%/);
  assert.match(html, /26\.24 log pp/);
  assert.match(html, /<table>/);
  assert.match(html, /↓ CSV/);
  assert.match(html, /↓ Excel/);
  assert.doesNotMatch(html, />Chart<|Preparing chart/);
});

test("each educational lab presents a single scenario heading and reset", () => {
  for (const tab of ["eda", "benchmarks", "did", "mean-forecasting", "quantile-forecasting"]) {
    const html = renderToStaticMarkup(createElement(Scenario, { tab }));
    assert.equal(html.match(/<h3>/g)?.length, 1, tab);
    assert.equal(html.match(/>Illustrative scenario</g)?.length, 1, tab);
    assert.equal(html.match(/>Reset (scenario|view)/g)?.length, 1, tab);
  }
});
