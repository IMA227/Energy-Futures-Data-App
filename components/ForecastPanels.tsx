"use client";
import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import * as echarts from "echarts/core";
import { LineChart } from "echarts/charts";
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { prettify, type Frame, type Row } from "@/lib/types";
import { axisTitles, formatTooltipValue } from "@/lib/chart-presentation";
import type { PlotData } from "@/lib/chart-data";
import styles from "./ForecastPanels.module.css";

echarts.use([
  LineChart,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  CanvasRenderer,
]);

type Props = {
  frame: Frame;
  rows: Row[];
  data: PlotData;
  selection: { range: string[] | null; hidden: string[] };
  onView: (range: string[] | null, hidden: string[]) => void;
  reset: number;
};

const models = ["ElasticNet", "RandomForest", "OLS"];
const variants = [
  { id: "NoNews", colour: "#347ab7", symbol: "circle" },
  { id: "AllMediaNews", colour: "#038879", symbol: "triangle" },
];

export default function ForecastPanels({
  frame,
  rows,
  data,
  selection,
  onView,
  reset,
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const current = useRef(selection);
  current.current = selection;
  const groups = useMemo(() => {
    const model = frame.columns.indexOf(frame.chart!.facetBy!);
    const variant = frame.columns.indexOf("variant");
    const group = new Map<string, { model: string; variant: string }>();
    rows.forEach((row, i) => {
      data.rowKeys[i].forEach((key) =>
        group.set(key, {
          model: String(row[model]),
          variant: String(row[variant]),
        }),
      );
    });
    return group;
  }, [data, frame, rows]);
  const panels = useMemo(
    () => models.filter((m) => [...groups.values()].some((g) => g.model === m)),
    [groups],
  );
  useEffect(() => {
    const element = box.current;
    if (!element || !panels.length) return;
    const chart = echarts.init(element, undefined, { renderer: "canvas" });
    const active = variants.filter((v) =>
      [...groups.values()].some((g) => g.variant === v.id),
    );
    const years = data.categories;
    const axes = panels.map((_, i) => i);
    const values = data.series.flatMap((s) =>
      s.values.filter((n): n is number => n !== null),
    );
    const min = Math.min(0, ...values),
      max = Math.max(0, ...values);
    // Use the same scale for all three forecast models
    const span = max - min || 1;
    const minScale = min < 0 ? min - span * 0.05 : 0;
    const maxScale = max + span * 0.05;
    let { range, hidden } = current.current;
    const draw = () => {
      const css = getComputedStyle(element);
      const colour = css.getPropertyValue("--muted").trim();
      const ink = css.getPropertyValue("--ink").trim();
      const border = css.getPropertyValue("--line").trim();
      // Stack the panels at the same width as in ForecastPanels.module.css
      const stack = chart.getWidth() < 760;
      const width = chart.getWidth(),
        height = chart.getHeight();
      const panelWidth = width / (stack ? 1 : panels.length);
      const panelHeight = (height - 72) / (stack ? panels.length : 1);
      const left = (i: number) => (stack ? 0 : i * panelWidth);
      const top = (i: number) => 34 + (stack ? i * panelHeight : 0);
      const series = data.series.map((s) => {
        const group = groups.get(s.name)!;
        const v = active.find((item) => item.id === group.variant)!;
        const i = panels.indexOf(group.model);
        return {
          name: prettify(group.variant),
          type: "line",
          data: s.values,
          xAxisIndex: i,
          yAxisIndex: i,
          symbol: v.symbol,
          symbolSize: 7,
          itemStyle: { color: v.colour },
          lineStyle: { width: 2, color: v.colour },
          markLine:
            frame.chart?.ys[0] === "OOS_R2"
              ? {
                  silent: true,
                  symbol: "none",
                  label: { show: false },
                  lineStyle: { color: colour, width: 1, type: "dashed" },
                  data: [{ yAxis: 0 }],
                }
              : undefined,
        };
      });
      chart.setOption(
        {
          animation: false,
          textStyle: { color: ink },
          tooltip: {
            trigger: "axis",
            valueFormatter: formatTooltipValue,
            confine: true,
            renderMode: "richText",
            backgroundColor: css.getPropertyValue("--card").trim(),
            textStyle: { color: ink },
          },
          legend: {
            top: 0,
            type: "scroll",
            textStyle: { color: ink },
            data: active.map((v) => prettify(v.id)),
            selected: Object.fromEntries(
              active.map((v) => [
                prettify(v.id),
                [...groups].some(
                  ([name, meta]) =>
                    meta.variant === v.id && !hidden.includes(name),
                ),
              ]),
            ),
          },
          title: panels.map((m, i) => ({
            text: prettify(m),
            left: left(i) + 10,
            top: top(i),
            textStyle: { fontSize: 13, fontWeight: 600, color: ink },
          })),
          grid: panels.map((_, i) => ({
            left: left(i) + 8,
            width: panelWidth - 22,
            top: top(i) + 43,
            height: panelHeight - 77,
            containLabel: true,
          })),
          xAxis: panels.map((_, i) => ({
            type: "category",
            gridIndex: i,
            data: years,
            name: "Evaluation year",
            nameLocation: "middle",
            nameGap: 23,
            nameTextStyle: { color: colour, fontSize: 10 },
            boundaryGap: false,
            axisLabel: { color: colour },
            axisLine: { lineStyle: { color: border } },
          })),
          yAxis: panels.map((_, i) => ({
            type: "value",
            gridIndex: i,
            min: minScale,
            max: maxScale,
            name: axisTitles(frame).y,
            nameGap: 6,
            nameTextStyle: { color: colour, align: "left", fontSize: 10 },
            axisLabel: {
              color: colour,
              hideOverlap: true,
              formatter: (v: number) => String(+v.toPrecision(3)),
            },
            splitLine: { lineStyle: { color: border, type: "dashed" } },
          })),
          dataZoom: [
            {
              type: "inside",
              xAxisIndex: axes,
              filterMode: "none",
              zoomOnMouseWheel: "ctrl",
              startValue: range?.[0],
              endValue: range?.at(-1),
            },
            {
              type: "slider",
              xAxisIndex: axes,
              filterMode: "none",
              bottom: 8,
              height: 16,
              showDetail: false,
              brushSelect: false,
              borderColor: border,
            },
          ],
          series,
        },
        { notMerge: true },
      );
    };
    draw();
    chart.on("legendselectchanged", (event) => {
      const { selected } = event as unknown as {
        selected: Record<string, boolean>;
      };
      // Apply the news selection to every model panel
      hidden = [...groups]
        .filter(([, g]) => selected[prettify(g.variant)] === false)
        .map(([name]) => name);
      onView(range, hidden);
    });
    chart.on("datazoom", () => {
      const [z] = chart.getOption().dataZoom as {
        start: number;
        end: number;
      }[];
      const index = (pct: number) =>
        Math.round(((years.length - 1) * pct) / 100);
      range = years.slice(index(z.start), index(z.end) + 1);
      onView(range, hidden);
    });
    const observer = new ResizeObserver(() => {
      chart.resize();
      draw();
    });
    observer.observe(element);
    window.addEventListener("atlas-theme", draw);
    return () => {
      observer.disconnect();
      window.removeEventListener("atlas-theme", draw);
      chart.dispose();
    };
  }, [panels, groups, data, frame, reset, onView]);
  return (
    <div
      className={styles.container}
      style={{ "--models": panels.length } as CSSProperties}
    >
      <div
        ref={box}
        className={styles.plot}
        role="img"
        aria-label={
          frame.title +
          " interactive chart, " +
          frame.unit +
          ". Model panels: " +
          panels.map(prettify).join(", ") +
          ". Use Table to inspect every value."
        }
      />
    </div>
  );
}
