"""Published event, comparison and uncertainty views from the archived return ledgers."""
import math
from collections import defaultdict

LOG = "log percentage points"
PAIRS = ("TTF_HenryHub", "TTF_NBP", "TTF_JKM", "Brent_WTI")
WINDOWS = {"pre_30": (-30, -1), "around_7": (-7, 7), "post_7": (0, 7), "post_30": (0, 30)}
GAIN_NOTE = ("The compounded abnormal gain (%) equals 100 × (exp(CAR / 100) − 1) for a CAR in log percentage points. "
             "It adjusts for the normal return. The observed price change uses the two closing prices directly.")


def inference_rows(records, estimate="estimate_log_pp"):
    """Use one return scale throughout each row, including bootstrap and HAC uncertainty."""
    scaled = {
        "estimate": estimate, "CI_low": "CI_low_log_pp", "CI_high": "CI_high_log_pp",
        "HAC_SE": "HAC_SE_log_pp", "normal_mean": "normal_mean_log_pp",
        "bootstrap_null_CI_low": "Bootstrap null lower limit (log pp)",
        "bootstrap_null_CI_high": "Bootstrap null upper limit (log pp)",
    }
    out = []
    for source in records:
        row = dict(source)
        if "CAR" in row:
            row.pop("CAR")  # Drop the decimal copy and keep CAR_log_pp
        for field, label in scaled.items():
            if field not in row:
                continue
            raw = row.pop(field)
            value = None if raw is None else 100 * raw
            if label in row and value is not None and not math.isclose(value, row[label], abs_tol=1e-10):
                raise ValueError(f"{field} disagrees with {label} in source record")
            row[label] = value
        out.append(row)
    return out


def inferred_units(estimate="estimate_log_pp"):
    return {estimate: LOG, "CI_low_log_pp": LOG, "CI_high_log_pp": LOG, "HAC_SE_log_pp": LOG,
            "normal_mean_log_pp": "log percentage points per return interval",
            "p_two_sided": "probability"}


def car_units():
    return {**inferred_units("CAR_log_pp"), "compounded_percent": "%",
            "Bootstrap null lower limit (log pp)": LOG, "Bootstrap null upper limit (log pp)": LOG}


