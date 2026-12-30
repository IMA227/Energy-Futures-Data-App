import type { CustomSeriesOption } from "echarts/charts";
import type { EChartsCoreOption } from "echarts/core";
import type { PlotData } from "./chart-data";
import { formatTooltipValue } from "./chart-presentation";
import type { Frame } from "./types";

type Settings = Record<string, unknown>;
type ChartBase = EChartsCoreOption & {
  grid: Settings;
  legend: Settings;
  tooltip: Settings;
  xAxis: Settings & { axisLabel: Settings };
  yAxis: Settings & { axisLabel: Settings };
  dataZoom: Settings[];
  series: (Settings & { itemStyle?: { color?: string } })[];
};

const increments: Record<string, [string, string]> = {
  Storage10: ["Storage gap", "10 filling percentage points"],
  LNG1000: ["LNG send-out", "1,000 GWh/week"],
  DTRS1000: ["DTRS mean capacity", "1,000 GWh/day"],
  HDD: ["Summed HDD anomaly", "1 degree-day"],
  Wind1000: ["Wind generation", "1,000 GWh/week"],
  Hydro1000: ["B11 hydropower", "1,000 GWh/week"],
};

const zeroLine = {
  silent: true, symbol: "none", label: { show: false },
  lineStyle: { color: "#868c94", type: "dashed", width: 1 },
};

function h5Options(frame: Frame, data: PlotData, base: ChartBase): EChartsCoreOption {
  const index = (column: string) => frame.columns.indexOf(column);
  const sign = new Map<string, string>();
  const series = data.series.map((s, j) => {
    const colour = base.series[j]?.itemStyle?.color ?? "#168e91";
    const values = (s.observations ?? []).flatMap((row, i) => {
      if (!row) return [];
      // Label each indicator with the sign predicted by H5
      const direction = Number(row[index("expected_sign")]) > 0 ? "+" : "−";
      sign.set(data.categories[i], direction);
      return [[row[index("sum_coefficients")], i, row[index("CI_low")], row[index("CI_high")],
        direction, row[index("unit")]]];
    });
    const renderItem: NonNullable<CustomSeriesOption["renderItem"]> = (_, api) => {
      const category = api.value(1);
      const [x, centre] = api.coord([api.value(0), category]);
      const [left] = api.coord([api.value(2), category]);
      const [right] = api.coord([api.value(3), category]);
      const y = centre + (j - (data.series.length - 1) / 2) * 9;
      const stroke = { stroke: colour, lineWidth: 2 };
      return {
        type: "group",
        children: [
          { type: "line", shape: { x1: left, y1: y, x2: right, y2: y }, style: stroke },
          { type: "line", shape: { x1: left, y1: y-4, x2: left, y2: y+4 }, style: stroke },
          { type: "line", shape: { x1: right, y1: y-4, x2: right, y2: y+4 }, style: stroke },
          { type: "circle", shape: { cx: x, cy: y, r: 4.5 }, style: { fill: colour } },
        ],
      };
    };
    return {
      name: s.name, type: "custom", renderItem, clip: true, data: values,
      itemStyle: { color: colour }, encode: { x: [0, 2, 3], y: 1 },
      markLine: { ...zeroLine, data: [{ xAxis: 0 }] },
    };
  });
  return {
    ...base, series,
    grid: { ...base.grid, left: 3, right: 29, top: 45, bottom: 40, outerBoundsMode: "same", outerBoundsContain: "all" },
    xAxis: {
      ...base.yAxis, type: "value", scale: false, name: "Weekly return change (log pp)",
      nameLocation: "middle", nameGap: 25, nameTextStyle: base.xAxis.nameTextStyle,
    },
    yAxis: {
      ...base.xAxis, type: "category", inverse: true, data: data.categories, name: "Physical indicator",
      nameLocation: "end", nameGap: 7, nameRotate: 0,
      axisLabel: {
        ...base.xAxis.axisLabel, hideOverlap: false, interval: 0, fontSize: 10, lineHeight: 13,
        formatter: (key: string) => {
          const [name, unit] = increments[key] ?? [key, ""];
          return name + " · H5 " + (sign.get(key) ?? "") + "\nper " + unit;
        },
      },
    },
    tooltip: {
      ...base.tooltip, trigger: "item",
      formatter: (p: { seriesName: string; value: [number, number, number, number, string, string] }) => {
        const [estimate, category, low, high, direction, unit] = p.value;
        const key = data.categories[category];
        return [increments[key]?.[0] ?? key, p.seriesName, "H5 predicted sign " + direction,
          "Per " + unit, "Estimate " + formatTooltipValue(estimate) + " log pp",
          "95% HAC interval [" + formatTooltipValue(low) + ", " + formatTooltipValue(high) + "]"].join("\n");
      },
    },
    dataZoom: base.dataZoom.map((z) => ({
      ...z, xAxisIndex: [], yAxisIndex: [0], orient: "vertical",
      ...(z.type === "slider" ? { top: 45, bottom: 42, right: 2, width: 11, height: "auto" } : {}),
    })),
  };
}

function residualOptions(data: PlotData, base: ChartBase): EChartsCoreOption {
  // Plot daily and weekly residuals on the same calendar
  const dates = data.categories.map((value) => Date.parse(value));
  return {
    ...base, useUTC: true,
    xAxis: {
      ...base.xAxis, type: "time", data: undefined, min: dates[0], max: dates.at(-1), boundaryGap: false,
      name: "Calendar date", axisLabel: { ...base.xAxis.axisLabel, formatter: undefined },
    },
    series: data.series.map((s, i) => ({
      ...base.series[i], type: "line", areaStyle: undefined,
      data: dates.flatMap((time, j) => s.values[j] === null ? [] : [[time, s.values[j]]]),
      encode: { x: 0, y: 1, tooltip: [1] },
      markLine: { ...zeroLine, data: [{ yAxis: 0 }] },
    })),
  };
}

function acfOptions(data: PlotData, base: ChartBase): EChartsCoreOption {
  const categories = data.categories;
  return {
    ...base,
    xAxis: { ...base.xAxis, name: "Lag", boundaryGap: false },
    yAxis: { ...base.yAxis, min: -1, max: 1, name: "Autocorrelation" },
    series: data.series.map((s, i) => {
      const colour = s.name.startsWith("Weekly") ? "#ad7025" : "#3585a7";
      const common = { ...base.series[i], type: "line", itemStyle: { color: colour } };
      if (s.measure !== "ACF")
        return {
          ...common, z: 1, showSymbol: false, lineStyle: { opacity: 0 },
          areaStyle: { origin: 0, color: colour, opacity: 0.22 }, markLine: undefined,
        };
      const stems = s.values.flatMap((value, j) => value === null ? [] : [
        [{ coord: [categories[j], 0] }, { coord: [categories[j], value] }],
      ]);
      return {
        ...common, z: 3, showSymbol: true, symbol: "circle", symbolSize: 7,
        lineStyle: { opacity: 0 }, areaStyle: undefined,
        markLine: {
          ...zeroLine, lineStyle: { color: colour, type: "solid", width: 1.5 },
          data: [{ yAxis: 0 }, ...stems],
        },
      };
    }),
  };
}

export function regressionChartOptions(frame: Frame, data: PlotData, option: EChartsCoreOption): EChartsCoreOption {
  const base = option as ChartBase;
  if (frame.id === "h5") return h5Options(frame, data, base);
  if (frame.id === "residuals") return residualOptions(data, base);
  if (frame.id === "residual-acf") return acfOptions(data, base);
  return option;
}
