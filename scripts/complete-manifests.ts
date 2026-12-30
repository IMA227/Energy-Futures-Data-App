import fs from "node:fs";
import path from "node:path";
import { bcomFile, datasets, relatedEdaNotebooks } from "../lib/eda";
import type { Coverage, Result } from "../lib/types";
const base = path.join(process.cwd(), "data");
function read<T>(name: string): T {
  return JSON.parse(fs.readFileSync(path.join(base, name), "utf8")) as T;
}
function save(name: string, v: unknown) {
  fs.writeFileSync(path.join(base, name), JSON.stringify(v, null, 2) + "\n");
}
const releases = read<Result[]>("results.json"),
  catalog = read<Coverage[]>("coverage.json");
const figures = read<Record<string, string[]>>("figure-views.json");
const sources =
  read<
    Record<
      string,
      {
        observationPeriod: string;
        sha256: string;
        url: string;
        verifiedOn: string;
      }
    >
  >("sources.json");
const notebooks =
  read<{ dataset: string; archivedNotebook: string; sha256: string }[]>(
    "eda-notebooks.json",
  );
save("eda-notebooks.json", notebooks.map(n => ({
  ...n, relatedNotebooks: relatedEdaNotebooks(n.dataset),
})));
const purpose: Record<string, string> = {
  price: "Describe the level and timing of Dutch TTF repricing.",
  framework:
    "Connect the immediate event response and subsequent physical adjustment.",
  indices:
    "Compare movements across differently quoted instruments using a common base.",
  dispersion: "Compare the time variation of eligible gas-return dispersion.",
  buffers:
    "Compare storage with its fixed seasonal reference and distinguish realised delivery from declared capacity.",
  seasonality:
    "Trace heating anomalies and compare within-year wind and hydro generation profiles.",
  news: "Compare daily and weekly values of the conflict news indicator.",
  coverage:
    "Check the number of observable intervals in the planned event windows.",
  abnormal:
    "Compare daily abnormal returns and the cumulative TTF path across two estimation references.",
  "ttf-hh": "Compare the direct and centred cumulative TTF–Henry Hub return differentials across trading horizons.",
  "ttf-nbp": "Compare matched Dutch and British hub returns.",
  "brent-wti": "Compare matched international and US oil returns.",
  bandwidth:
    "Assess sensitivity of the interval around the same point estimate.",
  historical:
    "Locate the event relative to eligible historical eight-session windows.",
  weekly:
    "Compare physical coefficients and their intervals with the H5 sign predictions.",
  annual:
    "Assess annual accuracy relative to the historical mean for the two baseline news specifications.",
  pretrend: "Examine pre-event matched return gaps and indexed price levels.",
  residuals:
    "Inspect fitted residual paths and serial dependence over contiguous runs.",
};
const ids = new Set([
  ...releases.map((x) => x.id),
  ...datasets.map((x) => "raw-" + x.id),
  "method",
]);
// Match each figure to the results or source series used to plot it
const augmented = catalog.map((c) => {
  const views = c.kind === "figure" ? figures[c.view] : [c.id];
  if (!views?.length || (c.kind === "figure" && views.some((k) => !ids.has(k))))
    throw Error("Missing view " + c.id);
  return {
    ...c,
    component:
      c.kind === "table"
        ? "FramePanel"
        : c.view === "framework"
          ? "Framework"
          : "Workbench",
    purpose: c.kind === "figure" ? purpose[c.view] : c.caption,
    viewIds: views,
    interactions:
      c.kind === "table"
        ? ["sort", "search", "pagination", "CSV", "XLSX"]
        : [
            "select panel or inputs where applicable",
            "chart and table",
            "CSV",
            "XLSX",
          ],
    provenance: views.map((id) => {
      if (id === "table-bcom-market-model") {
        return { id, source: c.origin.latexLabel, sourceFile: bcomFile, sha256: sources[bcomFile].sha256 };
      }
      const output = releases.find((r) => r.id === id);
      const spec = datasets.find((x) => "raw-" + x.id === id);
      if (output)
        return {
          id,
          release: output.blob.file,
          sourceFiles: output.sources.map((s) => s.path),
        };
      if (spec)
        return { id, sourceFile: spec.file, sha256: sources[spec.file].sha256 };
      return { id, source: c.origin.latexLabel ?? c.source };
    }),
  };
});
save("coverage.json", augmented);
for (const [file, pin] of Object.entries(sources)) {
  // Link BCOM directly to the market model table
  if (file === bcomFile) {
    const table = catalog.find(c => c.id === "table-bcom-market-model");
    if (!table) throw Error("Missing BCOM table");
    Object.assign(pin, {
      name: "Bloomberg Commodity Index (BCOM)",
      provider: "Investing.com",
      variables: [{
        id: "bcom", field: "Price", units: "USD excess return index points",
        analysis: table.route, manuscriptExhibits: [table.id],
        relatedNotebooks: ["07 Robustness and Statistical Inference/01 H1 and H2 robustness checks.ipynb"],
      }],
    });
    continue;
  }
  const views = datasets.filter((d) => d.file === file);
  if (!views.length) throw Error("Unknown raw input " + file);
  const items = views.map((d) => {
    // Use the same notebook for LNG send-out and capacity
    const notebook = notebooks.find(
      (n) => n.dataset === (d.id === "capacity" ? "lng" : d.id),
    );
    const result = catalog
      .filter((c) => c.kind === "figure" && c.number !== null && figures[c.view]?.includes("raw-" + d.id))
      .map((c) => c.id);
    return {
      id: d.id,
      name: d.name,
      provider: d.provider,
      geography: d.coverage,
      field: d.field,
      units: d.unit,
      worksheet: d.sheet ?? null,
      analysis: "/analysis/eda?result=raw-" + d.id,
      manuscriptExhibits: result,
      archivedNotebook: notebook?.archivedNotebook ?? "13_GDELT_News_EDA_Reproducibility.zip",
      relatedNotebooks: relatedEdaNotebooks(notebook?.dataset ?? "news"),
      analyticalOutputs: releases
        .filter(
          (r) => r.group === "Notebook · " + (notebook?.dataset ?? "news"),
        )
        .map((r) => r.id),
    };
  });
  Object.assign(pin, {
    name: views.map((d) => d.name).join(" / "),
    provider: views[0].provider,
    observationPeriod: pin.observationPeriod,
    variables: items,
  });
}
save("sources.json", sources);
console.log(
  augmented.length +
    " app exhibits; " +
    Object.keys(sources).length +
    " pinned Blobs; " +
    releases.length +
    " derived collections.",
);