def event_estimates(add, rows, base, nb):
    event = base / "03_Event_Study"
    bench = base / "04_Benchmark_Comparisons"
    car_file, pair_file = event / "CAR_results.csv", bench / "benchmark_results.csv"
    cars = inference_rows(rows(car_file), "CAR_log_pp")
    add("event-estimates", "Event windows and market-level CARs", "event-study", car_file,
        "market", "CAR_log_pp", LOG, ["estimation", "window"], chart="bar",
        default={"estimation": "main", "window": "post_7"}, source_rows=cars,
        units=car_units(), note=GAIN_NOTE)
    short = sorted((r for r in cars if r["market"] == "TTF" and r["window"] == "post_7"
                    and r["estimation"] in {"short_180", "short_120"}), key=lambda r:r["estimation_start_event_time"])
    add("short-references", "Shorter TTF estimation windows", "robustness", car_file,
        "estimation", ["CAR_log_pp", "CI_low_log_pp", "CI_high_log_pp"], LOG,
        source_rows=short, units=car_units(), chart="bar", kind="Reported sensitivity analysis",
        note="Table D.1, Panel A. Both references end at session −31. The event covers sessions 0 to +7 with a three-session HAC bandwidth. " + GAIN_NOTE)
    add("pair-estimates", "Pairwise direct and centred estimates", "benchmarks", pair_file, "pair",
        "log_pp", LOG, ["estimation", "window", "measure"], chart="bar",
        source_rows=inference_rows(rows(pair_file), "log_pp"), units=inferred_units("log_pp"),
        default={"estimation":"main","window":"post_7","measure":"centred_CBR"},
        note="Matched differences, HAC standard errors and confidence limits are in log percentage points. Select a shorter reference to see the reported pairwise sensitivity.")
    joint = bench / "H2_H3_H4_estimation_window_comparison.csv"
    proj = nb / "Targeted_Validation_20261113/analysis/H3_H4_joint_projection.csv"
    bounds = {(r["hypothesis"],r["reference"]):r for r in rows(proj) if r["bandwidth"]==3}
    contrasts = inference_rows(rows(joint))
    for r in contrasts:
        h, ref = r["hypothesis"],r["estimation"]
        if h in {"H3", "H4"}:
            # Match H3 by reference period and H4 by hypothesis alone
            match = next(b for (bh,br),b in bounds.items() if bh==h and (h=="H4" or br==ref))
            if not math.isclose(match["contrast_log_pp"],r["estimate_log_pp"],abs_tol=1e-8):
                raise ValueError("Joint estimates differ across the evidence and projection archives")
            r.update(CI_low_log_pp=match["CI_low_log_pp"],CI_high_log_pp=match["CI_high_log_pp"],
                     HAC_bandwidth_sessions=3, inference="Joint 95% projection interval")
        display = {"main":"original reference","long_396":"longer reference","not_applicable":"reference independent"}[ref]
        r["Hypothesis and reference"] = f"{h} · {display}"
    add("joint-contrasts","H2, H3 and H4 on their prescribed samples","benchmarks",[joint,proj],
        "Hypothesis and reference",["estimate_log_pp","CI_low_log_pp","CI_high_log_pp"],LOG,["hypothesis"],
        chart="bar",source_rows=contrasts,units=inferred_units(),
        note="H2 uses paired HAC inference. H3 and H4 use joint projection intervals at bandwidth three. H4 uses direct differentials and has one reference-independent estimate.")
    for label,folder in [("H1",event),("H2",bench)]:
        file=folder/(label+"_HAC_estimation_window_comparison.csv")
        add("hac-"+label.lower(),label+" confidence intervals by HAC bandwidth","robustness",file,
            "HAC_bandwidth_sessions",["estimate_log_pp","CI_low_log_pp","CI_high_log_pp"],LOG,
            ["estimation","HAC_bandwidth_sessions"],default={"estimation":"main"},source_rows=inference_rows(rows(file)),
            units=inferred_units(),kind="Reported sensitivity analysis",
            note="Points show the estimate and whiskers show its two-sided 95% HAC interval. Each bandwidth uses the same point estimate within a reference sample.")
    roll=base/"12_CME_TTF_Contract_Sensitivity/HAC_roll_sensitivity.csv"
    contracts=inference_rows(rows(roll))
    for r in contracts:
        r["Contract treatment"]=r.pop("variant")
        r["Treatment and bandwidth"]=f'{r["Contract treatment"]} · q = {r["HAC_bandwidth_sessions"]}'
    add("roll-returns","Single-roll and fixed-April sensitivities","robustness",roll,"metric",
        ["estimate_log_pp","CI_low_log_pp","CI_high_log_pp"],LOG,["Contract treatment","HAC_bandwidth_sessions"],
        series="Treatment and bandwidth", default={"HAC_bandwidth_sessions":"3"},source_rows=contracts,
        units={**inferred_units(), "compounded_percent": "%"},chart="bar",kind="Reported sensitivity analysis",
        note="Table 6.7 uses three-session Bartlett HAC intervals. For H1, the compounded abnormal gain adjusts the TTF return "
             "for its historical mean (Table D.4). For each market pair, compounding the centred gap gives a relative gain.")


