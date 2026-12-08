import assert from "node:assert/strict";
import Papa from "papaparse";
import { strFromU8, unzipSync } from "fflate";
import { datasets } from "../lib/eda";
import { createDownload } from "../lib/export";
import { rawFrame } from "../lib/raw";
import { newsComparisons, isNewsComparison } from "../lib/news-comparison";
import { newsFrame } from "../lib/news-data";
import { coverage, outputFrame, results } from "../lib/results";
import type { Frame } from "../lib/types";

async function verifyExports(frame: Frame | null, label: string) {
  assert.ok(frame, label);
  assert.ok(frame.sha256, label);
  const csv = await createDownload("csv", frame, frame.rows, "Complete dataset");
  const parsed = Papa.parse<string[]>(await csv.blob.text(), { skipEmptyLines: true });
  assert.equal(parsed.errors.length, 0, label);
  assert.deepEqual(parsed.data[0].slice(0, frame.columns.length), frame.columns, label);
  assert.equal(parsed.data.length, frame.rows.length + 1, label);
  const digest = parsed.data[0].indexOf("metadata.SHA-256");
  assert.ok(digest >= 0, label);
  if (frame.rows.length) assert.equal(parsed.data[1][digest], frame.sha256, label);

  const workbook = await createDownload("xlsx", frame, frame.rows, "Complete dataset");
  const sheet = "xl/worksheets/sheet1.xml";
  const metadataSheet = "xl/worksheets/sheet2.xml";
  const sharedStrings = "xl/sharedStrings.xml";
  const parts = unzipSync(new Uint8Array(await workbook.blob.arrayBuffer()), {
    filter: ({ name }) => [sheet, metadataSheet, sharedStrings].includes(name),
  });
  const worksheet = strFromU8(parts[sheet]);
  const metadata = strFromU8(parts[metadataSheet]);
  const strings = parts[sharedStrings] ? strFromU8(parts[sharedStrings]) : "";
  const rows = worksheet.match(/<row(?:\s|>)/g) ?? [];
  assert.equal(rows.length, frame.rows.length + 1, label);
  assert.ok((metadata + strings).includes(frame.sha256), label);
  return frame.rows.length;
}

async function main() {
  let rows = 0;
  let panels = 0;
  for (const result of results) {
    rows += await verifyExports(await outputFrame(result.id), result.id);
  }
  for (const exhibit of coverage.filter((entry) => entry.kind === "table")) {
    for (let index = 0; index < (exhibit.panels ?? 1); index++) {
      const frame = await outputFrame(exhibit.id, index);
      rows += await verifyExports(frame, exhibit.id + "/" + index);
      panels++;
    }
  }
  for (const source of datasets) {
    rows += await verifyExports(await rawFrame(source.id), source.id);
  }
  for (const id of Object.keys(newsComparisons)) {
    if (isNewsComparison(id)) rows += await verifyExports(await newsFrame(id), id);
  }
  const views = results.length + panels + datasets.length + Object.keys(newsComparisons).length;
  console.log(`Verified ${views} views, ${rows} rows and ${views * 2} CSV and XLSX files.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
