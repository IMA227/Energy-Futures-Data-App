"""Prepare display units and recover linear quantiles from the saved model outputs."""
import json
import math


MODEL_NAMES = {"ElasticNet": "Elastic Net", "RandomForest": "Random Forest", "OLS": "OLS"}
NEWS_NAMES = {"NoNews": "No news", "AllMediaNews": "With news"}


def forecast_rows(records):
    """Retain the shared benchmarks and both baseline news specifications."""
    return [row for row in records if row["variant"] == "Common" or row["variant"] in NEWS_NAMES]


def annual_scores(records):
    """Figure 7.2 compares the three fitted families on common annual dates."""
    return [
        dict(row, RMSE=100 * row["RMSE"], MAE=100 * row["MAE"],
             Specification=f"{MODEL_NAMES[row['model']]} · {NEWS_NAMES[row['variant']]}")
        for row in records
        if row["period"] != "All" and row["model"] in MODEL_NAMES and row["variant"] in NEWS_NAMES
    ]


def attach_raw_quantiles(issued, diagnostics):
    """Match by target date, model inputs and news variant; verify the saved scoring order."""
    keys = ("generation_inputs", "variant", "Date")
    def key(row):
        return tuple(row[col] for col in keys)
    audit = {key(row): row for row in diagnostics}
    if len(audit) != len(diagnostics) or {key(row) for row in issued} != set(audit) or len(issued) != len(audit):
        raise ValueError("Linear quantile forecasts and convergence records must match one-to-one.")
    for row in issued:
        source = audit[key(row)]
        raw = json.loads(source["raw_quantiles"])
        if row["OriginDate"] != source["OriginDate"] or row["SessionSlot"] != source["SessionSlot"]:
            raise ValueError(f"Misaligned forecast origin for {key(row)}")
        # Check that scoring used the three quantiles in ascending order
        scored = [row[f"q{tau}"] for tau in (10, 50, 90)]
        if len(raw) != 3 or not all(math.isclose(a, b, rel_tol=1e-10, abs_tol=1e-12) for a, b in zip(sorted(raw), scored)):
            raise ValueError(f"Scored bounds disagree with archived raw quantiles for {key(row)}")
        crossed = raw != sorted(raw)
        if crossed != (str(source["linear_quantile_crossing"]).lower() == "true"):
            raise ValueError(f"Crossing flag disagrees with archived quantiles for {key(row)}")
        row.update(zip(("Raw 10th percentile", "Raw median", "Raw 90th percentile"), raw))
        row["Raw quantiles crossed"] = "Yes" if crossed else "No"
    return issued
