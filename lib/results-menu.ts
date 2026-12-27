import { datasets } from "./eda";
import type { Coverage, Frame, Result } from "./types";
import { figureViews } from "./research";

export type Item = Pick<Result, "id" | "title" | "group">;
type Section = { name: string; entries: { id: string; title: string; group: string }[] };
type Family = { title: string; label: string; choices: [string, string][] };

const byFrequency = (stat: string): [string, string][] =>
  [["daily-" + stat, "Daily"], ["weekly-" + stat, "Weekly"]];

export const families: Record<string, Family> = {
  "seasonal-storage": {
    title: "Pre-war monthly references", label: "Physical indicator",
    choices: datasets.filter(d => d.group === "Physical market conditions")
      .map(d => ["seasonal-" + d.id, d.name]),
  },
  "figure-5-1": {
    title: "Event windows and valid returns · Figure 5.1", label: "Coverage view",
    choices: [["figure-5-1", "TTF timeline"], ["event-calendar", "Planned and eligible sessions by market"]],
  },
  "figure-6-5": {
    title: "HAC bandwidth sensitivity · Figure 6.5", label: "Hypothesis",
    choices: [["figure-6-5", "H1 · TTF abnormal return"], ["hac-h2", "H2 · Matched TTF–Henry Hub gap"]],
  },
  "daily-vif": {
    title: "Variance inflation factors", label: "Frequency", choices: byFrequency("vif"),
  },
  "daily-influence": {
    title: "Influential observations", label: "Frequency", choices: byFrequency("influence"),
  },
  "mean-path-ols": {
    title: "Issued mean forecasts", label: "Forecasting model",
    choices: [["mean-path-ols", "OLS"], ["mean-path-elasticnet", "Elastic Net"],
      ["mean-path-randomforest", "Random Forest"], ["mean-path-historicalmean", "Historical mean and zero return"]],
  },
  "quantile-path-qrf": {
    title: "Issued quantile forecasts", label: "Forecasting model",
    choices: [["quantile-path-qrf", "Quantile regression forest"],
      ["quantile-path-linearqr", "Linear quantile regression"],
      ["quantile-path-historicalquantiles", "Recursive historical quantiles"]],
  },
  tuning: {
    title: "Monthly tuning selections", label: "Generation inputs",
    choices: [["tuning", "Wind and B11"], ["generation-tuning", "Neither"]],
  },
  "grid-elasticnet": {
    title: "Validation grid", label: "Model",
    choices: [["grid-elasticnet", "Elastic Net"], ["grid-randomforest", "Random Forest"]],
  },
};

// Menu entries are independent of release IDs. Old links still open their specific panel or sample.
const layout: Record<string, { main: string[]; alternatives?: string[]; detail?: string[] }> = {
  eda: {
    main: datasets.map(d => "raw-" + d.id),
    alternatives: ["figure-4-1", "figure-4-2", "figure-4-3", "figure-4-4", "figure-4-5", "figure-g-1", "seasonal-storage"],
  },
  "event-study": {
    main: ["event-paths", "event-estimates", "figure-5-1"],
    detail: ["event-reference", "figure-3-1"],
  },
  benchmarks: {
    main: ["figure-6-2", "pair-paths", "pair-estimates", "joint-contrasts", "common-three", "common-four"],
    detail: ["pair-baselines", "common-three-dates", "common-four-dates"],
  },
  did: { main: ["did-estimates", "figure-d-1", "pretrend-tests"] },
  ols: {
    main: ["daily-coefs", "weekly-coefs", "news-models-coefs", "figure-7-1"],
    alternatives: ["table-e-4", "fit"],
  },
  robustness: {
    main: ["inference-comparison", "figure-6-5", "joint-projections", "figure-6-6", "roll-returns"],
    alternatives: ["matching-references", "short-references", "influence-summary", "influence", "historical", "roll-prices", "table-d-6", "table-e-7"],
    detail: ["diagnostics", "figure-e-1", "stationarity", "daily-vif", "daily-influence"],
  },
  "mean-forecasting": {
    main: ["mean-scores", "figure-7-2", "mean-path-ols"],
    detail: ["generation-folds", "tuning", "grid-elasticnet"],
  },
  "quantile-forecasting": {
    main: ["intervals", "score-comparisons", "calibration", "pinball", "quantile-path-qrf"],
    detail: ["annual-loss-comparisons", "paired-daily-scores", "forecast-chronology", "grid-qrf"],
  },
};

