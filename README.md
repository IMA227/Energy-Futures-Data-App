# Energy Futures Data App

[Open the app](https://energy-futures-data-app.vercel.app/) · [Visual guide](https://energy-futures-data-app.vercel.app/how-to) · [Data sources](https://energy-futures-data-app.vercel.app/sources) · [Thesis repository](https://github.com/IMA227/Master-Thesis)

The app uses Next.js, React and TypeScript, with Apache ECharts for interactive charts. Tables can be downloaded as CSV or Excel files.

## Local setup

Use Node.js 24 and npm. For private Azure files, set `THESIS_BLOB_READ_SAS` in `.env.local` before starting the server.

From the repository root, run

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000).

## Checks and production build

| Command | Purpose |
| --- | --- |
| `npm test` | Run the test suite |
| `npm run check` | Check TypeScript types |
| `npm run build` | Build the production app |
| `npm start` | Start the production server after building |

## Data and results

The app reads source files from Azure Blob Storage and loads precomputed results from [`data/releases/`](data/releases/).

- [`data/sources.json`](data/sources.json) lists source files and checksums.
- [`data/results.json`](data/results.json) indexes saved results.
- [`data/coverage.json`](data/coverage.json) maps figures and tables to app views.

<details>
<summary>Refresh the figure and table catalogue</summary>

Use the LaTeX source and matching PDF for the release. Replace `PATH_TO_TEX` and `PATH_TO_PDF` with their file paths.

```sh
python -m pip install -r scripts/requirements-release.txt
python scripts/build_catalog.py --tex "PATH_TO_TEX" --pdf "PATH_TO_PDF" --release-dir data/releases
npm run manifests
```

</details>

## Deployment

[GitHub Actions](.github/workflows/deploy-production.yml) runs the tests on each push to `main` and deploys to Vercel if they pass.

- Repository variables — `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`
- Repository secret — `VERCEL_TOKEN`

[Third-party attribution](NOTICE)
