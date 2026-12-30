"use client";
import { useEffect, useState } from "react";
import type { Frame } from "@/lib/types";
export function useFrame(id: string | null, panel = 0) {
  const [attempt, retry] = useState(0);
  const key = id + ":" + panel + ":" + attempt;
  const [result, setResult] = useState<{
    key: string;
    frame?: Frame;
    error?: string;
  }>({ key: "" });
  useEffect(() => {
    if (!id) return;
    const ctrl = new AbortController();
    fetch("/api/data/" + encodeURIComponent(id) + "?panel=" + panel, {
      signal: ctrl.signal,
    })
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(
            body.error ?? "This result is temporarily unavailable.",
          );
        }
        return res.json() as Promise<Frame>;
      })
      .then((frame) => {
        if (!ctrl.signal.aborted) setResult({ key, frame });
      })
      .catch((err) => {
        if (!ctrl.signal.aborted)
          setResult({
            key,
            error: err instanceof Error ? err.message : "Please retry.",
          });
      });
    return () => ctrl.abort();
  }, [id, panel, key]);
  // Hide the previous panel while the new request is pending
  return {
    frame: result.key === key ? result.frame : undefined,
    error: result.key === key ? result.error : undefined,
    retry: () => retry((n) => n + 1),
  };
}
