import Link from "next/link";
import { notFound } from "next/navigation";
import { tabs, HYPOTHESES } from "@/lib/research";
import { coverage, results } from "@/lib/results";
import Scenario from "@/components/Scenarios";
import Workbench from "@/components/Workbench";
const related: Record<string, [string, number, string][]> = {
  "event-study": [["D.5", 2, "Compare compounded gains by contract"]],
  benchmarks: [["8.1", 1, "Review the evidence for H1–H5"]],
  ols: [["E.6", 1, "Check the effect of omitting weeks or quarters"]],
  "mean-forecasting": [["A.5", 2, "Check generation data at forecast origins"]],
  "quantile-forecasting": [
    ["F.4", 3, "Compare score improvements without generation inputs"],
    ["F.4", 4, "Compare pooled and 2022 coverage"],
    ["G.3", 3, "Inspect crossings before reordering"],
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
  searchParams: Promise<{ result?: string; hypothesis?: string; panel?: string }>;
}) {
  const { tab } = await params;
  const info = tabs.find((t) => t.id === tab);
  if (!info) notFound();
  const sp = await searchParams;
  const figures = coverage.filter((x) => x.tab === tab);
  const panelCount = figures.find((x) => x.id === sp.result)?.panels ?? 0;
  const panel = Number(sp.panel);
  const initialPanel = Number.isInteger(panel) && panel > 0 && panel <= panelCount ? panel - 1 : 0;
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
          {info.hypotheses.map((h) => (
            <p className="hypothesis" key={h}>
              <b>{h}</b>
              <span>
                {h === "H1" ? (
                  <>
                    TTF has a positive CAR (<i>C</i>
                    <sub>TTF</sub> &gt; 0) over the primary event window, using
                    its own valid estimation and event intervals.
                  </>
                ) : (
                  HYPOTHESES[h]
                )}
              </span>
            </p>
          ))}
          <h3>Data and design</h3>
          <p>{info.design}</p>
        </section>
        <section id="results" className="stage">
          <span className="eyebrow">Evidence</span>
          <h2>Explore the results</h2>
          <Workbench
            key={[tab, sp.result, sp.hypothesis, initialPanel].join("/")}
            initialPanel={initialPanel}
            initialHypothesis={sp.hypothesis === "H2" ? "H2" : "H1"}
            requested={sp.result}
            tab={tab}
            items={items}
            figures={figures}
          />
        </section>
        <section className="stage interpretation">
          <span className="eyebrow">Interpretation</span>
          <p>{info.interpretation}</p>
          {related[tab]?.map(([number, index, label]) => {
            const table = coverage.find((x) => x.kind === "table" && x.number === number);
            if (!table) return null;
            return (
              <p key={label}>
                <Link href={table.route + (index > 1 ? "&panel=" + index : "") + "#results"}>
                  {label} (Table {number}) →
                </Link>
              </p>
            );
          })}
          {(tab === "event-study" || tab === "benchmarks") && (
            <Link href={`/analysis/robustness?result=inference-comparison&hypothesis=${tab === "event-study" ? "H1" : "H2"}#results`}>
              Compare HAC and Welch–Satterthwaite intervals for {tab === "event-study" ? "H1" : "H2"} →
            </Link>
          )}
        </section>
      </article>
    </main>
  );
}
