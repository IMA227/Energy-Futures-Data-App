"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { evaluationFrame, validationFrame } from "@/lib/forecast-explorer";
import { prettify } from "@/lib/types";
import DataView from "./DataView";
import { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";

const stages = [
  { id: "training", title: "Initial training", caption: "2018–2020", result: "table-c-1", link: "See the forecast design" },
  { id: "validation", title: "Inner validation", caption: "Earlier → later folds", result: "generation-folds", link: "Inspect all validation folds" },
  { id: "evaluation", title: "Evaluation", caption: "2021–2024", result: "mean-scores", link: "Compare forecast accuracy" },
] as const;

export default function ForecastStages() {
  const [stage, select] = useState<(typeof stages)[number]>(stages[0]);
  const [month, setMonth] = useState("");
  const [model, setModel] = useState("ols");
  const [variant, setVariant] = useState("NoNews");
  const training = stage.id === "training";
  const validation = stage.id === "validation";
  const source = training ? "forecast-training" : validation ? "splits" : "mean-path-" + model;
  const { frame, error, retry } = useFrame(source);
  const months = useMemo(() => {
    if (!frame || !validation) return [];
    const index = frame.columns.indexOf("month");
    return [...new Set(frame.rows.map(r => String(r[index])))].sort();
  }, [frame, validation]);
  const selectedMonth = month || months[0];
  const chart = useMemo(() => {
    if (!frame || training) return frame;
    return validation ? validationFrame(frame, selectedMonth) : evaluationFrame(frame, variant);
  }, [frame, training, validation, selectedMonth, variant]);

  function reset() {
    select(stages[0]);
    setMonth("");
    setModel("ols");
    setVariant("NoNews");
  }
  return (
    <>
      <div className="timeline forecast-stages">
        <div className="timeline-track" role="group" aria-label="Forecasting stages">
          {stages.map(item => (
            <button type="button" key={item.id} aria-pressed={stage === item}
              aria-controls="forecast-stage-chart" onClick={() => select(item)}>
              {item.title}
              <small>{item.caption}</small>
            </button>
          ))}
        </div>
      </div>
      <div id="forecast-stage-chart" aria-busy={!chart && !error}>
        {chart ? (
          <DataView key={[source, selectedMonth, variant].join("/")} frame={chart} compact onReset={reset}>
            {validation && (
              <label>
                Tuning month
                <select value={selectedMonth} onChange={e => setMonth(e.target.value)}>
                  {months.map(m => <option key={m}>{m}</option>)}
                </select>
              </label>
            )}
            {stage.id === "evaluation" && (
              <div className="controls">
                <label>
                  Forecasting model
                  <select value={model} onChange={e => setModel(e.target.value)}>
                    <option value="ols">OLS</option>
                    <option value="elasticnet">Elastic Net</option>
                    <option value="randomforest">Random Forest</option>
                  </select>
                </label>
                <label>
                  News specification
                  <select value={variant} onChange={e => setVariant(e.target.value)}>
                    {["NoNews", "AllMediaNews", "PanelNews"].map(v =>
                      <option key={v} value={v}>{prettify(v)}</option>)}
                  </select>
                </label>
              </div>
            )}
          </DataView>
        ) : <Notice error={error} retry={retry} />}
        <Link href={`/analysis/mean-forecasting?result=${stage.result}#results`}>
          {stage.link} →
        </Link>
      </div>
    </>
  );
}
