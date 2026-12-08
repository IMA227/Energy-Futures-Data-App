# Manuscript and release verification

The reference is the 123-page manuscript compiled on 8 December 2026 at 23:21 CET. Chapter 9 ends on printed page 73. The PDF and LaTeX SHA-256 digests are recorded in [the manuscript register](data/manuscript.json).

| Check | Result |
| --- | --- |
| Exhibit inventory | All 20 numbered figures, 52 numbered tables and the notation glossary have entries in [the coverage manifest](data/coverage.json). The PDF captions and the registered exhibit locations were checked against the compiled document. |
| Table transcription | Regenerating the catalogue from the PDF and its LaTeX reproduced the 65 panels, including column headings, 430 data rows, panel notes and confidence limits. A separate extraction of the compiled PDF located all 1,894 numeral occurrences from the table rows in their exhibit page ranges. |
| Updated displays | Figure 6.2 contains daily matched return differences and both cumulative gaps. Table D.2 has five panels. Panel E reports the Welch sensitivity results. Figure 6.5 retains the HAC bandwidth comparison. |
| Sources | All 148 distinct source-file fingerprints in the analytical release were matched against original or archived files. The 16 Azure input pins remain in [the source manifest](data/sources.json). The source check covers file identity and the published analytical outputs. |
| Event and historical results | Original-reference TTF CAR at sessions 0, +7 and +30 rounds to 40.48, 87.49 and −8.38 log percentage points. The ordinary closing-price change at +30 is +17.63%. The historical counts are 0/612 and 0/555 unscaled, and 7/612 and 0/555 volatility-normalised. |
| Physical and forecasting results | The weekly baseline uses 147 weeks. Three of the six coefficients match their predicted sign. The HDD coefficient rounds to −0.2337 with a 95% interval of [−0.3682, −0.0991]. On 898 common forecast dates, the baseline all-media quantile forest scores 22.0107 with 74.94% coverage. Excluding wind and B11 hydropower gives 21.6414. |

The tests validate the released observations, statistical transformations, chart selections and exports. The empirical checks reuse the saved model outputs without fitting new models. Browser and deployment checks for an individual release are reported separately.
