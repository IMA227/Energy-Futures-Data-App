import type { Metadata } from "next";
import Guide from "./Guide";

export const metadata: Metadata = {
  title: "How to use the data companion",
  description: "Compare annotated screenshots of the interactive charts, change a scenario and download the data behind a result.",
};

export default function HowToPage() {
  return (
    <main id="main" className="container guide">
      <header className="guide-header">
        <h1>How to use the data companion</h1>
        <p>Choose a topic, then switch between screenshots. The numbered arrows show where to click and what changes.</p>
      </header>
      <Guide />
    </main>
  );
}
