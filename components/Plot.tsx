"use client";
import { useEffect, useRef } from "react";
import * as echarts from "echarts/core";
import { BarChart, CustomChart, LineChart, ScatterChart } from "echarts/charts";
import {
  GridComponent,
  LegendComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { zoomedCategories, type PlotData } from "@/lib/chart-data";
import { axisTitles, formatTooltipValue } from "@/lib/chart-presentation";
import { eventChartOptions } from "@/lib/event-charts";
import { regressionChartOptions } from "@/lib/regression-plots";
import { MARKET_COLOURS, newsLabel, type Frame } from "@/lib/types";
echarts.use([
  BarChart,
  CustomChart,
  LineChart,
  ScatterChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  DataZoomComponent,
  MarkLineComponent,
  CanvasRenderer,
]);
type Props = {
  frame: Frame;
  data: PlotData;
  selection: { range: string[] | null; hidden: string[] };
  reset: number;
  onView: (range: string[] | null, hidden: string[]) => void;
};
const swatches = [
  "#168e91",
  "#8369be",
  "#c07a25",
  "#467fc0",
  "#bf587a",
  "#76862e",
  "#8d7273",
];
export default function Plot({ frame, data, selection, reset, onView }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const current = useRef(selection);
  current.current = selection;
  useEffect(() => {
    if (!box.current || !frame.chart || !data.series.length) return;
    const titles = axisTitles(frame);
    const dim = frame.chart,
      dates = data.categories;
    const weeklyNews = dim.x === "Date" && frame.id === "raw-media-week";
    const times = weeklyNews ? dates.map(Date.parse) : [];
    const horizon = frame.id === "ttf-hh-horizon";
    const validationCounts = frame.id === "splits" && dim.type === "bar";
    // Mark 24 February even when it falls between two weekly observations
    const invasion = dim.x === "EventTime" ? "0" : "2022-02-24";
    const markerInRange = weeklyNews
      ? dates[0] <= invasion && invasion <= dates[dates.length - 1]
      : dates.includes(invasion);
    const chart = echarts.init(box.current, undefined, { renderer: "canvas" });
    let extent = current.current.range,
      hidden = current.current.hidden;
    const series = data.series.map(
      ({ name: label, measure, market, values }, i) => {
        const isLimit = /CI_|limit|bound/i.test(measure);
        const colour = /lower|CI_low/i.test(measure)
          ? "#aa6c9b"
          : /upper|CI_high/i.test(measure)
            ? "#8b73bd"
            : (MARKET_COLOURS[market ?? ""] && dim.ys.length === 1) ||
                MARKET_COLOURS[measure]
              ? (MARKET_COLOURS[market ?? measure] ?? MARKET_COLOURS[measure])
              : swatches[i % swatches.length];
        return {
          name: label,
          data: weeklyNews ? values.map((value, j) => [times[j], value]) : values,
          ...(weeklyNews ? { encode: { x: 0, y: 1, tooltip: [1] } } : {}),
          type: dim.type ?? "line",
          showSymbol: frame.id === "pretrend-path" || dates.length < 20,
          showAllSymbol: frame.id === "pretrend-path" ? true : "auto",
          symbolSize: 6,
          connectNulls: false,
          barMaxWidth: 34,
          label: validationCounts
            ? { show: true, position: "insideTop", color: "#fff", fontWeight: 600, fontSize: 11 }
            : undefined,
          itemStyle: { color: colour },
          lineStyle: {
            width: isLimit ? 1.6 : 2.4,
            type: isLimit || (horizon && measure === "centred_cumulative_log_pp") ? "dashed" : "solid",
          },
          areaStyle:
            data.series.length === 1 &&
            dim.type !== "bar" &&
            dim.type !== "scatter"
              ? { opacity: 0.09 }
              : undefined,
          markLine:
            i === 0 && markerInRange
              ? {
                  silent: true,
                  symbol: "none",
                  lineStyle: { color: "#c37953", type: "dashed" },
                  label: weeklyNews ? { show: true, formatter: "Invasion · 24 Feb 2022", position: "insideEndTop" } : { show: false },
                  data: [{ xAxis: weeklyNews ? Date.parse(invasion) : invasion }],
                }
              : undefined,
        };
      },
    );
    const render = () => {
      const style = getComputedStyle(box.current!);
      const text = style.getPropertyValue("--muted").trim(),
        line = style.getPropertyValue("--line").trim(),
        card = style.getPropertyValue("--card").trim(),
        ink = style.getPropertyValue("--ink").trim();
      const option: echarts.EChartsCoreOption = {
        animation: false,
        useUTC: true,
        textStyle: { fontFamily: "Arial, sans-serif", color: text },
        backgroundColor: "transparent",
        grid: { left: 55, right: 22, top: 58, bottom: 78, containLabel: false },
        tooltip: {
          trigger: "axis",
          valueFormatter: formatTooltipValue,
          renderMode: "richText",
          backgroundColor: card,
          borderColor: line,
          textStyle: { color: ink, fontSize: 12 },
          confine: true,
        },
        legend: {
          selected: Object.fromEntries(
            data.series.map((s) => [s.name, !hidden.includes(s.name)]),
          ),
          type: "scroll",
          top: 1,
          left: 5,
          right: 12,
          icon: "roundRect",
          itemWidth: 14,
          itemHeight: 4,
          textStyle: { color: text, fontSize: 11 },
        },
        xAxis: {
          type: weeklyNews ? "time" : "category",
          ...(!weeklyNews && frame.id !== "residuals" ? {
            axisPointer: { label: { formatter: ({ value }: { value: string | number }) => formatTooltipValue(value) } },
          } : {}),
          name: titles.x,
          nameLocation: "middle",
          nameGap: 26,
          nameTextStyle: { color: text, fontSize: 10 },
          data: weeklyNews ? undefined : dates.map(v => newsLabel(v, frame.id)),
          ...(weeklyNews ? { min: times[0], max: times.at(-1), boundaryGap: false } : {}),
          axisLine: { lineStyle: { color: line } },
          axisTick: { show: false },
          axisLabel: {
            color: text,
            hideOverlap: true,
            fontSize: 10,
            formatter: weeklyNews ? undefined : (v: string) =>
              v.length > 17 && !/conflict-news/i.test(v) ? v.slice(0, 15) + "…" : v,
          },
        },
        yAxis: {
          type: "value",
          scale: !validationCounts,
          axisLabel: { color: text, fontSize: 10 },
          splitLine: { lineStyle: { color: line, type: "dashed" } },
          name: titles.y,
          nameLocation: "end",
          nameTextStyle: { align: "left", color: text, fontSize: 10 },
        },
        dataZoom: [
          {
            startValue: extent?.[0],
            endValue: extent?.at(-1),
            type: "inside",
            filterMode: "none",
            moveOnMouseMove: true,
            zoomOnMouseWheel: "ctrl",
          },
          {
            type: "slider",
            filterMode: "none",
            bottom: 12,
            height: 16,
            borderColor: line,
            backgroundColor: card,
            fillerColor: "rgba(41,143,148,.17)",
            showDetail: false,
            brushSelect: false,
          },
        ],
        series,
      };
      chart.setOption(eventChartOptions(frame, data, regressionChartOptions(frame, data, option)));
    };
    render();
    chart.on("datazoom", () => {
      const z = (
        chart.getOption().dataZoom as { start: number; end: number }[]
      )?.[0];
      if (!z) return;
      if (weeklyNews) {
        const span = times[times.length - 1] - times[0];
        const low = times[0] + span * z.start / 100;
        const high = times[0] + span * z.end / 100;
        extent = dates.filter((_, j) => times[j] >= low - 1 && times[j] <= high + 1);
      } else {
        extent = zoomedCategories(frame, dates, z.start, z.end);
      }
      onView(extent, hidden);
    });
    chart.on("legendselectchanged", (e) => {
      const sel = (e as unknown as { selected: Record<string, boolean> })
        .selected;
      hidden = data.series.map((s) => s.name).filter((s) => sel[s] === false);
      onView(extent, hidden);
    });
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(box.current);
    window.addEventListener("atlas-theme", render);
    return () => {
      ro.disconnect();
      window.removeEventListener("atlas-theme", render);
      chart.dispose();
    };
  }, [frame, data, reset, onView]);
  return (
    <div
      className="plot"
      role="img"
      aria-label={
        frame.title +
        " interactive chart, " +
        frame.unit +
        ". Use Table to inspect every value."
      }
      ref={box}
    />
  );
}
