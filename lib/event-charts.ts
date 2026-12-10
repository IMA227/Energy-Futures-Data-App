import type { EChartsCoreOption } from "echarts/core";
import type { CustomSeriesOption } from "echarts/charts";
import type { PlotData } from "./chart-data";
import { prettify, type Frame } from "./types";

type Renderer = NonNullable<CustomSeriesOption["renderItem"]>;
// These are the theme-aware, single-grid options supplied by the shared plot.
type Base = {
  xAxis: Record<string, unknown>;
  yAxis: Record<string, unknown>;
  tooltip: Record<string, unknown>;
  textStyle: { color: string };
  legend: Record<string, unknown>;
  grid: Record<string, unknown>;
  dataZoom: { type: string; startValue?: string; endValue?: string }[];
  series: {
    name: string;
    itemStyle?: { color?: string };
    markLine?: unknown;
  }[];
};
const colour = ["#198f91", "#a57bce", "#c07a25", "#467fc0"];
const names: Record<string, string> = {
  Estimation: "Estimation",
  pre_30: "Anticipation",
  around_7: "Around event",
  post_7: "Primary",
  post_30: "Extended",
};

function verticalZoom(base: Base) {
  return base.dataZoom.map((z) =>
    z.type === "slider"
      ? {
          ...z,
          xAxisIndex: [],
          yAxisIndex: 0,
          orient: "vertical",
          right: 3,
          top: 62,
          bottom: 60,
          height: undefined,
          width: 14,
        }
      : { ...z, xAxisIndex: [], yAxisIndex: 0 },
  );
}

function timeline(frame: Frame, data: PlotData, base: Base) {
  const idx = (field: string) => frame.columns.indexOf(field);
  const rows = new Map(frame.rows.map((r) => [String(r[idx("window")]), r]));
  const points = data.categories.map((key, i) => {
    const row = rows.get(key)!;
    const first = Number(row[idx("first_slot")]),
      last = Number(row[idx("last_slot")]);
    const coverage = row[idx("valid_n")] + " / " + row[idx("nominal_n")];
    return {
      name:
        (names[key] ?? key) +
        " · " +
        row[idx("source_first")] +
        " to " +
        row[idx("source_last")],
      value: [
        key === "Estimation" ? -30 : first,
        key === "Estimation" ? 30 : last,
        i,
        first,
        last,
      ],
      coverage,
      key,
    };
  });
  const renderItem: Renderer = (params, api) => {
    const p = points[params.dataIndex],
      [start, y] = api.coord([api.value(0), api.value(2)]),
      end = api.coord([api.value(1), api.value(2)])[0],
      zero = api.coord([0, api.value(2)])[0];
    const label = (
      x: number,
      text: string,
      align: "left" | "right" | "center",
    ) => ({
      type: "text" as const,
      style: {
        x,
        y: y - 9,
        text,
        fill: base.textStyle.color,
        align,
        verticalAlign: "bottom" as const,
        font: "11px Arial",
      },
    });
    return {
      type: "group",
      children: [
        {
          type: "line",
          shape: { x1: start, x2: end, y1: y, y2: y },
          style: {
            stroke: p.key === "post_7" ? colour[0] : "#58879d",
            lineWidth: 7,
          },
        },
        label((start + end) / 2, p.coverage, "center"),
        ...(p.key === "Estimation"
          ? [label(start, "−250", "left"), label(end, "−31", "right")]
          : [
              {
                type: "line" as const,
                shape: { x1: zero, x2: zero, y1: y - 14, y2: y + 12 },
                style: { stroke: "#c37953", lineWidth: 1, lineDash: [3, 3] },
              },
            ]),
      ],
    };
  };
  return {
    grid: { ...base.grid, left: 92, right: 40, top: 58, bottom: 53 },
    xAxis: {
      ...base.xAxis,
      type: "value",
      data: undefined,
      min: -30,
      max: 30,
      interval: 10,
      axisLabel: { color: base.textStyle.color, fontSize: 10 },
      name: "Event windows · source sessions from invasion",
    },
    yAxis: {
      ...base.xAxis,
      data: data.categories,
      inverse: true,
      name: "Window",
      nameLocation: "end", nameRotate: 0, nameGap: 8,
      nameTextStyle: { color: base.textStyle.color, fontSize: 10 },
      axisLabel: {
        color: base.textStyle.color,
        fontSize: 10,
        formatter: (v: string) => names[v] ?? v,
      },
    },
    dataZoom: verticalZoom(base),
    tooltip: {
      ...base.tooltip,
      trigger: "item",
      formatter: (p: { data: (typeof points)[number] }) =>
        p.data.name +
        "\nSessions " +
        p.data.value[3] +
        " to " +
        p.data.value[4] +
        "\nEligible / planned: " +
        p.data.coverage,
    },
    series: [
      {
        type: "custom",
        name: data.series[0].name,
        renderItem,
        data: points,
        encode: { x: [0, 1], y: 2 },
        itemStyle: { color: colour[0] },
      },
    ],
  };
}

