"use client";

import { useMemo, useRef, useState } from "react";
import { forecastDisplay, forecastOptions, type Comparison } from "@/lib/forecast-explorer";
import { useFrame } from "./useFrame";
import { Notice } from "./FramePanel";
import DataView from "./DataView";

export default function ForecastExplorer({ id }: { id: string }) {
  const options = forecastOptions(id);
  const defaults = { view: options.initial, filters: {} };
  const [{ view, filters }, setChoice] = useState(defaults);
  const [metric, setMetric] = useState("");
  const selected = useRef<Record<string, string>>({});
  const { frame, error, retry } = useFrame(options.source(view));
  const data = useMemo(() => frame && forecastDisplay(frame, view), [frame, view]);
  const choices: [Comparison, string][] = [["baseline", "Wind and B11"], ["omit", "Neither"], ["both", "Compare both"]];
  function changeView(next: Comparison) {
    // Keep model, evaluation period and any other applicable filters when comparing.
    setChoice({ view: next, filters: { ...selected.current } });
  }
  const toggle = options.generation && (
    <div className="controls">
      <label>
        Generation inputs
        <select value={view} onChange={(e) => {
          const choice = choices.find(([key]) => key === e.target.value);
          if (choice) changeView(choice[0]);
        }}>
          {choices.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
    </div>
  );
  return data ? (
    <DataView
      key={view + JSON.stringify(filters)}
      frame={data}
      initial={filters}
      accuracy={{ metric, setMetric }}
      onFilterChange={(next) => { selected.current = next; }}
      onReset={() => {
        selected.current = {};
        setChoice(defaults);
      }}
    >
      {toggle}
    </DataView>
  ) : (
    <>
      {toggle}
      <Notice error={error} retry={retry} />
    </>
  );
}
