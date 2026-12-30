"""Package the final Figure 6.2 and Welch outputs without recomputing estimates."""
import gzip
import json

from build_catalog import META, digest, release, save
from build_release import rows


def inference_comparison(results):
    """Align the verified original-reference outputs by procedure, without refitting."""
    by_id = {r["id"]: r for r in results}
    sources = []
    def records(key):
        result = by_id[key]
        ref = result["blob"]
        raw = gzip.decompress((META / "releases" / ref["file"]).read_bytes())
        if digest(raw) != ref["sha256"]:
            raise ValueError(f"Checksum mismatch: {ref['file']}")
        payload = json.loads(raw)
        sources.extend(result["sources"])
        return [dict(zip(payload["columns"], row)) for row in payload["rows"]]

    fields = ["hypothesis", "procedure", "reference_n", "event_n", "estimate_log_pp",
              "se_log_pp", "df", "CI_low_log_pp", "CI_high_log_pp", "p_two_sided"]
    # Compare HAC and Welch intervals on the same eight event sessions
    welch = {r["hypothesis"]: r for r in records("welch-event")}
    observations = []
    for hypothesis in ("H1", "H2"):
        hac = [r for r in records("hac-" + hypothesis.lower()) if r["estimation"] == "main"]
        for r in sorted(hac, key=lambda row: row["HAC_bandwidth_sessions"]):
            observations.append([hypothesis, "HAC " + str(r["HAC_bandwidth_sessions"]),
                                 r["n_estimation"], r["n_event"], r["estimate_log_pp"],
                                 r["HAC_SE_log_pp"], None, r["CI_low_log_pp"], r["CI_high_log_pp"],
                                 r["p_two_sided"]])
        r = welch[hypothesis]
        observations.append([hypothesis, "Welch", r["reference_n"], r["event_n"], r["estimate_log_pp"],
                             r["se_log_pp"], r["df"], r["ci95_low_log_pp"], r["ci95_high_log_pp"], r["p_two_sided"]])
    key = "inference-comparison"
    return {
        "id": key, "title": "HAC and Welch–Satterthwaite confidence intervals",
        "tab": "robustness", "group": "Statistical inference", "unit": "log percentage points",
        "units": {**{field: "log percentage points" for field in fields if field.endswith("_log_pp")},
                  "p_two_sided": "probability", "df": "degrees of freedom", "reference_n": "observations", "event_n": "observations"},
        "x": "procedure", "ys": ["estimate_log_pp", "CI_low_log_pp", "CI_high_log_pp"],
        "series": "hypothesis", "filters": ["hypothesis"], "default": {"hypothesis": "H1"},
        "chart": "scatter", "kind": "Reported sensitivity analysis", "count": len(observations),
        "note": "The same eight event observations give the same estimate under every procedure. Both Welch intervals include zero. The initial movements are economically large, but significance depends on the inference method. Welch allows unequal variances and uses estimated t degrees of freedom under independent, approximately normal observations. Serial dependence is outside its assumptions.",
        "verifiedOn": by_id["welch-event"]["verifiedOn"], "sources": sources,
        "blob": release(META / "releases", key, {"columns": fields, "rows": observations}),
    }


def review_collections(registered):
    unit = "log percentage points"
    definitions = [
        {
            "id": "ttf-hh-horizon",
            "filename": "TTF_HenryHub_horizon.csv",
            "title": "Direct and centred cumulative TTF–Henry Hub return differentials",
            "tab": "benchmarks",
            "x": "EventTime",
            "ys": ["direct_cumulative_log_pp", "centred_cumulative_log_pp"],
            "unit": unit,
            "units": {"daily_gap_log_pp": unit, "direct_cumulative_log_pp": unit,
                      "centred_cumulative_log_pp": unit, "reference_mean_log_pp": unit + " per matched interval",
                      "matched_count": "matched intervals", "reference_count": "matched intervals"},
            "note": "The original mean differential from 214 matched pre-event intervals is fixed across all horizons. Session 0 marks the invasion and +7 marks the primary endpoint. All 31 intervals through +30 match on both dates.",
            "kind": "Thesis result",
        },
        {
            "id": "welch-event",
            "filename": "welch_event_results.csv",
            "title": "H1 and H2 under unequal-variance, independent-observation inference",
            "tab": "robustness",
            "x": None,
            "ys": [],
            "unit": "Estimates, standard errors and confidence limits in log percentage points",
            "units": {**{field: unit for field in ("estimate_log_pp", "se_log_pp", "ci95_low_log_pp", "ci95_high_log_pp")},
                      "p_two_sided": "probability", "df": "degrees of freedom", "reference_n": "observations", "event_n": "observations"},
            "note": "Post-review Welch–Satterthwaite sensitivity check on the original samples. Two-sided intervals allow unequal variances and assume independent, approximately normal observations. They do not account for serial dependence.",
            "kind": "Reported sensitivity analysis",
        },
    ]
    outputs = []
    for definition in definitions:
        path = META / "review-inputs" / definition.pop("filename")
        observations = rows(path)
        fields = list(observations[0])
        payload = {"columns": fields, "rows": [[row[c] for c in fields] for row in observations]}
        outputs.append({
            **definition, "group": definition["title"], "series": None, "filters": [],
            "default": {}, "chart": "line", "count": len(observations), "verifiedOn": "2026-12-08",
            "sources": [{"path": "review-inputs/" + path.name, "sha256": digest(path.read_bytes())}],
            "blob": release(META / "releases", definition["id"], payload),
        })
    return [*outputs, inference_comparison([*registered, *outputs])]


if __name__ == "__main__":
    path = META / "results.json"
    original = json.loads(path.read_text(encoding="utf-8"))
    additions = review_collections(original)
    ids = {x["id"] for x in additions}
    save(path, [x for x in original if x["id"] not in ids] + additions)
