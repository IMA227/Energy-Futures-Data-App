import { isNum } from "./analytics";
import { prettify, type Frame, type Row } from "./types";

const decimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const fmt = (n: number) => (n && Math.abs(n) < 0.01 ? n.toPrecision(2) : decimal.format(n)).replace(/^-/, "−");
const agreement = (n: number, singular: string, plural: string) => n === 1 ? singular : plural;
const session = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const labels: Record<string, string> = {
  short_120: "120-session reference", short_180: "180-session reference",
  weekly_common_two_lag: "Two weekly lags", AllMedia: "All-media news",
  Historical: "Historical quantiles", OOS_R2: "out-of-sample R²",
  pinball_loss: "pinball loss", interval_score: "interval score", mean_width: "mean interval width",
  adjusted_R2: "Adjusted R²", valid_n: "Eligible returns", mean: "Mean", estimate: "Estimate",
  NewsAllMediaShare: "all-media news", NewsPanelShare: "newspaper-panel news",
  NewsAllMediaShare_L1: "lagged all-media news", NewsPanelShare_L1: "lagged newspaper-panel news",
};
function label(v: unknown): string {
  if (v == null) return "";
  const k = String(v);
  if (Object.hasOwn(labels, k)) return labels[k];
  const value = prettify(k);
  return typeof value === "string" ? value : k;
}
const unitText = (unit: string) => {
  if (!unit || unit.includes("=") || unit.length > 40) return "";
  return unit.startsWith("%") ? unit : " " + unit.replace("log percentage points", "log pp");
};

type Point = { row: Row; value: number };
function bounds(points: Point[]) {
  let low = points[0], high = low;
  for (const point of points) {
    if (point.value < low.value) low = point;
    if (point.value > high.value) high = point;
  }
  return { low, high };
}

// Use the unsorted chart selection. Missing or hidden values must never become zero.
function selection(frame: Frame, rows: Row[]) {
  const columns = new Map(frame.columns.map((k, i) => [k, i]));
  const get = (row: Row, key: string) => row[columns.get(key) ?? -1];
  const text = (row: Row, key: string) => label(get(row, key));
  const distinct = (key: string) => [...new Set(rows.map(r => text(r, key)).filter(Boolean))];
  const points = (key: string) => {
    const out: Point[] = [];
    for (const row of rows) {
      const value = get(row, key);
      if (isNum(value)) out.push({ row, value });
    }
    return out;
  };
  const ys = frame.chart?.ys ?? [];
  const active = ys.filter(k => rows.some(r => isNum(get(r, k))));
  const spec = (row: Row) => {
    const news = text(row, "variant");
    const version = get(row, "version") ?? get(row, "generation_inputs");
    const inputs = version === "Omit_wind_hydro" || version === "Excluded" ? "without wind and B11"
      : version === "Baseline_generation" || version === "Included" ? "with wind and B11" : "";
    return [text(row, "model") || text(row, "Model") || text(row, "Method"),
      news === "Common" ? "" : news || text(row, "News input"), news === "Common" ? "" : inputs].filter(v => v && v !== "—").join(" · ");
  };
  return { frame, rows, id: frame.id ?? "", get, text, distinct, points, active, spec };
}
type Selection = ReturnType<typeof selection>;

