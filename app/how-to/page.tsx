import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How to use the data companion",
  description: "An illustrated guide to choosing data, changing event windows, trying scenarios and downloading results.",
};

const examples = [
  {
    id: "explore", task: "Explore prices", title: "Choose a market and date range",
    alt: "Dutch TTF futures in 2022. Arrow 1 points to the dataset selector and arrow 2 to the end date above the price chart.",
    height: 517, tips: ["Choose a market in the dataset menu. Use Price or return to switch between prices and returns.", "Set the start and end dates to focus the chart on the period you want."],
    href: "/analysis/eda?result=raw-ttf#results", link: "Explore Dutch TTF",
  },
  {
    id: "window", task: "Change the window", title: "See both sides of the invasion",
    alt: "TTF observed and normal returns. Arrow 1 points to Around event and arrow 2 to the observed return at session zero.",
    height: 409, tips: ["Choose Around event to see seven sessions before and after the invasion.", "Hover over session 0 to compare the observed and normal returns on 24 February 2022."],
    href: "/analysis/event-study", link: "Open the Event Study",
  },
  {
    id: "scenario", task: "Try a scenario", title: "Change a before-and-after comparison",
    alt: "Illustrative DiD scenario. Arrow 1 points to the target market’s post-event slider and arrow 2 to the calculated change in the return gap.",
    height: 502, tips: ["Move Target after to change the hypothetical post-event return.", "Read the recalculated gap and follow the two lines below. Reset scenario restores the starting values."],
    href: "/analysis/did", link: "Try the DiD scenario",
  },
  {
    id: "export", task: "Inspect and export", title: "Get the numbers behind a chart",
    alt: "The event-window table shows dated observations. Arrow 1 points to Table and arrow 2 to the CSV and Excel buttons.",
    height: 464, tips: ["Choose Table for the exact values behind the chart. Select a column heading to sort.", "Choose CSV or Excel to download your selection, including rows on other table pages."],
    href: "/analysis/event-study", link: "Open the event data",
  },
] as const;

export default function HowToPage() {
  return (
    <main id="main" className="container guide">
      <header className="guide-header">
        <h1>How to use the data companion</h1>
        <p>Start with the main findings. Open Technical details for tables and diagnostics.</p>
      </header>
      <fieldset className="guide-picker">
        <legend className="sr-only">Choose a task</legend>
        {examples.map((example, index) => (
          <div className="guide-step" key={example.id}>
            <input className="sr-only" type="radio" name="guide-task" id={example.id}
              defaultChecked={index === 0} aria-controls={"example-" + example.id} />
            <label htmlFor={example.id}>{example.task}</label>
            <section id={"example-" + example.id} className="guide-panel" aria-label={example.title}>
              <figure>
                <a href={"/guide/" + example.id + ".svg"} aria-label={"Enlarge screenshot: " + example.title}>
                  <Image src={"/guide/" + example.id + ".svg"} alt={example.alt}
                    width={868} height={example.height} unoptimized loading={index === 0 ? "eager" : "lazy"} />
                </a>
                <figcaption>Select the screenshot to enlarge it.</figcaption>
              </figure>
              <div className="guide-notes">
                <h2>{example.title}</h2>
                <ol>{example.tips.map((tip, i) => <li key={tip}><span aria-hidden="true">{i + 1}</span>{tip}</li>)}</ol>
                <Link href={example.href}>{example.link} →</Link>
              </div>
            </section>
          </div>
        ))}
      </fieldset>
    </main>
  );
}
