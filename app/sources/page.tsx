import Link from "next/link";
import { coverage, results } from "@/lib/results";
import { datasets } from "@/lib/eda";
import sources from "@/data/sources.json";
import manuscript from "@/data/manuscript.json";
import { APP_REPO, STUDY_REPO, tabs } from "@/lib/research";
export const metadata = { title: "Data sources and coverage" };
export default function Sources() {
  const raw: Record<
    string,
    { url: string; sha256: string; verifiedOn: string }
  > = sources;
  return (
    <main className="container sources-page" id="main">
      <span className="eyebrow">Reproducibility</span>
      <h1>Data sources and coverage</h1>
      <p className="lead">
        Original observations come from checksum-verified Azure Blobs. The
        application repository preserves the derived model outputs from the
        author’s completed notebooks and the published tables from the final
        manuscript.
      </p>
      <div className="source-links">
        <a href={APP_REPO}>Application repository ↗</a>
        <a href={STUDY_REPO}>Original thesis repository ↗</a>
      </div>
      <section>
        <h2>Source datasets</h2>
        <div className="source-list">
          {datasets.map((d) => (
            <div key={d.id}>
              <div>
                <Link href={"/analysis/eda?result=raw-" + d.id}>{d.name}</Link>
                <small>
                  {d.provider} · {d.coverage} · {d.unit}
                </small>
              </div>
              <a href={raw[d.file].url}>Source file ↗</a>
            </div>
          ))}
          <div>
            <div>
              <Link href="/analysis/robustness?result=table-d-6#results">Bloomberg Commodity Index (BCOM)</Link>
              <small>Investing.com · USD excess return index · Daily closing levels, 2018–2024</small>
            </div>
            <a href="https://masterthesisdata2026.blob.core.windows.net/thesis-data/BCOM_Bloomberg_Commodity_Index_Daily_2018_2024.csv">Source file ↗</a>
          </div>
        </div>
      </section>
      <section>
        <h2>Research figures and tables</h2>
        <p>
          {manuscript.numberedFigures} numbered figures and{" "}
          {coverage.filter(c => c.kind === "table" && c.number !== "notation").length} numbered tables, plus the notation
          glossary. Multi-panel tables retain their individual panels.
        </p>
        {tabs.map((t) => (
          <details key={t.id} className="source-group">
            <summary>
              {t.name} · {coverage.filter((c) => c.tab === t.id).length}{" "}
              exhibits
            </summary>
            <ul>
              {coverage
                .filter((c) => c.tab === t.id)
                .map((c) => (
                  <li key={c.id}>
                    <Link href={c.route + "#results"}>{c.caption}</Link>
                  </li>
                ))}
            </ul>
          </details>
        ))}
      </section>
      <section>
        <h2>Verification</h2>
        <p>
          The {manuscript.pages}-page manuscript and the analytical release were
          checked on {manuscript.verifiedOn}. Table D.6 comes from the 19 December 2026 revision. The release contains{" "}
          {results.length} named result collections. The SHA-256 fingerprints in
          each export identify the data used for that view.
        </p>
        <p className="checksum">Manuscript SHA-256 · {manuscript.sha256}</p>
      </section>
    </main>
  );
}