function distribution(frame: Frame, data: PlotData, base: Base) {
  const idx = (field: string) => frame.columns.indexOf(field);
  const labels = new Set(data.categories),
    visible = new Set(data.series.map((s) => s.name));
  const rows = frame.rows.filter(
    (r) =>
      labels.has(String(r[idx("bin")])) &&
      visible.has(String(r[idx("hypothesis")])),
  );
  const bins = new Map(
    rows.map((r) => [
      String(r[idx("bin")]),
      [Number(r[idx("lower")]), Number(r[idx("upper")])],
    ]),
  );
  const min = Math.min(...Array.from(bins.values(), (p) => p[0])),
    max = Math.max(...Array.from(bins.values(), (p) => p[1]));
  const series: Record<string, unknown>[] = [];
  data.series.forEach((s, i) => {
    const group = rows.filter((r) => r[idx("hypothesis")] === s.name);
    if (!group.length) return;
    const fill = colour[i % colour.length],
      observed = Number(group[0][idx("event_statistic")]);
    const windows = group.reduce((sum, r) => sum + Number(r[idx("count")]), 0);
    const tail = group.flatMap((r) => {
      if (!r[idx("exceeding_statistics")]) return [];
      const ends = String(r[idx("exceeding_window_ends")]).split(", ");
      return String(r[idx("exceeding_statistics")])
        .split(", ")
        .map((v, j) => ({
          name:
            s.name +
            " · window ending " +
            ends[j] +
            "\nAbsolute statistic " +
            Number(v).toFixed(3),
          value: [Number(v), i + (j % 3) / 8],
        }));
    });
    const drawBin: Renderer = (_, api) => {
      const [x0, zero] = api.coord([api.value(0), 0]),
        [x1, y] = api.coord([api.value(1), api.value(2)]);
      return {
        type: "rect",
        shape: {
          x: x0 + 0.5,
          y,
          width: Math.max(0, x1 - x0 - 1),
          height: Math.max(0, zero - y),
        },
        style: { fill, opacity: data.series.length > 1 ? 0.65 : 0.9 },
      };
    };
    series.push({
      type: "custom",
      name: s.name,
      renderItem: drawBin,
      clip: true,
      encode: { x: [0, 1], y: 2 },
      itemStyle: { color: fill },
      data: group.map((r) => ({
        name:
          s.name +
          " · " +
          r[idx("bin")] +
          "\nEligible windows: " +
          r[idx("count")],
        value: [r[idx("lower")], r[idx("upper")], r[idx("count")]],
      })),
      markLine: {
        symbol: "none",
        silent: true,
        lineStyle: { color: fill, type: "dashed" },
        label: {
          show: true,
          rotate: 0,
          position: "insideEndTop",
          color: base.textStyle.color,
          fontSize: 10,
          formatter:
            "Observed " +
            observed.toFixed(2) +
            "\n" +
            tail.length +
            " of " +
            windows,
        },
        data: [{ xAxis: observed }],
      },
    });
    series.push({
      type: "scatter",
      name: s.name,
      xAxisIndex: 1,
      yAxisIndex: 1,
      symbol: "diamond",
      symbolSize: 7,
      itemStyle: { color: fill },
      data: tail,
    });
  });
  const axis = {
    ...base.xAxis,
    type: "value",
    data: undefined,
    min,
    max,
    axisLabel: { color: base.textStyle.color, fontSize: 10 },
  };
  const zoom = base.dataZoom.map((z) => ({
    ...z,
    xAxisIndex: [0, 1],
    startValue: z.startValue ? bins.get(z.startValue)?.[0] : undefined,
    endValue: z.endValue ? bins.get(z.endValue)?.[1] : undefined,
  }));
  return {
    grid: [
      { ...base.grid, bottom: 122 },
      { ...base.grid, top: undefined, height: 24, bottom: 79 },
    ],
    xAxis: [
      { ...axis, name: "", axisLabel: { show: false } },
      {
        ...axis,
        gridIndex: 1,
        name: "Absolute volatility-normalised eight-session statistic",
      },
    ],
    yAxis: [
      { ...base.yAxis, min: 0, name: "Eligible windows" },
      {
        ...base.yAxis,
        gridIndex: 1,
        min: -0.5,
        max: Math.max(0.65, data.series.length - 0.35),
        name: "Exceedances",
        nameGap: 2,
        axisLabel: { show: false },
        splitLine: { show: false },
      },
    ],
    dataZoom: zoom,
    tooltip: {
      ...base.tooltip,
      trigger: "item",
      formatter: (p: { name: string }) => p.name,
    },
    series,
  };
}

