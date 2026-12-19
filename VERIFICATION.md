# Manuscript and release verification

The reference is the 118-page manuscript compiled on 17 December 2026. The [manuscript register](data/manuscript.json) records the PDF and LaTeX SHA-256 digests. The [coverage manifest](data/coverage.json) uses physical PDF page numbers.

| Check | Result |
| --- | --- |
| Inventory | 20 numbered figures, 55 numbered tables and the notation glossary. The 76 table panels contain 454 rows and 2,007 cells. Each numeric value from the rows was located on the corresponding PDF pages. |
| BCOM supplement | [Table D.6](https://energy-futures-data-app.vercel.app/analysis/robustness?result=table-d-6#results) adds two panels and ten rows from printed page 101 (PDF page 111) of the 19 December 2026 revision. Its coverage entry records the revised PDF and LaTeX digests separately. The historical-mean estimates remain the baseline for H1 and H2. |
| Additional tables | D.5 covers the TTF contract switch and compounded gains. E.6 covers 147 weekly and 12 quarterly omission checks. G.1 compares news sources. The newspaper regressions and forecast comparisons are now G.2 and G.3. |
| Inference | Table 8.1 qualifies H1–H4 by bandwidth. H1 and H2 use confidence intervals. H3 and H4 use projection intervals. F.1 and F.4 include the 56-day paired forecast comparisons. |
| Sources | All 283 analytical payloads retain their original SHA-256 digests. The [source manifest](data/sources.json) records the 16 Azure input pins. Five of 898 forecast origins involved generation interpolation and 574 involved wind coverage adjustment. |
| Units | The 23 February to 7 March 2022 observed price change was 155.60%. The compounded abnormal gain was 139.86%. Matching and settlement returns use decimal log units. Interval widths, scores and miss penalties use log percentage points. |
| Event and historical results | Original-reference TTF CAR at sessions 0, +7 and +30 rounds to 40.48, 87.49 and −8.38 log percentage points. The ordinary closing-price change at +30 is +17.63%. The historical counts are 0/612 and 0/555 unscaled, and 7/612 and 0/555 volatility-normalised. |
| Physical and forecasting results | The weekly baseline uses 147 weeks. Three of the six coefficients match their predicted sign. The HDD coefficient rounds to −0.2337 with a 95% interval of [−0.3682, −0.0991]. On 898 common forecast dates, the baseline all-media quantile forest scores 22.0107 with 74.94% coverage. Excluding wind and B11 hydropower gives 21.6414. |

The tests validate the released observations, statistical transformations, chart selections and exports. The empirical checks reuse the saved model outputs without fitting new models. Browser and deployment checks for an individual release are reported separately.
