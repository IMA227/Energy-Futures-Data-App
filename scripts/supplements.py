"""Reconcile saved notebook displays and reproduce deterministic figure transforms."""
import hashlib
import io
import json
import math
import re
import zipfile
from collections import defaultdict
from pathlib import Path
from statistics import mean
from lxml import html
from build_catalog import META, save
from build_release import rows, scalar, SLUG, LOG, NEWS_FILES
from forecast_views import annual_scores, forecast_rows

def html_table(source):
    table=html.fromstring(source)
    head=table.xpath(".//thead/tr")
    body=table.xpath(".//tbody/tr")
    if not head or not body:return None
    h=[" ".join(c.itertext()).strip() for c in head[0].xpath("./th|./td")]
    if not h:return None
    h=[v or ("Index" if i==0 else "Field "+str(i+1)) for i,v in enumerate(h)]
    if len(set(h))!=len(h):return None
    data=[];carry={}
    for tr in body:
        vals=[];pos=0
        # Repeat a shared row label for each observation it covers
        def consume():
            nonlocal pos
            while pos in carry:
                val,left=carry[pos];vals.append(val)
                if left==1:del carry[pos]
                else:carry[pos]=(val,left-1)
                pos+=1
        for c in tr.xpath("./td|./th"):
            consume()
            val=" ".join(" ".join(c.itertext()).split())
            # Skip tables where the notebook cut off rows or columns
            if val in ["...","…"]:return None
            if re.search(r"[A-Za-z]:[\\/]|(?:sig|token|key)=",val,re.I):return None
            n=int(c.get("rowspan",1))
            if n>1:carry[pos]=(val,n-1)
            vals.append(val);pos+=1
        consume()
        if len(vals)!=len(h):return None
        data.append(dict(zip(h,[scalar(v) for v in vals])))
    return data

