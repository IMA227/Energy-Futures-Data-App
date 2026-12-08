import test from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";
import {
  intervalScore,
  didChange,
  marketFrame,
  summaryFrame,
} from "../lib/analytics";
import { chartData, visibleObservations } from "../lib/chart-data";
import { sourceDate } from "../lib/source-date";
import { createDownload, csvCell } from "../lib/export";
import type { Frame } from "../lib/types";
const frame: Frame = {
  title: "Test observations",
  unit: "EUR/MWh",
  source: "Unit test fixture",
  note: "Illustrative inputs",
  kind: "Illustrative scenario",
  columns: ["Date", "Value", "Interval eligible"],
  rows: [
    ["2022-01-10", 100, "No"],
    ["2022-01-11", 110, "Yes"],
    ["2022-01-13", 121, "No"],
    ["2022-01-14", -4, "No"],
  ],
  chart: { x: "Date", ys: ["Value"] },
};
test("price levels retain invalid endpoints while return arithmetic respects eligibility", () => {
  const percent = marketFrame(frame, "Ordinary change"),
    log = marketFrame(frame, "Log return");
  assert.ok(Math.abs(Number(percent.rows[1][1]) - 10) < 1e-10);
  assert.ok(Math.abs(Number(log.rows[1][1]) - 100 * Math.log(1.1)) < 1e-10);
  assert.equal(log.rows[2][1], null);
  assert.equal(log.rows[3][1], null);
  assert.equal(marketFrame(frame, "Indexed level").rows[0][1], 100);
  assert.deepEqual(
    summaryFrame(frame, "Monthly means", "2022-01-11", "2022-01-13").rows,
    [["2022-01", 115.5, 2, 0]],
  );
});
test("source dates accept the AGSI month/day/year convention and Excel serials", () => {
  assert.equal(sourceDate("1/2/2018"), "2018-01-02");
  assert.equal(sourceDate("12/31/2024"), "2024-12-31");
  assert.equal(sourceDate("44570"), "2022-01-09");
  assert.equal(sourceDate("2022-02-24T00:00:00"), "2022-02-24");
  assert.throws(() => sourceDate("13/31/2024"));
});
test("DiD and interval scores respond symmetrically to hypothetical changes", () => {
  assert.equal(didChange(1, 12, 0.5, 2), 9.5);
  assert.equal(didChange(1, 3, 8, 10), 0);
  assert.equal(intervalScore(-5, 5, 0), 10);
  assert.equal(intervalScore(-5, 5, 8), 40);
  assert.equal(intervalScore(-5, 5, -8), 40);
});
test("chart legend and zoom retain the exact visible cells across overlapping model specifications", () => {
  const f: Frame = {
    ...frame,
    columns: ["Date", "Model", "Estimate", "Limit"],
    rows: [
      ["A", "One", 1, 2],
      ["A", "Two", 3, 4],
      ["B", "One", 5, 6],
      ["B", "Two", 7, 8],
    ],
    filters: ["Model"],
    chart: { x: "Date", ys: ["Estimate", "Limit"] },
  };
  const p = chartData(f, f.rows)!;
  assert.equal(p.series.length, 4);
  assert.deepEqual(
    p.series.find((s) => s.name === "Two · Estimate")?.values,
    [3, 7],
  );
  assert.deepEqual(
    visibleObservations(f, f.rows, p, ["A"], ["One · Estimate", "Two · Limit"]),
    [
      ["A", "One", null, 2],
      ["A", "Two", 3, null],
    ],
  );
  assert.deepEqual(
    visibleObservations(
      f,
      f.rows,
      p,
      null,
      p.series.map((s) => s.name),
    ),
    [],
  );
});
test("Excel and CSV carry observations, numeric types, dates, selection and units", async () => {
  const csv = await createDownload(
    "csv",
    frame,
    frame.rows.slice(1, 2),
    "one date",
  );
  assert.match(await csv.blob.text(), /2022-01-11/);
  assert.doesNotMatch(await csv.blob.text(), /2022-01-13/);
  assert.equal(csvCell("=2+2"), '"\'=2+2"');
  const f = await createDownload(
    "xlsx",
    frame,
    frame.rows.slice(1, 2),
    "one date",
  );
  const files = unzipSync(new Uint8Array(await f.blob.arrayBuffer()));
  const xml = (name: string) => strFromU8(files[name]);
  const worksheet = new XMLParser({ ignoreAttributes: false }).parse(
    xml("xl/worksheets/sheet1.xml"),
  ).worksheet;
  assert.equal(worksheet.sheetData.row.length, 2);
  const values = worksheet.sheetData.row[1].c;
  assert.equal(
    values.find((c: Record<string, unknown>) => c["@_r"] === "B2").v,
    110,
  );
  assert.equal(
    values.find((c: Record<string, unknown>) => c["@_r"] === "A2").v,
    (Date.parse("2022-01-11") - Date.UTC(1899, 11, 30)) / 86400000,
  );
  assert.match(xml("xl/workbook.xml"), /name="Metadata"/);
  assert.match(xml("xl/styles.xml"), /yyyy-mm-dd/);
});
