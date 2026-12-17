"use client";
import { useMemo, useRef, useState } from "react";
import { figureViews } from "@/lib/research";
import { families, resultMenu, type Item } from "@/lib/results-menu";
import { forecastOptions } from "@/lib/forecast-explorer";
import { isNewsComparison, newsComparisons } from "@/lib/news-comparison";
import type { Coverage } from "@/lib/types";
import FramePanel, { Notice } from "./FramePanel";
import { useFrame } from "./useFrame";
import DataView from "./DataView";
import EventExplorer from "./EventExplorer";
import ForecastExplorer from "./ForecastExplorer";
import NotebookResults from "./NotebookResults";
import Exploration from "./Exploration";
import Framework from "./Framework";
import BenchmarkFigure from "./BenchmarkFigure";

function WeeklySample({ expanded }: { expanded: boolean }) {
  const { frame, error, retry } = useFrame("table-b-1");
  if (!frame) return <Notice error={error} retry={retry} />;
  const [planned, retained, excluded] = frame.rows[0];
  return (
    <details className="sample-note" open={expanded}>
      <summary>Weekly sample · {retained} of {planned} weeks retained, {excluded} excluded (Table B.1)</summary>
      <DataView frame={frame} compact />
    </details>
  );
}

export default function Workbench({
  tab, items, figures, requested, initialHypothesis, initialPanel,
}: {
  tab: string;
  items: Item[];
  figures: Coverage[];
  requested?: string;
  initialPanel: number;
  initialHypothesis: "H1" | "H2";
}) {
  const menu = useMemo(() => resultMenu(tab, items, figures), [tab, items, figures]);
  const [active, setActive] = useState(() => menu.resolve(requested, initialPanel));
  const { id, parent, panel } = active;
  const section = menu.groups.find(g => g.entries.some(e => e.id === parent))!;
  const last = useRef(new Map<string, typeof active>());
  function choose(key: string, index = 0) {
    last.current.set(section.name, active);
    const next = menu.resolve(key, index);
    setActive(next);
    const url = new URL(window.location.href);
    url.searchParams.set("result", next.id);
    if (next.panel) url.searchParams.set("panel", String(next.panel + 1));
    else url.searchParams.delete("panel");
    if (next.parent !== "inference-comparison") url.searchParams.delete("hypothesis");
    history.replaceState(null, "", url);
  }

  const family = families[parent];
  const member = id === "mean-path-zeroreturn" ? "mean-path-historicalmean"
    : family?.choices.find(([k]) => k === id)?.[0] ?? family?.choices[0][0];
  const entry = menu.catalog.get(member ?? parent);
  const routes = entry?.kind === "figure" ? figureViews[entry.view] : [];
  const view = routes[panel] ?? member ?? parent;
  const raw = view.startsWith("raw-") ? view.slice(4) : "";
  const notebook = /^(media|panel)/.test(raw) ? "news" : raw === "capacity" ? "lng" : raw;
  const options = forecastOptions(id);
  const preset = id === "figure-g-2" || id === "annual-r2" ? "annual-r2"
    : options.generation ? id : view;
  const groupNames = [...new Set(section.entries.map(e => e.group))];

  function content() {
    if (id.startsWith("nb-")) return (
      <>
        <button type="button" className="back" onClick={() => choose(parent)}>
          ← Explore {menu.title(parent)}
        </button>
        <FramePanel id={id} />
      </>
    );
    if (parent === "figure-6-2") return <BenchmarkFigure />;
    if (parent === "event-paths") return <EventExplorer id={panel === 1 ? "event-cumulative" : id} />;
    if (parent === "pair-paths") {
      const pair = id === "figure-6-3" ? "TTF_NBP" : id === "figure-6-4" ? "Brent_WTI" : "TTF_HenryHub";
      return <FramePanel id="pair-paths" initial={{
        pair, representation: id === "pair-direct-cumulative" || panel === 1 ? "Cumulative from session 0" : "Daily",
      }} />;
    }
    if (view === "method") return <Framework />;
    if (raw) return (
      <>
        <Exploration id={raw} completeNewsWeeks={entry?.id === "figure-4-5" && view === "raw-media-week"} />
        <NotebookResults key={raw} items={items.filter(i => i.group === "Notebook · " + notebook)} />
      </>
    );
    if (options.generation || parent === "figure-7-2" || /^(mean|quantile)-path-/.test(view))
      return <ForecastExplorer id={preset} />;
    return (
      <>
        {parent === "weekly-coefs" && <WeeklySample expanded={id === "table-b-1"} />}
        <FramePanel
          id={id === "matching" ? id : view}
          panel={entry?.kind === "table" ? panel : 0}
          initial={view === "inference-comparison" ? { hypothesis: initialHypothesis } : undefined}
          title={view === "generation-folds" ? "Chronological validation folds · both input sets" : undefined}
          showSupplement={id === "welch-event" || id.endsWith("-specification-check")}
        />
      </>
    );
  }
  return (
    <div className="workbench">
      <div className="result-sections" role="group" aria-label="Result categories">
        {menu.groups.map(group => (
          <button key={group.name} type="button" aria-pressed={section === group}
            onClick={() => {
              if (group === section) return;
              const previous = last.current.get(group.name);
              choose(previous?.id ?? group.entries[0].id, previous?.panel);
            }}>
            {group.name}
          </button>
        ))}
      </div>
      <label className="dataset-select">
        {tab === "eda" && section.name === "Datasets" ? "Dataset" :
          section.name === "Technical details" ? "Tables and diagnostics" : "Result"}
        <select value={parent} onChange={e => choose(e.target.value)}>
          {groupNames.map(group => {
            const choices = section.entries.filter(item => item.group === group)
              .map(item => <option key={item.id} value={item.id}>{item.title}</option>);
            return groupNames.length === 1 ? choices : <optgroup key={group} label={group}>{choices}</optgroup>;
          })}
        </select>
      </label>
      {family && (
        <label>
          {family.label}
          <select value={member} onChange={e => choose(e.target.value)}>
            {family.choices.map(([key, title]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
      )}
      {routes.length > 1 && entry?.view !== "ttf-hh" && (
        <label>
          Figure panel
          <select value={panel} onChange={e => choose(entry!.id, Number(e.target.value))}>
            {routes.map((r, i) => <option key={r} value={i}>
              {isNewsComparison(r) ? newsComparisons[r].title : menu.title(r)}
            </option>)}
          </select>
        </label>
      )}
      {entry?.kind === "table" && Number(entry.panels) > 1 && (
        <label>
          Table panel
          <select value={panel} onChange={e => choose(entry.id, Number(e.target.value))}>
            {entry.panelTitles?.map((t, i) => <option key={i} value={i}>{t}</option>)}
          </select>
        </label>
      )}
      <div className="result-body" key={id + "/" + panel}>{content()}</div>
    </div>
  );
}
