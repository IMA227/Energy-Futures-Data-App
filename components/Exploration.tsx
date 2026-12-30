"use client";
import { useMemo, useState } from "react";
import { datasets, frequencies, representations } from "@/lib/eda";
import { marketFrame, summaryFrame } from "@/lib/analytics";
import { useFrame } from "./useFrame";
import { Notice } from "./FramePanel";
import DataView from "./DataView";
import ChartChoices from "./ChartChoices";

const priceChoices = representations.map(name => [name, name] as const);
export default function Exploration({
  id,
  hero = false,
  completeNewsWeeks = false,
  initialFrequency = "Observations",
}: {
  id: string;
  hero?: boolean;
  completeNewsWeeks?: boolean;
  initialFrequency?: string;
}) {
  const s = datasets.find((x) => x.id === id)!;
  const { frame, error, retry } = useFrame("raw-" + id);
  const defaultFrequency = hero ? "Monthly means" : initialFrequency;
  const [rep, setRep] = useState("Level"),
    [freq, setFreq] = useState(defaultFrequency),
    [start, setStart] = useState(""),
    [end, setEnd] = useState("");
  const resetSelection = () => {
    setRep("Level");
    setFreq(defaultFrequency);
    setStart("");
    setEnd("");
  };
  const base = useMemo(() => {
    if (!frame) return;
    // Keep only complete Monday–Sunday weeks
    if (completeNewsWeeks) {
      const days = frame.columns.indexOf("queried_days");
      if (days < 0) return;
      return {
        ...frame,
        title: "Conflict-news share · complete weeks",
        rows: frame.rows.filter((row) => row[days] === 7),
        note: frame.note + " This view includes complete Monday–Sunday weeks. Each share uses the matching and eligible URL-day counts pooled across all seven days.",
      };
    }
    // Calculate returns before applying the date filter
    return s.group === "Energy futures" ? marketFrame(frame, rep) : frame;
  }, [frame, completeNewsWeeks, s, rep]);
  const resolved = useMemo(() => {
    if (!base) return;
    const out = summaryFrame(base, freq, start, end);
    if (start || end)
      out.note +=
        " Selected dates " +
        (start || "start of series") +
        " to " +
        (end || "end of series") +
        ".";
    if (hero) out.title = "Dutch TTF futures";
    if (freq !== "Observations")
      out.note +=
        " " +
        (freq === "Distribution"
          ? "Bins use the selected observations."
          : "Period summaries use available observations within the selected dates.");
    return out;
  }, [base, freq, start, end, hero]);
  if (!resolved)
    return <Notice error={error ?? (frame ? "The weekly day-count field is unavailable." : undefined)} retry={retry} />;
  return (
    <>
      <div className={hero ? "sr-only" : "eda-slice"}>
        {!hero && s.group === "Energy futures" && (
          <ChartChoices label="Price or return" options={priceChoices}
            value={rep} onChange={setRep} controls="market-observations" />
        )}
        {!hero && (
          <div className="controls">
            <label>
              Analysis
              <select value={freq} onChange={(e) => setFreq(e.target.value)}>
                {frequencies.map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input
                type="date"
                value={start}
                min="2018-01-01"
                max={end || "2024-12-31"}
                onBlur={(e) => setStart(e.currentTarget.value)}
                onInput={(e) => setStart(e.currentTarget.value)}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              End date
              <input
                type="date"
                value={end}
                max="2024-12-31"
                min={start || "2018-01-01"}
                onBlur={(e) => setEnd(e.currentTarget.value)}
                onInput={(e) => setEnd(e.currentTarget.value)}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
          </div>
        )}
      </div>
      <div id={hero ? undefined : "market-observations"}>
        <DataView
          key={[id, rep, freq, start, end].join("-")}
          onReset={resetSelection}
          frame={resolved}
          compact={hero}
          externalDateRange={!hero}
        />
      </div>
    </>
  );
}
