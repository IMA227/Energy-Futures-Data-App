import type { Frame, Row } from "./types";
import { newsLabel, prettify } from "./types";

export type PlotSeries = {
  name: string;
  measure: string;
  values: (number | null)[];
  observations?: (Row | null)[];
  market?: string;
};
export type PlotData = {
  categories: string[];
  series: PlotSeries[];
  rowKeys: string[][];
};
const markets = ["TTF", "HenryHub", "NBP", "JKM", "Brent", "WTI"];

export function chartData(frame: Frame, rows: Row[]): PlotData | null {
  const c = frame.chart;
  if (!c) return null;
  const at = (key: string) => frame.columns.indexOf(key),
    xi = at(c.x);
  const category = (r: Row) => String(r[xi] ?? "");
  const categories = Array.from(new Set(rows.map(category)));
  if (categories.every((s) => /^\d{4}-\d\d(?:-\d\d)?$/.test(s)))
    categories.sort();
  else if (categories.every((s) => /^-?\d+(?:\.\d+)?$/.test(s)))
    categories.sort((a, b) => Number(a) - Number(b));
  const positions = new Map(categories.map((v, i) => [v, i]));
  const dimensions = c.series ? [c.series] : [];
  const signature = (r: Row) =>
    JSON.stringify([category(r), ...dimensions.map((k) => r[at(k)])]);
  const identifiers = rows.map(signature);
  // Separate model specifications that share the same point on the x-axis
  if (new Set(identifiers).size < rows.length) {
    for (const key of frame.filters ?? []) {
      if (
        key !== c.x &&
        !dimensions.includes(key) &&
        new Set(rows.map((r) => r[at(key)])).size > 1
      )
        dimensions.push(key);
    }
  }
  const grouped = new Map<string, PlotSeries>(),
    occurrences = new Map<string, number>(),
    rowKeys: string[][] = [];
  const marketIndex = at("market");
  for (const row of rows) {
    const signatureKey = signature(row),
      occurrence = (occurrences.get(signatureKey) ?? 0) + 1;
    occurrences.set(signatureKey, occurrence);
    const x = positions.get(category(row))!;
    const labels = dimensions.map((key) =>
      prettify(newsLabel(String(row[at(key)] ?? "Unspecified"), frame.id)),
    );
    const keys: string[] = [];
    for (const measure of c.ys) {
      const parts =
        labels.length && c.ys.length === 1
          ? [...labels]
          : [...labels, frame.id === "residual-acf" && (measure === "lower" || measure === "upper")
              ? (measure === "lower" ? "Lower" : "Upper") + " 95% Bartlett limit"
              : frame.id === "mean-path-zeroreturn" && measure === "prediction"
                ? "Zero return"
                : prettify(measure)];
      if (occurrence > 1) parts.push("Observation " + occurrence);
      const name = parts.join(" · ");
      let s = grouped.get(name);
      if (!s) {
        const market =
          marketIndex >= 0
            ? String(row[marketIndex])
            : markets.includes(measure)
              ? measure
              : frame.market;
        s = {
          name,
          measure,
          market,
          values: new Array(categories.length).fill(null),
          ...(frame.id === "h5" ? { observations: new Array(categories.length).fill(null) } : {}),
        };
        grouped.set(name, s);
      }
      const v = row[at(measure)];
      s.values[x] = typeof v === "number" ? v : null;
      if (s.observations) s.observations[x] = row;
      keys.push(name);
    }
    rowKeys.push(keys);
  }
  return { categories, series: Array.from(grouped.values()), rowKeys };
}

export function zoomedCategories(frame: Frame, dates: string[], start: number, end: number): string[] {
  if (!dates.length) return [];
  // Use elapsed calendar time to match the residual plot
  if (frame.id === "residuals") {
    const first = Date.parse(dates[0]);
    const span = Date.parse(dates[dates.length - 1]) - first;
    const low = first + span * start / 100;
    const high = first + span * end / 100;
    return dates.filter((date) => {
      const time = Date.parse(date);
      return time >= low - 1 && time <= high + 1;
    });
  }
  return dates.slice(Math.round((dates.length - 1) * start / 100), Math.round((dates.length - 1) * end / 100) + 1);
}

export function visibleObservations(
  frame: Frame,
  rows: Row[],
  plot: PlotData | null,
  zoom: string[] | null,
  hidden: string[],
): Row[] {
  if (!plot || !frame.chart || (!zoom && !hidden.length)) return rows;
  const selected = zoom ? new Set(zoom) : null,
    off = new Set(hidden);
  const xi = frame.columns.indexOf(frame.chart.x),
    measures = frame.chart.ys.map((k) => frame.columns.indexOf(k));
  return rows.flatMap((row, i) => {
    if (selected && !selected.has(String(row[xi] ?? ""))) return [];
    const keys = plot.rowKeys[i];
    if (keys.every((k) => off.has(k))) return [];
    if (!keys.some((k) => off.has(k))) return [row];
    // Keep the row and blank out only the hidden series
    const visible = [...row];
    keys.forEach((key, j) => {
      if (off.has(key)) visible[measures[j]] = null;
    });
    return [visible];
  });
}
