import type { Frame } from "./types";

export function eventSeries(id: string) {
  return id === "event-cumulative" || id === "ttf-car-references"
    ? "event-cumulative"
    : "event-paths";
}

const baselines: Record<string, string[]> = {
  "daily-coefs": ["daily_main", "daily_HAC7", "daily_common_baseline"],
  "weekly-coefs": ["weekly_main", "weekly_HAC4", "weekly_common_one_lag"],
};

/** Collapse only numerically identical estimates. A future release with a
 * different sample, coefficient, unit or inference retains its own option. */
export function groupBaselineModels(frame: Frame): Frame {
  const group = baselines[frame.id ?? ""];
  if (!group) return frame;
  const [main, ...candidates] = group;
  const model = frame.columns.indexOf("model");
  const detail = frame.columns.indexOf("Specification detail");
  const records = (id: string) => frame.rows.filter(r => r[model] === id);
  const baseline = records(main);
  if (!baseline.length) return frame;
  const aliases = candidates.filter(id => {
    const alt = records(id);
    return alt.length === baseline.length && alt.every((row, i) =>
      row.every((v, j) => j === model || (j === detail && v == null) || v === baseline[i][j]),
    );
  });
  if (!aliases.length) return frame;
  return {
    ...frame,
    rows: frame.rows.filter(r => !aliases.includes(String(r[model]))),
    source: frame.source + " | Equivalent baseline models: " + [main, ...aliases].join(", "),
  };
}

/** Retain both source digests and all fields in the combined detail download. */
export function functionalFormTests(daily: Frame, weekly: Frame): Frame {
  const columns = [...new Set([...daily.columns, ...weekly.columns])];
  return {
    id: "functional-form-tests",
    title: "Functional-form tests",
    kind: daily.kind,
    unit: "",
    note: "Joint Wald tests of the fitted-value powers for the two baseline regressions.",
    columns: ["Frequency", ...columns],
    rows: [daily, weekly].flatMap((f, i) =>
      f.rows.map(row => [
        i ? "Weekly" : "Daily",
        ...columns.map(c => row[f.columns.indexOf(c)] ?? null),
      ]),
    ),
    source: [daily, weekly].map(f => f.source + " (SHA-256 " + f.sha256 + ")").join(" | "),
    verifiedOn: daily.verifiedOn === weekly.verifiedOn ? daily.verifiedOn : undefined,
  };
}
