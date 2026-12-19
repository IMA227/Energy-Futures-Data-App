export const bcomFile = "BCOM_Bloomberg_Commodity_Index_Daily_2018_2024.csv";

// The app preserves the original exploratory outputs. The thesis groups the work by topic.
export function relatedEdaNotebooks(dataset: string) {
  return dataset === "news"
    ? ["02 EDAs/03 Conflict news.ipynb"]
    : [
        "02 EDAs/01 Prices and physical data.ipynb",
        "02 EDAs/02 Markets and physical indicators.ipynb",
      ];
}

export type SourceSpec = {
  id: string;
  name: string;
  group: string;
  file: string;
  sheet?: string;
  date: string;
  field: string;
  unit: string;
  provider: string;
  coverage: string;
  quality?: string[];
  weekly?: boolean;
};
const markets = [
  [
    "ttf",
    "Dutch TTF",
    "TTF_Futures_2018_2024.xlsx",
    "EUR/MWh",
    "Dutch gas hub",
  ],
  [
    "henryhub",
    "Henry Hub",
    "Henry_Hub_Futures_2018_2024.xlsx",
    "USD/MMBtu",
    "US natural gas, Louisiana",
  ],
  [
    "nbp",
    "NBP",
    "NBP_Futures_TradingView_2018_2024.xlsx",
    "GBX/therm",
    "UK National Balancing Point",
  ],
  [
    "jkm",
    "JKM",
    "JKM_Futures_2018_2024.xlsx",
    "USD/MMBtu",
    "North-east Asian LNG benchmark",
  ],
  [
    "brent",
    "Brent",
    "Brent_Futures_2018_2024.xlsx",
    "USD/barrel",
    "International seaborne crude",
  ],
  [
    "wti",
    "WTI",
    "WTI_Futures_2018_2024.xlsx",
    "USD/barrel",
    "US crude, Cushing",
  ],
];
export const datasets: SourceSpec[] = markets.map(
  ([id, name, file, unit, coverage]) => ({
    id,
    name,
    group: "Energy futures",
    file,
    unit,
    coverage,
    sheet: id === "nbp" ? "NBP_Futures" : "Sheet1",
    date: "Date",
    field: "Close",
    provider: id === "nbp" ? "TradingView · ICEEUR:GWM1!" : "Yahoo Finance",
  }),
);
const physical = (
  id: string,
  name: string,
  file: string,
  sheet: string | undefined,
  date: string,
  field: string,
  unit: string,
  provider: string,
  coverage: string,
  quality: string[] = [],
): SourceSpec => ({
  id,
  name,
  file,
  sheet,
  date,
  field,
  unit,
  provider,
  coverage,
  quality,
  group: "Physical market conditions",
});
datasets.push(
  physical(
    "storage",
    "Gas storage",
    "agsi_eu_storage_daily_2018_2024.csv",
    undefined,
    "date",
    "storage_fill_pct",
    "% of working capacity",
    "Gas Infrastructure Europe · AGSI",
    "Published EU storage aggregate",
    ["gas_in_storage_twh", "data_status"],
  ),
  physical(
    "lng",
    "LNG send-out",
    "DTRS_Regression.xlsx",
    "DTRS",
    "gasDayStart",
    "sendOut_gwh_day",
    "GWh/day",
    "Gas Infrastructure Europe · ALSI",
    "Published EU LNG-terminal aggregate",
    ["status"],
  ),
  physical(
    "capacity",
    "Declared reference send-out capacity",
    "DTRS_Regression.xlsx",
    "DTRS",
    "gasDayStart",
    "dtrs_gwh_day",
    "GWh/day",
    "Gas Infrastructure Europe · ALSI",
    "Published EU LNG-terminal aggregate",
    ["status"],
  ),
  physical(
    "hdd",
    "Heating degree days",
    "HDD_country_daily_2018_2024_regression_ready.xlsx",
    "Regression_Ready",
    "Date",
    "HDD_Europe_PopWeighted",
    "degree-days/day",
    "Copernicus · ERA5 and ERA5-Land",
    "EU-27 plus the United Kingdom, fixed 2021 population weights",
    ["HDD_Countries_Available", "HDD_Population_Coverage"],
  ),
  physical(
    "hdd-anomaly",
    "HDD seasonal anomaly",
    "Storage_Instrument_Lagged_HDD_Anomalies_2018_2024.xlsx",
    "Regression_Ready_IV",
    "Date",
    "HDD_Anomaly",
    "degree-days/day",
    "Copernicus · ERA5 and ERA5-Land",
    "EU-27 plus the United Kingdom, relative to the pre-war seasonal reference",
    ["HDD_Normal_PreWar"],
  ),
  physical(
    "wind",
    "Wind generation",
    "Wind_Europe_Daily_2018_2024_Regression_Ready.xlsx",
    "Regression_Ready",
    "Date",
    "Wind_Main_GWh",
    "GWh/day",
    "ENTSO-E Transparency Platform",
    "26-country reporting panel",
    ["Wind_Europe_GWh_Quality", "Wind_Europe_GWh_Country_Days_Interpolated"],
  ),
  physical(
    "hydro",
    "B11 hydropower",
    "Hydro_Europe_Daily_2018_2024_Regression_Ready.xlsx",
    "Regression_Ready",
    "Date",
    "Hydro_Main_B11_GWh",
    "GWh/day",
    "ENTSO-E Transparency Platform",
    "26-country panel, run-of-river and poundage",
    ["Hydro_RunOfRiver_Europe_GWh_Quality"],
  ),
);
for (const weekly of [false, true])
  for (const panel of [false, true]) {
    const frequency = weekly ? "weekly" : "daily";
    datasets.push({
      id: (panel ? "panel" : "media") + (weekly ? "-week" : ""),
      name:
        (panel ? "Newspaper panel" : "All-media attention") +
        (weekly ? " · weekly" : " · daily"),
      group: "News indicators",
      file:
        frequency +
        "_" +
        (panel ? "12Panel" : "all_media_no_Panel") +
        "_2018-01-01_2024-12-31.csv",
      date: weekly ? "week_start_monday" : "date",
      field: "conflict_news_share_pct",
      unit: "% of eligible URL-days",
      provider: "GDELT WEB",
      coverage: panel
        ? "Selected European newspaper sources"
        : "All eligible GDELT WEB sources",
      weekly,
      quality: weekly
        ? ["queried_days", "conflict_docs", "all_gkg_docs", "status"]
        : ["conflict_docs", "all_gkg_docs", "status"],
    });
  }
export const representations = [
  "Level",
  "Indexed level",
  "Ordinary change",
  "Log return",
  "Rolling dispersion",
];
export const frequencies = [
  "Observations",
  "Monthly means",
  "Annual means",
  "Seasonal means",
  "Distribution",
  "Descriptive statistics",
  "Missing-data coverage",
];
