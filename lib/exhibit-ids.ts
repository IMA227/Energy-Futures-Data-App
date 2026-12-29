import exhibits from "../data/exhibit-ids.json";

const aliases = new Map(Object.entries(exhibits).map(([id, exhibit]) => [exhibit.legacyId, id]));

export function canonicalResultId(id: string): string {
  return aliases.get(id) ?? id;
}

// Preserve panel selections and any other query parameters on bookmarked links.
export function legacyDestination(tab: string, params: Record<string, string | string[] | undefined>) {
  const { result } = params;
  if (typeof result !== "string" || !aliases.has(result)) return null;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    if (key === "result") query.set(key, canonicalResultId(result));
    else if (Array.isArray(value)) value.forEach(item => query.append(key, item));
    else query.set(key, value);
  }
  return "/analysis/" + tab + "?" + query;
}
