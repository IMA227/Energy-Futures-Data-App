import { prettify, type Frame } from "./types";

const accuracyUnits: Record<string, string> = {
  RMSE: "log percentage points",
  MAE: "log percentage points",
  OOS_R2: "out-of-sample R²",
  coverage: "fraction of observed returns",
  coverage_pct: "% of observed returns",
  mean_width: "log percentage points",
  interval_score: "log percentage points",
};

export const rawQuantiles = [
  "Raw 10th percentile",
  "Raw median",
  "Raw 90th percentile",
];

export function accuracyMeasures(frame: Frame): string[] {
  if (!frame.chart) return [];
  return Object.keys(accuracyUnits).filter((key) => {
    const column = frame.columns.indexOf(key);
    return (
      column >= 0 && frame.rows.some((row) => typeof row[column] === "number")
    );
  });
}

export function forecastView(
  source: Frame,
  metric: string,
  raw: boolean,
): Frame {
  if (!source.chart) return source;
  // Show the original quantile fits so crossings are visible
  if (raw && rawQuantiles.every((name) => source.columns.includes(name))) {
    return {
      ...source,
      chart: { ...source.chart, ys: ["Target", ...rawQuantiles] },
    };
  }
  if (source.id === "mean-path-historicalmean" && !metric)
    return { ...source, chart: { ...source.chart, ys: ["Target", "prediction"] } };
  if (!metric || !accuracyUnits[metric]) return source;
  return {
    ...source,
    title:
      metric === "OOS_R2"
        ? source.title
        : source.title.replace("out-of-sample R²", prettify(metric)),
    unit: accuracyUnits[metric],
    chart: { ...source.chart, ys: [metric] },
  };
}
