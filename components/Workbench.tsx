"use client";
import { useMemo, useState } from "react";
import { datasets } from "@/lib/eda";
import { isNewsComparison, newsComparisons } from "@/lib/news-comparison";
import { figureViews } from "@/lib/research";
import { prettify, type Coverage } from "@/lib/types";
import FramePanel from "./FramePanel";
import Exploration from "./Exploration";
import Framework from "./Framework";
import BenchmarkFigure from "./BenchmarkFigure";
export type Item = { id: string; title: string; group: string };
const preferred: Record<string, string> = {
  eda: "raw-ttf",
  "event-study": "event-paths",
  benchmarks: "figure-6-2",
  did: "did-estimates",
  ols: "daily-coefs",
  robustness: "inference-comparison",
  "mean-forecasting": "mean-scores",
  "quantile-forecasting": "intervals",
};
const figFilter: Record<string, Record<string, string>> = {
  "ttf-nbp": { pair: "TTF_NBP" },
  "brent-wti": { pair: "Brent_WTI" },
};
export default function Workbench({
  tab,
  items,
  figures,
  requested,
  initialHypothesis,
  initialPanel,
}: {
  tab: string;
  items: Item[];
  figures: Coverage[];
  requested?: string;
  initialPanel: number;
  initialHypothesis: "H1" | "H2";
}) {
  const valid = new Set([
    ...items.map((r) => r.id),
    ...figures.map((r) => r.id),
    ...(tab === "eda" ? datasets.map((d) => "raw-" + d.id) : []),
  ]);
  // A single-panel exhibit already provides the complete analytical view.
  const aliases = new Map<string, string>();
  for (const figure of figures) {
    if (figure.kind !== "figure") continue;
    const routes = figureViews[figure.view];
    if (routes?.length === 1 && items.some(item => item.id === routes[0]))
      aliases.set(routes[0], figure.id);
  }
  function canonical(id: string) { return aliases.get(id) ?? id; }
  const [selected, setSelected] = useState(
      canonical(requested && valid.has(requested) ? requested : preferred[tab]),
    ),
    [sub, setSub] = useState(0),
    [panel, setPanel] = useState(initialPanel),
    [notebook, setNotebook] = useState("");
  function updateUrl(id: string, panelIndex = 0) {
    const u = new URL(window.location.href);
    u.searchParams.set("result", id);
    if (panelIndex) u.searchParams.set("panel", String(panelIndex + 1));
    else u.searchParams.delete("panel");
    history.replaceState(null, "", u);
  }
  function choose(id: string) {
    id = canonical(id);
    setSelected(id);
    setNotebook("");
    setSub(0);
    setPanel(0);
    updateUrl(id);
  }
  const entry = figures.find((x) => x.id === selected),
    routes =
      entry?.kind === "figure" ? (figureViews[entry.view] ?? []) : [selected];
  const view = routes[sub] ?? routes[0];
  const groupName =
    tab === "eda"
      ? "Dataset or research exhibit"
      : "Result or research exhibit";
  const categories = useMemo(
    () => Array.from(new Set(datasets.map((x) => x.group))),
    [],
  );
  const lookup = (id: string) =>
    (isNewsComparison(id) ? newsComparisons[id].title : undefined) ??
    items.find((i) => i.id === id)?.title ??
    datasets.find((d) => "raw-" + d.id === id)?.name ??
    prettify(id);
  const mainItems = items.filter(
    (i) => !aliases.has(i.id) && (!i.group.startsWith("Notebook ·") || i.id === selected),
  );
  const groups = Array.from(new Set(mainItems.map((i) => i.group)));
  const rawId = view?.startsWith("raw-") ? view.slice(4) : "";
  const notebookGroup = /^(media|panel)/.test(rawId)
    ? "news"
    : rawId === "capacity"
      ? "lng"
      : rawId;
  const saved = items.filter((i) => i.group === "Notebook · " + notebookGroup);

  return (
    <div className="workbench">
      {tab === "ols" && (
        <div className="segment" aria-label="Regression specifications">
          {[
            ["daily-coefs", "Daily fundamentals"],
            ["weekly-coefs", "Weekly adjustment"],
            ["news-models-coefs", "News extensions"],
            ["table-e-4", "Supplementary specifications"],
          ].map(([id, label]) => (
            <button
              key={id}
              aria-pressed={selected === id}
              onClick={() => choose(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <label className="dataset-select">
        {groupName}
        <select value={selected} onChange={(e) => choose(e.target.value)}>
          {tab === "eda" &&
            categories.map((c) => (
              <optgroup key={c} label={c}>
                {datasets
                  .filter((d) => d.group === c)
                  .map((d) => (
                    <option key={d.id} value={"raw-" + d.id}>
                      {d.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          {groups.map((g) => (
            <optgroup key={g} label={g}>
              {mainItems
                .filter((i) => i.group === g)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.title}
                  </option>
                ))}
            </optgroup>
          ))}
          {["figure", "table"].map((k) => (
            <optgroup
              label={k === "figure" ? "Research figures" : "Research tables"}
              key={k}
            >
              {figures
                .filter((i) => i.kind === k)
                .map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.number !== "notation" && (k === "figure" ? "Figure " : "Table ") + i.number + " · "}
                    {i.caption.split(" — Panel A")[0]}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      {entry?.kind === "figure" && (
        <h3 className="exhibit-title">{entry.caption}</h3>
      )}
      {routes.length > 1 && entry?.view !== "ttf-hh" && (
        <label>
          Figure panel
          <select value={sub} onChange={(e) => setSub(Number(e.target.value))}>
            {routes.map((r, i) => (
              <option value={i} key={r}>
                {lookup(r)}
              </option>
            ))}
          </select>
        </label>
      )}
      {entry && Number(entry.panels) > 1 && (
        <label>
          Table panel
          <select
            value={panel}
            onChange={(e) => {
              const next = Number(e.target.value);
              setPanel(next);
              updateUrl(selected, next);
            }}
          >
            {Array.from({ length: entry.panels! }, (_, i) => (
              <option value={i} key={i}>
                {entry.panelTitles?.[i] ??
                  "Panel " + String.fromCharCode(65 + i)}
              </option>
            ))}
          </select>
        </label>
      )}
      {entry?.view === "ttf-hh" ? (
        <BenchmarkFigure />
      ) : view === "method" ? (
        <Framework />
      ) : view?.startsWith("raw-") ? (
        <Exploration
          key={selected + "/" + view}
          id={view.slice(4)}
          completeNewsWeeks={entry?.id === "figure-4-5" && view === "raw-media-week"}
        />
      ) : view ? (
        <FramePanel
          key={view + panel + (entry?.id ?? "")}
          id={view}
          panel={panel}
          initial={view === "inference-comparison" ? { hypothesis: initialHypothesis } : entry ? figFilter[entry.view] : undefined}
        />
      ) : (
        <p role="status">No verified series is registered for this exhibit.</p>
      )}
      {rawId && saved.length > 0 && (
        <div className="notebook-results">
          <label>
            Saved exploratory analysis
            <select
              value={notebook}
              onChange={(e) => setNotebook(e.target.value)}
            >
              <option value="">Select a notebook result</option>
              {saved.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
            </select>
          </label>
          {notebook && <FramePanel key={notebook} id={notebook} />}
        </div>
      )}
    </div>
  );
}