def extend(nb,hist,add,raw):
    current=nb/"Notebooks_Output_Weekly_HDD_20261205";base=nb/"Notebooks_Output_CME_Calendar_20261113"
    prep=current/"01_Data_Preparation";eda=current/"02_Descriptive_Analysis"; f=current/"10_Machine_Learning_Forecasts"/"full_verified_gcp_hdd28"
    def eventrow(p,match):
        return next(r for r in rows(p) if all(r.get(k)==v for k,v in match.items()))
    h1=base/"03_Event_Study"/"H1_HAC_estimation_window_comparison.csv"
    h2=base/"04_Benchmark_Comparisons"/"H2_HAC_estimation_window_comparison.csv"
    interval=f/"interval_scores.csv"
    h1v=eventrow(h1,{"estimation":"main","HAC_bandwidth_sessions":3})["estimate_log_pp"]
    h2v=eventrow(h2,{"estimation":"main","HAC_bandwidth_sessions":3})["estimate_log_pp"]
    qrf=eventrow(interval,{"period":"All","model":"QRF","variant":"AllMediaNews"})
    assert [round(h1v,2),round(h2v,2),round(qrf["coverage"]*100,2),qrf["n"]]==[87.49,83.26,74.94,898]
    head=[
     ["Dutch TTF",h1v,"log pp","Cumulative abnormal return over the first eight sessions. HAC inference depends on bandwidth.","/analysis/event-study?result=table-primary-market-returns#results"],
     ["TTF minus Henry Hub",h2v,"log pp","Centred cumulative gap on matched return intervals under the original reference.","/analysis/benchmarks?result=table-matched-gas-returns#results"],
     ["Quantile forest",100*qrf["coverage"],"%","Observed coverage of the nominal 80% interval with news across the common evaluation dates.","/analysis/quantile-forecasting?result=intervals#results"]]
    add("headlines","Selected empirical findings","overview",[h1,h2,interval],source_rows=[dict(zip(["Metric","Estimate","Unit","Interpretation","Link"],r)) for r in head])
    joint=nb/"Targeted_Validation_20261113"/"analysis"/"H3_H4_joint_projection.csv"
    add("joint-projections","H3 and H4 joint projection intervals","robustness",joint,"bandwidth",["contrast_log_pp","CI_low_log_pp","CI_high_log_pp"],LOG,["hypothesis","reference"],default={"hypothesis":"H3"},kind="Reported sensitivity analysis")
    residuals=[current/"06_Daily_TTF_Regression"/"daily_main_residuals.csv",current/"07_Weekly_Adjustment_Model"/"weekly_main_residuals.csv"]
    acf=[]
    for p,label in zip(residuals,["Daily","Weekly"]):
        # Use the longest uninterrupted run of residuals at each frequency
        runs=[];last=None
        for r in rows(p):
            if last is None or r["slot"]!=last+1:runs.append([])
            runs[-1].append(r["residual"]);last=r["slot"]
        a=max(runs,key=len);n=len(a);avg=mean(a);v=[x-avg for x in a];ss=sum(t*t for t in v);acc=0
        for lag in range(1,min(20,n//3)+1):
            rho=sum(v[i]*v[i-lag] for i in range(lag,n))/ss
            bound=1.959963984540054*math.sqrt((1+2*acc)/n)
            acf.append(dict(frequency=label,lag=lag,ACF=rho,lower=-bound,upper=bound,contiguous_n=n));acc+=rho*rho
    add("residual-acf","Residual autocorrelations","robustness",residuals,"lag",["ACF","lower","upper"],"correlation",["frequency"],series="frequency",source_rows=acf,default={"frequency":"Daily"},note="Longest uninterrupted source-slot run. The pointwise 95% limits use Bartlett’s approximation, as in the original plot.")
    for key,field,unit in [("storage","storage_fill_pct","% of working capacity"),("lng","sendOut_gwh_day","GWh/day"),("capacity","dtrs_gwh_day","GWh/day"),("hdd","HDD_Europe_PopWeighted","degree-days/day"),("hdd-anomaly","HDD_Anomaly","degree-days/day"),("wind","Wind_Main_GWh","GWh/day"),("hydro","Hydro_Main_B11_GWh","GWh/day")]:
        add("seasonal-"+key,"Pre-war monthly reference · "+key,"eda",eda/("seasonal_"+field+".csv"),"Date","mean",unit,note="Calendar-month reference over 2018–2021. Count is the number of available observations.",group="Physical seasonality")
    weekly_source=current/"07_Weekly_Adjustment_Model"/"weekly_model_data.csv"
    weeks=rows(weekly_source)
    # Compare each week in 2022 with the same ISO week in 2018–2021
    reference=defaultdict(list)
    for r in weeks:
        if "2018"<=r["Date"][:4]<="2021" and r["StorageFill"] is not None:reference[r["ISOWeek"]].append(r["StorageFill"])
    storage=[]
    for r in weeks:
        if r["Date"].startswith("2022-"):
            ref=mean(reference[r["ISOWeek"]])
            storage.append({"Date":r["Date"],"ISOWeek":r["ISOWeek"],"StorageFill":r["StorageFill"],"StorageFillReference":ref,"StorageGap":r["StorageFill"]-ref,"Reference weeks":len(reference[r["ISOWeek"]])})
    assert len(storage)==52 and round(min(r["StorageGap"] for r in storage),2)==-20.16 and round(max(r["StorageGap"] for r in storage),2)==11.24
    add("storage-reference","Storage filling against the 2018–2021 reference","eda",weekly_source,"ISOWeek",["StorageFill","StorageFillReference"],"% of working capacity",source_rows=storage,group="Physical seasonality",note="For this descriptive figure the reference averages the weekly filling observations whose Monday falls in 2018–2021, by ISO week. The 2022 gap spans −20.16 to +11.24 percentage points. The fitted weekly regression retains its original estimation reference.")
    physical_file=prep/"physical_daily.csv"
    for code,field,label in [("wind","Wind_Main_GWh","Wind generation"),("hydro","Hydro_Main_B11_GWh","B11 hydropower")]:
        monthly=defaultdict(list)
        for r in rows(physical_file):
            if isinstance(r[field],(int,float)):monthly[(r["Date"][:4],int(r["Date"][5:7]))].append(r[field])
        profile=[{"Year":year,"Month":month,"Mean":mean(values),"Available":len(values)} for (year,month),values in sorted(monthly.items())]
        add("profile-"+code,label+" by year and calendar month","eda",physical_file,"Month","Mean","GWh/day",["Year"],series="Year",source_rows=profile,group="Physical seasonality",note="Within-year monthly mean of available daily generation. The table gives the number of contributing days.")
    prepaths=[];indices=[]
    for pair in ["TTF_HenryHub","TTF_NBP","TTF_JKM","Brent_WTI"]:
        p=base/"04_Benchmark_Comparisons"/(pair+"_paths.csv");prepaths.append(p)
        records=[r for r in rows(p) if -30<=r["EventTime"]<=-1]
        # Index each pair to the first date with both closes
        ref=next(r for r in records if r["Close_target"] is not None and r["Close_benchmark"] is not None)
        for r in records:
            def index(key):return None if r[key] is None else 100*r[key]/ref[key]
            indices.append({"pair":pair,"Date":r["Date"],"EventTime":r["EventTime"],"Target":index("Close_target"),"Comparator":index("Close_benchmark"),"Reference date":ref["Date"]})
    add("pretrend-prices","Indexed pre-event closes","did",prepaths,"EventTime",["Target","Comparator"],"first matched close = 100",["pair"],default={"pair":"TTF_HenryHub"},source_rows=indices,note="Each pair uses its own first matched pre-event close as the index base, following the DiD notebook.")
    scores=f/"mean_scores.csv"
    baseline=annual_scores(rows(scores))
    add("annual-baseline","Annual out-of-sample R² with and without news","mean-forecasting",scores,"period","OOS_R2","out-of-sample R²",["model","variant"],series="Specification",facet_by="model",source_rows=baseline,note="Each model uses the same annual evaluation dates. R² is relative to the recursive historical mean; RMSE and MAE are in log percentage points.")
    for group,folder in [("daily",current/"06_Daily_TTF_Regression"),("weekly",current/"07_Weekly_Adjustment_Model")]:
        for suffix,desc in [("influence","Influential observations"),("VIF","Variance inflation factors"),("specification_check","Functional-form diagnostics")]:
            p=folder/(group+"_main_"+suffix+".csv")
            if p.exists():add(group+"-"+SLUG(suffix),group.title()+" · "+desc,"robustness",p,group="Regression diagnostics")
    for name in ["annual_loss_comparisons","paired_daily_scores","forecast_chronology"]:
        p=current/"11_Forecast_Uncertainty"/(name+".csv")
        if name=="paired_daily_scores":
            scores_by_day=rows(p)
            # Convert the target to log percentage points to match the interval scores
            for record in scores_by_day: record["Target"]*=100
            values=[k for k in scores_by_day[0] if k not in ("Date","OriginDate","FeatureDate","SessionSlot")]
            add(SLUG(name),"Paired daily interval scores","quantile-forecasting",p,unit=LOG,source_rows=scores_by_day,units=dict.fromkeys(values,LOG),group="Forecast inference",note="The realised return, interval bounds, widths, miss distances and score differences are all in log percentage points.")
        else:
            add(SLUG(name),name.replace("_"," ").capitalize(),"quantile-forecasting",p,group="Forecast inference")
    grid=f/"validation_grid_scores.csv"
    full=forecast_rows(rows(grid))
    for model in sorted({str(r.get("model")) for r in full}):
        rr=[r for r in full if str(r.get("model"))==model]
        add("grid-"+SLUG(model),"Validation grid · "+model,"quantile-forecasting" if model=="QRF" else "mean-forecasting",grid,source_rows=rr,facet=[k for k in ["variant","month"] if k in rr[0]],group="Tuning and selection")
    # Read the original EDA tables based on consecutive provider rows
    edadir=nb.parents[2]/"EDA"/"Master_Thesis_EDA_Notebooks"
    codes=["ttf","henryhub","nbp","jkm","brent","wti","storage","lng","hdd","wind","hydro","hdd-anomaly"]
    fields=["Close"]*6+["storage_fill_pct","sendOut_gwh_day","HDD_Europe_PopWeighted","Wind_Main_GWh","Hydro_Main_B11_GWh","HDD_Anomaly"]
    audit=[]
    for i,code in enumerate(codes):
        path=next(edadir.glob(f"{i+1:02d}_*.ipynb"))

        doc=json.loads(path.read_text(encoding="utf-8-sig"));cells=doc["cells"]
        annual_cell=next((c for c in cells if "display(annual)" in "".join(c["source"])),None)
        annual=None if not annual_cell else html_table("".join(annual_cell["outputs"][0]["data"]["text/html"]))
        source=prep/(["TTF","HenryHub","NBP","JKM","Brent","WTI"][i]+"_audited.csv") if i<6 else prep/"physical_daily.csv"
        byyear=defaultdict(list)
        for record in rows(source):
            a=record.get(fields[i])
            if isinstance(a,(int,float)):byyear[record["Date"][:4]].append(a)
        # Check all seven annual means before using the saved tables
        checkkey="Mean_Close" if i<6 else "Mean"
        agrees=bool(annual) and all(y in byyear and any(str(r.get("Index"))==y and r.get(checkkey) is not None and abs(mean(byyear[y])-float(r[checkkey]))<.00001 for r in annual) for y in [str(y) for y in range(2018,2025)])
        audit.append({"dataset":code,"archivedNotebook":path.name,"sha256":hashlib.sha256(path.read_bytes()).hexdigest(),"annualMeansMatchFinalSeries":agrees,"declaredAnnualMeanColumn":checkkey})
        if not agrees:continue
        for ci,cell in enumerate(cells):
            source_lines="".join(cell["source"]).splitlines()
            display_lines=[re.sub(r"^display\(|\)$","",s.strip()) for s in source_lines if s.strip().startswith("display(")]
            exhibits=[o for o in cell.get("outputs",[]) if "text/html" in o.get("data",{})]
            for oi,o in enumerate(exhibits):
                dd=html_table("".join(o["data"]["text/html"]))
                if not dd or ci<9:continue
                label=display_lines[oi] if oi<len(display_lines) else "Notebook table"
                for regex,friendly in [(r"^df.*head","First observations"),(r"^df.*tail","Last observations"),("descriptive_table","Descriptive statistics"),("annual","Annual comparisons"),("monthly.*tail","Final twelve monthly observations"),("month","Calendar-month patterns"),("period_summary","Period comparisons"),("event_window","Ordinary returns by event window"),("top_changes","Largest changes"),("normality","Distribution diagnostics"),("stationarity","Stationarity diagnostics"),("ljung_box","Residual dependence checks"),("missing_runs","Missing-observation runs"),("reference_table","Seasonal reference"),("weekly.*head","First weekly aggregates"),("weekly.*tail","Last weekly aggregates")]:
                    if re.search(regex,label,re.I):label=friendly;break
                else:continue
                sample = "Saved descriptive analysis of the physical source observations."
                if i < 6:
                    sample = ("The notebook uses consecutive provider rows. Tables 4.2 and 4.3 apply the thesis trading-interval screen. "
                              "Weekly period counts use the ending week to assign the period.")
                    if code == "jkm":
                        sample += " JKM skewness is −1.835 across 1,760 provider-row returns and +1.757 across 1,695 thesis-eligible returns."
                    if code == "ttf" and label == "Period comparisons":
                        sample += " The notebook includes 148 post-invasion weekly changes. The thesis requires both contributing weeks to be wholly post-invasion and retains 147."
                elif code == "wind":
                    sample += (" Wind observations cover 348 complete weeks. Filling 93 missing days with the median of observed days "
                               "in the same year and month gives 365 complete weeks for the weekly series only. The post-invasion "
                               "regression uses 147 weeks, from the week beginning 7 March 2022 to the week beginning 23 December 2024.")
                if label == "Residual dependence checks":
                    label = "Serial dependence in the input series"
                    sample += " These Ljung–Box tests use the named input series. Fitted-regression residual tests are reported in Table 7.2."
                add(f"nb-{code}-{ci}-{oi}",label+" · "+code.upper(),"eda",path,group="Notebook · "+code,source_rows=dd,
                    kind="Saved notebook EDA · provider-row sample" if i < 6 else "Saved notebook EDA · physical observations",note=sample)
    save(META/"eda-notebooks.json",audit)
    archive=next(edadir.glob("13*.zip"))
    with zipfile.ZipFile(archive) as z:
        inputs={Path(p).name:p for p in z.namelist() if p.startswith("data/") and Path(p).name in NEWS_FILES}
        # Check both the daily and weekly news files against the Azure copies
        aligned=inputs.keys()==NEWS_FILES and all(hashlib.sha256(z.read(p)).hexdigest()==raw[name]["sha256"] for name,p in inputs.items())
        if aligned:
            for name in z.namelist():
                if not name.startswith("outputs/tables/") or not name.endswith(".csv") or "provenance" in name:continue
                import csv
                rr=[{k:scalar(v) for k,v in row.items()} for row in csv.DictReader(io.StringIO(z.read(name).decode("utf-8-sig"))) if row.get("series")=="AllMedia"]
                if rr:add("nb-news-"+SLUG(Path(name).stem),Path(name).stem.replace("_"," ").capitalize()+" · GDELT","eda",archive,group="Notebook · news",source_rows=rr,kind="Saved notebook EDA · news sources",note="Saved GDELT EDA output. Both archived conflict-news CSVs match the linked Azure files byte for byte.")