function forecast(s: Selection, key: string): string | null {
  const { rows, get, text, points, distinct, active, spec } = s;
  if (s.id.includes("-path-") && active.includes("Target") && distinct("Date").length === rows.length) {
    const valid = rows.filter(r => isNum(get(r, "Target")));
    if (active.includes("q10") && active.includes("q90")) {
      const paired = valid.filter(r => isNum(get(r, "q10")) && isNum(get(r, "q90")));
      const inside = paired.filter(r => get(r, "q10")! <= get(r, "Target")! && get(r, "Target")! <= get(r, "q90")!).length;
      if (paired.length) return `${spec(paired[0])} covered ${fmt(inside)} of ${fmt(paired.length)} visible returns (${fmt(100 * inside / paired.length)}%) within the nominal 80% prediction interval.`;
    }
    const prediction = active.includes("prediction") ? "prediction" : active.includes("q50") ? "q50" : "";
    if (prediction) {
      const paired = valid.filter(r => isNum(get(r, prediction)));
      const total = paired.reduce((sum, r) => sum + Math.abs(Number(get(r, "Target")) - Number(get(r, prediction))), 0);
      if (paired.length) return `${spec(paired[0])} had a mean absolute ${prediction === "q50" ? "median " : ""}forecast error of ${fmt(total / paired.length)} log pp across ${fmt(paired.length)} visible observations.`;
    }
  }
  if (!["coverage", "coverage_pct", "mean_width", "interval_score", "RMSE", "MAE", "OOS_R2", "pinball_loss"].includes(key)) return null;
  const values = points(key);
  if (!values.length) return null;
  const { low, high } = bounds(values);
  const periods = distinct("period"), quantiles = distinct("tau");
  const period = periods.length === 1 ? periods[0] === "All" ? "Pooled" : periods[0] : "";
  const scope = [period, quantiles.length === 1 ? "τ = " + quantiles[0] : ""].filter(Boolean).join(" · ");
  const prefix = scope ? scope + " · " : "";
  const measure = label(key);
  const versions = distinct("version");
  const baseline = values.find(p => get(p.row, "model") === "HistoricalMean");
  if (key === "RMSE" && period && baseline && versions.length <= 1) {
    const fitted = values.filter(p => get(p.row, "variant") !== "Common");
    if (fitted.length) {
      const better = fitted.filter(p => p.value < baseline.value).length;
      return `${prefix}${better} of ${fitted.length} fitted specifications had lower RMSE than the historical mean (${fmt(baseline.value)} log pp).`;
    }
  }
  if (key === "coverage" || key === "coverage_pct") {
    const scale = key === "coverage" ? 100 : 1;
    const below = values.filter(p => p.value * scale < 80).length;
    if (values.length === 1) return `${prefix}${spec(low.row)} covered ${fmt(low.value * scale)}% of observed returns against a nominal 80%.`;
    return `${prefix}Coverage ranged from ${fmt(low.value * scale)}% to ${fmt(high.value * scale)}%. It fell below the nominal 80% in ${below} of ${values.length} visible estimates.`;
  }
  const r2 = key === "OOS_R2", unit = r2 ? "" : " log pp";
  if (periods.length > 1 || quantiles.length > 1 || (key === "mean_width" && values.length > 1)) {
    const extra = r2 ? ` ${values.filter(p => p.value > 0).length} of ${values.length} estimates beat the historical mean on squared error.` : "";
    return `${prefix}${measure} ranged from ${fmt(low.value)} to ${fmt(high.value)}${unit} across the selection.${extra}`;
  }
  const { row, value } = r2 ? high : low;
  const ranked = values.length > 1 && values.filter(p => p.value === value).length === 1;
  const rank = ranked ? r2 ? "the highest visible " : "the lowest visible " : "a reported ";
  const coverage = get(row, "coverage");
  const detail = key === "interval_score" && isNum(coverage)
    ? ` Its nominal 80% interval covered ${fmt(coverage * 100)}% of returns.`
    : r2 ? ` Squared error was ${value < 0 ? "higher than" : value > 0 ? "lower than" : "equal to"} the historical mean’s.` : "";
  return `${prefix}${spec(row)} had ${rank}${measure} of ${fmt(value)}${unit}.${detail}`;
}

