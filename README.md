# Energy Futures Data App

[Open the app](https://energy-futures-data-app.vercel.app/) · [Visual guide](https://energy-futures-data-app.vercel.app/how-to) · [Thesis repository](https://github.com/IMA227/Master-Thesis)

European gas futures rose sharply after Russia invaded Ukraine on 24 February 2022. How different was the response in the US? And does the answer change if you follow prices for six weeks instead of eight trading sessions?

I built this app as a companion to my master’s thesis in Data Analytics at Justus Liebig University Giessen. The gap between Dutch and US gas returns had reversed by 7 April. I wanted readers to be able to follow that reversal day by day, choose a different benchmark and check the numbers behind each chart.

## A comparison to try

Open the [Event Study](https://energy-futures-data-app.vercel.app/analysis/event-study) and look at Dutch TTF gas futures from 24 February to 7 March 2022. Switch from **Primary** to **Extended** to follow the same market through 7 April. Then [compare TTF with Henry Hub](https://energy-futures-data-app.vercel.app/analysis/benchmarks) to see how European and US gas prices moved over the same trading intervals.

Switch to **Table** to inspect the observations or download your selection as CSV or Excel. The forecasting sections look back at whether weather, gas supply and conflict news helped predict the next trading session’s return. Illustrative scenarios are labelled separately from the thesis results.

## Where the data came from

The study follows six gas and oil benchmarks from 2018 to 2024 alongside measures of supply, heating demand, electricity generation and news coverage.

| Source | What I used |
| --- | --- |
| Yahoo Finance | Futures prices for Dutch TTF and US Henry Hub gas, the Japan/Korea Marker (JKM) for liquefied natural gas (LNG), and Brent and WTI crude oil. |
| TradingView | UK National Balancing Point (NBP) gas futures. |
| CME Group and ICE | Contract specifications, including how each futures price is quoted. |
| Gas Infrastructure Europe (GIE) | AGSI reports how full EU gas storage sites are. ALSI reports how much gas EU LNG terminals send into the network and their declared send-out capacity. |
| Copernicus Climate Change Service | ERA5 and ERA5-Land weather data used to estimate heating needs across the EU and the UK and compare them with seasonal norms. |
| ENTSO-E Transparency Platform | Wind generation and hydropower from the “Run-of-river and poundage” category (B11), each tracked across 26 countries. |
| GDELT WEB | The share of news coverage devoted to the conflict, measured across eligible web sources and separately for a panel of 12 European newspapers. |

## How the app works

I used **TypeScript**, **React** and **Next.js** for the application, **CSS** for the layout and **Apache ECharts** for the interactive graphs. **Python** scripts prepare the tables and results from the thesis and research notebooks.

The app reads the original files from Azure Blob Storage. It uses `papaparse` for CSV files, `fflate` and `fast-xml-parser` to read Excel workbooks, and `write-excel-file` for Excel downloads. When you switch models, the app loads the results saved during the research.

<details>
<summary>Run locally and verify the data</summary>

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). For private Azure files, set `THESIS_BLOB_READ_SAS` on the server in `.env.local`.

Run `npm test` and `npm run check` to test the app and check types. Use `npm run build` followed by `npm start` for a production build.

The [source register](data/sources.json) identifies the original files. The [results catalogue](data/results.json) lists the saved outputs, and the [coverage register](data/coverage.json) links the thesis figures and tables to the app. See [verification notes](VERIFICATION.md) for checks against the manuscript.

To refresh the manuscript catalogue, install [the Python dependencies](scripts/requirements-release.txt) and run

```sh
python scripts/build_catalog.py --tex PATH_TO_TEX --pdf PATH_TO_PDF --release-dir data/releases
npm run manifests
```

[GitHub Actions](.github/workflows/deploy-production.yml) tests pushes to `main` and deploys to Vercel. The workflow uses the repository variables `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` and the encrypted secret `VERCEL_TOKEN`.

</details>

## Author and licence

**Mohamed Abdelmajeed** · M.Sc. Data Analytics, Justus Liebig University Giessen

*The Russian Invasion of Ukraine and European Energy Futures Prices: Event-Study Evidence from Gas and Oil Markets, 2018–2024*

I release the original application code and scripts under the [Apache License 2.0](LICENSE). The thesis, datasets, research outputs, screenshots and university logo are outside this licence. Third-party packages retain their own licences. See the [attribution notice](NOTICE).
