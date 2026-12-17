import type { Result } from "./types";

type Item = Pick<Result, "id" | "title" | "group">;
type Choice = {
  id: string;
  title: string;
  selector: string;
  variants: { id: string; label: string; title: string }[];
};

const previews = new Set([
  "First observations",
  "Last observations",
  "First weekly aggregates",
  "Last weekly aggregates",
  "Boundary observations",
  "Final twelve monthly observations",
]);

// Each reduced annual table is a column subset of the full seven-year table.
export const annualSubsets: Record<string, string> = {
  "nb-lng-19-0": "nb-lng-10-0",
  "nb-hdd-17-0": "nb-hdd-10-0",
  "nb-wind-17-0": "nb-wind-10-0",
  "nb-hydro-17-0": "nb-hydro-10-0",
};

function variantLabel(id: string) {
  if (id.endsWith("-11-0")) return "Daily";
  if (id.endsWith("-11-1")) return "Weekly · complete weeks";
  if (id === "nb-lng-13-0") return "Declared capacity (DTRS)";
  if (id === "nb-lng-14-0") return "LNG send-out";
  if (id.endsWith("-14-0")) return "Daily series and weekly totals";
  if (id.endsWith("-19-0")) return "Weekly seasonal departures";
  return id;
}

export function notebookChoices(items: Item[]): Choice[] {
  const ids = new Set(items.map(item => item.id));
  const groups = new Map<string, Item[]>();
  for (const item of items) {
    const name = item.title.split(" · ")[0];
    if (previews.has(name) || ids.has(annualSubsets[item.id])) continue;
    const group = groups.get(name) ?? [];
    group.push(item);
    groups.set(name, group);
  }
  return Array.from(groups, ([name, group]) => ({
    id: group[0].id,
    title: name,
    selector: name === "Period comparisons" ? "Frequency" : "Series",
    variants: group.map(({ id, title }) => {
      const label = group.length > 1 ? variantLabel(id) : "";
      return { id, label, title: label ? title + " · " + label : title };
    }),
  }));
}
