import views from "@/data/figure-views.json";
export const TITLE =
  "The Russian Invasion of Ukraine and European Energy Futures Prices: Event-Study Evidence from Gas and Oil Markets, 2018–2024";
export const CREDIT =
  "Created by Mohamed Abdelmajeed in the context of his master's thesis at Justus Liebig University Giessen.";
export const STUDY_REPO = "https://github.com/IMA227/Master-Thesis";
export const APP_REPO = "https://github.com/IMA227/Energy-Futures-Data-App";
export const JLU = "https://www.uni-giessen.de/en";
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
    interpretation:
      "The futures benchmarks differ in liquidity, quotation units and volatility. Use indexed levels for relative price movements and eligible returns for return comparisons. The news indicator measures the share of observed coverage devoted to the conflict. Article volume, sentiment, escalation and the surprise content of individual announcements are distinct quantities.",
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
    interpretation:
      "TTF gained 40.48 log percentage points of abnormal return on the invasion session and 87.49 over the first eight sessions. By 7 April its cumulative abnormal return had fallen to −8.38 log percentage points, although its closing price was still 17.63% above the pre-invasion close. The ordinary price change and the abnormal return use different reference points.",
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
    interpretation:
      "TTF and NBP moved closely over the first eight sessions. The matched TTF–Henry Hub centred gap reached 83.26 log percentage points and changed little under alternative reference periods and TTF contract treatments. Extending the horizon reversed the result. By 7 April the centred gap was −39.43 log percentage points and the direct gap was −15.64.",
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
    interpretation:
      "The coefficient measures a change in the mean daily return gap. Comparator exposure and the short post-event sample limit causal interpretation. Read the fitted changes alongside the pretrend assessments.",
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
    interpretation:
      "Three of the six baseline coefficients had their predicted sign. None of their 95% intervals lay wholly in the predicted direction. One additional degree-day in the preceding week’s HDD anomaly was associated with a 0.2337 log percentage point lower TTF return (95% interval −0.3682 to −0.0991, p = 0.0007). This runs opposite to H5’s positive prediction for subsequent returns and is consistent with cold weather raising current heating requirements. The all-media news coefficients were negative and imprecise at both frequencies.",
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
    interpretation:
      "The eight-session TTF gain and matched transatlantic gap were large and unusual. Neither unscaled statistic was exceeded in the historical comparison. After scaling by preceding volatility, seven of 612 TTF windows reached the observed magnitude, forming three overlapping episodes. None of the 555 matched-gap windows reached it. These counts describe the historical record. The primary estimates survive the reference-period and contract checks, but reverse over the extended horizon. Both Welch intervals include zero, and HAC conclusions depend on bandwidth.",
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
      "Models train on earlier dates, tune chronologically and issue next-session forecasts on common evaluation dates in 2021–2024. The zero return and expanding historical mean provide benchmarks.",
    interpretation:
      "On the common retrospective evaluation dates, none of the fitted mean models beat the expanding historical mean on pooled RMSE. With wind and B11 hydropower included, adding all-media news raised RMSE for OLS, Elastic Net and Random Forest. When both generation inputs were omitted, adding news lowered Random Forest RMSE from 6.2869 to 6.2453 log percentage points.",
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
      "Recursive historical quantiles, linear quantile regression and quantile regression forests issue 0.10, 0.50 and 0.90 quantiles. The outer quantiles bound a nominal 80% prediction interval.",
    interpretation:
      "The all-media quantile forest had the lowest pooled interval score among baseline specifications (22.0107), improving on historical quantiles (23.6453) by 6.91% and on the no-news forest (22.4773) by 2.08%. Both paired score-improvement intervals excluded zero. Its nominal 80% interval covered 74.94% of returns. Omitting wind and B11 hydropower gave a supplementary all-media forest score of 21.6414. These comparisons evaluate retrospectively issued forecasts.",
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
