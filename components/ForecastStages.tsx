"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { evaluationFrame, validationFrame } from "@/lib/forecast-explorer";
import { families } from "@/lib/results-menu";
import { prettify } from "@/lib/types";
import DataView from "./DataView";
import { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";

const stages = [
  {
    id: "training", title: "Initial training", caption: "2018–2020",
    mean: ["table-forecast-settings", "See the forecast design"],
    quantile: ["forecast-chronology", "Inspect the forecast chronology"],
  },
  {
    id: "validation", title: "Inner validation", caption: "Earlier → later folds",
    mean: ["generation-folds", "Inspect all validation folds"],
    quantile: ["grid-qrf", "Compare forest tuning settings"],
  },
  {
    id: "evaluation", title: "Evaluation", caption: "2021–2024",
    mean: ["mean-scores", "Compare forecast accuracy"],
    quantile: ["intervals", "Compare prediction interval performance"],
  },
] as const;

const meanModels = families["mean-path-ols"].choices.filter(([id]) => id !== "mean-path-historicalmean");
const quantileModels = families["quantile-path-qrf"].choices;

export default function ForecastStages({ tab }: { tab: "mean-forecasting" | "quantile-forecasting" }) {
  const quantile = tab === "quantile-forecasting";
  const models = quantile ? quantileModels : meanModels;
  const defaultNews = quantile ? "AllMediaNews" : "NoNews";
  const [stage, select] = useState<(typeof stages)[number]>(stages[0]);
  const [month, setMonth] = useState("");
  const [model, setModel] = useState(models[0][0]);
  const [variant, setVariant] = useState(defaultNews);
  const [result, link] = quantile ? stage.quantile : stage.mean;
  const training = stage.id === "training";
  const validation = stage.id === "validation";
  const source = training ? "forecast-training" : validation ? "splits" : model;
  const { frame, error, retry } = useFrame(source);
  const months = useMemo(() => {
    if (!frame || !validation) return [];
    const index = frame.columns.indexOf("month");
    return [...new Set(frame.rows.map(r => String(r[index])))].sort();
  }, [frame, validation]);
  const selectedMonth = month || months[0];
  const chart = useMemo(() => {
    if (!frame || training) return frame;
    return validation ? validationFrame(frame, selectedMonth, quantile) : evaluationFrame(frame, variant);
  }, [frame, training, validation, selectedMonth, variant, quantile]);

  function reset() {
    select(stages[0]);
    setMonth("");
    setModel(models[0][0]);
    setVariant(defaultNews);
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
          <DataView key={[source, selectedMonth, variant].join("/")} frame={chart} compact showInterpretation onReset={reset}>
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
                    {models.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </label>
                {model !== "quantile-path-historicalquantiles" && (
                  <label>
                    News specification
                    <select value={variant} onChange={e => setVariant(e.target.value)}>
                      {["NoNews", "AllMediaNews"].map(v =>
                        <option key={v} value={v}>{prettify(v)}</option>)}
                    </select>
                  </label>
                )}
              </div>
            )}
          </DataView>
        ) : <Notice error={error} retry={retry} />}
        <Link href={`/analysis/${tab}?result=${result}#results`}>
          {link} →
        </Link>
      </div>
    </>
  );
}
