import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import coverageFile from "@/data/coverage.json";
import resultFile from "@/data/results.json";
import contextFile from "@/data/context.json";
import manuscript from "@/data/manuscript.json";
import training from "@/data/forecast-training.json";
import { relatedEdaNotebooks } from "./eda";
import { figureViews } from "./research";
import { exhibitTitle, type BlobRef, type Coverage, type Result, type Frame, type Row, type Cell } from "./types";
export const coverage = coverageFile as Coverage[];
export const results = resultFile as Result[];
type Printed = {
  title: string;
  panels: { columns: string[]; rows: string[][]; heading?: string; notes?: string[] }[];
  notes: string[];
};
const contexts: Record<string, Printed> = contextFile;
async function payload<Obj>(ref: BlobRef): Promise<Obj> {
  if (!/^[a-z0-9-]+-[a-f0-9]{16}\.json\.gz$/.test(ref.file))
    throw new Error("Invalid release path");
  // Check the uncompressed JSON against the saved size and checksum
  const raw = gunzipSync(
    await readFile(path.join(process.cwd(), "data", "releases", ref.file)),
    { maxOutputLength: Math.max(ref.bytes, 1) },
  );
  if (
    raw.length !== ref.bytes ||
    createHash("sha256").update(raw).digest("hex") !== ref.sha256
  )
    throw new Error("Release integrity check failed");
  return JSON.parse(raw.toString("utf8")) as Obj;
}
// Remove table references from the notes shown in the app and downloads
function displayNote(note: string) {
  return note
    .replace(" to compare with the log percentage points in Table D.1, Panel B", " to express them in log percentage points")
    .replace("Table D.1, Panel A. ", "")
    .replace("Table 6.7 uses", "These estimates use")
    .replace(" (Table D.4)", "")
    .replace("Tables 4.2 and 4.3 apply", "The price and return summaries apply")
    .replace("Fitted-regression residual tests are reported in Table 7.2.", "Fitted-regression residual tests are reported separately.")
    .replace(" Appendix Table A.4 defines the physical increments, and Appendix Table B.1 reports their sample means.", "")
    .replace(" (Table 4.2)", "")
    .replace(" Appendix Table F.2 gives annual counts.", "")
    .replace(" (Appendix Table D.1, Panel E)", "");
}

export async function outputFrame(
  id: string,
  panel = 0,
): Promise<Frame | null> {
  if (id === training.id) {
    const { columns, rows, sha256 } = training;
    const digest = createHash("sha256").update(JSON.stringify({ columns, rows })).digest("hex");
    if (digest !== sha256) throw new Error("Training sample integrity check failed");
    return training;
  }
  const r = results.find((r) => r.id === id);
  if (r) {
    const obj = await payload<{ columns: string[]; rows: Row[] }>(r.blob);
    if (id === "weekly-coefs") {
      const detail = obj.columns.indexOf("Specification detail");
      for (const row of obj.rows) {
        const text = row[detail];
        if (typeof text === "string") row[detail] = text.replace("Table E.7 uses", "This model uses");
      }
    }
    const archive = r.group.startsWith("Notebook · ");
    const files = r.sources.map((s) => s.path).join(" | ");
    const additional = coverage.find(c =>
      c.kind === "figure" && c.number === null && figureViews[c.view].includes(id));
    return {
      ...obj,
      id: r.id,
      title: r.title,
      unit: r.unit,
      units: r.units,
      source: additional ? additional.source + " · " + files : archive ? "Archived EDA · " + files : files,
      ...(archive && { relatedNotebooks: relatedEdaNotebooks(r.group.slice("Notebook · ".length)) }),
      sha256: r.blob.sha256,
      verifiedOn: r.verifiedOn,
      note: displayNote(r.note),
      kind: additional?.source ?? r.kind,
      filters: r.filters,
      defaults: r.default,
      chart:
        r.x && r.ys.length
          ? {
              x: r.x,
              facetBy: r.facetBy,
              ys: r.ys,
              series: r.series,
              type: r.chart as "line" | "bar" | "scatter",
            }
          : null,
    };
  }
  const t = coverage.find((t) => t.id === id && t.kind === "table");
  if (!t) return null;
  const obj = contexts[id] ?? (t.blob ? await payload<Printed>(t.blob) : null);
  const section = obj?.panels[panel];
  if (!section || !obj) return null;
  const labels = section.columns.map((k, i, a) =>
    a.indexOf(k) === i ? k : k + " (" + (i + 1) + ")",
  );
  const number = (s: string): Cell =>
    /^[-+]?\d{1,3}(,\d{3})+(?:\.\d+)?$|^[-+]?\d+(?:\.\d+)?$/.test(s)
      ? Number(s.replaceAll(",", ""))
      : s || null;
  const additional = t.number === null;
  const title = additional ? obj.title : exhibitTitle(t, obj.title);
  const formatById = id === "table-bcom-market-model" || id === "table-hdd-timing" || (id === "table-primary-window-sensitivity" && panel === 5);
  return {
    ...(formatById && { id }),
    columns: labels,
    rows: section.rows.map((r) => r.map(number)),
    title: obj.panels.length > 1
      ? title + " — " + (section.heading ?? t.panelTitles?.[panel] ?? "Panel " + String.fromCharCode(65 + panel))
      : title,
    unit: t.units,
    source: additional ? t.source : t.number === "notation" ? "Final manuscript · notation" : "Final manuscript",
    sha256: t.blob?.sha256 ?? (additional
      ? createHash("sha256").update(JSON.stringify(obj)).digest("hex")
      : manuscript.sha256),
    verifiedOn: manuscript.verifiedOn,
    note: displayNote((section.notes ?? obj.notes).join(" ")),
    kind: additional ? t.source : "Thesis result",
  };
}