function intervals(s: Selection) {
  const { rows, id, get, text, distinct } = s;
  const [lo, hi] = id.includes("comparison") && id !== "inference-comparison" ? ["ci_low", "ci_high"]
    : s.frame.columns.includes("CI_low_log_pp") ? ["CI_low_log_pp", "CI_high_log_pp"] : ["CI_low", "CI_high"];
  const ranges = rows.filter(r => isNum(get(r, lo)) && isNum(get(r, hi)));
  const excludes = (r: Row) => Number(get(r, lo)) > 0 || Number(get(r, hi)) < 0;
  const outside = ranges.filter(excludes);
  const limits = (r: Row) => ranges.includes(r)
    ? ` The 95% interval ${excludes(r) ? "excludes" : "includes"} zero.` : "";
  if (id === "did-estimates") {
    const values = s.points("coefficient");
    if (!values.length) return null;
    const first = values.find(p => get(p.row, "pair") === "TTF_HenryHub") ?? values[0];
    const pair = text(first.row, "pair");
    const gaps = values.filter(p => text(p.row, "pair") === pair);
    const changes = gaps.map(p => `${fmt(p.value)} log pp through session +${text(p.row, "post_endpoint")}`);
    return `The estimated change in the ${pair} mean daily gap was ${changes.join(" and ")}.${gaps.length === 1 ? limits(first.row) : " These comparisons do not establish causality."}`;
  }
  if (id === "h5") {
    const values = s.points("sum_coefficients").filter(p => isNum(get(p.row, "expected_sign")));
    if (!values.length) return null;
    const matches = values.filter(p => Math.sign(p.value) === get(p.row, "expected_sign"));
    const supported = matches.filter(p => outside.includes(p.row)).length;
    if (values.length === 1) {
      const { row, value } = values[0];
      return `The ${text(row, "mechanism")} lag sum (${fmt(value)} log pp per model increment) ${matches.length ? "matches" : "does not match"} the predicted sign.${limits(row)}`;
    }
    return `${distinct("model").length === 1 ? text(values[0].row, "model") + " · " : ""}${matches.length} of ${values.length} visible lag sums ${agreement(matches.length, "has", "have")} the predicted sign. ${supported} of ${values.length} ${agreement(supported, "has", "have")} a 95% interval wholly in that direction.`;
  }
  if (!ranges.length) return null;
  if (id === "joint-contrasts") {
    const h = distinct("hypothesis");
    const values = s.points("estimate_log_pp");
    if (h.length === 1 && values.length) {
      const smaller = h[0] !== "H2" && values.every(p => p.value < 0);
      const result = values.map(({ row, value }) =>
        `${fmt(smaller ? -value : value)} log pp${h[0] === "H4" ? "" : " (" + text(row, "estimation").toLowerCase() + ")"}`).join(" and ");
      if (!smaller) return `${h[0] === "H2" ? "Matched TTF minus Henry Hub CAR" : h[0] + " contrast"} was ${result}.`;
      const pair = h[0] === "H3" ? "TTF–NBP CAR" : "Brent–WTI direct";
      return `On the common sample, the absolute ${pair} gap was smaller than the absolute TTF–Henry Hub gap by ${result}.`;
    }
    return `${outside.length} of ${ranges.length} visible 95% intervals ${agreement(outside.length, "excludes", "exclude")} zero. H2 uses matched returns, while H3 and H4 use their respective common samples.`;
  }
  if (["inference-comparison", "hac-h1", "hac-h2", "joint-projections"].includes(id)) {
    const key = id === "joint-projections" ? "contrast_log_pp" : "estimate_log_pp";
    const name = distinct("hypothesis").join(" and ") || id.slice(-2).toUpperCase();
    const estimates = s.points(key);
    const point = estimates.length && new Set(estimates.map(p => fmt(p.value))).size === 1 ? `The ${name} estimate is ${fmt(estimates[0].value)} log pp. ` : "";
    const kind = id === "joint-projections" ? "projection " : "";
    if (ranges.length === 1) {
      const r = ranges[0];
      const procedure = text(r, "procedure") || "HAC " + (text(r, "bandwidth") || text(r, "HAC_bandwidth_sessions"));
      return point + `The ${procedure} 95% ${kind}interval ${excludes(r) ? "excludes" : "includes"} zero.`;
    }
    const methods = outside.map(r => text(r, "procedure") || "HAC " + (text(r, "bandwidth") || text(r, "HAC_bandwidth_sessions")));
    return point + `${outside.length} of ${ranges.length} visible 95% ${kind}intervals ${agreement(outside.length, "excludes", "exclude")} zero${methods.length && methods.length < 5 && new Set(methods).size === methods.length ? " (" + methods.join(", ") + ")" : ""}.`;
  }
  if (id.endsWith("-coefs") || id === "pretrend-tests") {
    const slopes = ranges.filter(r => get(r, "term") !== "const");
    if (!slopes.length) return null;
    const n = slopes.filter(excludes).length;
    if (id === "pretrend-tests") return `${n} of ${slopes.length} pre-event trend intervals ${agreement(n, "excludes", "exclude")} zero. These tests cannot establish parallel trends.`;
    const detail = slopes.find(r => String(get(r, "term")).startsWith("News"))
      ?? slopes.find(r => excludes(r) && !/^month/.test(text(r, "term"))) ?? slopes[0];
    const coef = get(detail, "coefficient");
    const example = isNum(coef) ? ` The conditional estimate for ${text(detail, "term")} is ${fmt(coef)} log pp per model increment.` : "";
    if (example && (slopes.length === 1 || (id === "news-models-coefs" && distinct("model").length === 1 && String(get(detail, "term")).startsWith("News"))))
      return example.trim() + limits(detail);
    return `${n} of ${slopes.length} visible 95% intervals for non-constant terms ${agreement(n, "excludes", "exclude")} zero.${example}`;
  }
  if (id === "score-comparisons" || id === "generation-interval-comparison") {
    const gain = ranges.filter(r => Number(get(r, lo)) > 0).length;
    return `${gain} of ${ranges.length} paired 95% intervals ${agreement(gain, "lies", "lie")} above zero in favour of the all-media forest. These score comparisons are conditional on the issued forecasts.`;
  }
  return null;
}

