import Link from "next/link";
import Image from "next/image";
import { CREDIT, JLU, tabs } from "@/lib/research";
import Exploration from "@/components/Exploration";
import Headlines from "@/components/Headlines";
export default function Home() {
  return (
    <main id="main">
      <section className="hero">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="university">
              <a href={JLU}>
                <Image
                  src="/jlu-logo.jpeg"
                  alt="Justus Liebig University Giessen"
                  width={94}
                  height={54}
                  priority
                  unoptimized
                />
              </a>
              <span>
                M.Sc. Data Analytics
                <br />
                Academic research companion
              </span>
            </div>
            <h1>
              The Russian Invasion of Ukraine and{" "}
              <em>European Energy Futures Prices:</em>{" "}
              <small>
                Event-Study Evidence from Gas and Oil Markets, 2018–2024
              </small>
            </h1>
            <p className="lead">
              How did Europe’s gas market reprice when Russia invaded Ukraine,
              and how did its response compare with US gas and international oil
              futures?
            </p>
            <div className="hero-actions">
              <Link href="/analysis/eda" className="primary">
                Explore the data <span>→</span>
              </Link>
              <Link href="/analysis/event-study" className="secondary">
                Open the event study
              </Link>
            </div>
            <p className="attribution">{CREDIT}</p>
          </div>
          <div className="feature">
            <div className="feature-label">
              <span className="signal" /> Market series <span>2018 — 2024</span>
            </div>
            <Exploration id="ttf" hero />
            <p className="feature-foot">
              Monthly means of observed closing prices · EUR/MWh
            </p>
          </div>
        </div>
      </section>
      <div className="container">
        <section className="research-intro">
          <div>
            <span className="eyebrow">Study design</span>
            <h2>One event, six benchmarks</h2>
          </div>
          <div>
            <p>
              Northwestern European gas futures rose much more than US gas futures after
              Russia invaded Ukraine on <strong>24 February 2022</strong>. The study
              measures this previously documented divergence on matched return intervals
              and compares it with earlier eight-session movements.
            </p>
            <p>
              The initial gap survived changes to the reference period and TTF contract,
              then reversed by 7 April. Its statistical uncertainty depends on the
              inference procedure. Complementary regressions examine subsequent physical
              adjustment and conflict-news attention. Retrospective forecasts assess
              next-session returns and their distribution.
            </p>
            <div className="market-list">
              {["TTF", "Henry Hub", "NBP", "JKM", "Brent", "WTI"].map(
                (s, i) => (
                  <Link
                    key={s}
                    href={
                      "/analysis/eda?result=raw-" +
                      ["ttf", "henryhub", "nbp", "jkm", "brent", "wti"][i]
                    }
                  >
                    <i className={"market m" + i} />
                    {s}
                  </Link>
                ),
              )}
            </div>
          </div>
        </section>
        <section className="section">
          <span className="eyebrow">Empirical evidence</span>
          <h2>Selected findings</h2>
          <Headlines />
        </section>
        <section className="section" id="analyses">
          <span className="eyebrow">Research methods</span>
          <h2>Explore the analyses</h2>
          <div className="methods-grid">
            {tabs.map((t) => (
              <Link
                href={"/analysis/" + t.id}
                key={t.id}
                className={"method-link " + t.theme}
              >
                <div>
                  <span className="method-stroke" />
                  <span aria-hidden="true">↗</span>
                </div>
                <h3>{t.name}</h3>
                <p>{t.short}</p>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
