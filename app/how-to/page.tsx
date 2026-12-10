import type { Metadata } from "next";
import Link from "next/link";
import { tabs } from "@/lib/research";

export const metadata: Metadata = {
  title: "How to use the data companion",
  description: "A first-time visitor’s guide to exploring the thesis data, comparing results and downloading observations.",
};

const sections = [
  ["first-chart", "Try the event window"],
  ["analyses", "Choose an analysis"],
  ["data", "Explore a dataset"],
  ["charts", "Read a chart or table"],
  ["scenarios", "Use scenarios and sensitivities"],
  ["downloads", "Download your selection"],
] as const;

const methodGuide: Record<string, string> = {
  eda: "Trace a price, physical indicator or news series over time. Start here to check units, seasonal patterns or gaps in coverage.",
  "event-study": "Compare each market’s observed return with its historical normal return around the invasion.",
  benchmarks: "Compare markets over matched return intervals. Check which markets share the sample before comparing cumulative gaps.",
  did: "Compare the average return gap for a market pair before and after the event. Choose a post-event window to see how the comparison changes.",
  ols: "Examine how TTF returns relate to physical conditions and news. Check the reporting frequency, predictor units and lags for each coefficient.",
  robustness: "Inspect how an estimate or its uncertainty changes across the thesis’s alternative windows, inference methods and model checks.",
  "mean-forecasting": "Compare point forecasts for the next TTF session. Use the same evaluation period and error measure when comparing models with and without news.",
  "quantile-forecasting": "Explore lower, median and upper forecasts. Read coverage alongside interval width to judge how well the prediction intervals performed.",
};

export default function HowToPage() {
  return (
    <main id="main" className="container guide">
      <header className="guide-header">
        <h1>How to use the data companion</h1>
        <p>Follow Dutch gas futures through the invasion window, then use the same controls to explore another market, check a thesis result or download the observations behind a chart.</p>
      </header>
      <div className="guide-layout">
        <nav className="guide-index" aria-label="On this page">
          <strong>On this page</strong>
          {sections.map(([id, title]) => <a key={id} href={"#" + id}>{title}</a>)}
        </nav>
        <div className="guide-content">
          <section id="first-chart">
            <h2>{sections[0][1]}</h2>
            <ol>
              <li>Open the <Link href="/analysis/event-study">Event Study</Link>. Under <strong>Method in practice</strong>, choose <strong>Around event</strong> (−7 to +7) to see Dutch TTF returns on either side of the invasion.</li>
              <li>Find session 0 on the horizontal axis. It marks 24 February 2022. Negative numbers count trading sessions before that date and positive numbers count sessions after it.</li>
              <li>Choose <strong>Table</strong> and find session 0. Subtract the normal return from the observed return in that row. The result is the abnormal return, measured in log percentage points. A dash in the observed-return column means a return is unavailable for that session.</li>
              <li>Choose <strong>Primary</strong> to examine sessions 0 to +7, or <strong>Extended</strong> to follow the response through +30. The caption gives the calendar dates and the number of eligible returns in the full window.</li>
            </ol>
          </section>
          <section id="analyses">
            <h2>{sections[1][1]}</h2>
            <p>Open <strong>Analyses</strong> in the header to move between these questions. Each page introduces its method before presenting the research design, empirical results and interpretation.</p>
            <dl>{tabs.map((tab) => (
              <div key={tab.id}>
                <dt><Link href={"/analysis/" + tab.id}>{tab.name}</Link></dt>
                <dd>{methodGuide[tab.id]}</dd>
              </div>
            ))}</dl>
          </section>
          <section id="data">
            <h2>{sections[2][1]}</h2>
            <p>In <Link href="/analysis/eda">EDAs</Link>, choose a dataset under energy futures, physical market conditions or news. Read its caption for the provider, geographical coverage and measurement units.</p>
            <p>For a futures market, choose <strong>Level</strong> under <strong>Price or return</strong> to see quoted prices. Choose <strong>Indexed level</strong> for relative price movements, or <strong>Log return</strong> for session-to-session changes. Under <strong>Analysis</strong>, switch from observations to a monthly summary or distribution.</p>
            <p>Set <strong>Start date</strong> and <strong>End date</strong> before comparing summaries. A monthly mean uses the available observations inside your selected dates. <strong>Reset selection</strong> restores the dataset’s defaults. If available, <strong>Saved exploratory analysis</strong> opens an additional result from the research notebook.</p>
          </section>
          <section id="charts">
            <h2>{sections[3][1]}</h2>
            <p>In the empirical results, use the result selector to find a figure, table or specification. A <strong>Figure panel</strong> or <strong>Table panel</strong> selector appears for applicable exhibits. Read the axes and caption first. A price in EUR/MWh and a return in log percentage points describe different quantities.</p>
            <p>Hover over a plotted observation for its value. On charts with several series, select a legend entry to hide or show it. Use the range handles, date fields or session controls where available to narrow the view. Choose the full-screen control for a larger chart.</p>
            <p>Choose <strong>Table</strong> to inspect exact values. Use <strong>Search and filter</strong> where available, select a column heading to sort, and use the page controls for longer tables. <strong>Reset view</strong> returns the current exhibit to its default display.</p>
          </section>
          <section id="scenarios">
            <h2>{sections[4][1]}</h2>
            <p><strong>Illustrative scenario</strong> marks an exercise you can change. In <Link href="/analysis/did">Difference-in-Differences</Link>, move one market’s post-event return slider and watch the before-and-after gap change. Choose <strong>Reset scenario</strong> to restore the starting inputs. The published estimate is available separately in the empirical results.</p>
            <p><strong>Thesis result</strong> identifies an empirical output. <strong>Reported sensitivity analysis</strong> identifies an alternative evaluated in the study. For example, changing the HAC bandwidth can change a confidence interval around the same point estimate. In quantile forecasting, a prediction interval instead describes the range forecast for a future return.</p>
          </section>
          <section id="downloads">
            <h2>{sections[5][1]}</h2>
            <p>Select the market, period and specification you need, then check <strong>Table</strong> to confirm the rows. Choose <strong>CSV</strong> for a delimited file or <strong>Excel</strong> for a workbook. One download includes the filtered rows across table pages.</p>
            <p>In Excel, open <strong>Data</strong> for the observations and <strong>Metadata</strong> for their source and units. In CSV, look for the columns beginning with <strong>metadata.</strong> When you cite a result, keep its market, units, window and model specification with the value.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
