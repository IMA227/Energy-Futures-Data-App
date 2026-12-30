"use client";
import ChartChoices from "./ChartChoices";
import ForecastStages from "./ForecastStages";
import { useMemo, useRef, useState } from "react";
import { intervalScore, didChange } from "@/lib/analytics";
import { type Frame, type Row, prettify } from "@/lib/types";
import { useFrame } from "./useFrame";
import EventWindows from "./EventWindows";
import { Notice } from "./FramePanel";
import DataView, { type DataViewHandle } from "./DataView";
type Setting = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
};
const settings: Record<string, Setting[]> = {
  eda: [
    { label: "Initial price (EUR/MWh)", value: 50, min: 5, max: 200, step: 1 },
    {
      label: "Subsequent price (EUR/MWh)",
      value: 65,
      min: 5,
      max: 200,
      step: 1,
    },
  ],
  "event-study": [
    {
      label: "Normal return (log pp/session)",
      value: 0.5,
      min: -5,
      max: 5,
      step: 0.1,
    },
    {
      label: "Observed return (log pp/session)",
      value: 4,
      min: -20,
      max: 20,
      step: 0.1,
    },
    { label: "Event length (sessions)", value: 8, min: 1, max: 31, step: 1 },
  ],
  benchmarks: [
    { label: "Target return (log pp)", value: 8, min: -20, max: 20, step: 0.5 },
    {
      label: "Comparator return (log pp)",
      value: 2,
      min: -20,
      max: 20,
      step: 0.5,
    },
    {
      label: "Historical return gap (log pp)",
      value: 1,
      min: -5,
      max: 5,
      step: 0.1,
    },
  ],
  did: [
    { label: "Target before (log pp)", value: 1, min: -20, max: 20, step: 0.5 },
    { label: "Target after (log pp)", value: 12, min: -20, max: 20, step: 0.5 },
    {
      label: "Comparator before (log pp)",
      value: 0.5,
      min: -20,
      max: 20,
      step: 0.5,
    },
    {
      label: "Comparator after (log pp)",
      value: 2,
      min: -20,
      max: 20,
      step: 0.5,
    },
  ],
  "mean-forecasting": [
    { label: "Standardised predictor", value: 1, min: -3, max: 3, step: 0.1 },
    { label: "Elastic Net penalty", value: 0.6, min: 0, max: 3, step: 0.1 },
  ],
  "quantile-forecasting": [
    {
      label: "Lower bound (log pp)",
      value: -5,
      min: -20,
      max: -0.5,
      step: 0.5,
    },
    { label: "Upper bound (log pp)", value: 5, min: 0.5, max: 20, step: 0.5 },
    {
      label: "Realised return (log pp)",
      value: 8,
      min: -25,
      max: 25,
      step: 0.5,
    },
  ],
};
const titles: Record<string, string> = {
  eda: "From a price level to a return",
  "event-study": "Build a cumulative abnormal return",
  benchmarks: "Match two return intervals",
  did: "Change the before-and-after gap",
  "mean-forecasting": "Compare three forecasting rules",
  "quantile-forecasting": "Score a prediction interval",
};
function Controls({
  spec,
  values,
  onChange,
}: {
  spec: Setting[];
  values: number[];
  onChange: (i: number, v: number) => void;
}) {
  return (
    <div className="sliders">
      {spec.map((s, i) => (
        <label className="slider" key={s.label}>
          <span>
            {s.label}
            <b>{values[i]}</b>
          </span>
          <input
            aria-label={s.label}
            type="range"
            min={s.min}
            max={s.max}
            step={s.step}
            value={values[i]}
            onChange={(e) => onChange(i, Number(e.target.value))}
          />
        </label>
      ))}
    </div>
  );
}
function Educational({ tab }: { tab: string }) {
  const spec = settings[tab];
  const defaults = useMemo(() => spec.map((s) => s.value), [spec]);
  const [v, set] = useState(defaults);
  const [matched, setMatched] = useState(true);
  const [rule, setRule] = useState("OLS");
  const view = useRef<DataViewHandle>(null);
  const resetInputs = () => {
    set(defaults);
    setMatched(true);
    setRule("OLS");
  };
  const { out, logChange, message, frame } = useMemo(() => {
    const [a, b, c, d] = v;
    let out = "",
      logChange = "",
      message = "",
      columns: string[] = [],
      rows: Row[] = [],
      ys: string[] = [],
      unit = "log percentage points";
    if (tab === "eda") {
      const ordinary = 100 * (b / a - 1),
        log = 100 * Math.log(b / a);
      out = ordinary.toFixed(2) + "%";
      logChange = log.toFixed(2) + " log pp";
      message = "The log return is 100 times the natural logarithm of the price ratio.";
      columns = [...spec.map(s => s.label), "Ordinary change (%)", "Log return (log pp)"];
      rows = [[a, b, ordinary, log]];
      unit = "As labelled in each column";
    }
    if (tab === "event-study") {
      out = ((b - a) * c).toFixed(2) + " log pp";
      message =
        "Cumulative excess return over " +
        c +
        " hypothetical sessions, each with the same observed and normal return.";
      columns = [
        "Session",
        "Observed",
        "Normal",
        "Abnormal",
        "Cumulative abnormal",
      ];
      rows = Array.from({ length: c }, (_, i) => [
        i + 1,
        b,
        a,
        b - a,
        (i + 1) * (b - a),
      ]);
      ys = ["Cumulative abnormal", "Abnormal"];
    }
    if (tab === "benchmarks") {
      out = matched ? (a - b - c).toFixed(2) + " log pp" : "Endpoints differ";
      message = matched
        ? "The centred difference deducts the historical gap from the direct return difference."
        : "A target Monday–Tuesday return and a comparator Friday–Tuesday return have different starting prices. The matched contrast is unavailable.";
      columns = ["Measure", "Return"];
      rows = [
        ["Target", a],
        ["Comparator", b],
        ["Historical gap", c],
        ["Direct difference", matched ? a - b : null],
        ["Centred difference", matched ? a - b - c : null],
      ];
      ys = ["Return"];
    }
    if (tab === "did") {
      out = didChange(a, b, c, d).toFixed(2) + " log pp";
      message =
        "Change in the target–comparator gap per session. Both markets may respond to the same event.";
      columns = ["Period", "Target", "Comparator", "Gap"];
      rows = [
        ["Before", a, c, a - c],
        ["After", b, d, b - d],
      ];
      ys = ["Target", "Comparator"];
    }
    if (tab === "quantile-forecasting") {
      const score = intervalScore(a, b, c);
      out = score.toFixed(2) + " log pp";
      message =
        "Interval width " +
        (b - a).toFixed(1) +
        " plus a miss penalty of " +
        (score - (b - a)).toFixed(1) +
        ". " +
        (c >= a && c <= b
          ? "The observation is covered."
          : "The observation is outside the interval.");
      columns = ["Measure", "Return"];
      rows = [
        ["10th percentile", a],
        ["Illustrative median", (a + b) / 2],
        ["90th percentile", b],
        ["Realised return", c],
      ];
      ys = ["Return"];
    }
    if (tab === "mean-forecasting") {
      // Compare the three forecast rules on the same standardised input
      const calculate = (x: number) =>
        rule === "OLS"
          ? 1.5 * x
          : rule === "Elastic Net"
            ? (Math.max(1.5 - b * 0.5, 0) / (1 + b * 0.5)) * x
            : ((x >= -1 ? 1 : -2) + (x >= 0 ? 2 : -1) + (x >= 1 ? 3 : 0)) / 3;
      out = calculate(a).toFixed(2) + " log pp";
      message =
        rule === "Random Forest"
          ? "The illustrative forest averages three one-split trees."
          : rule === "Elastic Net"
            ? "An orthonormal one-predictor example shows coefficient shrinkage under equal L1 and L2 weights."
            : "A one-predictor linear rule multiplies the standardised input by a hypothetical slope of 1.5.";
      columns = ["Predictor", "Model response"];
      rows = Array.from({ length: 61 }, (_, i) => [
        (i - 30) / 10,
        calculate((i - 30) / 10),
      ]);
      ys = ["Model response"];
    }
    const frame: Frame = {
      title: titles[tab],
      rows,
      columns,
      kind: "Illustrative scenario",
      unit,
      note: message,
      source:
        "Hypothetical inputs · " +
        spec.map((s, i) => s.label + " = " + v[i]).join(", ") +
        (tab === "mean-forecasting" ? " · " + rule : ""),
      chart: tab === "eda" ? null : {
        x: columns[0],
        ys,
        type: ["benchmarks", "quantile-forecasting"].includes(tab)
          ? "bar"
          : "line",
      },
    };
    return { out, logChange, message, frame };
  }, [tab, v, matched, rule, spec]);
  return (
    <div className="method-lab">
      <div className="lab-body">
        {tab !== "event-study" && (
          <>
            <span className="eyebrow">Illustrative scenario</span>
            <h3>{titles[tab]}</h3>
          </>
        )}
        {tab === "mean-forecasting" && (
          <label>
            Forecasting rule
            <select value={rule} onChange={(e) => setRule(e.target.value)}>
              {["OLS", "Elastic Net", "Random Forest"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        {tab === "benchmarks" && (
          <label className="check">
            <input
              type="checkbox"
              checked={matched}
              onChange={(e) => setMatched(e.target.checked)}
            />{" "}
            Match both interval endpoints
          </label>
        )}
        <Controls
          spec={spec}
          values={v}
          onChange={(i, x) => set(v.map((n, j) => (i === j ? x : n)))}
        />
        {tab === "eda" ? (
          <div className="lab-result" aria-live="polite">
            <div>
              <p>Ordinary change</p>
              <strong>{out}</strong>
            </div>
            <div>
              <p>Log return</p>
              <strong>{logChange}</strong>
            </div>
          </div>
        ) : (
          <div className="lab-result">
            <strong aria-live="polite">{out}</strong>
            <p>{message}</p>
          </div>
        )}
        <button
          className="text-button"
          onClick={() => view.current?.resetView()}
        >
          Reset scenario ↺
        </button>
      </div>
      <details className="method-figure" open={tab !== "eda"}>
        <summary>{tab === "eda" ? "Calculation and downloads" : "Scenario chart and data"}</summary>
        {tab === "eda" && <p className="caption">{message}</p>}
        <DataView ref={view} frame={frame} onReset={resetInputs} compact hideTitle />
      </details>
    </div>
  );
}
const physicalTerms: Record<string, string> = {
  Storage10_L1: "10 percentage points of storage filling above reference",
  LNG1000_L1: "1 TWh of weekly LNG send-out",
  DTRS1000_L1: "1,000 GWh/day of declared reference capacity",
  HDD_L1: "1 degree-day/week of HDD anomaly",
  Wind1000_L1: "1 TWh of weekly wind generation",
  Hydro1000_L1: "1 TWh of weekly B11 generation",
};
const dailyTerms: Record<string, string> = {
  Storage10: "10 percentage points of storage filling",
  HDD: "1 degree-day/day of population-weighted HDD",
  LNG1000: "1,000 GWh/day of LNG send-out",
  DTRS1000: "1,000 GWh/day of reference capacity",
  Wind1000: "1,000 GWh/day of wind generation",
  Hydro1000: "1,000 GWh/day of B11 hydropower",
  NewsAllMediaShare: "1 percentage point in the conflict-news share",
};
const regressionChoices = [
  ["weekly", "Weekly adjustment"],
  ["daily", "Daily fundamentals"],
  ["news", "Daily + news"],
] as const;
const hypothesisChoices = [
  ["hac-h1", "H1 · TTF CAR"],
  ["hac-h2", "H2 · TTF–Henry Hub"],
] as const;
function Fitted({
  hac,
  specification,
  onResetSpecification,
}: {
  hac: boolean;
  specification: string;
  onResetSpecification: () => void;
}) {
  const weekly = specification === "weekly";
  const news = specification === "news";
  const h2 = specification === "hac-h2";
  const terms = weekly ? physicalTerms : dailyTerms;
  const model = weekly
    ? "weekly_main"
    : specification === "daily"
      ? "daily_main"
      : "DAll";
  const { frame, error, retry } = useFrame(
    hac
      ? specification
      : weekly
        ? "weekly-coefs"
        : specification === "daily"
          ? "daily-coefs"
          : "news-models-coefs",
  );
  const [factor, setFactor] = useState(""),
    [delta, setDelta] = useState(1),
    [band, setBand] = useState("3"),
    [ref, setRef] = useState("main");
  const view = useRef<DataViewHandle>(null);
  const resetInputs = () => {
    setFactor("");
    setDelta(1);
    setBand("3");
    setRef("main");
    onResetSpecification();
  };
  if (!frame) return <Notice error={error} retry={retry} />;
  const col = (s: string) => frame.columns.indexOf(s);
  // Use the saved estimates for the chosen reference period or regression
  const base = frame.rows.filter((r) =>
    hac
      ? r[col("estimation")] === ref
      : r[col("model")] === model && terms[String(r[col("term")])],
  );
  if (!base.length)
    return <Notice error="The specified verified model is unavailable." />;
  const term = hac ? "" : factor || (news ? "NewsAllMediaShare" : String(base[0][col("term")]));
  const r = hac
    ? base.find((r) => String(r[col("HAC_bandwidth_sessions")]) === band)
    : base.find((r) => r[col("term")] === term);
  if (!r) return <Notice error="The selected specification is unavailable." />;
  const est = Number(r[col(hac ? "estimate_log_pp" : "coefficient")]),
    lo = Number(r[col("CI_low_log_pp")]),
    hi = Number(r[col("CI_high_log_pp")]);
  const note = hac
    ? (h2 ? "TTF CAR minus Henry Hub CAR over eight matched sessions." : "Eight-session TTF CAR.") +
      " Changing the bandwidth keeps the estimate fixed for this reference."
    : weekly
      ? "Conditional change in the following week’s TTF return, holding the other regressors and month effect fixed. The physical predictor is lagged one week."
      : "Conditional change in the daily TTF log return, holding the other regressors and month effect fixed." +
        (news ? " The same-day conflict-news share may include reports published after the market close." : "");
  const form: Frame = {
    ...frame,
    title: hac
      ? h2 ? "H2 · Matched TTF–Henry Hub HAC interval" : "H1 · TTF CAR HAC interval"
      : weekly
        ? "Weekly predictor scenario"
        : news ? "Daily predictor scenario with news" : "Daily predictor scenario",
    unit: "log percentage points",
    kind: hac
      ? "Reported sensitivity analysis"
      : "Illustrative scenario using a thesis coefficient",
    filters: [],
    defaults: {},
    source:
      frame.source +
      (hac
        ? " · " + specification + " · bandwidth " + band + " · " + ref
        : " · " + model + " · " + (news ? prettify(term) : term) + " · " + terms[term] + " · change = " + delta),
    columns: hac
      ? frame.columns
      : ["Input change (model increments)", "Implied change (log pp)"],
    rows: hac
      ? [r]
      : Array.from(new Set([-2, 0, delta, 2]))
          .sort((a, b) => a - b)
          .map((x) => [x, x * est]),
    chart: hac
      ? frame.chart
      : {
          x: "Input change (model increments)",
          ys: ["Implied change (log pp)"],
        },
    note,
  };
  return (
    <div className="method-lab">
      <div className="lab-body">
        <span className="eyebrow">{form.kind}</span>
        <h3>
          {hac
            ? "How much does the bandwidth matter?"
            : weekly
              ? "Change one lagged physical predictor"
              : news ? "Daily fundamentals with news" : "Change one daily predictor"}
        </h3>
        {hac ? (
          <>
            <label>
              Estimation reference
              <select value={ref} onChange={(e) => setRef(e.target.value)}>
                {Array.from(
                  new Set(frame.rows.map((r) => String(r[col("estimation")]))),
                ).map((s) => (
                  <option key={s} value={s}>
                    {prettify(s)}
                  </option>
                ))}
              </select>
            </label>
            <ChartChoices
              label="HAC bandwidth"
              controls="fitted-figure"
              value={band}
              onChange={setBand}
              options={base.map(row => {
                const count = String(row[col("HAC_bandwidth_sessions")]);
                return [count, count + (count === "1" ? " session" : " sessions")];
              })}
            />
          </>
        ) : (
          <>
            <label>
              Predictor and increment
              <select value={term} onChange={(e) => setFactor(e.target.value)}>
                {base
                  .map((r) => String(r[col("term")]))
                  .map((t) => (
                    <option key={t} value={t}>
                      {terms[t]}
                    </option>
                  ))}
              </select>
            </label>
            <Controls
              spec={[
                {
                  label: "Change in model increments",
                  value: 1,
                  min: -5,
                  max: 5,
                  step: 0.1,
                },
              ]}
              values={[delta]}
              onChange={(_, x) => setDelta(x)}
            />
          </>
        )}
        <div className="lab-result">
          <strong aria-live="polite">
            {hac
              ? "[" + lo.toFixed(2) + ", " + hi.toFixed(2) + "]"
              : (est * delta).toFixed(3) + " log pp"}
          </strong>
          <p>
            {hac
              ? "95% HAC confidence interval · point estimate " +
                est.toFixed(2) +
                " log pp. "
              : "Coefficient " +
                est.toFixed(4) +
                " log pp per model increment. "}
            {note}
          </p>
        </div>
        <button
          className="text-button"
          onClick={() => view.current?.resetView()}
        >
          {hac ? "Reset view" : "Reset scenario"} ↺
        </button>
      </div>
      <details className="method-figure" id="fitted-figure" key={[specification, ref, band, term].join("/")} open>
        <summary>{hac ? "Interval chart and data" : "Scenario chart and data"}</summary>
        <DataView ref={view} frame={form} onReset={resetInputs} compact hideTitle />
      </details>
    </div>
  );
}
export default function Scenario({ tab }: { tab: string }) {
  const hac = tab === "robustness";
  const initial = hac ? "hac-h1" : "weekly";
  const [specification, select] = useState<string>(initial);
  if (tab === "event-study" || tab === "mean-forecasting" || tab === "quantile-forecasting")
    return (
      <>
        {tab === "event-study" ? <EventWindows /> : <ForecastStages key={tab} tab={tab} />}
        <details className="method-figure">
          <summary>Illustrative scenario · {titles[tab]}</summary>
          <Educational tab={tab} />
        </details>
      </>
    );
  if (tab === "ols" || hac)
    return (
      <>
        <ChartChoices
          label={hac ? "Hypothesis" : "Regression illustration"}
          options={hac ? hypothesisChoices : regressionChoices}
          value={specification}
          controls="fitted-chart"
          onChange={select}
        />
        <div id="fitted-chart">
          <Fitted
            key={hac ? "hac" : specification}
            hac={hac}
            specification={specification}
            onResetSpecification={() => select(initial)}
          />
        </div>
      </>
    );
  return <Educational key={tab} tab={tab} />;
}
