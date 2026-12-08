import type { Frame } from "./types";

export const newsComparisons = {
  "news-comparison-daily": { title: "Daily conflict-news shares", sources: ["media", "panel"] },
  "news-comparison-weekly": { title: "Complete-week conflict-news shares", sources: ["media-week", "panel-week"] },
} as const;

export function isNewsComparison(id: string): id is keyof typeof newsComparisons {
  return Object.hasOwn(newsComparisons, id);
}

export function compareNews(id: keyof typeof newsComparisons, all: Frame, panel: Frame): Frame {
  const weekly = id === "news-comparison-weekly";
  function observations(f: Frame) {
    const date = f.columns.indexOf("Date"), value = f.columns.indexOf("Value");
    const days = f.columns.indexOf("queried_days");
    return new Map(f.rows.filter(r => !weekly || r[days] === 7).map(r => [String(r[date]), r[value]]));
  }
  const a = observations(all), b = observations(panel);
  const dates = Array.from(new Set([...a.keys(), ...b.keys()])).sort();
  const ys = ["All eligible GDELT WEB sources", "Selected newspaper panel"];
  return {
    id, title: newsComparisons[id].title, columns: ["Date", ...ys],
    rows: dates.map(d => [d, a.get(d) ?? null, b.get(d) ?? null]),
    unit: "% of eligible URL-days", kind: "Thesis result", chart: { x: "Date", ys },
    note: weekly
      ? "Shares use summed counts within each complete week. The marker identifies the week beginning 21 February 2022."
      : "Both sources are shown on the same percentage scale. The marker identifies 24 February 2022.",
    source: [all, panel].map(f => f.source + " (SHA-256 " + f.sha256 + ")").join(" | "),
    verifiedOn: all.verifiedOn,
  };
}
