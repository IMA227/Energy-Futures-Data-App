"""Package outputs without running the underlying experiments or changing Azure."""
import argparse
import csv
import json
import os
import re
from collections import defaultdict
from pathlib import Path
from event_results import event_estimates, event_figures
from build_catalog import META, release, save, digest, TOKEN
from regression_views import coefficient_records
from forecast_views import attach_raw_quantiles, forecast_rows

NEWS_MODELS = {"D0", "W0", "DAll", "WAll"}
NEWS_FILES = {f"{freq}_all_media_no_Panel_2018-01-01_2024-12-31.csv" for freq in ("daily", "weekly")}
RUNS = {"event":"Notebooks_Output_CME_Calendar_20261113","revised":"Notebooks_Output_Weekly_HDD_20261205"}
SLUG = lambda s: re.sub(r"[^a-z0-9]+","-",s.lower()).strip("-")
LOG="log percentage points"
DEC="decimal log return"
DATE="2026-12-08"
MARKETS=["TTF","HenryHub","NBP","JKM","Brent","WTI"]
EVENT_PATH_UNITS = {
    **dict.fromkeys(("AuditedReturn", "AR", "AR_CI_low", "AR_CI_high", "CAR_from_event0", "CAR_from_minus30"), LOG),
    "Close": "native price unit",
}
DECIMAL_INFERENCE = {
    **dict.fromkeys(("estimate", "HAC_SE", "CI_low", "CI_high"), DEC),
    "normal_mean": "decimal log return per interval", "event_coverage_fraction": "fraction", "p_two_sided": "probability",
}
MATCHING = dict(unit=DEC, units=DECIMAL_INFERENCE,
                note="Multiply the gap, HAC standard error and interval limits by 100 to compare with the log percentage points in Table D.1, Panel B.")
INFLUENCE_NOTE = ("The weekly coefficients and 95% limits use log percentage points per model increment. "
                  "Storage uses 10 percentage points, HDD one degree-day and capacity 1,000 GWh/day. "
                  "LNG send-out, wind and B11 hydropower use 1,000 GWh/week.")
INTERVAL_UNITS = {"coverage": "fraction of observed returns", "nominal_coverage": "fraction",
                  "mean_width": LOG, "interval_score": LOG}
INTERVAL_NOTE = ("Observed and nominal coverage are fractions. Mean width and interval scores are in log percentage points. "
                 "Lower scores favour narrower, well-calibrated intervals.")
CALIBRATION_UNITS = {"coverage_pct": "% of observed returns", "mean_width": LOG, "interval_score": LOG, "miss_penalty": LOG}
SCORE_UNITS = {**dict.fromkeys(("mean_difference", "se", "ci_low", "ci_high"), LOG), "max_lag_calendar_days": "calendar days"}

def scalar(s):
    if s is None or s.strip() in ("","NaN","nan","NaT"): return None
    if TOKEN.match(s):
        return float(s) if "." in s or "e" in s.lower() else int(s)
    return s
def rows(p):
    with p.open(encoding="utf-8-sig",newline="") as f:
        return [{k:scalar(v) for k,v in row.items()} for row in csv.DictReader(f)]
def series_list(value):
    return [value] if isinstance(value,str) else value

