import "server-only";
import { createHash } from "node:crypto";
import { unzipSync, strFromU8 } from "fflate";
import { XMLParser } from "fast-xml-parser";
import Papa from "papaparse";
import sources from "@/data/sources.json";
import closures from "@/data/calendar.json";
import { datasets, type SourceSpec } from "./eda";
import { sourceDate } from "./source-date";
import type { Frame, Cell } from "./types";

type Source = { url: string; sha256: string; verifiedOn: string };
const register: Record<string, Source> = sources;
const maxBytes = 32 * 1024 * 1024;
const parser = new XMLParser({
  ignoreAttributes: false,
  parseTagValue: false,
  trimValues: false,
  removeNSPrefix: true,
  processEntities: false,
});
const list = <T>(a: T | T[] | undefined): T[] =>
  a === undefined ? [] : Array.isArray(a) ? a : [a];
type XmlNode = Record<string, unknown>;
function xmlText(v: unknown): string {
  if (v == null) return "";
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v)) return v.map(xmlText).join("");
  const n = v as XmlNode;
  return xmlText(n.t ?? n.r ?? n["#text"] ?? "");
}
function worksheet(bytes: Uint8Array, sheet: string): Record<string, string>[] {
  const metadata = unzipSync(bytes, {
    filter: (f) =>
      [
        "xl/workbook.xml",
        "xl/_rels/workbook.xml.rels",
        "xl/sharedStrings.xml",
      ].includes(f.name),
  });
  const xml = (name: string) => parser.parse(strFromU8(metadata[name]));
  const wb = xml("xl/workbook.xml").workbook;
  const entry = list<XmlNode>(wb.sheets.sheet).find(
    (s) => s["@_name"] === sheet,
  );
  if (!entry) throw new Error("Unrecognised worksheet");
  const rel = list<XmlNode>(
    xml("xl/_rels/workbook.xml.rels").Relationships.Relationship,
  ).find((r) => r["@_Id"] === entry["@_id"]);
  if (!rel) throw new Error("Missing worksheet relationship");
  const target = String(rel["@_Target"]).replace(/^\/?/, "");
  const path = target.startsWith("xl/") ? target : "xl/" + target;
  const selected = unzipSync(bytes, { filter: (f) => f.name === path });
  const data = parser.parse(strFromU8(selected[path])).worksheet.sheetData;
  const strings = metadata["xl/sharedStrings.xml"]
    ? list(xml("xl/sharedStrings.xml").sst.si).map(xmlText)
    : [];
  const headers: Record<string, string> = {};
  return list<XmlNode>(data.row).flatMap((row, i) => {
    const record: Record<string, string> = {};
    for (const c of list<XmlNode>(row.c as XmlNode[])) {
      // Use the cell address so empty cells do not shift the columns
      const col = String(c["@_r"]).replace(/\d/g, "");
      const val =
        c["@_t"] === "s"
          ? strings[Number(c.v)]
          : c["@_t"] === "inlineStr"
            ? xmlText(c.is)
            : xmlText(c.v);
      if (!i) headers[col] = val;
      else if (headers[col]) record[headers[col]] = val;
    }
    return i ? [record] : [];
  });
}

const value = (s: string | undefined): Cell =>
  s === undefined || s.trim() === ""
    ? null
    : Number.isFinite(Number(s))
      ? Number(s)
      : s;
