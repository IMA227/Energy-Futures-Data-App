import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { legacyDestination } from "@/lib/exhibit-ids";
import { tabs } from "@/lib/research";
import { coverage, results } from "@/lib/results";
import Scenario from "@/components/Scenarios";
import Workbench from "@/components/Workbench";
const related: Record<string, [string, number, string][]> = {
  "event-study": [["table-contract-treatment-returns", 2, "Compare compounded gains by contract"]],
  benchmarks: [["table-findings-by-hypothesis", 1, "Review the evidence for H1–H5"]],
  ols: [["table-weekly-influence", 1, "Check the effect of omitting weeks or quarters"]],
  "mean-forecasting": [["table-physical-data-coverage", 2, "Check generation data at forecast origins"]],
  "quantile-forecasting": [
    ["table-forecasts-without-generation", 3, "Compare score improvements without generation inputs"],
    ["table-forecasts-without-generation", 4, "Compare pooled and 2022 coverage"],
    ["table-pinball-loss", 1, "Compare pinball losses and read the app note on quantile crossings"],
  ],
};
export const generateStaticParams = () => tabs.map((t) => ({ tab: t.id }));
export async function generateMetadata({
  params,
}: {
  params: Promise<{ tab: string }>;
}) {
  const { tab } = await params;
  return { title: tabs.find((item) => item.id === tab)?.name ?? "Analysis" };
}
export default async function Analysis({
  params,
  searchParams,
}: {
  params: Promise<{ tab: string }>;
  searchParams: Promise<{ result?: string; hypothesis?: string; panel?: string; window?: string }>;
}) {
  const { tab } = await params;
  const info = tabs.find((t) => t.id === tab);
  if (!info) notFound();
  const sp = await searchParams;
  const destination = legacyDestination(tab, sp);
  if (destination) redirect(destination);
  const figures = coverage.filter((x) => x.tab === tab);
  const panel = Number(sp.panel);
  // Count panels from one in shared links and from zero in the app
  const initialPanel = Number.isInteger(panel) && panel > 0 ? panel - 1 : 0;
  const items = results
    .filter((x) => x.tab === tab && x.id !== "headlines")
    .map((x) => ({
      id: x.id,
      title: x.title,
      group: x.group === x.title ? "Analytical results" : x.group,
    }));
  return (
    <main className="analysis-layout" id="main">
      <aside className="sidebar">
        <Link href="/" className="back">
          ← Research overview
        </Link>
        <p className="eyebrow">Analyses</p>
        <nav aria-label="Analytical categories">
          {tabs.map((t) => (
            <Link
              key={t.id}
              href={"/analysis/" + t.id}
              aria-current={t.id === tab ? "page" : undefined}
            >
              <i className={t.theme} />
              {t.name}
            </Link>
          ))}
        </nav>
      </aside>
      <article className="article">
        <header className={"article-head " + info.theme}>
          <span className="eyebrow">Energy futures research</span>
          <h1>{info.name}</h1>
        </header>
        <section className="stage">
          <h2>Method in practice</h2>
          <Scenario key={tab} tab={tab} />
        </section>
        <section className="stage question">
          <span className="eyebrow">Research question</span>
          <h2>{info.question}</h2>
          <h3>Data and design</h3>
          <p>{info.design}</p>
        </section>
        <section id="results" className="stage">
          <span className="eyebrow">Evidence</span>
          <h2>Explore the results</h2>
          <Workbench
            key={[tab, sp.result, sp.hypothesis, sp.window, initialPanel].join("/")}
            initialPanel={initialPanel}
            initialHypothesis={sp.hypothesis}
            initialWindow={sp.window}
            requested={sp.result}
            tab={tab}
            items={items}
            figures={figures}
          />
        </section>
        {related[tab] && <nav className="related-results" aria-label="Related results">
          {related[tab]?.map(([id, index, label]) => {
            const table = coverage.find((x) => x.kind === "table" && x.id === id);
            if (!table) return null;
            return (
              <p key={label}>
                <Link href={table.route + (index > 1 ? "&panel=" + index : "") + "#results"}>
                  {label} →
                </Link>
              </p>
            );
          })}
          {(tab === "event-study" || tab === "benchmarks") && (
            <Link href={`/analysis/robustness?result=inference-comparison&hypothesis=${tab === "event-study" ? "H1" : "H2"}#results`}>
              Compare HAC and Welch–Satterthwaite intervals for {tab === "event-study" ? "H1" : "H2"} →
            </Link>
          )}
        </nav>}
      </article>
    </main>
  );
}