def build(nb,hist,verification):
    release_dir=META/"releases"
    results=[]
    # Use the CME calendar for event returns and revised HDD for regressions
    old=nb/RUNS["event"]
    new=nb/RUNS["revised"]
    prep=new/"01_Data_Preparation"; eda=new/"02_Descriptive_Analysis"
    ev=old/"03_Event_Study"; bench=old/"04_Benchmark_Comparisons"; did=old/"05_Supporting_DiD"
    daily=new/"06_Daily_TTF_Regression"; weekly=new/"07_Weekly_Adjustment_Model";news=new/"09_News_Indicator_Extensions"
    forecast=new/"10_Machine_Learning_Forecasts"/"full_verified_gcp_hdd28"
    unc=new/"11_Forecast_Uncertainty";gen=new/"13_Generation_Sensitivity";inf=new/"14_Targeted_Validation"
    files_digest={}
    def add(key,title,tab,paths,x=None,ys=(),unit="",facet=(),note="",series=None,chart="line",transform=None,group=None,default=None,source_rows=None,kind="Thesis result",facet_by=None,units=None,verified_on=DATE):
        paths=[paths] if isinstance(paths,Path) else paths
        data=source_rows if source_rows is not None else [dict(row) for p in paths for row in rows(p)]
        if source_rows is None and tab in {"mean-forecasting","quantile-forecasting"} and data and "variant" in data[0]:
            data=forecast_rows(data)
        if transform is not None: data=transform(data)
        if not data:raise ValueError("Empty result "+key)
        # Check the chart and filter columns after converting the data
        fields=list(dict.fromkeys(k for row in data for k in row))
        ys=series_list(ys)
        for k in [x,series,facet_by,*ys,*facet,*(units or {})]:
            if k and k not in fields: raise ValueError(f"{key}: no {k} among {fields}")
        def ref(p):
            if p not in files_digest:files_digest[p]=digest(p.read_bytes())
            if p.parent == META/"review-inputs":
                return {"path":p.relative_to(META).as_posix(),"sha256":files_digest[p]}
            loc=p.relative_to(nb).as_posix() if p.is_relative_to(nb) else (p.relative_to(nb.parents[2]).as_posix() if p.is_relative_to(nb.parents[2]) else "historical/"+p.name)
            return {"path":loc,"sha256":files_digest[p]}
        payload={"columns":fields,"rows":[[row.get(k) for k in fields] for row in data]}
        results.append({"id":key,"title":title,"tab":tab,"group":group or title,"unit":unit,"x":x,"ys":ys,"series":series,"filters":facet,"default":default or {},"chart":chart,"note":note,"kind":kind,
                        "sources":[ref(p) for p in paths],"count":len(data),"verifiedOn":verified_on,"blob":release(release_dir,key,payload),
                        **({"facetBy":facet_by} if facet_by else {}), **({"units":units} if units else {})})
    def scale(keys):
        def do(data):
            for row in data:
                for k in keys:
                    if row.get(k) is not None:row[k]=100*row[k]
            return data
        return do
    def tagged(paths,names,key):
        return [dict(row,**{key:name}) for p,name in zip(paths,names) for row in rows(p)]
    def pivot_label(data):
        for row in data:row["Specification"]=str(row["model"])+" · "+str(row["variant"])
        return data
    # Check the checksum of each complete workbook or CSV
    manifest=json.loads((nb/"source_manifest.json").read_text(encoding="utf-8-sig"))
    # Add BCOM if it is missing from the original list of sources
    bcom="BCOM_Bloomberg_Commodity_Index_Daily_2018_2024.csv"
    if bcom not in manifest:
        manifest[bcom]=json.loads((META/"sources.json").read_text(encoding="utf-8"))[bcom]
    inputs=json.loads((prep/"effective_input_sources.json").read_text(encoding="utf-8-sig"))["sources"]
    expected={Path(x["path"].replace("\\","/")).name:x["sha256"] for x in inputs}
    live={k:(sha,ok) for k,sha,ok in json.loads(verification.read_text(encoding="utf-8"))}
    raw={}
    for name,obj in manifest.items():
        if name.startswith(("daily_", "weekly_")) and name.endswith("_2018-01-01_2024-12-31.csv") and name not in NEWS_FILES:
            continue
        sha=expected.get(name,obj["sha256"])
        if live.get(name)!=(sha,True):raise ValueError("Unverified raw source "+name)
        raw[name]={"url":obj["url"].split("?")[0],"sha256":sha,"verifiedOn":obj.get("verifiedOn", DATE) if name==bcom else DATE,"observationPeriod":"2018–2024"}
    save(META/"sources.json",raw)
    # Keep both return dates for intervals spanning market closures
    closures=[{"market":r["Market"],"end":r["Date"],"start":r["PreviousDate"],"evidence":r["Source"]} for r in rows(nb/"calendar_closure_review.csv") if r["Approved"]=="True"]
    save(META/"calendar.json",closures)
    add("indexed","Indexed futures around the invasion","eda",eda/"indexed_prices.csv","Date",MARKETS,"10 Jan 2022 = 100",note="All six contracts use the same positive closing-price reference. Date alignment does not equalise delivery months or closing times.",transform=lambda d:[r for r in d if "2021-12-01"<=r["Date"]<="2022-06-30"])
    add("dispersion","Rolling dispersion across gas markets","eda",eda/"rolling_volatility.csv","Date","rolling_sd_20",LOG,series="market",note="Sample standard deviation over 20 source sessions with at least 15 eligible log returns. Unannualised.",transform=lambda d:scale(["rolling_sd_20"])([r for r in d if r["market"] in ["TTF","HenryHub","NBP"]]))
    # Keep the same trading sessions under both reference periods
    eps=[]; event_data=[]
    for m in MARKETS:
        for suff,ref in [("","Original"),("_long_396","Longer")]:
            p=ev/f"{m}_event_paths{suff}.csv";eps.append(p)
            for rec in rows(p):
                choose=["Date","PreviousDate","EventTime","Close","AuditedReturn","AR","AR_CI_low","AR_CI_high","CAR_from_event0","CAR_from_minus30","ReturnValid"]
                event_data.append(dict({k:rec[k] for k in choose},market=m,reference=ref))
    event_data = scale(["AuditedReturn","AR","AR_CI_low","AR_CI_high","CAR_from_event0","CAR_from_minus30"])(event_data)
    add("event-paths","Daily abnormal returns by reference","event-study",eps,"EventTime","AR",LOG,["market","reference"],
        series="reference",default={"market":"TTF"},source_rows=event_data,units=EVENT_PATH_UNITS,
        note="Daily abnormal returns and their approximate 95% limits use the source-session axis. Choose Cumulative abnormal returns by reference for the path from session zero.")
    add("event-cumulative","Cumulative abnormal returns by reference","event-study",eps,"EventTime","CAR_from_event0",LOG,
        ["market","reference"],series="reference",default={"market":"TTF"},source_rows=[r for r in event_data if r["EventTime"]>=0],units=EVENT_PATH_UNITS,
        note="Both historical references use the same event returns. Accumulation starts on the invasion session.")
    add("event-reference","Estimation-period means","event-study",ev/"estimation_window_baselines.csv",
        units={"normal_mean":DEC, "historical_mean_log_pp":LOG},
        note="The same normal return is shown in decimal log units and in log percentage points per eligible interval.")
    # Keep daily gaps before the invasion and cumulate from session zero
    pathfiles=[]; pairrows=[]
    for pair in ["TTF_HenryHub","TTF_NBP","TTF_JKM","Brent_WTI"]:
        centred=bench/(pair+"_centred_paths_estimation_window_comparison.csv")
        direct=bench/(pair+"_paths.csv")
        pathfiles.extend([direct,centred])
        for file in [direct,centred]:
            for r in rows(file):
                treatment="Direct (reference independent)" if file==direct else "Centred · "+("original reference" if r["estimation"]=="main" else "longer reference")
                daily_key,cumulative_key=("BR","direct_cumulative_from_event0") if file==direct else ("centred_BR","centred_cumulative_from_event0")
                for representation,field in [("Daily",daily_key),("Cumulative from session 0",cumulative_key)]:
                    if field==cumulative_key and r["EventTime"]<0:continue
                    pairrows.append(dict(pair=pair,Date=r["Date"],PreviousDate=r["PreviousDate"],EventTime=r["EventTime"],
                                         comparison=treatment,representation=representation,
                                         log_pp=None if r[field] is None else 100*r[field]))
    add("pair-paths","Matched market return paths","benchmarks",pathfiles,"EventTime","log_pp",LOG,["pair","comparison","representation"],
        default={"pair":"TTF_HenryHub","comparison":"Direct (reference independent)","representation":"Daily"},source_rows=pairrows,
        note="Switch between direct and centred comparisons and between daily and cumulative paths. Matched intervals share both endpoints. Accumulation starts at session zero.")
    add("common-three","Three-market H3 component CARs","benchmarks",bench/"H3_common_CARs_estimation_window_comparison.csv","market","estimate",DEC,["estimation"],chart="bar",default={"estimation":"main"},units=DECIMAL_INFERENCE)
    add("common-four","Four-market direct cumulative differentials","benchmarks",bench/"H4_common_CBRs.csv","pair","common_direct_CBR",DEC,chart="bar",units={"common_direct_CBR":DEC})
    add("matching","Alternative matching requirements","robustness",bench/"shared_market_robustness.csv",facet=["pair","centred","sample"],kind="Reported sensitivity analysis",**MATCHING)
    add("did-estimates","Short and extended return-gap changes","did",did/"DiD_results.csv","pair",["coefficient","CI_low","CI_high"],"log pp per session",["post_endpoint"],chart="bar",default={"post_endpoint":"7"},transform=scale(["coefficient","HAC_SE","CI_low","CI_high"]),note="The coefficient is the change in the average matched daily return gap. Comparison markets were also exposed.")
    add("pretrend-tests","Pre-event trend tests","did",did/"pretrend_checks.csv","model",["coefficient","CI_low","CI_high"],"log pp per session of trend",chart="bar",transform=scale(["coefficient","HAC_SE","CI_low","CI_high"]))
    event_estimates(add, rows, old, nb)
    event_figures(add, rows, old, hist)
    historical=[hist/"historical_windows.csv",hist/"historical_summary.csv"]
    add("historical","Historical eight-session comparisons","robustness",historical[0],"event_end","normalised_statistic","preceding-variability units",["hypothesis","normalised_status"],default={"hypothesis":"H1","normalised_status":"eligible"},note="Overlapping historical windows are descriptive comparisons. Exceedance counts are not formal p-values.",kind="Reported sensitivity analysis")
    add("historical-counts","Historical exceedances and event statistics","robustness",historical[1],kind="Reported sensitivity analysis")
    add("roll-prices","Contract-specific TTF settlements","robustness",old/"12_CME_TTF_Contract_Sensitivity"/"contract_price_comparison.csv",kind="Reported sensitivity analysis",
        units={**dict.fromkeys(("Yahoo_Close", "March_SET", "April_SET", "Yahoo_minus_matching_SET"), "EUR/MWh"),
               "AuditedReturn":DEC, "April_return":DEC},
        note="Yahoo closes, CME settlements and their differences are in EUR/MWh. Multiply each decimal log return by 100 for log percentage points.")
    for ident,name,folder in [("daily","Daily fundamentals",daily),("weekly","Weekly physical adjustment",weekly),("news-models","News-extended regressions",news)]:
        paths=sorted(folder.glob("*_coefficients.csv"))
        if ident=="news-models":paths=[p for p in paths if p.stem.split("_")[0] in NEWS_MODELS and "original" not in p.name]
        else:paths=[p for p in paths if p.name.startswith(ident+"_")]
        paths=[p for p in paths if "HAC_SE" in rows(p)[0] and "term" in rows(p)[0]]
        if ident=="weekly":
            # Include the weekly model with current HDD and lagged controls
            paths.append(META/"review-inputs"/"weekly_current_HDD_only_coefficients.csv")
        add(ident+"-coefs",name+" coefficients","ols",paths,"term",["coefficient","CI_low","CI_high"],"log pp per indicated increment",["model"],chart="bar",default={"model":ident+"_main" if ident!="news-models" else "DAll"},transform=coefficient_records,
            verified_on="2026-12-27" if ident=="weekly" else DATE,
            note="HAC estimates and 95% limits use the increments in the table. Lagged-return slopes measure log pp per one log pp of lagged return.")
    add("h5","Cumulative physical lag coefficients","ols",weekly/"H5_cumulative_effects.csv","mechanism",["sum_coefficients"],"log pp per indicated increment",["model"],series="model",chart="scatter",transform=scale(["sum_coefficients","HAC_SE","CI_low","CI_high"]),default={"model":"weekly_main"},note="Points give estimated weekly return changes. Whiskers show HAC 95% confidence intervals. H5 signs beside the physical increments give the predicted directions.")
    fits=news/"within_frequency_fit_comparisons.csv"
    add("fit","Daily and weekly news-model fit","ols",fits,"model","adjusted_R2","adjusted R²",["frequency"],chart="bar",
        source_rows=[r for r in rows(fits) if r["model"] in NEWS_MODELS],transform=scale(["residual_RMSE","residual_MAE"]),note="Residual RMSE and MAE are in log percentage points. Adjusted R² is dimensionless.")
    diag=[daily/"daily_main_diagnostics.csv",weekly/"weekly_main_diagnostics.csv"]
    add("diagnostics","Daily and weekly residual diagnostics","robustness",diag,facet=["model"])
    stations=[daily/"daily_main_stationarity.csv",weekly/"weekly_main_stationarity.csv"]
    add("stationarity","Stationarity of fitted-model inputs","robustness",stations)
    residuals=[daily/"daily_main_residuals.csv",weekly/"weekly_main_residuals.csv"]
    add("residuals","Selected-model residual paths","robustness",residuals,"Date","residual",DEC,["frequency"],series="frequency",default={"frequency":"Daily"},source_rows=tagged(residuals,["Daily","Weekly"],"frequency"))
    add("influence","Leave-one-week and leave-one-quarter estimates","robustness",inf/"weekly_influence_coefficients.csv","omission",["coefficient_log_pp","CI_low_log_pp","CI_high_log_pp"],"log pp per model increment",["kind","term"],default={"term":"HDD_L1"},kind="Reported sensitivity analysis",note=INFLUENCE_NOTE,
        units=dict.fromkeys(("coefficient_log_pp","HAC_SE_log_pp","CI_low_log_pp","CI_high_log_pp"),"log pp per model increment"))
    add("influence-summary","Influential weeks and quarters","robustness",inf/"weekly_influence_summary.csv",facet=["kind","term"],kind="Reported sensitivity analysis",unit="log pp per model increment",note=INFLUENCE_NOTE,
        units={**dict.fromkeys(("min_estimate","max_estimate","min_CI_low","max_CI_high"),"log pp per model increment"),
               **dict.fromkeys(("refits","negative_count","CI_below_zero","CI_above_zero"),"count"),
               "p_min":"probability","p_max":"probability"})
    for group in ["mean","quantile"]:
        tab=group+"-forecasting"
        f=forecast/(group+"_forecasts.csv")
        yy=["Target","prediction","historical_mean"] if group=="mean" else ["Target","q10","q50","q90"]
        omitted=gen/"omit_generation"/(group+"_forecasts.csv")
        with_inputs=forecast_rows(rows(f)); without_inputs=forecast_rows(rows(omitted))
        # Check the target return on each date with and without wind and hydropower
        targets={r["Date"]:r["Target"] for r in with_inputs}
        assert all(r["Date"] in targets and abs(targets[r["Date"]]-r["Target"])<1e-12 for r in without_inputs)
        data=[dict(r,generation_inputs=variant,year=r["Date"][:4]) for variant,rr in [("Included",with_inputs),("Excluded",without_inputs)] for r in rr]
        for model in sorted({r["model"] for r in data}):
            selected=[r for r in data if r["model"]==model]
            sources=[f,omitted]
            measures=list(yy)
            filters=["generation_inputs","variant","year"]
            title="Issued forecasts · "+model
            note="Observed target, origin date and feature date retain the original chronological alignment."
            if model=="LinearQR":
                audits=[p.with_name("convergence_and_crossings.csv") for p in sources]
                diagnostics=forecast_rows(tagged(audits,["Included","Excluded"],"generation_inputs"))
                attach_raw_quantiles(selected,diagnostics)
                sources.extend(audits)
                measures.extend(["Raw 10th percentile","Raw median","Raw 90th percentile"])
                filters.append("Raw quantiles crossed")
                title="Linear quantile forecasts before and after ordering"
                # Count crossings separately for forecasts with and without news
                base=[r for r in selected if r["generation_inputs"]=="Included"]
                crossings=[r for r in base if r["Raw quantiles crossed"]=="Yes"]
                breakdown=", ".join(f"{sum(r['variant']==variant for r in crossings)} {label}"
                                    for variant,label in [("NoNews","without news"),("AllMediaNews","with news")])
                note=(f"In the baseline, {len(crossings):,} of {len(base):,} raw quantile triplets crossed ({breakdown}). "
                      "The thesis sorts each triplet into ascending order for evaluation. "
                      "Switch between the fitted quantiles and the ordered quantiles used for scoring, or select crossing dates.")
            add(group+"-path-"+SLUG(model),title,tab,sources,"Date",yy,LOG,filters,group="Issued forecasts",source_rows=selected,transform=scale(measures),units=dict.fromkeys(measures,LOG),default={"generation_inputs":"Included","variant":"AllMediaNews" if any(r["variant"]=="AllMediaNews" for r in selected) else "Common"},note=note)
    add("mean-scores","Mean forecast accuracy","mean-forecasting",forecast/"mean_scores.csv","Specification",["RMSE","MAE"],LOG,["period","model","variant"],chart="bar",default={"period":"All"},transform=lambda r:pivot_label(scale(["RMSE","MAE"])(r)),note="RMSE and MAE are in log percentage points. OOS_R2 is dimensionless and uses the recursive historical mean.")
    add("tuning","Monthly tuning selections","mean-forecasting",forecast/"tuning_selections.csv",facet=["variant"])
    add("splits","Chronological inner-validation splits","mean-forecasting",forecast/"inner_split_manifest.csv")
    add("intervals","Central 80% interval performance","quantile-forecasting",forecast/"interval_scores.csv","Specification","interval_score",LOG,["period","variant","model"],chart="bar",default={"period":"All"},transform=lambda r:pivot_label(scale(["mean_width","interval_score"])(r)),units=INTERVAL_UNITS,note=INTERVAL_NOTE)
    add("pinball","Pinball loss at the three quantiles","quantile-forecasting",forecast/"quantile_scores.csv","tau","pinball_loss",LOG,["period","model","variant"],series="Specification",default={"period":"All","model":"QRF"},transform=lambda r:pivot_label(scale(["pinball_loss"])(r)))
    add("calibration","Annual calibration and interval misses","quantile-forecasting",unc/"interval_diagnostics.csv","period","coverage_pct","%",["model"],chart="bar",default={"model":"AllMedia"},
        units={**CALIBRATION_UNITS, "miss_rate_pct":"% of observed returns", "mean_miss_distance":LOG,
               **dict.fromkeys(("n","misses","lower_misses","upper_misses"),"observations")},
        note="Coverage and the miss rate are percentages. Width, interval score, mean miss distance and miss penalty are in log percentage points.")
    add("score-comparisons","Paired interval-score improvements","quantile-forecasting",unc/"paired_loss_comparisons.csv","comparison",["mean_difference","ci_low","ci_high"],LOG,["max_lag_calendar_days"],chart="bar",default={"max_lag_calendar_days":"28"},
        units={**SCORE_UNITS,"benchmark_score":LOG,"model_score":LOG,"improvement_pct":"%"},
        note="Confidence intervals for differences in forecast performance condition on the issued forecasts. They are distinct from prediction intervals for future returns.")
    for tab,n,type_ in [("mean-forecasting","mean","mean"),("quantile-forecasting","interval","interval")]:
        p=gen/"forecast_scores_before_after.csv"
        measures=["RMSE","MAE"] if n=="mean" else ["interval_score","mean_width"]
        rr=[r for r in forecast_rows(rows(p)) if r.get(measures[0]) is not None]
        applicable=[key for key in rr[0] if any(row[key] is not None for row in rr)]
        rr=[{key:row[key] for key in applicable} for row in rr]
        add(n+"-generation","Forecasts with and without generation inputs",tab,p,"Specification",measures,LOG,["version","period","model","variant"],chart="bar",source_rows=rr,transform=lambda r:pivot_label(scale(measures)(r)),default={"period":"All"},kind="Reported sensitivity analysis",
            units=INTERVAL_UNITS if n=="interval" else {"RMSE":LOG, "MAE":LOG, "OOS_R2":"dimensionless"},
            note=INTERVAL_NOTE if n=="interval" else "RMSE and MAE are in log percentage points. Out-of-sample R² is dimensionless.")
    add("pair-baselines","Matched historical return differences","benchmarks",bench/"benchmark_estimation_window_baselines.csv","pair","historical_differential_mean_log_pp",LOG,["estimation"],chart="bar",default={"estimation":"main"},
        units={"normal_mean":DEC, "historical_differential_mean_log_pp":LOG},
        note="The same return gap is shown in decimal log units and in log percentage points per matched interval.")
    add("common-three-dates","H3 common-sample interval ledger","benchmarks",bench/"H3_common_sample_dates_estimation_window_comparison.csv",facet=["sample","estimation"],unit=DEC)
    add("common-four-dates","H4 common-sample interval ledger","benchmarks",bench/"audit_H4_common_intervals.csv",unit=DEC)
    add("matching-references","Reference periods and matching requirements","robustness",bench/"shared_market_estimation_window_comparison.csv",facet=["pair","estimation","centred","sample"],kind="Reported sensitivity analysis",**MATCHING)
    add("generation-interval-comparison","Paired performance under generation-input sensitivity","quantile-forecasting",gen/"paired_score_comparison_before_after.csv","comparison",["mean_difference","ci_low","ci_high"],LOG,["version","max_lag_calendar_days"],chart="bar",kind="Reported sensitivity analysis",group="Generation sensitivity",
        units={**SCORE_UNITS,"relative_reduction_pct":"%"})
    add("generation-calibration","Calibration with and without generation inputs","quantile-forecasting",gen/"QRF_interval_diagnostics_before_after.csv","period","coverage_pct","%",["version","model"],chart="bar",kind="Reported sensitivity analysis",group="Generation sensitivity",
        units=CALIBRATION_UNITS, note="Coverage is a percentage. Mean width, interval score and miss penalty are in log percentage points.")
    add("generation-tuning","Tuning selections without generation inputs","mean-forecasting",gen/"omit_generation"/"tuning.csv",facet=["variant"],kind="Reported sensitivity analysis",group="Generation sensitivity")
    add("generation-folds","Validation folds without generation inputs","mean-forecasting",gen/"omit_generation"/"folds.csv",facet=["variant"],kind="Reported sensitivity analysis",group="Generation sensitivity")
    from supplements import extend
    extend(nb,hist,add,raw)
    from submission_results import review_collections
    results.extend(review_collections(results))
    save(META/"results.json",results)
    print(len(results),"verified output collections.",len(files_digest),"original output files.")

if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("--notebooks",type=Path,required=True);ap.add_argument("--historical",type=Path,required=True)
    ap.add_argument("--verification",type=Path,required=True)
    a=ap.parse_args()
    nb=Path("\\\\?\\"+str(a.notebooks.resolve())) if os.name=="nt" else a.notebooks.resolve()
    build(nb,a.historical,a.verification)
