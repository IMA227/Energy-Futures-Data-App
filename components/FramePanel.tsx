"use client";
import { useFrame } from "./useFrame";
import DataView from "./DataView";
export function Notice({
  error,
  retry,
}: {
  error?: string;
  retry?: () => void;
}) {
  return (
    <div
      className={"status " + (error ? "unavailable" : "")}
      role={error ? "alert" : "status"}
    >
      {error ?? "Loading verified observations…"}{" "}
      {error && retry && <button onClick={retry}>Retry</button>}
    </div>
  );
}
export default function FramePanel({
  id,
  panel = 0,
  initial,
}: {
  id: string;
  panel?: number;
  initial?: Record<string, string>;
}) {
  const { frame, error, retry } = useFrame(id, panel);
  const related = frame?.title.startsWith("Serial dependence in")
    ? ["/analysis/robustness?result=table-7-2#results", "Compare fitted-residual tests in Table 7.2"]
    : frame?.kind.includes("provider-row")
      ? id === "nb-ttf-11-1"
        ? ["/analysis/eda?result=table-4-5#results", "Compare the thesis sample flow"]
        : ["/analysis/eda?result=table-4-3#results", "Compare audited return statistics in Table 4.3"]
      : null;
  return frame ? (
    <DataView
      key={id + panel + JSON.stringify(initial)}
      frame={frame}
      initial={initial}
    >
      {related && <p><a href={related[0]}>{related[1]} →</a></p>}
      {id === "inference-comparison" && (
        <p>H1 compares TTF returns across the event and reference periods. H2 compares the matched TTF minus Henry Hub return differences. The unequal-variance check uses the same samples as the HAC estimates.{" "}
          <a href="https://doi.org/10.1093/biomet/34.1-2.28">Welch, B. L. (1947). The generalization of “Student’s” problem when several different population variances are involved. <i>Biometrika</i>, 34(1–2), 28–35.</a>
        </p>
      )}
      {["hac-h1", "hac-h2", "welch-event"].includes(id) && (
        <p><a href="/analysis/robustness?result=inference-comparison#results">Compare HAC and Welch intervals for H1 and H2 →</a></p>
      )}
    </DataView>
  ) : (
    <Notice error={error} retry={retry} />
  );
}
