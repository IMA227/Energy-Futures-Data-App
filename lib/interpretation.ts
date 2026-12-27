import { isNum } from "./analytics";
import { prettify, type Frame, type Row } from "./types";

const decimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const fmt = (n: number) => (n && Math.abs(n) < 0.01 ? n.toPrecision(2) : decimal.format(n)).replace(/^-/, "−");
const agreement = (n: number, singular: string, plural: string) => n === 1 ? singular : plural;
const session = (n: number) => (n > 0 ? "+" : "") + fmt(n);
const labels: Record<string, string> = {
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
    if (frame.id === "calibration" || frame.id === "generation-calibration") {
      if (get(row, "model") === "Historical") return "Historical quantiles";
      return ["QRF", text(row, "model"), inputs].filter(Boolean).join(" · ");
    }
    return [text(row, "model") || text(row, "Model") || text(row, "Method"),
      news === "Common" ? "" : news || text(row, "News input"), news === "Common" ? "" : inputs].filter(v => v && v !== "—").join(" · ");
  };
  return { frame, rows, id: frame.id ?? "", get, text, distinct, points, active, spec };
}
type Selection = ReturnType<typeof selection>;

// Use manuscript precision when two-decimal labels would conceal small score differences.
const forecastNumber = (n: number) => n !== 0 && Math.abs(n) < 0.00005
  ? fmt(n) : n.toFixed(4).replace(/^-/, "−");

function forecastPath(s: Selection): string | null {
  const { rows, get, active, spec } = s;
  const dates = (sample: Row[]) => new Set(sample.map(r => get(r, "Date"))).size;
  const target = rows.filter(r => isNum(get(r, "Target")));
  const raw = ["Raw 10th percentile", "Raw median", "Raw 90th percentile"];
  if (raw.every(k => active.includes(k))) {
    const complete = rows.filter(r => raw.every(k => isNum(get(r, k))));
    if (complete.length) {
      const crossed = complete.filter(r => get(r, "Raw quantiles crossed") === "Yes").length;
      return `${crossed} of ${fmt(complete.length)} visible raw quantile triplets crossed. The thesis uses ordered quantiles for scoring.`;
    }
  }
  if (!target.length) return null;
  // A text search can leave distinct dates from different models or input sets.
  const groups = new Set(rows.map(r => JSON.stringify(["model", "variant", "generation_inputs"].map(k => get(r, k)))));
  const n = dates(target);
  if (groups.size > 1 || n !== target.length) {
    return `The selection spans ${groups.size} specifications and ${fmt(n)} distinct target ${n === 1 ? "date" : "dates"}. Select one specification to assess its forecasts.`;
  }
  if (active.includes("q10") && active.includes("q90")) {
    const paired = target.filter(r => isNum(get(r, "q10")) && isNum(get(r, "q90")));
    const inside = paired.filter(r => Number(get(r, "q10")) <= Number(get(r, "Target")) &&
      Number(get(r, "Target")) <= Number(get(r, "q90"))).length;
    if (paired.length) return `${spec(paired[0])} covered ${fmt(inside)} of ${fmt(paired.length)} visible returns (${fmt(100 * inside / paired.length)}%) within the nominal 80% prediction interval.`;
  }
  const prediction = ["prediction", "q50", "historical_mean"].find(k => active.includes(k));
  if (!prediction) return null;
  const paired = target.filter(r => isNum(get(r, prediction)));
  if (!paired.length) return null;
  const total = paired.reduce((sum, r) => sum + Math.abs(Number(get(r, "Target")) - Number(get(r, prediction))), 0);
  const model = prediction === "historical_mean" ? "The historical mean" : spec(paired[0]);
  const measure = prediction === "q50" ? "median forecast" : "forecast";
  return `${model} had a mean absolute ${measure} error of ${forecastNumber(total / paired.length)} log pp across ${fmt(paired.length)} visible ${paired.length === 1 ? "observation" : "observations"}.`;
}

