import type { Frame } from "@/lib/types";

export default function HorizonControls({ frame, end, onChange }: {
  frame: Frame;
  end: number;
  onChange: (end: number) => void;
}) {
  const session = frame.columns.indexOf("EventTime");
  const row = frame.rows.find((r) => r[session] === end);
  if (!row) return null;
  const value = (key: string) => row[frame.columns.indexOf(key)];
  const estimate = (key: string) => Number(value(key)).toFixed(2);
  return (
    <>
      <div className="controls">
        <label>
          Cumulative horizon
          <select value={end} onChange={(e) => onChange(Number(e.target.value))}>
            {frame.rows.map((r) => (
              <option key={String(r[session])} value={Number(r[session])}>
                Session {Number(r[session]) > 0 ? "+" : ""}{r[session]}
              </option>
            ))}
          </select>
        </label>
        <button type="button" aria-pressed={end === 7} onClick={() => onChange(7)}>Primary [0, +7]</button>
        <button type="button" aria-pressed={end === 30} onClick={() => onChange(30)}>Extended [0, +30]</button>
      </div>
      <p aria-live="polite">
        {value("Date")} · {value("matched_count")} matched {end === 0 ? "interval" : "intervals"}.
        {" "}Direct <strong>{estimate("direct_cumulative_log_pp")}</strong> and centred
        {" "}<strong>{estimate("centred_cumulative_log_pp")}</strong> log percentage points.
      </p>
    </>
  );
}
