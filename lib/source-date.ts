/** Normalise the three date representations used in the pinned source files. */
export function sourceDate(input: string): string {
  const s = input.trim();
  if (/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(s)) return s.slice(0, 10);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (us) {
    const [, month, day, year] = us;
    const iso =
      year + "-" + month.padStart(2, "0") + "-" + day.padStart(2, "0");
    if (new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso)
      return iso;
  }
  if (/^\d+(?:\.\d+)?$/.test(s))
    return new Date(Date.UTC(1899, 11, 30) + Math.round(Number(s)) * 86400000)
      .toISOString()
      .slice(0, 10);
  throw new Error("Unrecognised observation date");
}
