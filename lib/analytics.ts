import type { Frame, Row, Cell } from "./types";
import { representations } from "./eda";
export function mean(values: number[]) {
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}
export function sd(values: number[]) {
  const m = mean(values);
  return m === null || values.length < 2
    ? null
    : Math.sqrt(
        values.reduce((a, b) => a + (b - m) ** 2, 0) / (values.length - 1),
      );
}
export const isNum = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
export function marketFrame(input: Frame, representation: string): Frame {
  const date = input.columns.indexOf("Date"),
    level = input.columns.indexOf("Value"),
    ends = input.columns.indexOf("Interval eligible");
  // Use 10 January 2022 as the base date for all six markets
  const base = input.rows.find((r) => r[date] === "2022-01-10")?.[level];
  const history: (number | null)[] = [];
  const rows = input.rows.map((r, i) => {
    const p = r[level],
      prev = input.rows[i - 1]?.[level];
    const valid =
      r[ends] === "Yes" && isNum(prev) && isNum(p) && p > 0 && prev > 0;
    const log = valid ? 100 * Math.log(p / prev) : null;
    history.push(log);
    // Take the last 20 sessions before dropping missing returns
    const recent = history.slice(-20).filter(isNum);
    const vals: Record<string, Cell> = {
      Level: p,
      "Indexed level":
        isNum(p) && isNum(base) && base > 0 ? (100 * p) / base : null,
      "Ordinary change": valid ? 100 * (p / prev - 1) : null,
      "Log return": log,
      "Rolling dispersion": recent.length >= 15 ? sd(recent) : null,
    };
    return [
      r[date],
      vals[representation] ?? null,
      ...r.filter((_, j) => j !== date && j !== level),
    ];
  });
  const unit = ["Log return", "Rolling dispersion"].includes(representation)
    ? "log percentage points"
    : representation === "Ordinary change"
      ? "%"
      : representation === "Indexed level"
        ? "10 Jan 2022 = 100"
        : input.unit;
  return {
    ...input,
    unit,
    columns: [
      "Date",
      representation,
      ...input.columns.filter((_, j) => j !== date && j !== level),
    ],
    rows,
    chart: { x: "Date", ys: [representation] },
    note:
      input.note +
      (representation === "Rolling dispersion"
        ? " Unannualised sample standard deviation over 20 original sessions, requiring 15 valid log returns."
        : ""),
  };
}
export function summaryFrame(
  input: Frame,
  frequency: string,
  start: string,
  end: string,
): Frame {
  const date = input.columns.indexOf("Date"),
    value = input.columns.indexOf(input.chart?.ys[0] ?? "Value");
  const selected = input.rows.filter(
    (r) =>
      (!start || String(r[date]) >= start) && (!end || String(r[date]) <= end),
  );
  const values = selected.map((r) => r[value]).filter(isNum);
  if (frequency === "Observations") return { ...input, rows: selected };
  const sorted = [...values].sort((a, b) => a - b);
  const quant = (q: number) => {
    if (!sorted.length) return null;
    const idx = (sorted.length - 1) * q;
    const l = Math.floor(idx);
    return sorted[l] + (idx - l) * (sorted[Math.ceil(idx)] - sorted[l]);
  };
  const compact = (
    title: string,
    columns: string[],
    rows: Row[],
    chart: Frame["chart"],
    unit = input.unit,
  ): Frame => ({
    ...input,
    title: input.title + " · " + title,
    columns,
    rows,
    chart,
    unit,
    filters: [],
    defaults: {},
  });
  if (frequency === "Descriptive statistics")
    return compact(
      frequency,
      ["Statistic", "Value", "Unit"],
      [
        ["Available values", values.length, "observations"],
        ["Missing values", selected.length - values.length, "observations"],
        ["Mean", mean(values), input.unit],
        ["Standard deviation", sd(values), input.unit],
        ["Minimum", quant(0), input.unit],
        ["25th percentile", quant(0.25), input.unit],
        ["Median", quant(0.5), input.unit],
        ["75th percentile", quant(0.75), input.unit],
        ["Maximum", quant(1), input.unit],
      ],
      null,
    );
  if (frequency === "Distribution") {
    if (!values.length)
      return compact(
        frequency,
        ["Interval", "Count", "Lower bound", "Upper bound"],
        [],
        { x: "Interval", xTitle: "Value interval (" + input.unit + ")", ys: ["Count"], type: "bar" },
        "observations",
      );
    const min = sorted[0],
      max = sorted[sorted.length - 1],
      bins =
        min === max ? 1 : Math.min(35, Math.ceil(Math.sqrt(values.length))),
      width = min === max ? 1 : (max - min) / bins,
      counts = Array(bins).fill(0) as number[];
    values.forEach(
      (v) => counts[Math.min(bins - 1, Math.floor((v - min) / width))]++,
    );
    return compact(
      frequency,
      ["Interval", "Count", "Lower bound", "Upper bound"],
      counts.map((n, i) => [
        (min + i * width).toFixed(2) + "–" + (min + (i + 1) * width).toFixed(2),
        n,
        min + i * width,
        min + (i + 1) * width,
      ]),
      { x: "Interval", xTitle: "Value interval (" + input.unit + ")", ys: ["Count"], type: "bar" },
      "observations",
    );
  }
  // Pool the same month across years for the seasonal means
  const groups = new Map<string, (number | null)[]>();
  for (const r of selected) {
    const d = String(r[date]),
      k =
        frequency === "Seasonal means"
          ? d.slice(5, 7)
          : frequency === "Annual means"
            ? d.slice(0, 4)
            : d.slice(0, 7);
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(
      isNum(r[value]) ? (r[value] as number) : null,
    );
  }
  const out: Row[] = Array.from(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, a]) => [
      k,
      mean(a.filter(isNum)),
      a.filter(isNum).length,
      a.filter((x) => x === null).length,
    ]);
  return compact(
    frequency,
    ["Period", "Mean", "Available", "Missing"],
    out,
    frequency === "Missing-data coverage"
      ? { x: "Period", ys: ["Available", "Missing"], type: "bar" }
      : {
          x: "Period",
          xTitle: frequency === "Annual means" ? "Calendar year" : frequency === "Seasonal means" ? "Month of year" : "Calendar month",
          ys: ["Mean"],
          type:
            frequency === "Annual means" || frequency === "Seasonal means"
              ? "bar"
              : "line",
        },
    frequency === "Missing-data coverage" ? "observations" : input.unit,
  );
}
export function validRepresentation(value: string) {
  return representations.includes(value);
}
export const intervalScore = (lo: number, hi: number, y: number, alpha = 0.2) =>
  hi -
  lo +
  (2 / alpha) * Math.max(lo - y, 0) +
  (2 / alpha) * Math.max(y - hi, 0);
export const didChange = (a: number, b: number, c: number, d: number) =>
  b - a - (d - c);
