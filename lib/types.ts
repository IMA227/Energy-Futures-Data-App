export type Cell = string | number | null;
export type Row = Cell[];
export type Chart = {
  x: string;
  facetBy?: string;
  xTitle?: string;
  ys: string[];
  series?: string | null;
  type?: "line" | "bar" | "scatter";
};
export type Frame = {
  id?: string;
  title: string;
  columns: string[];
  rows: Row[];
  unit: string;
  note: string;
  source: string;
  relatedNotebooks?: string[];
  sha256?: string;
  verifiedOn?: string;
  chart?: Chart | null;
  market?: string;
  filters?: string[];
  defaults?: Record<string, string>;
  kind: string;
  units?: Record<string, string>;
};
export type BlobRef = { file: string; sha256: string; bytes: number };
export type Coverage = {
  id: string;
  kind: string;
  number: string | null;
  caption: string;
  tab: string;
  view: string;
  units: string;
  source: string;
  origin: { latexLabel: string | null; pdfPage: number | null };
  route: string;
  panels?: number;
  panelTitles?: string[];
  blob?: BlobRef;
};

export function exhibitTitle(entry: Coverage, caption = entry.caption) {
  if (entry.number === "notation") return caption;
  const label = entry.number === null
    ? entry.source
    : (entry.kind === "table" ? "Table " : "Figure ") + entry.number;
  return label + " · " + caption;
}

export type Result = {
  id: string;
  title: string;
  tab: string;
  group: string;
  unit: string;
  units?: Record<string, string>;
  facetBy?: string;
  x: string | null;
  ys: string[];
  series?: string | null;
  filters: string[];
  default: Record<string, string>;
  chart: string;
  note: string;
  kind: string;
  sources: { path: string; sha256: string }[];
  count: number;
  verifiedOn: string;
  blob: BlobRef;
};
// Keep the verified source keys for filtering and scoring. Translate them only for readers.
const newsTerms: Record<string, string> = {
  NoNews: "No news",
  AllMediaNews: "With news",
  AllMedia: "With news",
  "AllMedia QRF": "QRF with news",
  NewsAllMediaShare: "Conflict-news share",
  NewsAllMediaShare_L1: "Lagged conflict-news share",
  D0: "Daily without news", DAll: "Daily with news",
  W0: "Weekly without news", WAll: "Weekly with news",
};

export function newsLabel(value: string, frameId?: string): string {
  if (value === "AllMedia" && frameId?.startsWith("nb-news-")) return "Conflict news indicator";
  if (Object.hasOwn(newsTerms, value)) return newsTerms[value];
  const field = /^(AllMedia|NoNews)_(lower|upper|width|miss_distance|score)$/.exec(value);
  if (field) return newsTerms[field[1]] + " · " + field[2].replace("_", " ");
  return value.replace(/ · (AllMediaNews|NoNews)$/, (_, key: string) => " · " + newsTerms[key]);
}

export const prettify = (s: string) => labels[s] ?? newsLabel(s).replaceAll("_", " ");

/** Use the release-specific scale. The same field can have different units across outputs. */
export function columnTitle(frame: Frame, key: string): string {
  const name = key === "compounded_percent" && frame.id === "roll-returns"
    ? "Compounded abnormal gain (TTF) or relative gain (pairs)"
    : prettify(key);
  const unit = frame.units?.[key];
  if (!unit || name.includes("(log pp)") || name.includes("(log pp/session)")) return name;
  const short = unit
    .replace("log percentage points", "log pp")
    .replace(" of observed returns", "");
  if (name.toLowerCase().endsWith(short.toLowerCase())) return name;
  return `${name} (${short})`;
}

