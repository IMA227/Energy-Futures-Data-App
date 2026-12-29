"use client";
import { Fragment, useState } from "react";
import type { Frame } from "@/lib/types";
import DataView from "./DataView";

const paths = [
  {
    label: "Immediate repricing",
    nodes: [
      "Invasion-related news and expected scarcity",
      "Expectations and risk premia conditioned by regional connections",
      "Event returns and relative reactions (H1–H4)",
    ],
    arrow: "→",
    interpretation:
      "Invasion-related news can alter expectations and risk premia across connected regional markets.",
  },
  {
    label: "Subsequent adjustment",
    nodes: [
      "Storage, LNG send-out, reference capacity, HDD anomalies, wind and B11 hydropower",
      "Subsequent weekly TTF log changes (H5)",
    ],
    arrow: "↔",
    interpretation:
      "The weekly regressions estimate conditional associations. Prices may also feed back into physical market conditions.",
  },
];

export default function Framework() {
  const [index, set] = useState(0);
  const path = paths[index];
  const frame: Frame = {
    title: "Conceptual framework linking the two empirical questions",
    kind: "Additional app figure",
    unit: "Research-design elements",
    columns: [
      "Starting point",
      "Direction",
      "Connected outcome",
      "Interpretation",
    ],
    rows: path.nodes
      .slice(1)
      .map((outcome, i) => [
        path.nodes[i],
        path.arrow,
        outcome,
        path.interpretation,
      ]),
    source: "Additional app figure · Research design",
    note: path.interpretation,
  };
  return (
    <div className="framework">
      <div className="segment">
        {paths.map((item, i) => (
          <button
            key={item.label}
            aria-pressed={i === index}
            onClick={() => set(i)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flow" aria-label={path.label}>
        {path.nodes.map((node, i) => (
          <Fragment key={node}>
            {i > 0 && (
              <strong
                style={{ alignSelf: "center" }}
                aria-label={
                  index === 1
                    ? "conditional association with possible price feedback"
                    : "leads to"
                }
              >
                {path.arrow}
              </strong>
            )}
            <span>{node}</span>
          </Fragment>
        ))}
      </div>
      <DataView frame={frame} onReset={() => set(0)} compact />
    </div>
  );
}
