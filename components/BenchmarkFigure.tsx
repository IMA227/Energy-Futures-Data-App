"use client";
import { useMemo } from "react";
import { dailyBenchmarkPanel } from "@/lib/benchmark-horizon";
import DataView from "./DataView";
import { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";

export default function BenchmarkFigure() {
  const daily = useFrame("pair-direct-daily");
  const horizon = useFrame("ttf-hh-horizon");
  const first = useMemo(() => daily.frame && horizon.frame && dailyBenchmarkPanel(daily.frame, horizon.frame), [daily.frame, horizon.frame]);
  const second = useMemo(() => horizon.frame && {
    ...horizon.frame,
    title: "Panel B — Direct and centred cumulative TTF minus Henry Hub return gaps",
  }, [horizon.frame]);
  if (!daily.frame) return <Notice error={daily.error} retry={daily.retry} />;
  if (!first || !second) return <Notice error={horizon.error} retry={horizon.retry} />;
  return (
    <div className="benchmark-panels">
      <DataView frame={first} />
      <DataView frame={second} />
    </div>
  );
}