function events(s: Selection, key: string, values: Point[]) {
  const { id, get, text, distinct, active, rows } = s;
  if (id === "common-four" || id === "common-three") {
    const gap = id === "common-four" ? "direct gap" : "CAR";
    const market = id === "common-four" ? "pair" : "market";
    if (values.length <= 3 && distinct("estimation").length <= 1) {
      const results = values.map(p => text(p.row, market) + " " + fmt(p.value * 100));
      return `Common-sample ${gap} in log pp · ${results.join(", ")}.`;
    }
  }
  if (id === "event-estimates" || id === "pair-estimates") {
    const pair = id === "pair-estimates";
    const lead = values.find(p => get(p.row, pair ? "pair" : "market") === (pair ? "TTF_HenryHub" : "TTF")) ?? values[0];
    const { row, value } = lead;
    const context = [text(row, "window"), text(row, "estimation").toLowerCase()].join(" · ");
    const subject = pair ? text(row, "pair") + " " + text(row, "measure").toLowerCase() : text(row, "market") + " CAR";
    const n = get(row, "n_event"), nominal = get(row, "nominal_event_n");
    const count = isNum(n) && isNum(nominal) ? ` over ${n} of ${nominal} planned intervals` : "";
    const gain = get(row, "compounded_percent");
    const detail = !pair && isNum(gain) ? ` The compounded abnormal return was ${fmt(gain)}%.` : "";
    return `${context} · ${subject} was ${fmt(value)} log pp${count}.${detail}`;
  }
  if (id === "pretrend-prices" && active.includes("Target") && active.includes("Comparator") && distinct("pair").length === 1) {
    const both = rows.filter(r => isNum(get(r, "Target")) && isNum(get(r, "Comparator")));
    if (both.length) {
      const last = both.reduce((a, b) => Number(get(a, "EventTime")) > Number(get(b, "EventTime")) ? a : b);
      return `${text(last, "pair")} · At session ${text(last, "EventTime")}, the target price index stood at ${fmt(Number(get(last, "Target")))} and the comparator at ${fmt(Number(get(last, "Comparator")))}.`;
    }
  }
  if (id === "ttf-hh-horizon") {
    const last = bounds(s.points("EventTime")).high;
    const gaps = active.filter(k => isNum(get(last.row, k))).map(k =>
      `${k.startsWith("direct") ? "direct" : "centred"} ${fmt(Number(get(last.row, k)))} log pp`);
    return gaps.length ? `Through session ${session(last.value)}, cumulative TTF minus Henry Hub differences were ${gaps.join(" and ")}.` : null;
  }
  if (key === "Observed return" && active.includes("Normal return")) {
    const ar = rows.filter(r => isNum(get(r, key)) && isNum(get(r, "Normal return")) && isNum(get(r, "AR")));
    if (ar.length) {
      const total = ar.reduce((sum, r) => sum + Number(get(r, "AR")), 0);
      if (ar.length === 1) return `TTF’s abnormal return on ${text(ar[0], "Date")} was ${fmt(total)} log pp.`;
      return `Across ${ar.length} eligible sessions, TTF returns exceeded the reference mean on ${ar.filter(r => Number(get(r, "AR")) > 0).length}. The abnormal returns sum to ${fmt(Math.abs(total) < 1e-10 ? 0 : total)} log pp.`;
    }
  }
  if (key === "CAR_from_event0" || (id === "pair-paths" && distinct("representation").length === 1 && text(rows[0], "representation").startsWith("Cumulative"))) {
    const last = values.reduce((a, b) => Number(get(b.row, "EventTime")) > Number(get(a.row, "EventTime")) ? b : a);
    const end = get(last.row, "EventTime");
    const current = values.filter(p => get(p.row, "EventTime") === end);
    const amounts = current.map(({ row, value }) =>
      `${text(row, "market") || text(row, "pair") || "TTF"} ${fmt(value)} log pp (${text(row, "reference") || text(row, "comparison")})`);
    if (amounts.length <= 2) return `${key === "CAR_from_event0" ? "CAR" : "Cumulative gap"} from session 0 through ${session(Number(end))} · ${amounts.join(" and ")}.`;
  }
  if (["AR", "BR", "daily_gap_log_pp"].includes(key) || (id === "pair-paths" && distinct("representation").length === 1 && text(rows[0], "representation") === "Daily")) {
    const { row, value } = values.reduce((a, b) => Math.abs(a.value) >= Math.abs(b.value) ? a : b);
    const name = key === "AR" ? "abnormal return" : "daily gap";
    const context = [text(row, "market") || text(row, "pair"), text(row, "reference") || text(row, "comparison")].filter(Boolean).join(" · ");
    const dates = new Set(values.map(p => get(p.row, "Date")));
    const description = dates.size === 1 ? name : `largest ${name} in absolute terms across ${fmt(dates.size)} eligible dates`;
    return `${context ? context + " · " : ""}The ${description} was ${fmt(value)} log pp on ${text(row, "Date")}.`;
  }
  if (active.includes("nominal_n") && active.includes("valid_n")) {
    const missing = rows.filter(r => Number(get(r, "valid_n")) < Number(get(r, "nominal_n")));
    return `${missing.length} of ${rows.length} visible windows ${agreement(missing.length, "has", "have")} fewer eligible returns than planned sessions.`;
  }
  return null;
}

