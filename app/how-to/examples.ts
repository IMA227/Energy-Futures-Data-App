type Example = {
  id: string;
  label: string;
  action: string;
  effect: string;
  path?: string;
};

type Topic = {
  name: string;
  title: string;
  path: string;
  examples: Example[];
};

const training: Example = {
  id: "training", label: "Initial training",
  action: "Choose Initial training for the 2018–2020 sample.",
  effect: "The two lines count all sessions and the smaller set with an eligible return to predict.",
};
const validation: Example = {
  id: "validation", label: "Inner validation",
  action: "Select Inner validation and pick a tuning month.",
  effect: "Bars replace the lines. Compare eligible targets with all sessions in each validation fold.",
};

export const topics: Topic[] = [
  {
    name: "EDAs", title: "Switch from prices to returns",
    path: "eda?result=raw-ttf#results",
    examples: [
      {
        id: "level", label: "Level",
        action: "Choose Dutch TTF and Level. Set the start and end dates to cover 2022.",
        effect: "The line shows closing prices in EUR/MWh. Try Log return for the same dates.",
      },
      {
        id: "explore", label: "Log return",
        action: "Click Log return. Your market and dates stay selected.",
        effect: "The price curve becomes a series of daily moves above and below zero, in log percentage points.",
      },
      {
        id: "indexed", label: "Indexed level",
        action: "Select Indexed level to put prices on a common scale.",
        effect: "The curve keeps its shape. The price on 10 January 2022 now equals 100.",
      },
      {
        id: "ordinary", label: "Ordinary change",
        action: "Choose Ordinary change for percentage changes between eligible closes.",
        effect: "The vertical axis switches to per cent. Large moves can differ visibly from log returns.",
      },
      {
        id: "rolling", label: "Rolling dispersion",
        action: "Select Rolling dispersion to see when returns varied most.",
        effect: "Each point shows the standard deviation of log returns over 20 sessions, requiring 15 valid returns.",
      },
    ],
  },
  {
    name: "Event Study", title: "From a single session to H1",
    path: "event-study",
    examples: [
      {
        id: "window", label: "Around event",
        action: "Choose Around event under Method in practice to see sessions −7 to +7.",
        effect: "Hover over session 0 to compare observed and normal returns on 24 February 2022.",
      },
      {
        id: "returns", label: "Return paths", path: "event-study?result=event-paths#results",
        action: "Under Main findings, click Return paths and select Daily (AR).",
        effect: "Compare daily abnormal returns against the original and longer references. The vertical line marks the invasion.",
      },
      {
        id: "h1", label: "H1", path: "event-study?result=event-estimates#results",
        action: "Click the H1 statement under Main findings.",
        effect: "Six bars replace the daily paths. Each sums one market’s abnormal returns over sessions 0 to +7.",
      },
    ],
  },
  {
    name: "Benchmarks", title: "Compare matched markets",
    path: "benchmarks?result=joint-contrasts#results",
    examples: [
      {
        id: "h2", label: "H2", path: "benchmarks?result=joint-contrasts&hypothesis=H2#results",
        action: "Click H2 to compare TTF and Henry Hub on matched return intervals.",
        effect: "Read the CAR gap and its 95% HAC limits for the original and longer references.",
      },
      {
        id: "h3", label: "H3", path: "benchmarks?result=joint-contrasts&hypothesis=H3#results",
        action: "Click H3 to use the sessions shared by TTF, NBP and Henry Hub.",
        effect: "A negative bar means TTF’s absolute CAR gap is smaller with NBP. The limits show joint projection intervals.",
      },
      {
        id: "h4", label: "H4", path: "benchmarks?result=joint-contrasts&hypothesis=H4#results",
        action: "Click H4 for the oil and gas pairs on one four-market sample.",
        effect: "One group remains. The difference between the absolute oil and gas gaps uses direct returns, so no reference period is needed.",
      },
    ],
  },
  {
    name: "DiD", title: "Change the comparison window",
    path: "did?result=did-estimates#results",
    examples: [
      {
        id: "pre", label: "Pre-event", path: "did?result=figure-pre-event-assessment#results",
        action: "Select Pre-event and choose a market pair.",
        effect: "The line traces the pair’s daily return gap before the invasion. Gaps in the line mark missing matched intervals.",
      },
      {
        id: "short", label: "Short [0, +7]",
        action: "Click Short to use the first eight sessions, including session 0.",
        effect: "Bars show the change in each pair’s mean daily return gap and its 95% limits.",
      },
      {
        id: "extended", label: "Extended [0, +30]", path: "did?result=did-estimates&window=30#results",
        action: "Click Extended to include all 31 sessions through +30.",
        effect: "The TTF–Henry Hub estimate moves close to zero. Check the new vertical scale when comparing windows.",
      },
      {
        id: "both", label: "Both windows", path: "did?result=did-estimates&window=all#results",
        action: "Choose Both windows for a side-by-side comparison.",
        effect: "Each market pair gets two estimates on one scale. The legend groups the limits by endpoint, 7 or 30.",
      },
    ],
  },
  {
    name: "OLS", title: "Switch regression models",
    path: "ols",
    examples: [
      {
        id: "weekly", label: "Weekly adjustment",
        action: "Select Weekly adjustment under Method in practice. Move the predictor slider.",
        effect: "The line shows how the fitted change in next week’s TTF return varies with the input.",
      },
      {
        id: "daily", label: "Daily fundamentals",
        action: "Click Daily fundamentals to load the daily model and its units.",
        effect: "The slope now uses the selected daily coefficient. Other predictors stay fixed.",
      },
      {
        id: "news", label: "Daily + news",
        action: "Choose Daily + news to select the conflict-news share.",
        effect: "The line shows a conditional association for the same day. It cannot establish a causal effect.",
      },
      {
        id: "ols-day", label: "Daily coefficients", path: "ols?result=daily-coefs#results",
        action: "Under Main findings, choose Daily coefficients.",
        effect: "The bars show daily estimates and their 95% limits. Hover to identify a regressor.",
      },
      {
        id: "ols-week", label: "Weekly coefficients", path: "ols?result=weekly-coefs#results",
        action: "Click Weekly coefficients under Main findings.",
        effect: "The bars now show weekly estimates. Use Table to inspect the lag and unit of each term.",
      },
      {
        id: "ols-news", label: "News coefficients", path: "ols?result=news-models-coefs#results",
        action: "Select News coefficients under Main findings and choose a model.",
        effect: "The conflict-news share appears alongside the physical controls and month effects.",
      },
      {
        id: "h5", label: "H5", path: "ols?result=figure-physical-coefficients#results",
        action: "Click the H5 statement for the six physical indicators.",
        effect: "Dots show cumulative weekly lag coefficients. Compare each 95% interval with the vertical zero line.",
      },
    ],
  },
  {
    name: "Robustness", title: "See uncertainty change",
    path: "robustness",
    examples: [
      {
        id: "hac0", label: "0 sessions",
        action: "Keep H1 and the original reference. Choose 0 sessions under HAC bandwidth.",
        effect: "The horizontal 95% interval crosses zero. Watch the dot when you switch to 3 sessions.",
      },
      {
        id: "hac3", label: "3 sessions",
        action: "Switch the bandwidth to 3 sessions, keeping H1 selected.",
        effect: "The interval narrows and lies above zero. The dot stays at the same cumulative abnormal return.",
      },
      {
        id: "hac2", label: "H2",
        action: "Keep 3 sessions and switch from H1 to H2.",
        effect: "The dot and interval now describe the matched TTF minus Henry Hub gap. Reset view restores the H1 example.",
      },
    ],
  },
  {
    name: "Mean forecasts", title: "Follow a mean forecast",
    path: "mean-forecasting",
    examples: [training, validation, {
      id: "mean", label: "Evaluation",
      action: "Click Evaluation and choose a model and news specification.",
      effect: "The chart compares the issued forecast with realised TTF returns and the historical mean for 2021–2024.",
    }],
  },
  {
    name: "Quantile forecasts", title: "Read a prediction interval",
    path: "quantile-forecasting",
    examples: [training, validation, {
      id: "quantile", label: "Evaluation",
      action: "Click Evaluation and choose a quantile model and news specification.",
      effect: "The 10th and 90th percentiles bound the central 80% interval. A realised return outside those lines is a miss.",
    }],
  },
  {
    name: "Scenarios", title: "Try a hypothetical change",
    path: "did",
    examples: [
      {
        id: "scenario", label: "Starting values",
        action: "Find Target after in the illustrative DiD scenario.",
        effect: "The upper line ends at 12. Compare it with the lower line before moving the slider.",
      },
      {
        id: "slider", label: "Move the slider",
        action: "Move Target after from 12 to 8. Leave the other sliders unchanged.",
        effect: "The chart rescales. The gap change falls to 5.50 log percentage points. Reset scenario restores the example.",
      },
    ],
  },
  {
    name: "Table & downloads", title: "Get the numbers behind a chart",
    path: "event-study",
    examples: [{
      id: "export", label: "Table",
      action: "Choose Around event, then Table. Select a column heading to sort the visible observations.",
      effect: "CSV and Excel download the selected data across all table pages. Choose Chart to switch back.",
    }],
  },
];

export function destination(topic: Topic, example: Example) {
  return "/analysis/" + (example.path ?? topic.path);
}
