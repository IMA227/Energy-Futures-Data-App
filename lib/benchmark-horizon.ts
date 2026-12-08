import type { Frame } from "./types";

/** Join the displayed daily observations to the verified event-horizon ledger. */
export function dailyBenchmarkPanel(daily: Frame, horizon: Frame): Frame {
  const pair = daily.columns.indexOf("pair");
  const date = daily.columns.indexOf("Date");
  const dateInLedger = horizon.columns.indexOf("Date");
  const byDate = new Map(horizon.rows.map((r) => [r[dateInLedger], r]));
  const cumulative = ["direct_cumulative_log_pp", "centred_cumulative_log_pp", "matched_count"];
  const ledgerColumns = cumulative.map((name) => horizon.columns.indexOf(name));
  const dailyColumns = ["EventTime", "Date", "PreviousDate", "BR"].map((name) => daily.columns.indexOf(name));
  return {
    ...daily,
    id: "ttf-hh-daily",
    title: "Panel A — Daily matched TTF minus Henry Hub return differences",
    columns: ["EventTime", "Date", "PreviousDate", "daily_gap_log_pp", ...cumulative],
    rows: daily.rows.filter((r) => r[pair] === "TTF_HenryHub").map((r) => {
      const end = byDate.get(r[date]);
      return [...dailyColumns.map((i) => r[i]), ...ledgerColumns.map((i) => end?.[i] ?? null)];
    }),
    chart: { x: "EventTime", ys: ["daily_gap_log_pp"], type: "line" },
    filters: [],
    defaults: {},
    units: horizon.units,
    source: daily.source + " | " + horizon.source + " (horizon SHA-256 " + horizon.sha256 + ")",
    note: "The daily differences compare returns with the same start and end dates. Gaps retain their original source-session positions. Cumulative measures begin on the invasion date.",
  };
}
