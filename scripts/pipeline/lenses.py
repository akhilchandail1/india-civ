"""Lens definitions and per-hex values. District values are mixed into hexes as ratios of
area-weighted numerators and denominators (equivalent to population weighting)."""
import numpy as np

GROUPS = [("people", "People"), ("prosperity", "Prosperity"), ("knowledge", "Knowledge"),
          ("life", "Daily life"), ("faith", "Faith"), ("hazards", "Hazards"), ("land", "Land")]

RAMPS = {
    "people": ["#1b1035", "#3b1f6b", "#7a2f8f", "#c2477a", "#f08a5d", "#fde3a7"],
    "good": ["#3a0f0f", "#7f2b1f", "#c8642a", "#e8b04a", "#c9e27a", "#5fcf8a"],
    "bad": ["#0f2d3a", "#1f5f7f", "#2aa0c8", "#e8d44a", "#e88a3a", "#c8342a"],
    "neutral": ["#102a43", "#1f4e79", "#3f7fb5", "#7fb8d8", "#c8e3ef", "#ffffff"],
    "green": ["#2b2213", "#5c4a1e", "#8a7a2a", "#7fa83a", "#3f8f3a", "#1f5f2a"],
    "rain": ["#5c3b12", "#a8742a", "#e3c26a", "#9fd0a0", "#3f9fbf", "#1f4fa0"],
    "heat": ["#2a3f8f", "#4f8fcf", "#9fd0cf", "#f2e08a", "#f0943a", "#c8342a"],
}

CENSUS = "census2011"
NFHS = "nfhs5"

# id, group, name, emoji, unit, format, scale, higher_is, ramp, source, numerator, denominator, multiplier, description
DISTRICT_LENSES = [
    ("density", "people", "Population", "👥", "people / km²", "int", "log", "neutral", "people", CENSUS,
     "pop", "_area", 1.0, "Residents per km² (Census 2011). Each district's population is spread over its hexes in proportion to how much of the district each hex covers."),
    ("sex_ratio", "people", "Sex ratio", "⚖️", "females per 1,000 males", "int", "linear", "neutral", "neutral", CENSUS,
     "female", "male", 1000.0, "Females per 1,000 males (Census 2011)."),
    ("urban", "people", "Urban", "🏙️", "share of households in towns", "pct", "linear", "neutral", "people", CENSUS,
     "urban_hh", "households", 100.0, "Share of households living in statutory or census towns (Census 2011)."),
    ("tribes", "people", "Scheduled Tribes", "🪶", "share of residents", "pct", "linear", "neutral", "people", CENSUS,
     "st", "pop", 100.0, "Share of residents belonging to Scheduled Tribes (Census 2011)."),
    ("gdp_pc", "prosperity", "Income", "₹", "GDP per person, ₹ (modelled)", "inr", "log", "good", "good", "rbi_hsis",
     "gdp", "pop2011", 1.0, "MODELLED. India publishes no complete set of district GDPs. Each state's official GSVA (RBI Handbook 2024-25, mostly 2023-24) is split over its districts by their share of the state's Census 2011 workers in agriculture, industry and services, then divided by the district's 2011 population. Read it as relative, not exact."),
    ("cars", "prosperity", "Car owners", "🚗", "households owning a car, jeep or van", "pct", "linear", "good", "good", CENSUS,
     "hh_car", "households", 100.0, "Share of households with a car, jeep or van (Census 2011 houselisting)."),
    ("electricity", "prosperity", "Electricity", "💡", "households lit by electricity", "pct", "linear", "good", "good", CENSUS,
     "hh_electric", "households", 100.0, "Share of households whose main source of lighting is electricity (Census 2011). Coverage has grown greatly since."),
    ("literacy", "knowledge", "Literacy", "📖", "literates per 100 residents (all ages)", "pct", "linear", "good", "good", CENSUS,
     "literate", "pop", 100.0, "Literates per 100 residents of all ages (Census 2011). The official literacy rate (74%) excludes children under 7; this crude rate is lower."),
    ("graduates", "knowledge", "Degrees", "🎓", "graduates per 100 residents", "pct", "linear", "good", "good", CENSUS,
     "graduates", "edu_total", 100.0, "People whose highest education is graduate level or above, per 100 residents counted in the education table (Census 2011)."),
    ("internet", "knowledge", "Internet", "📶", "households with internet", "pct", "log", "good", "good", CENSUS,
     "hh_internet", "households", 100.0, "Share of households with an internet connection (Census 2011, before mobile data spread). A 2011 snapshot."),
    ("latrine", "life", "Toilets", "🚿", "households with a latrine on the premises", "pct", "linear", "good", "good", CENSUS,
     "hh_latrine", "households", 100.0, "Share of households with a latrine within the premises (Census 2011). The NFHS-5 improved-sanitation share (2019-21) is in the Explorer."),
    ("lpg", "life", "Clean cooking", "🔥", "households cooking with LPG/PNG", "pct", "linear", "good", "good", CENSUS,
     "hh_lpg", "households", 100.0, "Share of households using LPG or piped gas for cooking (Census 2011)."),
]

NFHS_LENS = ("wellbeing", "life", "Wellbeing", "❤️", "index (100 = average district)", "float", "linear", "good", "good", NFHS,
             "Health and wellbeing index standing in for Civ's Amenities, from NFHS-5 (2019-21) district fact sheets: 100 + 10 × the mean z-score of institutional births, full child vaccination and health insurance, minus stunting, child anaemia and women's anaemia. Districts carved out after 2011 are matched by name; unmatched 2011 districts are blank.")


def mix(district_vals, weights_by_cell, n):
    """weights_by_cell: list over cells of [(district_index, area_km2)]."""
    out = np.full(n, np.nan)
    for i, ws in enumerate(weights_by_cell):
        if not ws:
            continue
        s, a = 0.0, 0.0
        for j, w in ws:
            v = district_vals[j]
            if v is None or np.isnan(v):
                continue
            s += v * w
            a += w
        if a > 0:
            out[i] = s / a
    return out


def ratio_mix(num, den, weights_by_cell, n):
    out = np.full(n, np.nan)
    for i, ws in enumerate(weights_by_cell):
        if not ws:
            continue
        # A district counts only if both parts exist; a missing value must not read as zero.
        have = [(j, f) for j, f in ws if num[j] is not None and den[j] is not None]
        s = sum(num[j] * f for j, f in have)
        d = sum(den[j] * f for j, f in have)
        if d > 0:
            out[i] = s / d
    return out


def domain(vals):
    v = vals[np.isfinite(vals)]
    if not len(v):
        return [0, 1]
    return [float(np.percentile(v, 2)), float(np.percentile(v, 98))]


def wellbeing(rows):
    goods = ["institutional_births", "vaccinated", "insured"]
    bads = ["stunted", "child_anaemia", "women_anaemia"]
    cols = {k: np.array([r["nfhs"][k] if r["nfhs"] and r["nfhs"].get(k) is not None else np.nan for r in rows])
            for k in goods + bads}
    z = []
    for k in goods + bads:
        c = cols[k]
        zz = (c - np.nanmean(c)) / np.nanstd(c)
        z.append(zz if k in goods else -zz)
    z = np.array(z)
    ok = np.isfinite(z).all(axis=0)
    out = np.where(ok, 100 + 10 * np.nanmean(z, axis=0), np.nan)
    return out