const labels: Record<string, string> = {
  "table-d-6": "BCOM for H1 and H2 · Table D.6",
  "table-e-7": "HDD timing on 135 common weeks · Table E.7",
  "raw-ttf": "Dutch TTF · Figure 2.1",
  "event-paths": "Daily and cumulative abnormal returns · Figure 6.1",
  "pair-paths": "Daily and cumulative market gaps · Figures 6.3 and 6.4",
  "figure-7-2": "Annual forecast accuracy · Figures 7.2 and G.2",
  "generation-folds": "Validation schedule for both input sets",
  "weekly-coefs": "Weekly physical adjustment and sample · Table B.1",
  "diagnostics": "Residual and functional-form diagnostics",
  "figure-6-2": "TTF–Henry Hub daily and cumulative gaps · Figure 6.2",
  "figure-d-1": "Pre-event gaps and indexed prices · Figure D.1",
  "figure-6-6": "Volatility-normalised comparisons and counts · Figure 6.6",
};

export const chartChoices: Record<string, { label: string; options: [string, string][] }> = {
  "event-study": {
    label: "Event study",
    options: [["event-paths", "Return paths"], ["figure-5-1", "Event calendar"]],
  },
  benchmarks: {
    label: "Matched comparisons",
    options: [
      ["figure-6-2", "TTF–Henry Hub"], ["pair-paths", "Market paths"], ["pair-estimates", "Pair estimates"],
      ["joint-contrasts", "All contrasts"], ["common-three", "H3 components"], ["common-four", "H4 components"],
    ],
  },
  did: {
    label: "Comparison window",
    options: [
      ["figure-d-1", "Pre-event"], ["did-estimates", "Short [0, +7]"],
      ["30", "Extended [0, +30]"], ["all", "Both windows"], ["pretrend-tests", "Pretrend tests"],
    ],
  },
  ols: {
    label: "Regression results",
    options: [["daily-coefs", "Daily coefficients"], ["weekly-coefs", "Weekly coefficients"],
      ["news-models-coefs", "News coefficients"]],
  },
};

export const hypothesisResults: Record<string, string> = {
  H1: "event-estimates", H2: "joint-contrasts", H3: "joint-contrasts", H4: "joint-contrasts", H5: "figure-7-1",
};

const contrasts: Record<string, [string, string]> = {
  H2: ["Matched TTF minus Henry Hub CAR", "Paired 95% HAC intervals use matched TTF and Henry Hub returns."],
  H3: ["Difference in absolute CAR gaps", "The TTF–NBP gap minus the TTF–Henry Hub gap uses the same three-market sample. Limits show joint 95% projection intervals."],
  H4: ["Difference in absolute cumulative gaps", "The Brent–WTI gap minus the TTF–Henry Hub gap uses direct returns on a common four-market sample. The joint 95% projection interval is independent of the reference period."],
};

export function evidenceSlice(parent: string, hypothesis?: string, window?: string) {
  if (parent === "joint-contrasts" && hypothesis && Object.hasOwn(contrasts, hypothesis)) return hypothesis;
  if (parent === "did-estimates" && (window === "30" || window === "all")) return window;
  return "";
}

export function selectedEvidence(source: Frame, slice: string): Frame {
  const frame = { ...source, filters: [], defaults: {} };
  if (source.id === "did-estimates") {
    if (slice === "all") return {
      ...frame, chart: frame.chart && { ...frame.chart, series: "post_endpoint" },
      note: "Endpoints +7 and +30 denote the short and extended windows. " + frame.note,
    };
    const endpoint = slice === "30" ? 30 : 7;
    const col = source.columns.indexOf("post_endpoint");
    return {
      ...frame, title: `Change in mean daily return gap · [0, +${endpoint}]`,
      rows: frame.rows.filter(row => Number(row[col]) === endpoint),
    };
  }
  if (!slice) return frame;
  const [title, note] = contrasts[slice];
  const col = source.columns.indexOf("hypothesis");
  return {
    ...frame, title: slice + " · " + title, note,
    rows: frame.rows.filter(row => row[col] === slice),
  };
}

