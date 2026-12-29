import { datasets } from "./eda";
import { exhibitTitle, type Coverage, type Frame, type Result } from "./types";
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
  "figure-event-window-coverage": {
    title: "Event windows and valid returns", label: "Coverage view",
    choices: [["figure-event-window-coverage", "TTF timeline"], ["event-calendar", "Planned and eligible sessions by market"]],
  },
  "figure-hac-sensitivity": {
    title: "HAC bandwidth sensitivity", label: "Hypothesis",
    choices: [["figure-hac-sensitivity", "H1 · TTF abnormal return"], ["hac-h2", "H2 · Matched TTF–Henry Hub gap"]],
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
    alternatives: ["figure-indexed-futures", "figure-dispersion", "figure-gas-supply-indicators", "figure-weather-and-generation", "figure-conflict-news-shares", "seasonal-storage"],
  },
  "event-study": {
    main: ["event-paths", "event-estimates", "figure-event-window-coverage"],
    detail: ["event-reference", "figure-framework"],
  },
  benchmarks: {
    main: ["figure-ttf-henry-hub-paths", "pair-paths", "pair-estimates", "joint-contrasts", "common-three", "common-four"],
    detail: ["pair-baselines", "common-three-dates", "common-four-dates"],
  },
  did: { main: ["did-estimates", "figure-pre-event-assessment", "pretrend-tests"] },
  ols: {
    main: ["daily-coefs", "weekly-coefs", "news-models-coefs", "figure-physical-coefficients"],
    alternatives: ["table-physical-specifications", "fit"],
  },
  robustness: {
    main: ["inference-comparison", "figure-hac-sensitivity", "joint-projections", "figure-scaled-event-returns", "roll-returns"],
    alternatives: ["matching-references", "short-references", "influence-summary", "influence", "historical", "roll-prices", "table-bcom-market-model", "table-hdd-timing"],
    detail: ["diagnostics", "figure-residual-diagnostics", "stationarity", "daily-vif", "daily-influence"],
  },
  "mean-forecasting": {
    main: ["mean-scores", "figure-annual-forecast-accuracy", "mean-path-ols"],
    detail: ["generation-folds", "tuning", "grid-elasticnet"],
  },
  "quantile-forecasting": {
    main: ["intervals", "score-comparisons", "calibration", "pinball", "quantile-path-qrf"],
    detail: ["annual-loss-comparisons", "paired-daily-scores", "forecast-chronology", "grid-qrf"],
  },
};

const labels: Record<string, string> = {
  "table-bcom-market-model": "BCOM for H1 and H2",
  "table-hdd-timing": "HDD timing on 135 common weeks",
  "raw-ttf": "Dutch TTF",
  "event-paths": "Daily and cumulative abnormal returns",
  "pair-paths": "Daily and cumulative market gaps",
  "figure-annual-forecast-accuracy": "Annual forecast accuracy",
  "generation-folds": "Validation schedule for both input sets",
  "weekly-coefs": "Weekly physical adjustment and sample · Additional app table",
  "diagnostics": "Residual and functional-form diagnostics",
  "figure-ttf-henry-hub-paths": "TTF–Henry Hub daily and cumulative gaps",
  "figure-pre-event-assessment": "Pre-event gaps and indexed prices",
  "figure-scaled-event-returns": "Volatility-normalised comparisons and counts",
};

export const chartChoices: Record<string, { label: string; options: [string, string][] }> = {
  "event-study": {
    label: "Event study",
    options: [["event-paths", "Return paths"], ["figure-event-window-coverage", "Event calendar"]],
  },
  benchmarks: {
    label: "Matched comparisons",
    options: [
      ["figure-ttf-henry-hub-paths", "TTF–Henry Hub"], ["pair-paths", "Market paths"], ["pair-estimates", "Pair estimates"],
      ["joint-contrasts", "All contrasts"], ["common-three", "H3 components"], ["common-four", "H4 components"],
    ],
  },
  did: {
    label: "Comparison window",
    options: [
      ["figure-pre-event-assessment", "Pre-event"], ["did-estimates", "Short [0, +7]"],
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
  H1: "event-estimates", H2: "joint-contrasts", H3: "joint-contrasts", H4: "joint-contrasts", H5: "figure-physical-coefficients",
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
  "figure-ttf-price-history": "raw-ttf",
  "figure-ttf-abnormal-returns": "event-paths",
  "ttf-ar-references": "event-paths",
  "ttf-car-references": "event-paths",
  "event-cumulative": "event-paths",
  "figure-ttf-nbp-paths": "pair-paths",
  "figure-brent-wti-paths": "pair-paths",
  "pair-direct-daily": "pair-paths",
  "pair-direct-cumulative": "pair-paths",
  "ttf-hh-horizon": "figure-ttf-henry-hub-paths",
  "table-weekly-sample": "weekly-coefs",
  "matching": "matching-references",
  "welch-event": "inference-comparison",
  "weekly-specification-check": "diagnostics",
  "daily-specification-check": "diagnostics",
  "mean-generation": "mean-scores",
  "mean-path-zeroreturn": "mean-path-ols",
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
    if (e) return exhibitTitle(e, e.caption.split(" — Panel A")[0]);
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
