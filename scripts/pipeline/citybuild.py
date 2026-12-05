"""cities.json: Census 2011 Class I towns/UAs with yields, Civ districts and citizens.

A city's economic figures come from the Census district(s) its urban agglomeration lies in
(urban and rural residents together: Census 2011 B-04 is not published here by urban area)."""
import math

import numpy as np

import common as C
import cities as CT
from census import INDUSTRIES, IND_IDS

# Civ district each industry group stands for, and the city badge it gives when it leads.
CIV = {
    "ict": ("Campus", "Tech city"),
    "finance_prof": ("Commercial Hub", "Finance city"),
    "manufacturing": ("Industrial Zone", "Factory city"),
    "household_industry": ("Artisan Quarter", "Artisan town"),
    "mining": ("Mine", "Mining town"),
    "trade": ("Bazaar", "Market town"),
    "transport": ("Transit Hub", "Transport hub"),
    "hospitality": ("Entertainment Complex", "Tourist town"),
    "government": ("Government Plaza", "Government town"),
    "edu_health": ("Academy", "College town"),
    "other_services": ("Theater Square", "Service city"),
    "construction": ("Neighborhood", "Boomtown"),
    "utilities": ("Dam", "Power town"),
    "livestock": ("Plantation & Fishery", "Plantation town"),
}
LQ_MIN, SHARE_MIN, MAX_DISTRICTS = 1.3, 0.015, 4

# Citizens: B-04 industry groups shown as figure types (each figure = an equal number of workers)
CITIZEN_TYPES = [
    ("farmers", "Farmers", ["cultivators", "farm_labour", "livestock"], "#6aa84f"),
    ("makers", "Makers & builders", ["mining", "household_industry", "manufacturing", "construction", "utilities"], "#e69138"),
    ("traders", "Traders & movers", ["trade", "transport", "hospitality"], "#f1c232"),
    ("knowledge", "Tech, finance & professionals", ["ict", "finance_prof"], "#3d85c6"),
    ("public", "Teachers, health & government", ["government", "edu_health"], "#8e7cc3"),
    ("services", "Other services", ["other_services"], "#c27ba0"),
]


