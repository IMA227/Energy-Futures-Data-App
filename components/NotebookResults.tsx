"use client";
import { useState } from "react";
import { notebookChoices } from "@/lib/notebook-menu";
import FramePanel from "./FramePanel";

export default function NotebookResults({
  items,
}: {
  items: { id: string; title: string; group: string }[];
}) {
  const [selected, setSelected] = useState("");
  const choices = notebookChoices(items);
  const choice = choices.find(c => c.variants.some(v => v.id === selected));
  const variant = choice?.variants.find(v => v.id === selected);
  if (!choices.length) return null;
  return (
    <div className="notebook-results">
      <div className="controls">
        <label>
          Saved exploratory analysis
          <select value={choice?.id ?? ""} onChange={e => setSelected(e.target.value)}>
            <option value="">Select an analysis</option>
            {choices.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
        </label>
        {choice && choice.variants.length > 1 && (
          <label>
            {choice.selector}
            <select value={selected} onChange={e => setSelected(e.target.value)}>
              {choice.variants.map(v => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {variant && <FramePanel key={variant.id} id={variant.id} title={variant.title} />}
    </div>
  );
}
