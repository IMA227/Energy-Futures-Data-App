"use client";
import { useRef, useState } from "react";
import { eventSeries } from "@/lib/research-views";
import DataView from "./DataView";
import { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";

const measures = [
  ["event-paths", "Daily (AR)"],
  ["event-cumulative", "Cumulative (CAR)"],
];

export default function EventExplorer({ id }: { id: string }) {
  const defaults = { series: eventSeries(id), filters: {} };
  const [choice, setChoice] = useState(defaults);
  const filters = useRef<Record<string, string>>({});
  const { frame, error, retry } = useFrame(choice.series);
  if (!frame) return <Notice error={error} retry={retry} />;
  return (
    <DataView
      key={choice.series + JSON.stringify(choice.filters)}
      frame={choice.series === "event-paths" ? {
        ...frame,
        note: "Shading shows approximate 95% intervals for individual abnormal returns. Session zero is 24 February 2022.",
      } : frame}
      initial={choice.filters}
      onFilterChange={next => { filters.current = next; }}
      onReset={() => {
        filters.current = {};
        setChoice(defaults);
      }}
    >
      <div className="segment" role="group" aria-label="Abnormal return measure">
        {measures.map(([series, label]) => (
          <button
            type="button"
            key={series}
            aria-pressed={series === choice.series}
            onClick={() => {
              if (series !== choice.series) setChoice({ series, filters: filters.current });
            }}
          >
            {label}
          </button>
        ))}
      </div>
    </DataView>
  );
}
