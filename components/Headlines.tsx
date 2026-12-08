"use client";
import { useFrame } from "./useFrame";
import { Notice } from "./FramePanel";
export default function Headlines() {
  const { frame, error, retry } = useFrame("headlines");
  if (!frame) return <Notice error={error} retry={retry} />;
  return (
    <div className="headlines">
      {frame.rows.map((r) => (
        <article key={String(r[0])}>
          <span className="eyebrow">{r[0]}</span>
          <strong>
            {Number(r[1]).toFixed(2)}
            <small> {r[2]}</small>
          </strong>
          <p>{r[3]}</p>
          <a href={String(r[4])}>Examine result →</a>
        </article>
      ))}
    </div>
  );
}