const labels: Record<string, string> = {
  daily_main: "Daily baseline · HAC 7",
  weekly_main: "Weekly baseline · one lag · HAC 4",
  weekly_current_HDD_only: "Current-week HDD only · 135 weeks · Table E.7",
  Baseline_generation: "Wind and B11",
  Omit_wind_hydro: "Neither",
  generation_inputs: "Generation inputs",
  max_lag_calendar_days: "HAC bandwidth (days)",
  TTF_NBP: "TTF–NBP",
  TTF_HenryHub: "TTF–Henry Hub",
  TTF_JKM: "TTF–JKM",
  Brent_WTI: "Brent–WTI",
  compounded_percent: "Compounded abnormal gain",
  historical_mean_log_pp: "Historical mean",
  historical_differential_mean_log_pp: "Historical mean gap",
  normal_mean: "Reference mean",
  Yahoo_Close: "Yahoo close",
  March_SET: "March settlement",
  April_SET: "April settlement",
  Yahoo_minus_matching_SET: "Yahoo close minus matching settlement",
  April_return: "April contract return",
  direct_CBR: "Direct gap",
  centred_CBR: "Centred gap",
  common_direct_CBR: "Common-sample direct gap",
  nominal_coverage: "Nominal coverage",
  miss_rate_pct: "Miss rate",
  miss_penalty: "Miss penalty",
  mean_miss_distance: "Mean miss distance",
  improvement_pct: "Improvement",
  relative_reduction_pct: "Relative reduction",
  min_estimate: "Minimum estimate",
  max_estimate: "Maximum estimate",
  min_CI_low: "Minimum lower limit",
  max_CI_high: "Maximum upper limit",
  coefficient_log_pp: "Coefficient (log pp)",
  prediction: "Issued forecast",
  historical_mean: "Historical mean",
  residual_RMSE: "Residual RMSE (log pp)",
  residual_MAE: "Residual MAE (log pp)",
  StorageFill: "2022 filling",
  StorageFillReference: "2018–2021 reference",
  StorageGap: "Filling gap (pp)",
  ISOWeek: "ISO week",
  EventTime: "Source sessions from invasion",
  mean_width: "Mean interval width",
  coverage: "Observed coverage",
  queried_days: "Days in source week",
  post_7: "Primary [0, +7]",
  ElasticNet: "Elastic Net",
  QRF: "QRF",
  AR: "Abnormal return",
  CAR_from_event0: "CAR from invasion",
  CAR_from_minus30: "CAR from anticipation",
  BR: "Daily direct difference",
  centred_BR: "Daily centred difference",
  direct_cumulative_log_pp: "Direct cumulative difference",
  daily_gap_log_pp: "Daily matched difference",
  matched_count: "Cumulative matched intervals",
  reference_count: "Reference intervals",
  reference_mean_log_pp: "Reference mean difference (log pp)",
  centred_cumulative_log_pp: "Centred cumulative difference",
  direct_cumulative_from_event0: "Cumulative direct difference",
  centred_cumulative_from_event0: "Cumulative centred difference",
  CI_low: "Lower 95% limit",
  CI_high: "Upper 95% limit",
  estimate_log_pp: "Estimate (log pp)",
  CI_low_log_pp: "Lower 95% limit (log pp)",
  CI_high_log_pp: "Upper 95% limit (log pp)",
  HAC_SE_log_pp: "HAC standard error (log pp)",
  normal_mean_log_pp: "Normal mean (log pp/session)",
  AR_CI_high: "AR upper 95% limit",
  AR_CI_low: "AR lower 95% limit",
  HAC_bandwidth_sessions: "HAC bandwidth (sessions)",
  hypothesis: "Hypothesis",
  procedure: "Inference procedure",
  se_log_pp: "Standard error (log pp)",
  df: "Degrees of freedom",
  reference_n: "Reference observations",
  event_n: "Event observations",
  ci95_low_log_pp: "Lower 95% limit (log pp)",
  ci95_high_log_pp: "Upper 95% limit (log pp)",
  CI_below_zero: "Intervals below zero",
  AuditedReturn: "Eligible log return",
  R2: "R²",
  OOS_R2: "Out-of-sample R²",
  p_two_sided: "Two-sided p",
  HAC_SE: "HAC standard error",
  post_endpoint: "Post-event endpoint",
  estimation: "Reference period",
  window: "Event window",
  period: "Evaluation period",
  variant: "News specification",
  normalised_status: "Normalisation status",
  rolling_sd_20: "20-session dispersion",
  log_pp: "Return differential (log pp)",
  interval_score: "Interval score",
  CAR_log_pp: "CAR (log pp)",
  q10: "10th percentile",
  q50: "Median",
  q90: "90th percentile",
  coverage_pct: "Observed coverage",
  sum_coefficients: "Sum of lag coefficients",
  mechanism: "Physical indicator",
  term: "Regressor",
  default: "Default",
  conflict_news_share_pct: "Conflict-news share (%)",
  share_pct: "Conflict-news share (%)",
  pooled_share_pct: "Pooled conflict-news share (%)",
  mean_daily_share_pct: "Mean daily conflict-news share (%)",
  arithmetic_mean_daily_share_pct: "Arithmetic mean daily conflict-news share (%)",
  median_daily_share_pct: "Median daily conflict-news share (%)",
  current_share_pct: "Current conflict-news share (%)",
  reconstructed_two_day_share_pct: "Reconstructed two-day conflict-news share (%)",
  HistoricalMean: "Historical mean",
  ZeroReturn: "Zero return",
  RandomForest: "Random Forest",
  LinearQR: "Linear quantile regression",
  HistoricalQuantiles: "Recursive historical quantiles",
  HenryHub: "Henry Hub",
  main: "Original reference",
  long_396: "Longer reference",
  short_180: "Reference [−180, −31]",
  short_120: "Reference [−120, −31]",
  main_7: "Primary [0, +7]",
  pre_30: "Anticipation [−30, −1]",
  post_30: "Extended [0, +30]",
  around_7: "Around event [−7, +7]",
};
export const MARKET_COLOURS: Record<string, string> = {
  TTF: "#1c9d9a",
  HenryHub: "#ba6c20",
  "Henry Hub": "#ba6c20",
  NBP: "#876dcc",
  JKM: "#ce527f",
  Brent: "#3b79bb",
  WTI: "#89923a",
};