def event_figures(add, rows, base, hist):
    event=base/"03_Event_Study"
    bench=base/"04_Benchmark_Comparisons"
    cal_file=event/"event_window_calendar.csv"
    ref_file=event/"estimation_window_baselines.csv"
    # Compare the planned sessions with the eligible returns in each window
    calendar=[]
    for r in rows(ref_file):
        calendar.append(dict(market=r["market"],estimation=r["estimation"],window="Estimation",
                             source_first=r["estimation_first"],source_last=r["estimation_last"],
                             nominal_n=r["nominal_estimation_n"],valid_n=r["n_estimation"],
                             first_slot=r["estimation_start_event_time"],last_slot=r["estimation_end_event_time"]))
    for r in rows(cal_file):
        first,last=WINDOWS[r["window"]]
        calendar.append(dict(r,first_slot=first,last_slot=last))
    add("event-calendar","Event windows and eligible intervals","event-study",[ref_file,cal_file],"window",
        ["nominal_n","valid_n"],"sessions",["market","estimation"],chart="bar",source_rows=calendar,
        default={"market":"TTF","estimation":"main"},
        note="Source session 0 is 24 February 2022. The table gives both endpoints, the planned sessions and the eligible returns for each window.")
    add("ttf-window-timeline","TTF estimation and event-window timeline","event-study",[ref_file,cal_file],
        "window","valid_n","source sessions",source_rows=[r for r in calendar if r["market"]=="TTF" and r["estimation"]=="main"],
        note="Source-session endpoints are inclusive. Labels give eligible / planned returns. The dotted line marks the invasion on 24 February 2022.")
    paths=[event/"TTF_event_paths.csv",event/"TTF_event_paths_long_396.csv"]
    ledger=[]
    for ref, file in zip(["Original","Longer"],paths):
        for r in rows(file):
            entry={k:r[k] for k in ("Date","EventTime","PreviousDate","ReturnValid")}
            entry["reference"]=ref
            for col in ("AR","AR_CI_low","AR_CI_high","CAR_from_event0"):
                entry[col]=None if r[col] is None else 100*r[col]
            ledger.append(entry)
    add("ttf-ar-references","TTF daily abnormal returns by reference","event-study",paths,
        "EventTime","AR",LOG,["reference"],series="reference",source_rows=ledger,
        note="Both references use the original source-session axis. Shading gives the approximate 95% intervals for individual abnormal returns.")
    add("ttf-car-references","TTF cumulative abnormal returns by reference","event-study",paths,
        "EventTime","CAR_from_event0",LOG,["reference"],series="reference",source_rows=[r for r in ledger if r["EventTime"]>=0],
        note="Cumulative abnormal returns start at session 0. Original and longer references use the same event returns.")
    pair_files=[bench/f"{p}_paths.csv" for p in PAIRS]
    direct=[]
    for p,file in zip(PAIRS,pair_files):
        for r in rows(file):
            if not -30<=r["EventTime"]<=30:continue
            direct.append(dict(pair=p,Date=r["Date"],PreviousDate=r["PreviousDate"],EventTime=r["EventTime"],
                               BR=None if r["BR"] is None else 100*r["BR"],
                               direct_cumulative_from_event0=None if r["direct_cumulative_from_event0"] is None else 100*r["direct_cumulative_from_event0"]))
    for key,title,x,source in [
        ("pair-direct-daily","Direct daily difference by source session","BR",direct),
        ("pair-direct-cumulative","Direct cumulative difference from the invasion","direct_cumulative_from_event0",[r for r in direct if r["EventTime"]>=0]),
    ]:
        add(key,title,"benchmarks",pair_files,"EventTime",x,LOG,["pair"],series="pair",source_rows=source,
            default={"pair":"TTF_HenryHub"},note="Returns use identical start and end dates in both markets. Session 0 is the invasion date.")
    # Leave gaps where the two markets have no matched return
    pre_files=[base/"05_Supporting_DiD"/f"{p}_pretrend_sample.csv" for p in PAIRS]
    pre=[]
    for p,sample,file in zip(PAIRS,pre_files,pair_files):
        valid={r["slot"]:r for r in rows(sample)}
        for r in rows(file):
            slot=r["EventTime"]
            if -30<=slot<=-1:
                value=valid.get(slot,{}).get("BR")
                pre.append(dict(pair=p,Date=r["Date"],EventTime=slot,BR=None if value is None else 100*value,
                                Eligibility="No matched return" if value is None else "Matched interval"))
    add("pretrend-path","Matched return gap before the invasion","did",pre_files+pair_files,
        "EventTime","BR","log pp per session",["pair"],series="pair",default={"pair":"TTF_HenryHub"},source_rows=pre,
        note="Unmatched target sessions remain gaps. The pre-event graph shows the observed matched returns; the pretrend regression is available as a separate result.")
    histogram(add, rows, hist)


def histogram(add, rows, hist):
    file=hist/"historical_windows.csv"
    summary=hist/"historical_summary.csv"
    # Compare absolute values so both tails count towards the total
    events={r["hypothesis"]:abs(r["normalised_statistic"]) for r in rows(summary)}
    eligible=[r for r in rows(file) if r["normalised_status"]=="eligible"]
    width=0.4
    largest=max([abs(r["normalised_statistic"]) for r in eligible]+list(events.values()))
    bins=math.ceil((largest+0.15)/width)
    buckets=defaultdict(list)
    for r in eligible:
        value=abs(r["normalised_statistic"]); i=min(bins-1,math.floor(value/width))
        buckets[r["hypothesis"],i].append((value,r["event_end"]))
    distribution=[]
    for h in ["H1","H2"]:
        obs=events[h]
        for i in range(bins):
            bucket=buckets[h,i];tail=sorted((v,d) for v,d in bucket if v>=obs)
            distribution.append(dict(hypothesis=h,lower=round(i*width,1),upper=round((i+1)*width,1),bin=f"{i*width:.1f}–{(i+1)*width:.1f}",
                                     count=len(bucket),event_statistic=obs,event_bin="Yes" if i==math.floor(obs/width) else "No",
                                     exceeding_windows=len(tail),exceeding_statistics=", ".join(str(v) for v,d in tail),
                                     exceeding_window_ends=", ".join(d for v,d in tail)))
    add("historical-distribution","Historical distribution of absolute normalised statistics","robustness",[file,summary],
        "bin","count","eligible eight-session windows",["hypothesis"],series="hypothesis",chart="bar",source_rows=distribution,
        default={"hypothesis":"H1"},note="The dashed marker shows the observed absolute statistic. Seven of 612 scaled TTF windows reached it across three overlapping episodes, compared with zero of 555 matched TTF minus Henry Hub windows. These counts describe the historical sample. Overlap and the non-random event date preclude a permutation p-value.")