function bandwidth(frame: Frame, data: PlotData, base: Base) {
  const compare = frame.id === "inference-comparison";
  const isWelch = (q: number) => compare && data.categories[q] === "Welch";
  const series = data.series.map((s, i) => {
    const colourForRow = (q: number) =>
      isWelch(q) ? colour[1] : compare || data.categories[q] === "3" ? colour[0] : "#798b9d";
    if (s.measure === "estimate_log_pp")
      return {
        type: "scatter",
        name: s.name,
        symbolSize: 9,
        itemStyle: { color: colour[0] },
        z: 4,
        data: s.values.map((v, q) => ({
          value: [v, q],
          symbol: isWelch(q) ? "diamond" : "circle",
          itemStyle: { color: colourForRow(q) },
        })),
        markLine: {
          silent: true,
          symbol: "none",
          lineStyle: { type: "dashed", color: "#c37953", width: compare ? 2 : 1 },
          label: { show: false },
          data: [{ xAxis: 0 }],
        },
      };
    const point = data.series.find(
      (other) =>
        other.measure === "estimate_log_pp" &&
        s.name.replace(prettify(s.measure), "") ===
          other.name.replace(prettify(other.measure), ""),
    );
    const renderItem: Renderer = (_, api) => {
      const [x, y] = api.coord([api.value(0), api.value(1)]),
        end = api.coord([api.value(2), api.value(1)])[0];
      const stroke = colourForRow(Number(api.value(1)));
      return {
        type: "group",
        children: [
          {
            type: "line",
            shape: { x1: x, x2: end, y1: y, y2: y },
            style: { stroke, lineWidth: 2, ...(isWelch(Number(api.value(1))) ? { lineDash: [4, 2] } : {}) },
          },
          {
            type: "line",
            shape: { x1: x, x2: x, y1: y - 5, y2: y + 5 },
            style: { stroke, lineWidth: 1.5 },
          },
        ],
      };
    };
    return {
      type: "custom",
      name: s.name,
      renderItem,
      clip: true,
      encode: { x: [0, 2], y: 1 },
      itemStyle: base.series[i]?.itemStyle,
      data: s.values.map((v, q) => [v, q, point?.values[q] ?? v]),
    };
  });
  return {
    xAxis: {
      ...base.yAxis,
      name: compare ? "Estimate and 95% interval (log pp)" : "Estimate and 95% HAC interval (log pp)",
      nameLocation: "middle",
      nameGap: 28,
    },
    yAxis: {
      ...base.xAxis,
      name: compare ? "Inference procedure" : "Bandwidth (sessions)",
      nameLocation: "end", nameRotate: 0, nameGap: 8,
      nameTextStyle: { color: base.textStyle.color, fontSize: 10 },
      inverse: true,
      axisLabel: {
        color: base.textStyle.color,
        fontSize: 11,
        formatter: (q: string) => compare ? q : "q = " + q,
      },
    },
    grid: { ...base.grid, right: 37, bottom: 56 },
    dataZoom: verticalZoom(base),
    tooltip: {
      ...base.tooltip,
      trigger: "item",
      formatter: (p: { seriesName: string; value: number[] }) => {
        const procedure = data.categories[p.value[1]];
        if (!compare) return p.seriesName + "\nq = " + procedure + " · " + Number(p.value[0]).toFixed(2) + " log pp";
        const hypothesis = p.seriesName.split(" · ")[0];
        const at = (key: string) => frame.columns.indexOf(key);
        const row = frame.rows.find(r => r[at("hypothesis")] === hypothesis && r[at("procedure")] === procedure);
        if (!row) return p.seriesName;
        const value = (key: string, digits = 2) => Number(row[at(key)]).toFixed(digits);
        return [
          hypothesis + " · " + procedure,
          "Estimate " + value("estimate_log_pp") + " log pp",
          "95% interval [" + value("CI_low_log_pp") + ", " + value("CI_high_log_pp") + "] log pp",
          "Two-sided p = " + value("p_two_sided", 4),
          ...(procedure === "Welch" ? ["Estimated df " + value("df")] : []),
        ].join("\n");
      },
    },
    series,
  };
}

