"use client";
import { useMemo, useState } from "react";
import { functionalFormTests, groupBaselineModels } from "@/lib/research-views";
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
function DiagnosticDetail() {
  const daily = useFrame("daily-specification-check");
  const weekly = useFrame("weekly-specification-check");
  const frame = useMemo(() => daily.frame && weekly.frame &&
    functionalFormTests(daily.frame, weekly.frame), [daily.frame, weekly.frame]);
  if (!daily.frame) return <Notice error={daily.error} retry={daily.retry} />;
  if (!frame) return <Notice error={weekly.error} retry={weekly.retry} />;
  return <DataView frame={frame} compact />;
}

function Supplement({ id, expanded }: { id: string; expanded: boolean }) {
  const [open, setOpen] = useState(expanded);
  const diagnostics = id === "diagnostics";
  return (
    <details className="filter-disclosure" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        {diagnostics ? "Functional-form tests for both frequencies" : "Welch estimates and joint download for H1 and H2"}
      </summary>
      {open && (diagnostics ? <DiagnosticDetail /> : <FramePanel id="welch-event" />)}
    </details>
  );
}

export default function FramePanel({
  id,
  panel = 0,
  initial,
  title,
  showSupplement = false,
}: {
  id: string;
  panel?: number;
  initial?: Record<string, string>;
  title?: string;
  showSupplement?: boolean;
}) {
  const { frame: source, error, retry } = useFrame(id === "matching" ? "matching-references" : id, panel);
  const frame = useMemo(() => {
    if (!source) return;
    const data = groupBaselineModels(source);
    if (source.id === "matching-references") {
      return {
        ...data,
        filters: data.filters?.filter(field => field !== "sample"),
        note: "The matching requirement uses all six markets. " + data.note,
        defaults: id === "matching" ? { estimation: "main" } : data.defaults,
      };
    }
    return title ? { ...data, title } : data;
  }, [source, id, title]);
  const related = frame?.title.startsWith("Serial dependence in")
    ? ["/analysis/robustness?result=table-model-diagnostics#results", "Compare fitted-residual tests"]
    : frame?.kind.includes("provider-row")
      ? id === "nb-ttf-11-1"
        ? ["/analysis/eda?result=table-sample-flow#results", "Compare the thesis sample flow"]
        : ["/analysis/eda?result=table-return-distributions#results", "Compare audited return statistics"]
      : null;
  if (!frame) return <Notice error={error} retry={retry} />;
  return (
    <>
      <DataView
        key={id + panel + JSON.stringify(initial)}
        frame={frame}
        initial={initial}
      >
        {related && <p><a href={related[0]}>{related[1]} →</a></p>}
        {id === "table-bcom-market-model" && (panel === 0 ? (
          <p>For this check, the Bloomberg Commodity Index (BCOM) replaces historical means as the benchmark.
            Each BCOM return covers the same dates as the gas return. The second model uses the matched
            difference between TTF and Henry Hub returns.</p>
        ) : (
          <p>Over the eight sessions from 24 February to 7 March 2022, using BCOM lowered the estimated
            TTF abnormal return (H1) from 87.49 to 73.36 log percentage points and widened the matched
            TTF–Henry Hub gap (H2) from 83.26 to 87.18.{" "}
            <a href="/analysis/robustness?result=inference-comparison#results">Compare the historical-mean estimates →</a>
          </p>
        ))}
        {id === "inference-comparison" && (
          <p>H1 compares TTF returns across the event and reference periods. H2 compares the matched TTF minus Henry Hub return differences. The unequal-variance check uses the same samples as the HAC estimates.{" "}
            <a href="https://doi.org/10.1093/biomet/34.1-2.28">Welch, B. L. (1947). The generalization of “Student’s” problem when several different population variances are involved. <i>Biometrika</i>, 34(1–2), 28–35.</a>
          </p>
        )}
        {["hac-h1", "hac-h2"].includes(id) && (
          <p><a href="/analysis/robustness?result=inference-comparison#results">Compare HAC and Welch intervals for H1 and H2 →</a></p>
        )}
      </DataView>
      {(id === "diagnostics" || id === "inference-comparison") && <Supplement key={id} id={id} expanded={showSupplement} />}
    </>
  );
}
