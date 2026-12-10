"use client";
import { useMemo, useState } from "react";
import { eventWindowFrame, windows, type WindowId } from "@/lib/event-window";
import DataView from "./DataView";
import { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";

export default function EventWindows() {
  const [selected, select] = useState<WindowId>("post_7");
  const [long, setLong] = useState(false);
  const ref = useFrame("event-reference");
  const calendar = useFrame("event-calendar");
  const source = useFrame(selected === "Estimation" ? "raw-ttf" : "event-paths");
  const result = useMemo(() => {
    if (!source.frame || !ref.frame || !calendar.frame) return {};
    try {
      return { frame: eventWindowFrame(source.frame, ref.frame, calendar.frame, selected, long) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "The window is unavailable." };
    }
  }, [source.frame, ref.frame, calendar.frame, selected, long]);
  const pending = [source, ref, calendar].find(f => f.error);
  const bounds = [long ? "−396 to −31" : "−250 to −31", "−30 to −1", "24 Feb 2022", "0 to +7", "0 to +30"];
  return (
    <>
      <div className="timeline">
        <button onClick={() => setLong(!long)} aria-pressed={long}>
          {long ? "Longer reference" : "Original reference"} ↔
        </button>
        <div className="timeline-track" role="group" aria-label="TTF event window">
          {windows.map((w, i) => (
            <button type="button" key={w.id} aria-pressed={w.id === selected}
              aria-controls="ttf-window-result" onClick={() => select(w.id)}>
              {w.label}<small>{bounds[i]}</small>
            </button>
          ))}
        </div>
        <p>The exposé specified 24 February to 7 March after earlier exploratory
          work had examined invasion-period prices. The UK and US oil-import
          announcements and the Commission’s first REPowerEU communication on
          8 March give the endpoint retrospective context.</p>
      </div>
      <div id="ttf-window-result">
        {result.frame ? <DataView key={selected + long} frame={result.frame} onReset={() => {
          select("post_7"); setLong(false);
        }} /> : <Notice error={pending?.error ?? result.error} retry={pending?.retry} />}
      </div>
    </>
  );
}
