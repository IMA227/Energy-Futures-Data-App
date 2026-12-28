import views from "@/data/figure-views.json";
export const TITLE =
  "The Russian Invasion of Ukraine and European Energy Futures Prices: Event-Study Evidence from Gas and Oil Markets, 2018–2024";
export const CREDIT = "Created by Mohamed Abdelmajeed.";
export const STUDY_REPO = "https://github.com/IMA227/Master-Thesis";
export const APP_REPO = "https://github.com/IMA227/Energy-Futures-Data-App";
export const tabs = [
  {
    id: "eda",
    name: "EDAs",
    short: "Explore the data",
    theme: "teal",
    question:
      "How do futures prices, physical conditions and conflict-news attention vary across markets and over time?",
    design:
      "Daily observations span 2018–2024. Each market retains its native units, calendar and contract conventions. Physical series retain their provider-specific geographical coverage.",
    hypotheses: [],
  },
  {
    id: "event-study",
    name: "Event Study",
    short: "Measure abnormal returns",
    theme: "teal",
    question:
      "How unusual was the TTF response relative to its own historical normal return?",
    design:
      "The mean-adjusted design estimates a fixed daily normal return over source sessions −250 to −31. The primary event covers 24 February to 7 March 2022. The longer reference begins at session −396.",
    hypotheses: ["H1"],
  },
  {
    id: "benchmarks",
    name: "Benchmark-Adjusted Return Analysis",
    short: "Compare regional responses",
    theme: "blue",
    question:
      "How did European gas repricing compare with other gas markets and the oil-market differential?",
    design:
      "Both endpoints must agree across markets. H2 uses the matched pair, H3 uses a common three-market sample and H4 uses four markets on common event intervals.",
    hypotheses: ["H2", "H3", "H4"],
  },
  {
    id: "did",
    name: "Difference-in-Differences (DiD)",
    short: "Compare before and after",
    theme: "blue",
    question:
      "Did the average daily return gap between target and comparison markets change after the invasion?",
    design:
      "The comparison uses matched daily return intervals. The anticipation period supplies the pre-event observations. Post-event specifications end at source session +7 or +30.",
    hypotheses: [],
  },
  {
    id: "ols",
    name: "OLS",
    short: "Examine physical conditions",
    theme: "gold",
    question:
      "Which physical conditions were associated with daily TTF returns and subsequent weekly price adjustment?",
    design:
      "The daily regressions use contemporaneous controls. H5 examines subsequent weekly price adjustment over 147 qualifying post-invasion weeks, using lagged physical controls and month effects. Physical scarcity can affect price levels before weekly data are recorded. A seasonal anomaly can be anticipated. Once information is reflected in prices, zero additional association with the following week’s return is a reasonable benchmark.",
    hypotheses: ["H5"],
  },
  {
    id: "robustness",
    name: "Robustness and Statistical Inference",
    short: "Inspect uncertainty",
    theme: "gold",
    question:
      "How sensitive are the findings to covariance settings, interval alignment, contract treatment and influential observations?",
    design:
      "The analysis varies the reported HAC bandwidth, pre-event reference, matching requirement and TTF contract treatment. Historical windows, the block bootstrap and regression diagnostics address different sources of uncertainty.",
    hypotheses: [],
  },
  {
    id: "mean-forecasting",
    name: "Mean Forecasting and Machine Learning",
    short: "Evaluate next-session forecasts",
    theme: "violet",
    question:
      "Can physical conditions predict next-session TTF returns, and does conflict-news attention improve forecast accuracy?",
    design:
      "The models use chronological training and validation for 898 common forecast dates in 2021–2024. News comes from the UTC day before each forecast origin. Five origins involved interpolation in wind or B11 hydropower, and 574 involved adjustment for incomplete wind coverage. Availability at the TTF close could not always be verified. The benchmarks are zero return and the expanding historical mean.",
    hypotheses: [],
  },
  {
    id: "quantile-forecasting",
    name: "Quantile Forecasting",
    short: "Assess the return distribution",
    theme: "violet",
    question:
      "Do physical conditions and conflict-news attention improve forecasts of the conditional distribution of next-session TTF returns?",
    design:
      "Recursive historical quantiles, linear quantile regression and quantile regression forests issue 0.10, 0.50 and 0.90 quantiles on 898 common dates. The outer quantiles bound a nominal 80% prediction interval. Linear quantiles crossed on four dates without news and two with all-media news. The six triplets were reordered for scoring. No forest triplets crossed.",
    hypotheses: [],
  },
];
export const HYPOTHESES: Record<string, string> = {
  H1: "TTF has a positive CAR (C_TTF > 0) over the primary event window, using its own valid estimation and event intervals.",
  H2: "TTF's CAR exceeds Henry Hub's on matched intervals.",
  H3: "TTF's absolute CAR gap with NBP is smaller than its absolute CAR gap with Henry Hub.",
  H4: "The absolute cumulative return differential, using direct, uncentred returns, is smaller for Brent–WTI than for TTF–Henry Hub.",
  H5: "Higher storage filling relative to its seasonal reference, LNG send-out, reference send-out capacity, wind generation and B11 hydropower are each associated with lower TTF returns the following week. A higher HDD anomaly is associated with higher returns.",
};
export const figureViews: Record<string, string[]> = views;