def build_cities(grid, rows, ctx, infra, st_econ, snap):
    cs = CT.geocode(CT.parse_a04(), CT.load_geonames())
    code_row = {r["code"]: r for r in rows}
    nat_jobs = {i: sum(r["jobs"][i] for r in rows) for i in IND_IDS}
    nat_tot = sum(nat_jobs.values())
    out, skipped = [], []
    for c in cs:
        if "lat" not in c:
            skipped.append(c["census_name"])
            continue
        cell = snap(grid.cell_at_lonlat(c["lon"], c["lat"]))
        if cell is None:
            skipped.append(c["census_name"])
            continue
        members = CT.member_districts(c, rows)
        home = ctx["drow"][cell]
        if not members and home >= 0:
            members = [rows[home]["code"]]
        if not members:
            skipped.append(c["census_name"])
            continue
        ms = [code_row[m] for m in members]
        state = c["state"] or ms[0]["state"]
        jobs = {i: sum(m["jobs"][i] for m in ms) for i in IND_IDS}
        tot = sum(jobs.values()) or 1
        gdp = sum(m["gdp"] for m in ms if m.get("gdp")) or None
        dpop = sum(m["pop"] for m in ms)
        lq = {i: (jobs[i] / tot) / (nat_jobs[i] / nat_tot) if nat_jobs[i] else 0 for i in IND_IDS}
        civ = []
        for i, (dname, _) in CIV.items():
            if lq[i] >= LQ_MIN and jobs[i] / tot >= SHARE_MIN:
                civ.append({"industry": i, "district": dname, "lq": round(lq[i], 2), "share": round(jobs[i] / tot, 4),
                            "jobs": int(jobs[i])})
        civ.sort(key=lambda d: -d["lq"])
        civ = civ[:MAX_DISTRICTS]
        badge = CIV[civ[0]["industry"]][1] if civ else "Diversified"
        cx, cy = grid.center(cell)
        foot = sorted({i for m in ms for i in m["cells"]
                       if math.hypot(grid.center(i)[0] - cx, grid.center(i)[1] - cy) <= 70})
        foot = foot or [cell]
        near = lambda lst: [x for x in lst if any(math.hypot(grid.center(x["cell"])[0] - grid.center(f)[0],
                                                             grid.center(x["cell"])[1] - grid.center(f)[1]) < 30 for f in foot)]
        harbor = near(infra["ports"])
        aero = [a for a in near(infra["airports"]) if a["size"] == 2]
        if harbor:
            civ.append({"industry": None, "district": "Harbor", "rule": "port", "site": harbor[0]["name"]})
        if aero:
            civ.append({"industry": None, "district": "Aerodrome", "rule": "airport", "site": aero[0]["name"]})
        cit = [{"id": k, "label": lab, "workers": int(sum(jobs[i] for i in ids)), "color": col}
               for k, lab, ids, col in CITIZEN_TYPES]
        hh = sum(m["households"] for m in ms)
        growth = (c["pop"] / c["pop2001"] - 1) if c.get("pop2001") else None
        out.append({
            "id": "c%d" % c["sl"], "name": c["name"], "census_name": c["census_name"], "state": state,
            "is_ua": c["is_ua"], "capital": bool(c.get("capital")), "national_capital": bool(c.get("national_capital")),
            "population": c["pop"], "pop2001": c.get("pop2001"), "growth": None if growth is None else round(growth, 4),
            "x": round(cx, 1), "y": round(cy, 1), "cell": int(cell), "footprint": foot,
            "districts_2011": [{"code": m["code"], "name": m["name"], "pop": int(m["pop"])} for m in ms],
            "district_pop": int(dpop), "yields": {
                "food": int(sum(jobs[i] for i in ("cultivators", "farm_labour", "livestock"))),
                "production": int(sum(jobs[i] for i in ("mining", "household_industry", "manufacturing", "construction"))),
                "science": int(jobs["ict"] + jobs["finance_prof"]), "culture": int(jobs["other_services"]),
                "gold": None if gdp is None else int(gdp)},
            "jobs": {i: int(v) for i, v in jobs.items()}, "workers": int(tot), "lq": {i: round(v, 2) for i, v in lq.items()},
            "civ_districts": civ, "badge": badge, "citizens": cit,
            "people": {
                "literacy": round(100 * sum(m["literate"] for m in ms) / dpop, 1),
                "graduates": round(100 * sum(m["graduates"] for m in ms) / max(1, sum(m["edu_total"] for m in ms)), 1),
                "sex_ratio": round(1000 * sum(m["female"] for m in ms) / sum(m["male"] for m in ms)),
                "age": [int(sum(m["age_0_29"] for m in ms)), int(sum(m["age_30_49"] for m in ms)), int(sum(m["age_50"] for m in ms))],
                "religion": {k: int(sum(m[k] for m in ms)) for k in ("hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other_rel")},
                "homes": {k: round(100 * sum(m[v] for m in ms) / hh, 1) for k, v in (
                    ("electricity", "hh_electric"), ("lpg", "hh_lpg"), ("latrine", "hh_latrine"), ("tap", "hh_tap"),
                    ("internet", "hh_internet"), ("car", "hh_car"), ("two_wheeler", "hh_two_wheeler"),
                    ("rented", "hh_rented"))},
                "wellbeing": None if len(ms) != 1 else ms[0].get("wellbeing"),
            },
        })
    # ranks and peers
    for key, f in (("population", lambda c: c["population"]), ("growth", lambda c: c["growth"] or -9),
                   ("gold", lambda c: c["yields"]["gold"] or 0), ("science", lambda c: c["yields"]["science"]),
                   ("production", lambda c: c["yields"]["production"]), ("food", lambda c: c["yields"]["food"]),
                   ("culture", lambda c: c["yields"]["culture"])):
        for k, c in enumerate(sorted(out, key=lambda c: -f(c))):
            c.setdefault("ranks", {})[key] = k + 1
    pops = np.array([c["population"] for c in out], dtype=float)
    for c in out:
        d = np.abs(np.log(pops) - math.log(c["population"]))
        c["peers"] = [out[k]["id"] for k in np.argsort(d)[1:6]]
    C.write_json("cities.json", {
        "vintage": "Census 2011 (A-04 Class I towns and urban agglomerations)",
        "rules": {"lq_min": LQ_MIN, "share_min": SHARE_MIN, "max": MAX_DISTRICTS,
                  "civ": {k: {"district": v[0], "badge": v[1]} for k, v in CIV.items()},
                  "citizens": [{"id": k, "label": lab, "industries": ids, "color": col} for k, lab, ids, col in CITIZEN_TYPES]},
        "skipped": skipped, "cities": out})
    print("cities: %d placed, %d skipped %s" % (len(out), len(skipped), skipped[:10]))
    return out