export class SourceError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function download(ref: Source): Promise<Uint8Array> {
  const url = new URL(ref.url);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "masterthesisdata2026.blob.core.windows.net" ||
    url.search ||
    url.username ||
    url.password ||
    !url.pathname.startsWith("/thesis-data/")
  )
    throw new SourceError(500, "The registered dataset location is invalid.");
  const sas = process.env.THESIS_BLOB_READ_SAS?.trim();
  if (sas) url.search = sas.replace(/^\?/, "");
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new SourceError(
      503,
      "The registered Blob could not be reached. Please retry.",
    );
  }
  if (!res.ok || !res.body)
    throw new SourceError(
      503,
      "The registered Blob is currently unavailable. Please retry.",
    );
  if (Number(res.headers.get("content-length")) > maxBytes)
    throw new SourceError(502, "The source exceeds its published size limit.");
  const reader = res.body.getReader(),
    chunks: Uint8Array[] = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.length;
      if (n > maxBytes) {
        await reader.cancel();
        throw new Error("size");
      }
      chunks.push(value);
    }
  } catch {
    throw new SourceError(502, "The complete source file could not be read.");
  }
  const bytes = Buffer.concat(chunks);
  if (createHash("sha256").update(bytes).digest("hex") !== ref.sha256)
    throw new SourceError(
      409,
      "The Blob has changed since thesis verification. This view is paused until its version is reviewed.",
    );
  return bytes;
}
const cache = new Map<
  string,
  { expires: number; promise: Promise<Record<string, string>[]> }
>();
function records(spec: SourceSpec, ref: Source) {
  // Share a worksheet across series from the same file
  const key = ref.sha256 + "/" + (spec.sheet ?? "csv");
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return hit.promise;
  const promise = download(ref).then((bytes) =>
    spec.sheet
      ? worksheet(bytes, spec.sheet)
      : Papa.parse<Record<string, string>>(
          strFromU8(bytes).replace(/^\uFEFF/, ""),
          { header: true, skipEmptyLines: "greedy" },
        ).data,
  );
  const cell = { expires: Date.now() + 3600_000, promise };
  cache.set(key, cell);
  promise.catch(() => {
    if (cache.get(key) === cell) cache.delete(key);
  });
  if (cache.size > 7) cache.delete(cache.keys().next().value!);
  return promise;
}
export async function rawFrame(id: string): Promise<Frame> {
  const s = datasets.find((s) => s.id === id);
  if (!s) throw new SourceError(404, "Unknown dataset.");
  const ref = register[s.file];
  const data = await records(s, ref);
  if (!data.length || !(s.field in data[0]))
    throw new SourceError(
      502,
      "The source schema differs from the verified release.",
    );
  const market = s.group === "Energy futures";
  const extra = s.quality ?? [];
  const m =
    s.id === "henryhub"
      ? "HenryHub"
      : s.id === "brent"
        ? "Brent"
        : s.id.toUpperCase();
  const approved = new Set(
    closures.filter((x) => x.market === m).map((x) => x.start + "_" + x.end),
  );
  let previous = "",
    last: Cell = null;
  const rows = data
    .filter((r) => r[s.date])
    .map((r) => ({ d: sourceDate(r[s.date]), r }))
    .sort((a, b) => a.d.localeCompare(b.d))
    .map(({ d, r }) => {
      const v = value(r[s.field]),
        quality = extra.map((k) => value(r[k]));
      if (!market) return [d, v, ...quality];
      // Allow Friday to Monday and any gaps confirmed by the market calendar
      const gap = (Date.parse(d) - Date.parse(previous)) / 86400000;
      const connected =
        gap === 1 ||
        (gap === 3 && new Date(previous).getUTCDay() === 5) ||
        approved.has(previous + "_" + d);
      const ok =
        connected &&
        typeof v === "number" &&
        typeof last === "number" &&
        v > 0 &&
        last > 0;
      const out = [d, v, ok ? "Yes" : "No", previous || null];
      previous = d;
      last = v;
      return out;
    });
  return {
    id: "raw-" + id,
    title: s.name,
    market: market ? m : undefined,
    columns: [
      "Date",
      "Value",
      ...(market ? ["Interval eligible", "Previous date"] : extra),
    ],
    rows,
    unit: s.unit,
    source: ref.url,
    sha256: ref.sha256,
    verifiedOn: ref.verifiedOn,
    kind: "Thesis result",
    note:
      s.provider +
      " · " +
      s.coverage +
      ". " +
      (market
        ? "Original close-to-close endpoints are preserved. Returns exclude nonpositive endpoints and unresolved gaps."
        : "Missing observations remain empty. Provider coverage fields accompany the observations where available."),
    chart: { x: "Date", ys: ["Value"] },
  };
}
