import "server-only";
import { createHash } from "node:crypto";
import { compareNews, newsComparisons } from "./news-comparison";
import { rawFrame } from "./raw";

export async function newsFrame(id: keyof typeof newsComparisons) {
  const [all, panel] = await Promise.all(newsComparisons[id].sources.map(source => rawFrame(source)));
  const frame = compareNews(id, all, panel);
  frame.sha256 = createHash("sha256")
    .update(JSON.stringify({ columns: frame.columns, rows: frame.rows }))
    .digest("hex");
  return frame;
}
