import { prettify, type Frame } from "./types";

export function validationFrame(source: Frame, month: string, quantile = false): Frame {
  const at = (key: string) => source.columns.indexOf(key);
  // The same calendar is stored once per news specification.
  const rows = source.rows.filter(r => r[at("month")] === month && r[at("variant")] === "NoNews");
  const labels: Record<string, string> = {
    month: "Tuning month", fold: "Fold", training_n: "Training targets",
    validation_n: "Eligible targets", validation_nominal_sessions: "Source sessions",
    training_last: "Last training date", validation_first: "First validation date",
    validation_last: "Last validation date",
  };
  return {
    ...source,
    title: "Eligible targets by validation fold",
    columns: source.columns.map(key => labels[key] ?? key),
    rows,
    unit: "Count",
    filters: [],
    chart: {
      x: "Fold", xTitle: "Validation fold (earlier to later)",
      ys: ["Eligible targets", "Source sessions"], type: "bar",
    },
    note: quantile
      ? "The quantile regression forest trains on earlier returns and tests each setting on three later blocks. It selects settings by average pinball loss across the three quantiles. All news specifications share these folds."
      : "Each fold trains on earlier data and tests the settings on a later block. Elastic Net and Random Forest use the same folds across news specifications.",
  };
}

export function evaluationFrame(source: Frame, variant: string): Frame {
  const news = source.columns.indexOf("variant");
  const inputs = source.columns.indexOf("generation_inputs");
  const quantile = source.id?.startsWith("quantile-path-");
  const historical = source.id === "quantile-path-historicalquantiles";
  const selected = historical ? "Common" : variant;
  const design = historical
    ? "The historical benchmark uses past returns only."
    : `${prettify(variant)} · Wind and B11 included.`;
  return {
    ...source,
    title: quantile ? "Observed TTF returns and forecast quantiles" : "Observed and forecast TTF returns",
    rows: source.rows.filter(r => r[news] === selected && r[inputs] === "Included"),
    filters: [],
    defaults: {},
    chart: {
      x: "Date", xTitle: "Forecast target date",
      ys: quantile ? ["Target", "q10", "q50", "q90"] : ["Target", "prediction", "historical_mean"],
    },
    note: quantile
      ? `${design} Compare the observed return (Target) with the median. The ordered 10th and 90th percentiles bound the nominal 80% prediction interval.`
      : `${design} Compare the observed next-session return (Target) with the issued forecast and the historical mean available at the time.`,
  };
}

const generationPairs = [
  ["mean-scores", "mean-generation"],
  ["intervals", "interval-generation"],
  ["calibration", "generation-calibration"],
  ["score-comparisons", "generation-interval-comparison"],
] as const;

export type Comparison = "baseline" | "omit" | "both";

export function forecastOptions(id: string) {
  const pair = generationPairs.find(([base, other]) => id === base || id === other);
  const annual = id === "annual-baseline" || id === "annual-r2";
  return {
    annual,
    generation: !!pair,
    initial: (id === "annual-r2" || id === pair?.[1] ? "both" : "baseline") as Comparison,
    source(view: Comparison) {
      if (annual) return view === "baseline" ? "annual-baseline" : "annual-r2";
      if (pair) return view === "baseline" ? pair[0] : pair[1];
      // This archive has both benchmark series on the same dates.
      if (id === "mean-path-historicalmean") return "mean-path-zeroreturn";
      return id;
    },
  };
}

const sensitivityTitles: Record<string, string> = {
  "mean-generation": "Mean forecast accuracy",
  "interval-generation": "Central 80% interval performance",
  "generation-calibration": "Annual calibration and interval misses",
  "generation-interval-comparison": "Paired interval-score improvements",
};

/** Select complete, published rows. Preserve the active archive and its checksum for exports. */
export function forecastDisplay(source: Frame, view: Comparison): Frame {
  const { id, columns, rows, chart } = source;
  if (!id || !chart) return source;
  if (id === "mean-path-zeroreturn" || id === "quantile-path-historicalquantiles") {
    const included = columns.indexOf("generation_inputs");
    const mean = id === "mean-path-zeroreturn";
    return {
      ...source,
      title: mean ? "Historical mean and zero-return benchmarks" : "Recursive historical quantiles",
      rows: rows.filter((row) => row[included] === "Included"),
      filters: ["year"],
      defaults: {},
      note: (mean ? "The zero-return forecast is the horizontal reference line. " : "") +
        "The benchmark values are identical with and without generation inputs. Each date appears once.",
    };
  }
  if (!sensitivityTitles[id]) return source;
  const version = columns.indexOf("version");
  const compare = view === "both";
  const paired = id === "generation-interval-comparison";
  const calibration = id === "generation-calibration";
  return {
    ...source,
    title: sensitivityTitles[id] + (compare ? " · generation comparison" : " · without wind and B11"),
    filters: source.filters?.filter((k) => k !== "version"),
    defaults: paired ? { max_lag_calendar_days: "28" } : calibration ? { model: "AllMedia" } : source.defaults,
    rows: compare ? rows : rows.filter((row) => row[version] === "Omit_wind_hydro"),
    chart: {
      ...chart,
      series: compare ? "version" : null,
      // Show a single metric for a direct comparison. The others remain selectable.
      ys: paired ? chart.ys : [chart.ys[0]],
    },
    note: paired
      ? "The all-media quantile forest is compared with historical quantiles and with the forest without news. The 95% intervals condition on the issued forecasts."
      : source.note,
  };
}