function forecast(s: Selection, key: string): string | null {
  const { get, text, points, spec } = s;
  if (/^(mean|quantile)-path-/.test(s.id)) return forecastPath(s);
  if (!["coverage", "coverage_pct", "mean_width", "interval_score", "RMSE", "MAE", "OOS_R2", "pinball_loss"].includes(key)) return null;
  // Both input sets carry the same benchmark. Count that result once per period.
  const benchmarks = new Set<string>();
  const values = points(key).filter(({ row, value }) => {
    if (!get(row, "version") || (get(row, "variant") !== "Common" && get(row, "model") !== "Historical")) return true;
    const identity = JSON.stringify([get(row, "model"), get(row, "period"), value]);
    if (benchmarks.has(identity)) return false;
    benchmarks.add(identity);
    return true;
  });
  if (!values.length) return null;
  const { low, high } = bounds(values);
  const unique = (field: string) => [...new Set(values.map(p => text(p.row, field)).filter(Boolean))];
  const periods = unique("period"), quantiles = unique("tau");
  const period = periods.length === 1 ? periods[0] === "All" ? "Pooled" : periods[0] : "";
  const scope = [period, quantiles.length === 1 ? "τ = " + quantiles[0] : ""].filter(Boolean).join(" · ");
  const prefix = scope ? scope + " · " : "";
  const measure = label(key);
  const baseline = values.find(p => get(p.row, "model") === "HistoricalMean");
  if (key === "RMSE" && period && baseline) {
    const fitted = values.filter(p => get(p.row, "variant") !== "Common");
    if (fitted.length) {
      const better = fitted.filter(p => p.value < baseline.value).length;
      const inputs = new Set(fitted.map(p => get(p.row, "version"))).size > 1 ? " across both input sets" :
        get(fitted[0].row, "version") === "Omit_wind_hydro" ? " without wind and B11" : "";
      return `${prefix}${better} of ${fitted.length} fitted specifications${inputs} had lower RMSE than the historical mean (${forecastNumber(baseline.value)} log pp).`;
    }
  }
  if (key === "coverage" || key === "coverage_pct") {
    const pct = (p: Point) => p.value * (key === "coverage" ? 100 : 1);
    const annual = values.filter(p => text(p.row, "period") !== "All");
    const pooled = values.filter(p => text(p.row, "period") === "All");
    const below = (sample: Point[]) => sample.filter(p => pct(p) < 80).length;
    if (values.length === 1) return `${prefix}${spec(low.row)} covered ${fmt(pct(low))}% of observed returns against a nominal 80%.`;
    if (annual.length && pooled.length === 1 && new Set(values.map(p => spec(p.row))).size === 1) {
      const range = bounds(annual);
      if (annual.length === 1)
        return `${spec(low.row)} · Pooled coverage was ${fmt(pct(pooled[0]))}% and coverage in ${text(annual[0].row, "period")} was ${fmt(pct(annual[0]))}%.`;
      return `${spec(low.row)} · Pooled coverage was ${fmt(pct(pooled[0]))}%. Annual coverage ranged from ${fmt(pct(range.low))}% to ${fmt(pct(range.high))}%, below 80% in ${below(annual)} of ${annual.length} years.`;
    }
    const counts = (sample: Point[], unit: string) => `${below(sample)} of ${sample.length} ${unit}`;
    const detail = [annual.length && counts(annual, "annual estimates"), pooled.length && counts(pooled, "pooled estimates")].filter(Boolean).join(" and ");
    const range = fmt(pct(low)) === fmt(pct(high)) ? "was " + fmt(pct(low)) + "%"
      : "ranged from " + fmt(pct(low)) + "% to " + fmt(pct(high)) + "%";
    return `${prefix}Coverage ${range}. It fell below the nominal 80% in ${detail}.`;
  }
  const r2 = key === "OOS_R2", unit = r2 ? "" : " log pp";
  if (periods.length > 1 || quantiles.length > 1 || (key === "mean_width" && values.length > 1)) {
    const extra = r2 ? ` ${values.filter(p => p.value > 0).length} of ${values.length} estimates beat the historical mean on squared error.` : "";
    return `${prefix}${measure} ranged from ${forecastNumber(low.value)} to ${forecastNumber(high.value)}${unit} across the selection.${extra}`;
  }
  const { row, value } = r2 ? high : low;
  const score = forecastNumber(value);
  const tied = values.filter(p => forecastNumber(p.value) === score);
  const rank = r2 ? "highest" : "lowest";
  if (tied.length > 1) {
    const names = new Set(tied.map(p => spec(p.row)));
    if (names.size > 1) return `${prefix}${names.size} specifications share the ${rank} visible ${measure} at four decimal places (${score}${unit}).`;
  }
  const coverage = get(row, "coverage");
  const detail = key === "interval_score" && isNum(coverage)
    ? ` Its nominal 80% interval covered ${fmt(coverage * 100)}% of returns.`
    : r2 ? ` Squared error was ${value < 0 ? "higher than" : value > 0 ? "lower than" : "equal to"} the historical mean’s.` : "";
  return `${prefix}${spec(row)} had ${values.length > 1 ? "the " + rank + " visible" : "a reported"} ${measure} of ${score}${unit}.${detail}`;
}

