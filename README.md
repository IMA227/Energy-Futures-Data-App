# Energy Futures Data App

Next.js and TypeScript application for exploring energy futures prices from 2018 to 2024. [Live application](https://energy-futures-data-app.vercel.app/)

## Local development

Requires Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Run `npm test` for the test suite and `npm run check` for TypeScript. Use `npm run build` followed by `npm start` for a production build.

## Data

`data/sources.json` lists the Azure Blob inputs. `data/results.json` indexes the verified notebook outputs in `data/releases/`. `data/coverage.json` maps thesis figures and tables to application views. For private Blob access, set `THESIS_BLOB_READ_SAS` on the server.

The [manuscript register](data/manuscript.json) pins the PDF and TeX by SHA-256. Run `python scripts/build_catalog.py --tex PATH_TO_TEX --pdf PATH_TO_PDF --release-dir data/releases` with Python and pypdf, then `npm run manifests`. Check [VERIFICATION.md](VERIFICATION.md) and run the tests before publishing.

`python scripts/submission_results.py` packages the reviewed Figure 6.2 and H1/H2 Welch data from `data/review-inputs/`.

## Deployment

Pushes to `main` deploy to Vercel through [GitHub Actions](.github/workflows/deploy-production.yml). Set `VERCEL_ORG_ID` and `VERCEL_PROJECT_ID` as repository variables and `VERCEL_TOKEN` as a repository secret.
