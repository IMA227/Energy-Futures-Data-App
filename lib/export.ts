import { columnTitle, newsLabel, type Frame, type Row, type Cell } from "./types";
const iso = /^\d{4}-\d{2}-\d{2}$/;
function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
export function csvCell(v: Cell) {
  if (v === null) return "";
  // Escape formula prefixes in text without changing negative numbers
  const s =
    typeof v === "string" && /^\s*[=+\-@\t\r]/.test(v) ? "'" + v : String(v);
  return '"' + s.replaceAll('"', '""') + '"';
}
export async function createDownload(
  format: "csv" | "xlsx",
  frame: Frame,
  rows: Row[],
  selection: string,
) {
  const columns = frame.columns.map(k => newsLabel(k, frame.id));
  const values = rows.map(row =>
    row.map(v => typeof v === "string" ? newsLabel(v, frame.id) : v),
  );
  const slug = frame.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 95)
    .replace(/-$/, "");
  const metadata: Record<string, string> = {
    Title: frame.title,
    Classification: frame.kind,
    Unit: frame.unit || "As labelled",
    Source: frame.source,
    ...(frame.relatedNotebooks && {
      "Related notebooks in Master-Thesis": frame.relatedNotebooks.join(" | "),
    }),
    Selection: selection,
    Notes: frame.note,
  };
  const fieldUnits: Record<string, string> = {};
  for (const k of frame.columns) {
    if (frame.units?.[k]) fieldUnits[k] = frame.units[k];
    else if (/^(OOS_R2|R2|adjusted_R2)$/.test(k))
      fieldUnits[k] = "dimensionless";
    else if (/^(coverage|nominal_coverage|lower_nonexceedance|upper_nonexceedance|exceedance)$/.test(k))
      fieldUnits[k] = "fraction";
    else if (k === "coverage_pct" || k === "miss_rate_pct")
      fieldUnits[k] = "% of observed returns";
    else if (/^(n|count|nominal_n|valid_n|Available|Missing|misses|lower_misses|upper_misses)$/i.test(k))
      fieldUnits[k] = "observations";
    else if (/^p(_value|_two_sided)?$/.test(k)) fieldUnits[k] = "probability";
    else if (/^(RMSE|MAE|mean_width|interval_score|mean_miss_distance|miss_penalty|pinball_loss)$/.test(k))
      fieldUnits[k] = "log percentage points";
    else if (frame.chart?.ys.includes(k)) fieldUnits[k] = frame.unit;
  }
  if (Object.keys(fieldUnits).length)
    metadata["Field units"] = Object.entries(fieldUnits)
      .map(([k, u]) => newsLabel(k, frame.id) + " = " + u)
      .join(" | ");
  if (frame.units && new Set(Object.values(fieldUnits)).size > 1)
    metadata.Unit = "See field units";
  if (frame.columns.includes("compounded_percent"))
    metadata.compounded_percent = columnTitle(frame, "compounded_percent");
  if (frame.sha256) metadata["SHA-256"] = frame.sha256;
  if (frame.verifiedOn) metadata["Verification date"] = frame.verifiedOn;
  // Repeat the source and units on each CSV row
  if (format === "csv") {
    const meta = Object.entries(metadata);
    const title = [...columns, ...meta.map(([k]) => "metadata." + k)];
    const lines = [
      title.map(csvCell).join(","),
      ...values.map((r) =>
        [...r, ...meta.map(([, v]) => v)].map(csvCell).join(","),
      ),
    ];
    return {
      blob: new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], {
        type: "text/csv;charset=utf-8",
      }),
      name: slug + ".csv",
    };
  }
  const { default: writeWorkbook } = await import("write-excel-file/universal");
  const heading = (fields: string[]) =>
    fields.map((value) => ({
      value,
      fontWeight: "bold" as const,
      textColor: "#FFFFFF",
      backgroundColor: "#153F55",
    }));
  const data = values.map((row) =>
    row.map((v) =>
      typeof v === "string" && iso.test(v)
        ? {
            type: Date,
            value: new Date(v + "T00:00:00Z"),
            format: "yyyy-mm-dd",
          }
        : v,
    ),
  );
  const blob = await writeWorkbook([
    {
      sheet: "Data",
      data: [heading(columns), ...data],
      stickyRowsCount: 1,
      columns: columns.map((k) => ({
        width: Math.min(46, Math.max(14, k.length + 5)),
      })),
    },
    {
      sheet: "Metadata",
      data: [heading(["Field", "Value"]), ...Object.entries(metadata)],
      stickyRowsCount: 1,
      columns: [{ width: 24 }, { width: 92 }],
    },
  ]).toBlob();
  return { blob, name: slug + ".xlsx" };
}
export async function exportRows(
  format: "csv" | "xlsx",
  frame: Frame,
  rows: Row[],
  selection: string,
) {
  const { blob, name } = await createDownload(format, frame, rows, selection);
  save(blob, name);
}