function fittedReading(s: Selection) {
  const values = s.points("adjusted_R2");
  if (!values.length) return null;
  const models: Record<string, string> = {
    D0: "Daily without news", DAll: "Daily with all-media news", DPanel: "Daily with panel news",
    W0: "Weekly without news", WAll: "Weekly with all-media news", WPanel: "Weekly with panel news",
  };
  const names = values.map(({ row, value }) =>
    (models[s.text(row, "model")] ?? s.text(row, "model")) + " " + value.toFixed(4));
  if (s.distinct("frequency").length === 1) return "Adjusted R² · " + names.join(", ") + ".";
  const { low, high } = bounds(values);
  return `Adjusted R² ranged from ${low.value.toFixed(4)} to ${high.value.toFixed(4)} across the selected daily and weekly fits.`;
}

function slopeReading(s: Selection, row: Row) {
  const value = s.get(row, "coefficient");
  if (!isNum(value)) return "";
  const term = String(s.get(row, "term"));
  const model = String(s.get(row, "model"));
  if (term === "Return_lag1" || term === "Y_L1")
    return `The lagged-return slope was ${value.toFixed(4).replace("-", "−")} log pp per 1 log pp of lagged return (dimensionless).`;
  const name = term === "Event" ? "Event [0, +7]" : term === "Event30" ? "Event [0, +30]" : s.text(row, "term");
  const unit = term.startsWith("News") ? " per percentage point of news attention"
    : term === "HDD" && model === "weekly_current_HDD_only" ? " per degree-day of the current week’s HDD anomaly"
    : term === "HDD_L1" ? " per degree-day of the preceding week’s HDD anomaly"
    : term === "HDD" && s.id !== "weekly-coefs" && !model.startsWith("W") ? " per additional heating degree-day"
    : term.startsWith("Event") ? "" : " per model increment";
  const frequency = s.id === "news-models-coefs" ? (model.startsWith("W") ? "weekly " : "daily ") : "";
  const outcome = model === "daily_absolute_returns" ? " for absolute daily returns" : "";
  return `The conditional ${frequency}estimate for ${name}${outcome} is ${fmt(value)} log pp${unit}.`;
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
  if (id === "fit") return fittedReading(s);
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
      return `The ${text(row, "mechanism")} lag sum (${fmt(value)} log pp per ${text(row, "unit") || "model increment"}) ${matches.length ? "matches" : "does not match"} the predicted sign.${limits(row)}`;
    }
    return `${distinct("model").length === 1 ? text(values[0].row, "model") + " · " : ""}${matches.length} of ${values.length} visible lag sums ${agreement(matches.length, "has", "have")} the predicted sign. ${supported} of ${values.length} ${agreement(supported, "has", "have")} a 95% interval wholly in that direction.`;
  }
  if (["inference-comparison", "hac-h1", "hac-h2", "joint-projections"].includes(id)) {
    const key = id === "joint-projections" ? "contrast_log_pp" : "estimate_log_pp";
    const name = distinct("hypothesis").join(" and ") || id.slice(-2).toUpperCase();
    // Never combine the point for one reference with the limits for another.
    const estimates = s.points(key).filter(p => !ranges.length || ranges.includes(p.row));
    const numbers = [...new Set(estimates.map(p => fmt(p.value)))];
    const kind = id === "joint-projections" ? "projection " : "";
    const reference = (r: Row) => get(r, "reference") === "direct" ? "Direct returns" : text(r, "reference") || text(r, "estimation");
    const refs = [...new Set((ranges.length ? ranges : rows).map(reference).filter(Boolean))];
    const prefix = refs.length === 1 && distinct("hypothesis").length < 2 ? refs[0] + " · " : "";
    const point = numbers.length === 1 && (!ranges.length || estimates.length === ranges.length)
      ? `The ${name} estimate is ${numbers[0]} log pp.` : "";
    if (!ranges.length) return point ? prefix + point : numbers.length
      ? `The visible ${name} estimates are ${numbers.join(" and ")} log pp.` : null;
    const method = (r: Row) => text(r, "procedure") || "HAC " + (text(r, "bandwidth") || text(r, "HAC_bandwidth_sessions"));
    const methods = [...new Set(outside.map(method))];
    const summary = ranges.length === 1
      ? `The ${method(ranges[0])} 95% ${kind}interval ${outside.length ? "excludes" : "includes"} zero.`
      : `${outside.length} of ${ranges.length} visible 95% ${kind}intervals ${agreement(outside.length, "excludes", "exclude")} zero${methods.length && methods.length < 5 && !ranges.some(r => !excludes(r) && methods.includes(method(r))) ? " (" + methods.join(", ") + ")" : ""}.`;
    return prefix + [point, summary].filter(Boolean).join(" ");
  }
  if (id === "roll-returns" && ranges.length) {
    const bands = distinct("HAC_bandwidth_sessions");
    return (bands.length === 1 ? `HAC ${bands[0]} · ` : "") +
      `${outside.length} of ${ranges.length} visible 95% intervals ${agreement(outside.length, "excludes", "exclude")} zero across the selected contract checks.`;
  }
  if (id.endsWith("-coefs")) {
    const slopes = ranges.filter(r => get(r, "term") !== "const");
    const coefs = rows.filter(r => get(r, "term") !== "const" && isNum(get(r, "coefficient")));
    const models = distinct("model");
    const n = slopes.filter(excludes).length;
    const count = slopes.length ? `${n} of ${slopes.length} visible 95% intervals for non-constant terms ${agreement(n, "excludes", "exclude")} zero.` : "";
    if (models.length > 1)
      return [`The selection covers ${models.length} model specifications.`, count].filter(Boolean).join(" ");
    const detail = coefs.find(r => String(get(r, "term")).startsWith("News"))
      ?? coefs.find(r => outside.includes(r) && !/^month/.test(text(r, "term"))) ?? coefs[0];
    if (!detail) return count || null;
    const example = slopeReading(s, detail);
    if (coefs.length === 1 || String(get(detail, "term")).startsWith("News"))
      return example + limits(detail);
    return [count, example].filter(Boolean).join(" ");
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
  if (id === "pretrend-tests") {
    const slopes = ranges.filter(r => get(r, "term") !== "const");
    if (!slopes.length) return null;
    const n = slopes.filter(excludes).length;
    return `${n} of ${slopes.length} pre-event trend intervals ${agreement(n, "excludes", "exclude")} zero. These tests cannot establish parallel trends.`;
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
    const market = pair ? "pair" : "market";
    const focused = values.filter(p => get(p.row, market) === get(row, market));
    if (focused.length > 1) {
      const byMeasure = pair ? [...new Set(focused.map(p => text(p.row, "measure")))] : ["CAR"];
      const ranges = byMeasure.map(name => {
        const group = pair ? focused.filter(p => text(p.row, "measure") === name) : focused;
        const { low, high } = bounds(group);
        const span = fmt(low.value) === fmt(high.value) ? fmt(low.value) : fmt(low.value) + " to " + fmt(high.value);
        return name + " " + span + " log pp";
      });
      return `${text(row, market)} across the selected windows and references · ${ranges.join(", ")}.`;
    }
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
  if (id === "pair-paths" && distinct("representation").length > 1) {
    const describe = (daily: boolean) => {
      const name = daily ? "Daily gaps" : "Cumulative gaps from session 0";
      const group = values.filter(p => (get(p.row, "representation") === "Daily") === daily);
      if (!group.length) return name + " have no eligible values here.";
      const { low, high } = bounds(group);
      return name + (fmt(low.value) === fmt(high.value) ? " measured " + fmt(low.value)
        : " ranged from " + fmt(low.value) + " to " + fmt(high.value)) + " log pp.";
    };
    return describe(true) + " " + describe(false);
  }
  if (key === "CAR_from_event0" || (id === "pair-paths" && distinct("representation").length === 1 && text(rows[0], "representation").startsWith("Cumulative"))) {
    const last = values.reduce((a, b) => Number(get(b.row, "EventTime")) > Number(get(a.row, "EventTime")) ? b : a);
    const end = get(last.row, "EventTime");
    const current = values.filter(p => get(p.row, "EventTime") === end);
    const amounts = current.map(({ row, value }) =>
      `${text(row, "market") || text(row, "pair") || "TTF"} ${fmt(value)} log pp (${text(row, "reference") || text(row, "comparison")})`);
    if (amounts.length <= 2) return `${key === "CAR_from_event0" ? "CAR" : "Cumulative gap"} from session 0 through ${session(Number(end))} · ${amounts.join(" and ")}.`;
    const { low, high } = bounds(current);
    return `Through session ${session(Number(end))}, ${current.length} visible ${key === "CAR_from_event0" ? "CARs" : "cumulative gaps"} from session 0 ranged from ${fmt(low.value)} to ${fmt(high.value)} log pp.`;
  }
  if (["AR", "BR", "daily_gap_log_pp"].includes(key) || (id === "pair-paths" && distinct("representation").length === 1 && text(rows[0], "representation") === "Daily")) {
    const { row, value } = values.reduce((a, b) => Math.abs(a.value) >= Math.abs(b.value) ? a : b);
    const name = key === "AR" ? "abnormal return" : "daily gap";
    const context = [text(row, "market") || text(row, "pair"), text(row, "reference") || text(row, "comparison")].filter(Boolean).join(" · ");
    if (distinct("market").length > 1 || distinct("pair").length > 1) {
      return `Across the selected markets, the largest ${name} in absolute terms was ${fmt(value)} log pp on ${text(row, "Date")} (${context}). Each market follows its own calendar.`;
    }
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
    const statistic = selected.find(p => get(p.row, "Statistic") === "Median") ?? selected[0];
    if (statistic) {
      const { row, value } = statistic;
      const name = text(row, "Statistic");
      if (name === "Available values" || name === "Missing values") return `${name} in the selected sample · ${fmt(value)}.`;
      return `The selected sample has a ${name.toLowerCase()} of ${fmt(value)}${unitText(text(row, "Unit"))}.`;
    }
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
    if (p.length === 1) return `The fitted-value test gave a p-value of ${p[0].value.toFixed(4)}.`;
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
  if (id === "daily-vif" || id === "weekly-vif") {
    // Tables 7.2, E.1 and E.3 exclude the fitted constant from the diagnostic.
    const slopes = points("VIF").filter(p => get(p.row, "term") !== "const");
    if (!slopes.length) return "The thesis excludes the intercept from the VIF comparison.";
    const { low, high } = bounds(slopes);
    if (slopes.length === 1) return `The VIF for ${text(high.row, "term")} was ${fmt(high.value)}.`;
    return `Excluding the intercept, VIF ranged from ${fmt(low.value)} to ${fmt(high.value)}. The highest value was for ${text(high.row, "term")}.`;
  }
  if (id === "influence-summary") {
    const checks = [["leave_one_week", "week"], ["leave_one_quarter", "quarter"]].map(([kind, unit]) => {
      const refits = rows.filter(r => get(r, "kind") === kind && Number(get(r, "refits")) > 1);
      if (!refits.length) return "";
      const signed = refits.filter(r => Number(get(r, "min_estimate")) > 0 || Number(get(r, "max_estimate")) < 0);
      return `Omitting one ${unit} at a time, ${signed.length} of ${refits.length} coefficients kept the same sign across ${text(refits[0], "refits")} refits.`;
    }).filter(Boolean);
    if (checks.length) return checks.join(" ");
    const fits = points("min_estimate");
    if (!fits.length) return null;
    return `${fits.filter(p => p.value < 0).length} of ${fits.length} selected coefficients were negative. Each row describes a single fit.`;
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
    const format = key === "Adjusted R²" ? (n: number) => n.toFixed(4) : fmt;
    return format(low.value) === format(high.value) ? `${name} was ${format(low.value)} in the selection.`
      : `${name} ranged from ${format(low.value)} to ${format(high.value)} across the selected rows.`;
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
      if (!total("count")) return `${h} · No eligible historical windows fall in the displayed bins.`;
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
  if (fmt(low.value) === fmt(high.value)) return `${subject} was ${fmt(high.value)}${unit}${values.length === 1 && context ? " (" + context + ")" : " across the selection"}.`;
  const peak = axis === "Date" && !month && !frame.chart.series ? " The peak was on " + x + "."
    : context ? " Peak · " + context + "." : "";
  return `${subject} ranged from ${fmt(low.value)} to ${fmt(high.value)}${unit} across ${fmt(values.length)} values.${peak}`;
}
