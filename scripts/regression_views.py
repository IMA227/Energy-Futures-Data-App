"""Translate published coefficients to the units used in Tables 7.1 and E.1–E.4."""

PERSISTENCE_TERMS = {"Return_lag1", "Y_L1"}
COEFFICIENT_FIELDS = ("coefficient", "HAC_SE", "CI_low", "CI_high")


def coefficient_records(records):
    unique = {}
    for rec in records:
        key = (rec["model"], rec["term"])
        if key in unique and unique[key] != rec:
            raise ValueError(f"Different fitted coefficients share a key: {key}")
        unique[key] = rec
    result = []
    for (model, term), rec in unique.items():
        persistence = term in PERSISTENCE_TERMS
        out = dict(rec)
        # Leave the lagged return slope unchanged as both returns scale by 100
        if not persistence:
            for field in COEFFICIENT_FIELDS:
                if out[field] is not None:
                    out[field] *= 100
        out["Coefficient unit"] = ("log pp per 1 log pp of lagged return (dimensionless slope)"
                                   if persistence else "log pp per model increment")
        if model == "weekly_common_no_seasonality":
            out["Specification detail"] = "One physical lag; month indicators omitted."
        elif model == "weekly_current_HDD_only":
            out["Specification detail"] = ("Only HDD enters in the current week. The other five physical indicators "
                                           "are lagged by one week. Table E.7 uses 135 common weeks, month effects "
                                           "and a four-week Bartlett HAC bandwidth.")
        elif model == "weekly_current_weather_generation":
            out["Specification detail"] = "Current-week HDD, wind and hydropower; other physical controls lagged."
        elif model == "weekly_main":
            out["Specification detail"] = "One-week lagged physical predictors and month indicators."
        result.append(out)
    return result
