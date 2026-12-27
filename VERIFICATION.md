# Manuscript and release verification

The original release uses the 121-page manuscript compiled on 19 December 2026. Table D.2, Panel F and Table E.7 come from the 115-page revision of 27 December 2026. The [manuscript register](data/manuscript.json) records the PDF and LaTeX SHA-256 digests. The [coverage manifest](data/coverage.json) uses physical PDF page numbers.

| Check | Result |
| --- | --- |
| Inventory | 20 numbered figures, 57 numbered tables and the notation glossary. The 80 panels contain 474 rows and 2,115 cells. Table contents were checked against the manuscript source and exhibit locations against the PDF. |
| Event window | [Table D.2, Panel F](https://energy-futures-data-app.vercel.app/analysis/robustness?result=table-d-2&panel=6#results) on printed page 93 (PDF page 102) compares H1 and H2 for six end dates from 3 to 10 March 2022. |
| Heating requirements | [Table E.7](https://energy-futures-data-app.vercel.app/analysis/robustness?result=table-e-7#results) on printed page 100 (PDF page 109) compares three specifications on the same 135 weeks. The weekly coefficient view includes the fit in which only HDD enters in the current week. |
| BCOM supplement | [Table D.6](https://energy-futures-data-app.vercel.app/analysis/robustness?result=table-d-6#results) on printed page 101 (PDF page 111) reports both market models and four HAC bandwidths for each. The historical-mean estimates remain the baseline for H1 and H2. |
| Additional tables | D.5 covers the TTF contract switch and compounded gains. E.6 covers 147 weekly and 12 quarterly omission checks. G.1 compares news sources. The newspaper regressions and forecast comparisons are now G.2 and G.3. |
| Inference | Table 8.1 qualifies H1–H4 by bandwidth and reports the supplementary Welch tests from Table D.2, Panel E. H1 and H2 use confidence intervals. H3 and H4 use projection intervals. F.1 and F.4 include the 56-day paired forecast comparisons. |
| Sources | Of the 283 analytical outputs, 282 retain their original SHA-256 digests. The weekly coefficient file retains all 300 original rows and adds 18 for the HDD timing check. The [source register](data/sources.json) records checksums for 17 Azure files, including BCOM. Five of 898 forecast origins involved generation interpolation and 574 involved wind coverage adjustment. |
| Units | The 23 February to 7 March 2022 observed price change was 155.60%. The compounded abnormal gain was 139.86%. Matching and settlement returns use decimal log units. Interval widths, scores and miss penalties use log percentage points. |
| Event and historical results | Original-reference TTF CAR at sessions 0, +7 and +30 rounds to 40.48, 87.49 and −8.38 log percentage points. The ordinary closing-price change at +30 is +17.63%. The historical counts are 0/612 and 0/555 unscaled, and 7/612 and 0/555 volatility-normalised. |
| Physical and forecasting results | The weekly baseline uses 147 weeks. Three of the six coefficients match their predicted sign. The HDD coefficient rounds to −0.2337 with a 95% interval of [−0.3682, −0.0991]. On 898 common forecast dates, the baseline all-media quantile forest scores 22.0107 with 74.94% coverage. Excluding wind and B11 hydropower gives 21.6414. |

The tests validate the released observations, statistical transformations, chart selections and exports. The empirical checks reuse the saved model outputs without fitting new models. Browser and deployment checks for an individual release are reported separately.