function table(s: Selection) {
  const { frame, rows, get, text, points, id } = s;
  if (id.startsWith("nb-")) {
    const checks: Record<string, string> = { JB_p_value: "Jarque–Bera", ADF_p: "ADF", p_value: "Ljung–Box" };
    for (const [k, name] of Object.entries(checks)) {
      if (!frame.columns.includes(k) || (k === "p_value" && id !== "nb-news-ljung-box")) continue;
      const tests = points(k);
      if (tests.length) {
        const n = tests.filter(p => p.value < 0.05).length;
        return `The ${name} p-value was below 0.05 in ${n} of ${tests.length} visible tests.`;
      }
    }
    const magnitudes = points("absolute_value");
    if (magnitudes.length) {
      const row = bounds(magnitudes).high.row;
      return `The largest absolute movement in the selected rows occurred on ${text(row, "Index")}.`;
    }
    const fields: Record<string, string> = {
      Mean_Return_Log_PP: "Mean return (log pp)", SD_Return_Log_PP: "Return dispersion (log pp)",
      Close: "Closing price in the original quote units", storage_fill_pct: "Storage fill (%)",
      sendOut_gwh_day: "LNG send-out (GWh/day)", HDD_Anomaly: "Heating degree-day anomaly",
      HDD_Europe_PopWeighted: "Population-weighted heating degree days",
      Wind_Main_GWh: "Wind generation (GWh)", Hydro_Main_B11_GWh: "B11 hydropower (GWh)",
      pooled_share_pct: "Pooled news share (%)", share_pct: "News share (%)",
      Pearson: "Pearson correlation", ACF: "Autocorrelation", valid_returns: "Valid return count",
      Valid_Days: "Days with observations", rows_missing: "Missing rows",
      Weekly_End_Fill_Pct: "End-of-week storage fill (%)", Weekly_SendOut_GWh: "Weekly send-out (GWh)",
      Weekly_Observed_HDD: "Observed weekly heating degree days",
      Weekly_HDD_Total: "Weekly heating degree days", Weekly_Wind_GWh: "Weekly wind generation (GWh)",
      Weekly_Hydro_GWh: "Weekly hydropower (GWh)", reference_years_available: "Available reference years",
      change_pp: "Change in news share (percentage points)", observed_days: "Days with observations",
      missing_values: "Missing values per field", mean_observed_outlets: "Mean observed outlets",
      reconstructed_two_day_share_pct: "Two-day news share (%)", complete_weeks: "Complete weeks",
      percent: "Share of days (%)", n_contiguous: "Contiguous observations",
      count: "Observation count", n: "Sample size",
    };
    for (const [key, name] of Object.entries(fields)) {
      if (!frame.columns.includes(key)) continue;
      const data = points(key);
      if (!data.length) continue;
      const { low, high } = bounds(data);
      return low.value === high.value ? `${name} was ${fmt(low.value)} in the selection.`
        : `${name} ranged from ${fmt(low.value)} to ${fmt(high.value)} across the selected rows.`;
    }
  }
  if (frame.columns.includes("Statistic") && frame.columns.includes("Value")) {
    const selected = points("Value");
    const median = selected.find(p => get(p.row, "Statistic") === "Median") ?? selected[0];
    if (median) return `The selected sample has a reported ${text(median.row, "Statistic").toLowerCase()} of ${fmt(median.value)}${unitText(text(median.row, "Unit"))}.`;
  }
  if (id === "historical-counts" && rows.length <= 2) {
    return rows.map(r => `${text(r, "hypothesis")} · ${text(r, "normalised_exceedances")} of ${text(r, "normalised_n")} historical windows reached the volatility-scaled event magnitude.`).join(" ") + " These are descriptive counts.";
  }
  if (id === "roll-prices") {
    const differences = points("Yahoo_minus_matching_SET");
    if (differences.length) {
      const delta = differences.reduce((a, b) => Math.abs(a.value) > Math.abs(b.value) ? a : b);
      return `The largest absolute difference between the close and the matching settlement was ${fmt(Math.abs(delta.value))} EUR/MWh on ${text(delta.row, "Date")}.`;
    }
  }
  if (id === "annual-loss-comparisons") {
    const comparisons = points("mean_difference");
    if (comparisons.length) {
      const n = comparisons.filter(p => p.value > 0).length;
      return `The all-media forest had a lower interval score than its benchmark in ${n} of ${comparisons.length} annual comparisons.`;
    }
  }
  if (id === "paired-daily-scores") {
    const matched = rows.filter(r => isNum(get(r, "AllMedia_score")) && isNum(get(r, "Historical_score")));
    if (matched.length) {
      const lower = matched.filter(r => Number(get(r, "AllMedia_score")) < Number(get(r, "Historical_score"))).length;
      return `The all-media forest had a lower interval score than historical quantiles on ${lower} of ${matched.length} visible dates.`;
    }
  }
  if (id.endsWith("-specification-check") || id === "functional-form-tests") {
    const p = points("p");
    if (p.length === 1) return `The fitted-value test gave a p-value of ${fmt(p[0].value)}.`;
  }
  if (id === "diagnostics" || id === "stationarity") {
    const key = id === "diagnostics" ? "LB_p" : "ADF_p";
    const p = points(key);
    if (p.length) return `${p.filter(v => v.value < 0.05).length} of ${p.length} reported ${key === "ADF_p" ? "ADF" : "Ljung–Box"} tests have a p-value below 0.05.`;
  }
  if (id === "daily-influence" || id === "weekly-influence") {
    const flags = rows.filter(r => get(r, "large_Cooks_flag") != null);
    if (flags.length) return `Cook’s distance flagged ${flags.filter(r => get(r, "large_Cooks_flag") === "True").length} of ${flags.length} selected observations for review.`;
  }
  if (id === "influence-summary") {
    const signed = rows.filter(r => Number(get(r, "min_estimate")) > 0 || Number(get(r, "max_estimate")) < 0);
    return `The coefficient retained the same sign across all refits in ${signed.length} of ${rows.length} selected checks.`;
  }
  if (id === "matching-references" || id === "matching" || id === "welch-event") {
    const range = id === "welch-event" ? ["ci95_low_log_pp", "ci95_high_log_pp"] : ["CI_low", "CI_high"];
    const available = rows.filter(r => range.every(k => isNum(get(r, k))));
    if (available.length) {
      const n = available.filter(r => Number(get(r, range[0])) > 0 || Number(get(r, range[1])) < 0).length;
      return `${n} of ${available.length} selected 95% intervals ${agreement(n, "excludes", "exclude")} zero.`;
    }
  }
  if (id.startsWith("common-") && id.endsWith("-dates"))
    return `The selection covers ${s.distinct("Date").length} distinct matched end dates across ${id.includes("three") ? "three" : "four"} markets.`;
  if (id === "event-reference") {
    const values = points("historical_mean_log_pp");
    if (values.length) {
      const { low, high } = bounds(values);
      return `Reference mean returns were ${low === high ? fmt(low.value) : fmt(low.value) + " to " + fmt(high.value)} log pp per eligible interval.`;
    }
  }
  if (frame.columns.includes("RMSE") && (frame.columns.includes("Method") || frame.columns.includes("Model"))) return forecast(s, "RMSE");
  if (frame.columns.includes("Interval score (log pp)") && frame.columns.includes("Method")) {
    const values = points("Interval score (log pp)");
    if (values.length) {
      const { low } = bounds(values);
      return `${text(low.row, "Method")} · ${text(low.row, "News variant")} recorded ${values.length > 1 ? "the lowest visible" : "an"} interval score of ${fmt(low.value)} log pp.`;
    }
  }
  for (const key of ["CAR log pp", "CAR, log pp", "Mean (log pp)", "Log return (log pp)", "Adjusted R²", "log_pp", "coefficient_log_pp", "VIF", "validation_loss", "training_n", "validation_n"]) {
    if (!frame.columns.includes(key)) continue;
    const values = points(key);
    if (!values.length) continue;
    const { low, high } = bounds(values);
    const name = key === "validation_loss" ? "Validation loss" : key === "training_n" ? "Training sample size" : key === "validation_n" ? "Validation sample size" : label(key);
    return low.value === high.value ? `${name} was ${fmt(low.value)} in the selection.`
      : `${name} ranged from ${fmt(low.value)} to ${fmt(high.value)} across the selected rows.`;
  }
  // Text-only reference material has no common outcome to calculate.
  const finding = frame.columns.find(c => /^(main finding|result|annual result|interpretation)$/i.test(c));
  if (finding && rows.length === 1) return text(rows[0], finding) || null;
  return null;
}

