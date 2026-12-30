"use client";
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type Ref,
} from "react";
import dynamic from "next/dynamic";
import { chartData, visibleObservations } from "@/lib/chart-data";
import { exportRows } from "@/lib/export";
import { interpretSelection } from "@/lib/interpretation";
import { chartRange, inChartRange } from "@/lib/chart-presentation";
import HorizonControls from "./HorizonControls";
import { accuracyMeasures, forecastView, rawQuantiles } from "@/lib/forecast-view";
import { columnTitle, newsLabel, prettify, type Frame, type Cell } from "@/lib/types";
const Plot = dynamic(() => import("./Plot"), {
  ssr: false,
  loading: () => (
    <p className="status" role="status">
      Preparing chart…
    </p>
  ),
});
const ForecastPanels = dynamic(() => import("./ForecastPanels"), {
  ssr: false,
  loading: () => <p className="status" role="status">Preparing chart…</p>,
});
const PAGE = 20,
  empty: string[] = [];
function display(v: Cell, column: string, frameId?: string) {
  if (frameId === "table-primary-window-sensitivity" && typeof v === "number") {
    if (column.endsWith(" · Session")) return "+" + v;
    if (column.endsWith(" · Estimate")) return v.toFixed(2);
  }
  if (frameId === "table-hdd-timing" && typeof v === "number") return v.toFixed(4);
  if (frameId === "table-bcom-market-model" && typeof v === "number") {
    if (["Intercept (daily log pp)", "BCOM slope", "R²"].includes(column)) return v.toFixed(6);
    if (column === "Estimate" || column === "SE") return v.toFixed(2);
    if (column === "p-value") return v.toFixed(4);
  }
  if (typeof v === "number" && (frameId === "inference-comparison" || frameId === "welch-event")) {
    if (column === "p_two_sided") return v.toFixed(4);
    if (column === "df" || column.endsWith("_log_pp")) return v.toFixed(2);
  }
  if (
    typeof v === "number" &&
    /^(period|year)$/i.test(column) &&
    v >= 1900 &&
    v < 2200
  )
    return String(v);
  if (v === null || v === "") return "—";
  if (typeof v !== "number") return prettify(newsLabel(v, frameId));
  if (v !== 0 && Math.abs(v) < 0.0001) return v.toExponential(3);
  return v.toLocaleString("en-GB", { maximumFractionDigits: 6 });
}
export type DataViewHandle = { resetView: () => void };
type Props = {
  frame: Frame;
  ref?: Ref<DataViewHandle>;
  onReset?: () => void;
  onFilterChange?: (filters: Record<string, string>) => void;
  accuracy?: { metric: string; setMetric: (value: string) => void };
  hideTitle?: boolean;
  initial?: Record<string, string>;
  compact?: boolean;
  showInterpretation?: boolean;
  externalDateRange?: boolean;
  children?: React.ReactNode;
};
export default function DataView({
  frame: source,
  ref,
  onReset,
  onFilterChange,
  accuracy,
  hideTitle = false,
  initial,
  compact = false,
  showInterpretation = !compact,
  externalDateRange = false,
  children,
}: Props) {
  const [localMetric, setLocalMetric] = useState("");
  const metric = accuracy?.metric ?? localMetric;
  const setMetric = accuracy?.setMetric ?? setLocalMetric;
  const [horizon, setHorizon] = useState(30);
  const [raw, setRaw] = useState(false);
  const metrics = useMemo(() => accuracyMeasures(source), [source]);
  const defaultMeasure = source.chart?.ys.length === 1 && metrics.includes(source.chart.ys[0])
    ? source.chart.ys[0] : "";
  const frame = useMemo(() => forecastView(source, metric, raw), [source, metric, raw]);
  const defaults = useMemo(
    () => ({ ...frame.defaults, ...initial }),
    [frame.defaults, initial],
  );
  const defaultMode = source.chart ? "chart" : "table";
  const [mode, setMode] = useState<"chart" | "table">(defaultMode),
    [filters, setFilters] = useState<Record<string, string>>(defaults),
    [q, setQ] = useState(""),
    [page, setPage] = useState(0),
    [sort, setSort] = useState({ key: -1, sign: 1 }),
    [from, setFrom] = useState<string | null>(null),
    [to, setTo] = useState<string | null>(null),
    [zoom, setZoom] = useState<string[] | null>(null),
    [hidden, setHidden] = useState<string[]>([]),
    [revision, setRevision] = useState(0),
    [full, setFull] = useState(false),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const container = useRef<HTMLElement>(null),
    button = useRef<HTMLButtonElement>(null);
  const ds = frame.columns,
    facets = frame.filters ?? empty;
  const options = useMemo(
    () =>
      Object.fromEntries(
        facets.map((key) => [
          key,
          Array.from(
            new Set(frame.rows.map((r) => String(r[ds.indexOf(key)] ?? ""))),
          ).filter(Boolean),
        ]),
      ),
    [facets, frame.rows, ds],
  );
  const range = useMemo(() => externalDateRange ? null : chartRange(frame), [externalDateRange, frame]);
  const eventSession = frame.id === "ttf-hh-horizon" ? ds.indexOf("EventTime") : -1;
  const filtered = useMemo(
    () =>
      frame.rows.filter((r) => {
        if (eventSession >= 0 && Number(r[eventSession]) > horizon) return false;
        if (!inChartRange(r, range, from ?? "", to ?? "")) return false;
        if (
          facets.some(
            (f) =>
              filters[f] &&
              options[f]?.includes(filters[f]) &&
              String(r[ds.indexOf(f)]) !== filters[f],
          )
        )
          return false;
        return (
          !q ||
          r.some((c) =>
            newsLabel(String(c ?? ""), frame.id)
              .toLowerCase()
              .includes(q.toLowerCase()),
          )
        );
      }),
    [frame.id, frame.rows, eventSession, horizon, range, from, to, facets, filters, options, ds, q],
  );
  const plot = useMemo(() => chartData(frame, filtered), [frame, filtered]);
  const onView = useCallback((range: string[] | null, inactive: string[]) => {
    setZoom(range);
    setHidden(inactive);
    setPage(0);
  }, []);
  const clearExtent = () => {
    setZoom(null);
    setHidden([]);
    setPage(0);
    setRevision((n) => n + 1);
  };
  const setDateBound = (bound: "from" | "to", value: string | null) => {
    if (value === (bound === "from" ? from : to)) return;
    if (bound === "from") setFrom(value);
    else setTo(value);
    clearExtent();
  };
  const resetFilters = () => {
    setHorizon(30);
    setMetric("");
    setRaw(false);
    setFilters(defaults);
    onFilterChange?.(defaults);
    setFrom(null);
    setTo(null);
    setQ("");
    setSort({ key: -1, sign: 1 });
    clearExtent();
  };
  const resetView = () => {
    resetFilters();
    setMode(defaultMode);
    setError("");
    setFull(false);
    container.current
      ?.querySelectorAll<HTMLDetailsElement>("details[open]")
      .forEach((details) => {
        details.open = false;
      });
    container.current?.querySelector(".table-scroll")?.scrollTo(0, 0);
    onReset?.();
  };
  useImperativeHandle(ref, () => ({ resetView }));
  const embedded = hideTitle && !full;
  const visible = useMemo(
    () => visibleObservations(frame, filtered, plot, zoom, hidden),
    [frame, filtered, plot, zoom, hidden],
  );
  // Summarise the visible observations before sorting the table
  const interpretation = useMemo(
    () => showInterpretation ? interpretSelection(frame, visible) : null,
    [frame, visible, showInterpretation],
  );
  const shown = useMemo(() => {
    let out = visible;
    if (sort.key >= 0) {
      out = [...out].sort((a, b) => {
        const x = a[sort.key],
          y = b[sort.key];
        if (x === null) return y === null ? 0 : 1;
        if (y === null) return -1;
        return (
          sort.sign *
          (typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y), "en", { numeric: true }))
        );
      });
    }
    return out;
  }, [visible, sort]);
  const visibleCols = ds
    .map((name, i) => ({ name, i }))
    .filter(
      (c) =>
        !plot?.series.some((s) => s.measure === c.name) ||
        plot.series.some(
          (s) => s.measure === c.name && !hidden.includes(s.name),
        ),
    );
  const last = Math.max(0, Math.ceil(shown.length / PAGE) - 1),
    current = Math.min(page, last);
  const snapshot = async (format: "csv" | "xlsx") => {
    setBusy(format);
    setError("");
    try {
      // Export all selected rows before rounding for display
      const dest = { ...frame, columns: visibleCols.map(({ name }) => name) };
      const data = shown.map((row) => visibleCols.map(({ i }) => row[i]));
      await exportRows(
        format,
        dest,
        data,
        JSON.stringify({
          ...(eventSession >= 0 ? { finalEventSession: horizon } : {}),
          ...(range && (from || to) ? { rangeColumn: ds[range.index] } : {}),
          filters,
          search: q,
          from,
          to,
          visibleRange: zoom ? [zoom[0], zoom.at(-1)] : null,
          hidden,
        }, (_, v) => typeof v === "string" ? newsLabel(v, frame.id) : v),
      );
    } catch {
      setError("The export could not be created. Please retry.");
    } finally {
      setBusy("");
    }
  };
  useEffect(() => {
    if (!full) return;
    const initialFocus = document.activeElement as HTMLElement;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    button.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFull(false);
      if (e.key === "Tab") {
        const list = container.current?.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input, select, summary, a[href]",
        );
        if (!list?.length) return;
        const first = list[0],
          last = list[list.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", key);
      initialFocus?.focus();
    };
  }, [full]);
  return (
    <section
      ref={container}
      className={
        "data-card " + (full ? "expanded " : "") + (compact ? "compact" : "")
      }
      role={full ? "dialog" : undefined}
      aria-modal={full || undefined}
      aria-label={frame.title}
    >
      {!embedded && <header className="data-head">
        <div>
          <span className="eyebrow">{frame.kind}</span>
          <h3>{frame.title}</h3>
        </div>
        <button
          ref={button}
          className="icon-btn"
          onClick={() => setFull(!full)}
          aria-label={full ? "Exit full screen" : "Full screen"}
          title={full ? "Exit full screen" : "Full screen"}
        >
          {full ? "↙" : "⛶"}
        </button>
      </header>}
      {children}
      {eventSession >= 0 && (
        <HorizonControls frame={frame} end={horizon} onChange={(end) => {
          setHorizon(end);
          clearExtent();
        }} />
      )}
      {facets.length > 0 && (
        <div className="controls">
          {facets.map((f) => (
            <label key={f}>
              {prettify(f)}
              <select
                value={options[f]?.includes(filters[f]) ? filters[f] : ""}
                onChange={(e) => {
                  const next = { ...filters, [f]: e.target.value };
                  setFilters(next);
                  onFilterChange?.(next);
                  clearExtent();
                }}
              >
                {frame.id !== "inference-comparison" && (
                  <option value="">{f === "period" && options[f].includes("All") ? "Each period" : "All"}</option>
                )}
                {options[f].map((v) => (
                  <option key={v} value={v}>
                    {f === "period" && v === "All" ? "Pooled" : prettify(newsLabel(v, frame.id))}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      )}
      {source.columns.includes(rawQuantiles[0]) && (
        <label>
          Quantile paths
          <select
            value={raw ? "raw" : "scored"}
            onChange={(e) => {
              setRaw(e.target.value === "raw");
              clearExtent();
            }}
          >
            <option value="scored">Ordered quantiles used for scoring</option>
            <option value="raw">Raw fitted quantiles</option>
          </select>
        </label>
      )}
      {metrics.length > 1 && (
        <label>
          Forecast accuracy measure
          <select
            value={metric || defaultMeasure}
            onChange={(e) => {
              setMetric(e.target.value);
              clearExtent();
            }}
          >
            {!defaultMeasure && <option value="">Reported measures</option>}
            {metrics.map((m) => (
              <option value={m} key={m}>
                {prettify(m)}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="viewbar">
        {frame.chart && <div className="segment" aria-label="Representation">
          <button
            aria-pressed={mode === "chart"}
            onClick={() => setMode("chart")}
          >
            Chart
          </button>
          <button
            aria-pressed={mode === "table"}
            onClick={() => setMode("table")}
          >
            Table
          </button>
        </div>}
        <div className="tools">
          {embedded && <button ref={button} className="icon-btn" onClick={() => setFull(true)}
            aria-label="Full screen" title="Full screen">⛶</button>}
          {!embedded && <button onClick={resetView}>Reset view</button>}
          <button
            disabled={!!busy || !shown.length}
            onClick={() => snapshot("csv")}
          >
            ↓ CSV
          </button>
          <button
            disabled={!!busy || !shown.length}
            onClick={() => snapshot("xlsx")}
          >
            {busy === "xlsx" ? "Preparing…" : "↓ Excel"}
          </button>
        </div>
      </div>
      {range && (
        <div className="controls chart-range" role="group" aria-label="Displayed range">
          {(["from", "to"] as const).map(bound => {
            const lower = bound === "from";
            const min = lower ? range.min : (from || range.min);
            const max = lower ? (to || range.max) : range.max;
            return (
              <label key={bound}>
                {lower ? "First" : "Last"} {range.label}
                <input type={range.type} step={range.type === "number" ? 1 : undefined}
                  value={(lower ? from : to) ?? (lower ? range.min : range.max)}
                  min={min} max={max}
                  onInput={e => setDateBound(bound, e.currentTarget.value)}
                  onChange={e => setDateBound(bound, e.currentTarget.value)}
                  onBlur={e => {
                    const input = e.currentTarget;
                    if (!input.value) setDateBound(bound, null);
                    else if (input.validity.rangeUnderflow) setDateBound(bound, min);
                    else if (input.validity.rangeOverflow) setDateBound(bound, max);
                    else if (input.value !== ((lower ? from : to) ?? (lower ? range.min : range.max)))
                      setDateBound(bound, input.value);
                  }} />
              </label>
            );
          })}
          {(from || to) && <button onClick={() => { setFrom(null); setTo(null); clearExtent(); }}>Full range</button>}
        </div>
      )}
      {!compact && (
        <details className="filter-disclosure">
          <summary>
            Search and filter{q || from || to ? " · active" : ""}
          </summary>
          <div className="controls">
            <label>
              Search observations
              <input
                type="search"
                value={q}
                placeholder="Market, date or value"
                onChange={(e) => {
                  setQ(e.target.value);
                  clearExtent();
                }}
              />
            </label>

          </div>
        </details>
      )}
      {error && <p role="alert">{error}</p>}
      {!filtered.length ? (
        <div className="status" role="status">
          No observations match this selection.{" "}
          <button onClick={resetFilters}>Reset filters</button>
        </div>
      ) : mode === "chart" && plot ? (
        frame.chart?.facetBy ? (
          <ForecastPanels frame={frame} rows={filtered} data={plot}
            selection={{ range: zoom, hidden }} onView={onView} reset={revision} />
        ) : <Plot
          frame={frame}
          data={plot}
          selection={{ range: zoom, hidden }}
          onView={onView}
          reset={revision}
        />
      ) : (
        <>
          <div className="table-scroll" tabIndex={0}>
            <table>
              <thead>
                <tr>
                  {visibleCols.map(({ name, i }) => (
                    <th
                      key={i}
                      scope="col"
                      aria-sort={
                        sort.key === i
                          ? sort.sign === 1
                            ? "ascending"
                            : "descending"
                          : "none"
                      }
                    >
                      <button
                        onClick={() => {
                          setSort({
                            key: i,
                            sign: sort.key === i ? -sort.sign : 1,
                          });
                          setPage(0);
                        }}
                      >
                        {columnTitle(frame, name)}{" "}
                        {sort.key === i ? (sort.sign === 1 ? "↑" : "↓") : "↕"}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown
                  .slice(current * PAGE, (current + 1) * PAGE)
                  .map((r, j) => (
                    <tr key={j}>
                      {visibleCols.map(({ i }) => (
                        <td
                          className={typeof r[i] === "number" ? "num" : ""}
                          key={i}
                        >
                          {display(r[i], ds[i], frame.id)}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <div className="pager">
            <span>
              {(shown.length ? current * PAGE + 1 : 0).toLocaleString("en-GB")}–
              {Math.min((current + 1) * PAGE, shown.length).toLocaleString(
                "en-GB",
              )}{" "}
              of {shown.length.toLocaleString("en-GB")}
            </span>
            <div>
              <button
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                Previous
              </button>
              <button
                disabled={current >= last}
                onClick={() => setPage(current + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
      {!embedded && <div className="caption">
        {frame.unit && !(frame.units && (mode === "table" || frame.note)) && <strong>{frame.unit}. </strong>}
        {frame.note}
        {filters.model && ds.includes("Specification detail") && (
          <span> {filtered[0]?.[ds.indexOf("Specification detail")]}</span>
        )}
      </div>}
      {interpretation && (
        <aside className="interpretation" aria-label="Interpretation" aria-live="polite" aria-atomic="true">
          <span className="eyebrow">Interpretation</span>
          <p>{interpretation}</p>
        </aside>
      )}
    </section>
  );
}
