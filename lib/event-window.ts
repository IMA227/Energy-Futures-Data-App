import { marketFrame } from "./analytics";
import type { Frame, Row } from "./types";

export const windows = [
  { id: "Estimation", label: "Estimation", bounds: "−250 to −31" },
  { id: "pre_30", label: "Anticipation", bounds: "−30 to −1" },
  { id: "invasion", label: "Invasion", bounds: "24 Feb 2022" },
  { id: "around_7", label: "Around event", bounds: "−7 to +7" },
  { id: "post_7", label: "Primary", bounds: "0 to +7" },
  { id: "post_30", label: "Extended", bounds: "0 to +30" },
] as const;
export type WindowId = (typeof windows)[number]["id"];

export function eventWindowFrame(
  observations: Frame, references: Frame, calendar: Frame, window: WindowId, long: boolean,
): Frame {
  const reference = long ? "long_396" : "main";
  const label = long ? "Longer" : "Original";
  const cell = (frame: Frame, row: Row, field: string) => row[frame.columns.indexOf(field)];
  const matches = (frame: Frame, row: Row) =>
    cell(frame, row, "market") === "TTF" && cell(frame, row, "estimation") === reference;
  const ref = references.rows.find(r => matches(references, r));
  const period = calendar.rows.find(r => matches(calendar, r) &&
    cell(calendar, r, "window") === (window === "invasion" ? "post_7" : window));
  if (!ref || !period) throw Error("The verified TTF window or reference is unavailable.");
  const normal = cell(references, ref, "historical_mean_log_pp");
  if (typeof normal !== "number") throw Error("The verified normal return is unavailable.");
  const start = Number(cell(calendar, period, "first_slot"));
  const end = window === "invasion" ? 0 : Number(cell(calendar, period, "last_slot"));
  const rows: Row[] = [];
  if (window === "Estimation") {
    // Use the preceding close for the first return in the window
    const returns = marketFrame(observations, "Log return");
    const first = String(cell(calendar, period, "source_first"));
    const last = String(cell(calendar, period, "source_last"));
    const sample = returns.rows.filter(r => String(r[0]) >= first && String(r[0]) <= last);
    for (const [i, row] of sample.entries()) {
      const observed = row[1];
      rows.push([start + i, row[0], observed, normal,
        typeof observed === "number" ? observed - normal : null, label]);
    }
    // Check the number of returns and their mean against the estimation sample
    const valid = rows.map(r => r[2]).filter((v): v is number => typeof v === "number");
    if (valid.length !== cell(calendar, period, "valid_n") ||
      Math.abs(valid.reduce((a, b) => a + b, 0) / valid.length - normal) > 0.000001)
      throw Error("The available TTF returns do not reconcile with the verified estimation sample.");
  } else {
    for (const row of observations.rows) {
      const slot = Number(cell(observations, row, "EventTime"));
      if (cell(observations, row, "market") !== "TTF" ||
          cell(observations, row, "reference") !== label || slot < start || slot > end) continue;
      rows.push([slot, cell(observations, row, "Date"), cell(observations, row, "AuditedReturn"),
        normal, cell(observations, row, "AR"), label]);
    }
    rows.sort((a, b) => Number(a[0]) - Number(b[0]));
  }
  if (rows.length !== end - start + 1 || rows.some((r, i) => r[0] !== start + i))
    throw Error("The source sessions do not match the published TTF window.");
  const title = windows.find(w => w.id === window)!.label;
  const eligible = rows.filter(r => typeof r[2] === "number").length;
  return {
    title: "TTF returns · " + title, kind: "Thesis result", market: "TTF",
    columns: ["EventTime", "Date", "Observed return", "Normal return", "AR", "Reference"],
    rows, unit: "log percentage points", source: [observations, references, calendar].map(f => f.source).join(" | "),
    units: { EventTime: "source sessions from invasion", Date: "calendar date", Reference: "estimation reference",
      "Observed return": "log percentage points", "Normal return": "log percentage points", AR: "log percentage points" },
    chart: { x: "EventTime", ys: ["Observed return", "Normal return"], type: start === end ? "bar" : "line" },
    note: label + " reference. The full window covers " + rows[0][1] +
      (rows.length === 1 ? "" : " to " + rows.at(-1)![1]) + ". " +
      eligible + " eligible " + (eligible === 1 ? "return" : "returns") + " across " + rows.length +
      (rows.length === 1 ? " source session." : " source sessions.") +
      " Subtract the normal return from the observed return to obtain the abnormal return.",
  };
}