export function interpretSelection(frame: Frame, rows: Row[]): string | null {
  if (!rows.length) return null;
  const s = selection(frame, rows);
  if (!frame.chart) return table(s);
  const { id, active, text, get, points, distinct } = s;
  const key = active[0];
  if (!key) return null;
  const values = points(key);
  const reading = forecast(s, key) ?? intervals(s) ?? events(s, key, values);
  if (reading) return reading;

  const sum = (k: string) => points(k).reduce((total, p) => total + p.value, 0);
  if (id === "indexed" && active.length > 1) {
    const highs = active.map(k => ({ key: k, ...bounds(points(k)).high }));
    const peak = highs.reduce((a, b) => a.value >= b.value ? a : b);
    return `Of the ${active.length} visible markets, ${label(peak.key)} reached the highest index level (${fmt(peak.value)} on ${text(peak.row, "Date")}).`;
  }
  if (id === "historical-distribution") {
    return distinct("hypothesis").map(h => {
      const slice = rows.filter(r => text(r, "hypothesis") === h);
      const total = (k: string) => slice.reduce((n, r) => n + Number(get(r, k)), 0);
      return `${h} · ${total("exceeding_windows")} of ${total("count")} windows in the displayed bins reached the volatility-scaled event magnitude.`;
    }).join(" ") + " These counts are descriptive.";
  }
  if (active.includes("Available") && active.includes("Missing")) {
    const n = sum("Available"), missing = sum("Missing");
    return `${fmt(n)} ${agreement(n, "observation was", "observations were")} available and ${fmt(missing)} ${agreement(missing, "was", "were")} missing across the selected periods.`;
  }
  if (active.includes("Eligible targets") && active.includes("All source sessions")) {
    const { row, value } = points("Eligible targets").at(-1)!;
    return `By ${text(row, "Period")}, ${fmt(value)} of ${text(row, "All source sessions")} source sessions provided eligible training targets.`;
  }
  if (active.includes("Eligible targets") && active.includes("Source sessions")) {
    return `${text(rows[0], "Tuning month")} · The visible validation folds contain ${fmt(sum("Eligible targets"))} eligible targets across ${fmt(sum("Source sessions"))} source sessions.`;
  }
  const { low, high } = bounds(values);
  if (key === "Count" && frame.chart.x === "Interval" && high.value > 0) {
    return `The most frequent visible interval, ${text(high.row, "Interval")}, contained ${fmt(high.value)} of ${fmt(sum("Count"))} observations.`;
  }
  const unit = key === "adjusted_R2" ? "" : unitText(frame.units?.[key] ?? frame.unit);
  const subject = key === "Value" || key === "Level" ? frame.title
    : key === "Target" && id.includes("-path-") ? "Observed return" : label(key).replace(" (log pp)", "");
  const axis = frame.chart.x;
  const x = text(high.row, axis);
  const month = id.startsWith("seasonal-") || axis === "Month" || frame.chart.xTitle === "Month of year";
  const location = month && Number(x) >= 1 && Number(x) <= 12
    ? new Date(2000, Number(x) - 1).toLocaleString("en-GB", { month: "long" })
    : axis === "EventTime" ? "session " + x : axis === "ISOWeek" ? "week " + x : x;
  const context = [frame.chart.series && text(high.row, frame.chart.series), location].filter(Boolean).join(" · ");
  if (low.value === high.value) return `${subject} was ${fmt(high.value)}${unit}${values.length === 1 && context ? " (" + context + ")" : " across the selection"}.`;
  const peak = axis === "Date" && !month && !frame.chart.series ? " The peak was on " + x + "."
    : context ? " Peak · " + context + "." : "";
  return `${subject} ranged from ${fmt(low.value)} to ${fmt(high.value)}${unit} across ${fmt(values.length)} values.${peak}`;
}