const presets: Record<string, string> = {
  "figure-2-1": "raw-ttf",
  "figure-6-1": "event-paths",
  "ttf-ar-references": "event-paths",
  "ttf-car-references": "event-paths",
  "event-cumulative": "event-paths",
  "figure-6-3": "pair-paths",
  "figure-6-4": "pair-paths",
  "pair-direct-daily": "pair-paths",
  "pair-direct-cumulative": "pair-paths",
  "ttf-hh-horizon": "figure-6-2",
  "table-b-1": "weekly-coefs",
  "matching": "matching-references",
  "welch-event": "inference-comparison",
  "weekly-specification-check": "diagnostics",
  "daily-specification-check": "diagnostics",
  "mean-generation": "mean-scores",
  "mean-path-zeroreturn": "mean-path-ols",
  "figure-g-2": "figure-7-2",
  "annual-r2": "figure-7-2",
  "splits": "generation-folds",
  "interval-generation": "intervals",
  "generation-interval-comparison": "score-comparisons",
  "generation-calibration": "calibration",
};

export function resultMenu(tab: string, items: Item[], exhibits: Coverage[]) {
  const section = layout[tab];
  const catalog = new Map(exhibits.map(e => [e.id, e]));
  const sources = new Map(datasets.map(d => ["raw-" + d.id, d]));
  const results = new Map(items.map(item => [item.id, item]));
  const title = (id: string) => {
    const e = catalog.get(id);
    if (e) return (e.number === "notation" ? "" : (e.kind === "table" ? "Table " : "Figure ") + e.number + " · ")
      + e.caption.split(" — Panel A")[0];
    return sources.get(id)?.name ?? results.get(id)?.title ?? id;
  };
  const entry = (id: string) => ({
    id, title: labels[id] ?? families[id]?.title ?? title(id),
    group: sources.get(id)?.group ?? (catalog.get(id)?.kind === "table" ? "Research tables" : "Results"),
  });
  const tables = exhibits.filter(e => e.kind === "table" && !presets[e.id] && !section.alternatives?.includes(e.id));
  const groups: Section[] = [
    { name: tab === "eda" ? "Datasets" : "Main findings", entries: section.main.map(entry) },
    { name: tab === "eda" ? "Comparisons" : "Alternatives", entries: (section.alternatives ?? []).map(entry) },
    { name: "Technical details", entries: [...(section.detail ?? []).map(entry), ...tables.map(t => entry(t.id))] },
  ].filter(g => g.entries.length);
  const routes = new Map<string, { parent: string; panel: number }>();
  for (const { entries } of groups) for (const { id } of entries) {
    routes.set(id, { parent: id, panel: 0 });
    for (const [member] of families[id]?.choices ?? []) routes.set(member, { parent: id, panel: 0 });
    const e = catalog.get(id);
    if (e?.kind === "figure") figureViews[e.view].forEach((view, panel) => {
      if (!view.startsWith("raw-") && !routes.has(view)) routes.set(view, { parent: id, panel });
    });
  }
  for (const [id, parent] of Object.entries(presets)) {
    if (routes.has(parent)) routes.set(id, { parent, panel: 0 });
  }
  for (const item of items) {
    if (!item.group.startsWith("Notebook · ")) continue;
    const dataset = item.group.slice("Notebook · ".length);
    const parent = dataset === "news" ? "raw-media" : "raw-" + dataset;
    if (routes.has(parent)) routes.set(item.id, { parent, panel: 0 });
  }
  const resolve = (requested?: string, panel = 0) => {
    const id = requested && routes.has(requested) ? requested : section.main[0];
    const { parent, panel: defaultPanel } = routes.get(id)!;
    const figure = catalog.get(id) ?? catalog.get(parent);
    const count = figure?.panels ?? (figure?.kind === "figure" ? figureViews[figure.view].length : 1);
    return { id, parent, panel: panel > 0 && panel < count ? panel : defaultPanel };
  };
  return { groups, routes, resolve, title, catalog };
}