function referencePaths(frame: Frame, data: PlotData, base: Base) {
  const idx = (field: string) => frame.columns.indexOf(field);
  const isDaily = frame.chart?.ys.includes("AR");
  const series: Record<string, unknown>[] = [];
  data.series.forEach((s, i) => {
    const reference = s.name.split(" · ")[0];
    const stroke = reference === "Original" ? colour[0] : "#c17735";
    const source = base.series[i] as (typeof base.series)[number] & {
      lineStyle?: Record<string, unknown>;
    };
    series.push({
      ...source,
      itemStyle: { color: stroke },
      lineStyle: {
        ...source.lineStyle,
        color: stroke,
        type: reference === "Original" ? "solid" : "dashed",
      },
      areaStyle: undefined,
      z: 3,
    });
    if (!isDaily) return;
    const records = new Map(
      frame.rows
        .filter(
          (r) =>
            prettify(String(r[idx("reference")])) === reference &&
            (idx("market") < 0 || String(r[idx("market")]) === s.market),
        )
        .map((r) => [String(r[idx("EventTime")]), r]),
    );
    const pieces: number[][] = [];
    data.categories.slice(1).forEach((slot, j) => {
      const first = records.get(data.categories[j]),
        second = records.get(slot);
      if (
        !first ||
        !second ||
        Number(slot) !== Number(data.categories[j]) + 1 ||
        s.values[j] === null ||
        s.values[j + 1] === null
      )
        return;
      const limits = [
        first[idx("AR_CI_low")],
        first[idx("AR_CI_high")],
        second[idx("AR_CI_low")],
        second[idx("AR_CI_high")],
      ];
      if (limits.every((v): v is number => typeof v === "number"))
        pieces.push([j, limits[0], limits[1], j + 1, limits[2], limits[3]]);
    });
    const renderItem: Renderer = (_, api) => ({
      type: "polygon",
      shape: {
        points: [
          api.coord([api.value(0), api.value(1)]),
          api.coord([api.value(0), api.value(2)]),
          api.coord([api.value(3), api.value(5)]),
          api.coord([api.value(3), api.value(4)]),
        ],
      },
      style: { fill: stroke, opacity: 0.14 },
    });
    series.push({
      name: s.name,
      type: "custom",
      silent: true,
      clip: true,
      z: 1,
      renderItem,
      data: pieces,
      encode: { x: [0, 3], y: [1, 2, 4, 5], tooltip: [] },
      tooltip: { show: false },
      itemStyle: { color: stroke },
    });
  });
  return { series };
}

function benchmarkPaths(frame: Frame, data: PlotData, base: Base) {
  const session = frame.columns.indexOf("EventTime");
  const date = frame.columns.indexOf("Date");
  const dates = new Map(frame.rows.map((r) => [String(r[session]), r[date]]));
  const marks: Record<string, unknown>[] = [
    { yAxis: 0, lineStyle: { color: base.textStyle.color, type: "solid", width: 1 } },
  ];
  for (const [slot, label] of [["0", "Invasion"], ["7", "+7"]]) {
    if (data.categories.includes(slot) && (slot === "0" || frame.id === "ttf-hh-horizon")) {
      marks.push({ xAxis: slot, label: { show: true, color: base.textStyle.color, formatter: label, position: "insideEndTop" } });
    }
  }
  return {
    yAxis: { ...base.yAxis, scale: false },
    legend: { ...base.legend, data: data.series.map((s) => s.name) },
    tooltip: {
      ...base.tooltip,
      formatter: (items: { axisValue: string; seriesName: string; value: number | null }[]) => {
        const values = items.filter((item) => typeof item.value === "number");
        const slot = String(items[0]?.axisValue ?? "");
        return [
          `Session ${Number(slot) > 0 ? "+" : ""}${slot} · ${dates.get(slot) ?? ""}`,
          ...values.map((p) => `${p.seriesName}: ${Number(p.value).toFixed(2)} log pp`),
        ].join("\n");
      },
    },
    series: [
      ...base.series.map((s) => ({ ...s, markLine: undefined })),
      {
        type: "line", data: [], silent: true, tooltip: { show: false },
        markLine: { silent: true, symbol: "none", label: { show: false }, lineStyle: { color: "#c37953", type: "dashed" }, data: marks },
      },
    ],
  };
}

export function eventChartOptions(
  frame: Frame,
  data: PlotData,
  option: EChartsCoreOption,
): EChartsCoreOption {
  const base = option as unknown as Base;
  if (frame.id === "ttf-hh-horizon" || frame.id === "ttf-hh-daily")
    return { ...option, ...benchmarkPaths(frame, data, base) };
  if (
    frame.id &&
    [
      "ttf-ar-references",
      "ttf-car-references",
      "event-paths",
      "event-cumulative",
    ].includes(frame.id)
  )
    return { ...option, ...referencePaths(frame, data, base) };
  if (frame.id === "ttf-window-timeline")
    return { ...option, ...timeline(frame, data, base) };
  if (frame.id === "historical-distribution")
    return { ...option, ...distribution(frame, data, base) };
  if (frame.id === "hac-h1" || frame.id === "hac-h2" || frame.id === "inference-comparison")
    return { ...option, ...bandwidth(frame, data, base) };
  return option;
}
