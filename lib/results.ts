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
import type { BlobRef, Coverage, Result, Frame, Row, Cell } from "./types";
export const coverage = coverageFile as Coverage[];
export const revision = (manuscript as { supplement?: { pages: number; verifiedOn: string } }).supplement;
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
    const archive = r.group.startsWith("Notebook · ");
    const files = r.sources.map((s) => s.path).join(" | ");
    return {
      ...obj,
      id: r.id,
      title: r.title,
      unit: r.unit,
      units: r.units,
      source: archive ? "Archived EDA · " + files : files,
      ...(archive && { relatedNotebooks: relatedEdaNotebooks(r.group.slice("Notebook · ".length)) }),
      sha256: r.blob.sha256,
      verifiedOn: r.verifiedOn,
      note: r.note,
      kind: r.kind,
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
  const title = t.number === "notation" ? obj.title : `Table ${t.number} · ${obj.title}`;
  const supplement = id === "table-e-7" || (id === "table-d-2" && panel === 5);
  return {
    ...((id === "table-d-6" || supplement) && { id }),
    columns: labels,
    rows: section.rows.map((r) => r.map(number)),
    title: obj.panels.length > 1
      ? title + " — " + (section.heading ?? t.panelTitles?.[panel] ?? "Panel " + String.fromCharCode(65 + panel))
      : title,
    unit: t.units,
    source:
      "Final manuscript · " +
      (t.number === "notation" ? "notation" : "Table " + t.number),
    sha256: t.blob?.sha256 ?? manuscript.sha256,
    verifiedOn: supplement && revision ? revision.verifiedOn : manuscript.verifiedOn,
    note: (section.notes ?? obj.notes).join(" "),
    kind: "Thesis result",
  };
}
