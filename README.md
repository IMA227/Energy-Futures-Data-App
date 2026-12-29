# Energy Futures Data App

**Open the app:** <https://energy-futures-data-app.vercel.app/>

The app uses Next.js, React and TypeScript, with Apache ECharts for interactive charts. Tables can be downloaded as CSV or Excel files.

## Repository structure

| Folder | Function |
| --- | --- |
| [`app/`](app/) | Defines the pages, navigation and API routes that serve data. |
| [`components/`](components/) | Displays interactive charts, tables, filters and download controls. |
| [`lib/`](lib/) | Loads data, prepares chart series and generates CSV and Excel files. |
| [`data/`](data/) | Stores precomputed results and indexes the source files, tables and figures. |
| [`public/`](public/) | Contains the university logo and visual guide images. |
| [`scripts/`](scripts/) | Converts notebook outputs and manuscript tables into files the app can read. |
| [`tests/`](tests/) | Checks data integrity, chart behaviour and user interactions. |
| [`.github/workflows/`](.github/workflows/) | Automates testing and deployment to Vercel. |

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

[Third-party attribution](NOTICE)
