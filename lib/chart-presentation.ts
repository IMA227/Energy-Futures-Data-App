import { prettify, type Frame, type Row } from "./types";

const tooltipNumber = new Intl.NumberFormat("en-GB", {
  maximumFractionDigits: 2, useGrouping: false,
});

export function formatTooltipValue(value: unknown): string {
  if (Array.isArray(value)) return value.map(formatTooltipValue).join(" · ");
  if (value == null || value === "") return "—";
  if (typeof value === "string" && !/^[+-]?\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value))
    return value;
  const number = Number(value);
  if (!Number.isFinite(number)) return "—";
  const formatted = tooltipNumber.format(number);
  return formatted === "-0" ? "0" : formatted;
}

type Range = {
  index: number;
  type: "date" | "month" | "number";
  label: string;
  min: string;
  max: string;
};

/** Classify the actual observations. Some saved monthly profiles call their month column Date. */
export function chartRange(frame: Frame): Range | null {
  const field = frame.chart?.x ?? frame.columns.find(c => ["Date", "date", "event_end"].includes(c));
  if (!field || frame.id === "ttf-hh-horizon") return null;
  const index = frame.columns.indexOf(field);
  const values = [...new Set(frame.rows.map(r => r[index]).filter(v => v != null && v !== "").map(String))];
  if (!values.length) return null;
  let type: Range["type"] = "number", label = "";
  if (values.every(v => /^\d{4}-\d{2}-\d{2}$/.test(v))) {
    type = "date"; label = "date";
  } else if (values.every(v => /^\d{4}-\d{2}$/.test(v))) {
    type = "month"; label = "month";
  } else if (field === "EventTime") label = "event session";
  else if (/^(period|year)$/i.test(field) && values.some(v => /^\d{4}$/.test(v)) &&
    values.every(v => /^\d{4}$/.test(v) || v === "All")) label = "year";
  else if (field === "ISOWeek") label = "ISO week";
  else if (field === "Month" || (frame.id?.startsWith("seasonal-") && field === "Date")) label = "calendar month";
  else return null;
  const sorted = type === "number" ? values.filter(v => /^-?\d+$/.test(v)).sort((a,b) => +a - +b) : values.sort();
  return sorted.length < 2 ? null : { index, type, label, min: sorted[0], max: sorted[sorted.length - 1] };
}

export function inChartRange(row: Row, range: Range | null, from: string, to: string) {
  if (!range || (!from && !to)) return true;
  const value = row[range.index];
  if (value == null || value === "") return false;
  if (range.type === "number") {
    const n = Number(value);
    return Number.isFinite(n) && (!from || n >= Number(from)) && (!to || n <= Number(to));
  }
  return (!from || String(value) >= from) && (!to || String(value) <= to);
}

const xLabels: Record<string, string> = {
  Date: "Calendar date", event_end: "Window end date", period: "Evaluation period",
  market: "Market", pair: "Market pair", model: "Model", comparison: "Forecast comparison",
  tau: "Quantile level", metric: "Return measure", omission: "Omitted sample",
  bandwidth: "Bandwidth (sessions)", Month: "Calendar month", lag: "Lag",
};
export function axisTitles(frame: Frame): { x: string; y: string } {
  const chart = frame.chart!;
  const x = frame.id?.startsWith("seasonal-") && chart.x === "Date" ? "Calendar month" :
    chart.x === "Period" && frame.rows.some(r => /^\d{4}-\d\d$/.test(String(r[frame.columns.indexOf("Period")]))) ? "Calendar month" :
    xLabels[chart.x] ?? prettify(chart.x);
  const measures = chart.ys;
  const label = measures.length === 1 ? prettify(measures[0]) :
    measures.includes("CI_low") && measures.includes("coefficient") ? "Coefficient and 95% interval" :
    measures.includes("Target") && measures.includes("prediction") ? "TTF return" :
    measures.includes("q50") || measures.includes("Raw median") ? "TTF return" : "";
  const unit = frame.unit.replace("log percentage points", "log pp");
  const y = !label || ["Value", "Log pp"].includes(label) || label.toLowerCase() === unit.toLowerCase() ?
    unit || label : !unit || label.includes("(") ? label : label + " (" + unit + ")";
  return { x: chart.xTitle ?? x, y };
}
