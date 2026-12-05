"""districts.json, states.json, nation.json, resources.json, infrastructure.json, wonders.json."""
import numpy as np

import common as C
import economy
import sites
import citybuild
from census import INDUSTRIES, IND_IDS
from sources import write_sources

YIELD_JOBS = {
    "food": ["cultivators", "farm_labour", "livestock"],
    "production": ["mining", "household_industry", "manufacturing", "construction"],
    "science": ["ict", "finance_prof"],
    "culture": ["other_services"],
}


def yields_of(jobs, gdp):
    y = {k: int(round(sum(jobs[i] for i in ids))) for k, ids in YIELD_JOBS.items()}
    y["gold"] = None if gdp is None else int(round(gdp))
    return y


def pct(a, b):
    return None if not b else round(100.0 * a / b, 2)


EXPLORER_COLS = [
    # id, label, unit, format, source, group
    ("pop", "Population", "people", "int", "census2011", "People"),
    ("density", "Density", "people/km²", "int", "census2011", "People"),
    ("area_km2", "Area", "km²", "int", "soi_districts", "People"),
    ("sex_ratio", "Sex ratio", "F per 1,000 M", "int", "census2011", "People"),
    ("urban", "Urban households", "%", "pct", "census2011", "People"),
    ("sc", "Scheduled Castes", "%", "pct", "census2011", "People"),
    ("st", "Scheduled Tribes", "%", "pct", "census2011", "People"),
    ("gdp_pc", "GDP per person (modelled)", "₹", "inr", "rbi_hsis", "Prosperity"),
    ("gdp", "GDP (modelled)", "₹", "inr", "rbi_hsis", "Prosperity"),
    ("cars", "Car households", "%", "pct", "census2011", "Prosperity"),
    ("two_wheelers", "Two-wheeler households", "%", "pct", "census2011", "Prosperity"),
    ("electricity", "Electric lighting", "%", "pct", "census2011", "Prosperity"),
    ("rented", "Rented homes", "%", "pct", "census2011", "Prosperity"),
    ("literacy", "Literates per 100", "%", "pct", "census2011", "Knowledge"),
    ("graduates", "Graduates per 100", "%", "pct", "census2011", "Knowledge"),
    ("internet", "Internet households", "%", "pct", "census2011", "Knowledge"),
    ("computer", "Computer households", "%", "pct", "census2011", "Knowledge"),
    ("women_10yr_school", "Women with 10+ yrs school", "%", "pct", "nfhs5", "Knowledge"),
    ("latrine", "Latrine on premises", "%", "pct", "census2011", "Daily life"),
    ("tap", "Tap water", "%", "pct", "census2011", "Daily life"),
    ("lpg", "LPG/PNG cooking", "%", "pct", "census2011", "Daily life"),
    ("sanitation", "Improved sanitation (2019-21)", "%", "pct", "nfhs5", "Daily life"),
    ("clean_fuel", "Clean cooking fuel (2019-21)", "%", "pct", "nfhs5", "Daily life"),
    ("stunted", "Children stunted", "%", "pct", "nfhs5", "Health"),
    ("child_anaemia", "Children anaemic", "%", "pct", "nfhs5", "Health"),
    ("women_anaemia", "Women anaemic", "%", "pct", "nfhs5", "Health"),
    ("institutional_births", "Institutional births", "%", "pct", "nfhs5", "Health"),
    ("vaccinated", "Children fully vaccinated", "%", "pct", "nfhs5", "Health"),
    ("insured", "Households with health insurance", "%", "pct", "nfhs5", "Health"),
    ("wellbeing", "Wellbeing index", "index", "float", "nfhs5", "Health"),
    ("workers", "Workers per 100 residents", "%", "pct", "census2011", "Work"),
    ("female_workers", "Women among workers", "%", "pct", "census2011", "Work"),
] + [("job_" + i, lab + " (share of workers)", "%", "pct", "census2011_b04", "Work") for i, lab, _, _ in INDUSTRIES] + [
    ("hindu", "Hindu", "%", "pct", "census2011", "Faith"), ("muslim", "Muslim", "%", "pct", "census2011", "Faith"),
    ("christian", "Christian", "%", "pct", "census2011", "Faith"), ("sikh", "Sikh", "%", "pct", "census2011", "Faith"),
    ("buddhist", "Buddhist", "%", "pct", "census2011", "Faith"), ("jain", "Jain", "%", "pct", "census2011", "Faith"),
    ("cyclones", "Cyclones within 75 km (max hex)", "storms", "int", "ibtracs", "Hazards"),
    ("quakes", "M5+ quakes within 75 km (max hex)", "quakes", "int", "usgs_quakes", "Hazards"),
    ("forest", "Forest", "%", "pct", "modis_lc", "Land"),
    ("farmland", "Farmland", "%", "pct", "modis_lc", "Land"),
    ("rain", "Rainfall", "mm/yr", "int", "terraclimate", "Land"),
]


def district_columns(r, cells, ctx):
    h = r["households"]
    nf = r["nfhs"] or {}
    jobs_tot = sum(r["jobs"].values()) or 1
    c = {
        "pop": r["pop"], "density": r["pop"] / r["area_km2"] if r["area_km2"] else None, "area_km2": r["area_km2"],
        "sex_ratio": 1000 * r["female"] / r["male"] if r["male"] else None, "urban": pct(r["urban_hh"], h),
        "sc": pct(r["sc"], r["pop"]), "st": pct(r["st"], r["pop"]),
        "gdp": r.get("gdp"), "gdp_pc": r["gdp"] / r["pop"] if r.get("gdp") else None,
        "cars": pct(r["hh_car"], h), "two_wheelers": pct(r["hh_two_wheeler"], h), "electricity": pct(r["hh_electric"], h),
        "rented": pct(r["hh_rented"], h), "literacy": pct(r["literate"], r["pop"]),
        "graduates": pct(r["graduates"], r["edu_total"]), "internet": pct(r["hh_internet"], h),
        "computer": pct(r["hh_computer"], h), "latrine": pct(r["hh_latrine"], h), "tap": pct(r["hh_tap"], h),
        "lpg": pct(r["hh_lpg"], h), "workers": pct(r["workers"], r["pop"]),
        "female_workers": pct(r["female_workers"], r["workers"]), "wellbeing": r.get("wellbeing"),
    }
    for k in ("women_10yr_school", "sanitation", "clean_fuel", "stunted", "child_anaemia", "women_anaemia",
              "institutional_births", "vaccinated", "insured"):
        c[k] = nf.get(k)
    for i in IND_IDS:
        c["job_" + i] = pct(r["jobs"][i], jobs_tot)
    for k in ("hindu", "muslim", "christian", "sikh", "buddhist", "jain"):
        c[k] = pct(r[k], r["pop"])
    hz = ctx["hazards"]
    lc = {int(i): k for k, i in enumerate(np.where(ctx["owner"] >= 0)[0])}
    idx = [lc[i] for i in cells if i in lc]
    c["cyclones"] = int(max(hz["cyclones"][idx])) if idx else None
    c["quakes"] = int(max(hz["quakes"][idx])) if idx else None
    s = ctx["samples"]
    c["forest"] = round(100 * float(np.mean(s["cover"]["forest"][cells])), 1) if cells else None
    c["farmland"] = round(100 * float(np.mean(s["cover"]["crop"][cells])), 1) if cells else None
    rr = [s["rain"][i] for i in cells if np.isfinite(s["rain"][i])]
    c["rain"] = round(float(np.mean(rr))) if rr else None
    return c


def snapper(grid, ctx):
    owner = ctx["owner"]

    def snap(cell):
        if cell < 0:
            return None
        if owner[cell] >= 0:
            return cell
        for nb in grid.neighbors(cell):
            if owner[nb] >= 0:
                return nb
        return None
    return snap


def build_tables(grid, gd, cells, rows, ctx):
    st_econ, _ = economy.state_economy()
    owner, drow = ctx["owner"], ctx["drow"]
    d_cells = [[] for _ in rows]
    for i in np.where(drow >= 0)[0]:
        d_cells[drow[i]].append(int(i))
    # districts.json
    out_rows = []
    for k, r in enumerate(rows):
        cs = d_cells[k]
        if not cs:  # tiny district whose only hex went to a neighbour: use weights
            cs = sorted({i for i, ws in enumerate(ctx["by_cell"]) for j, f in ws if j == k})
        r["cells"] = cs
        cx = float(np.mean([grid.center(i)[0] for i in cs])) if cs else 0
        cy = float(np.mean([grid.center(i)[1] for i in cs])) if cs else 0
        cols = district_columns(r, cs, ctx)
        r["cols"] = cols
        r["yields"] = yields_of(r["jobs"], r.get("gdp"))
        out_rows.append({"code": r["code"], "name": r["name"], "state": r["state"], "x": round(cx, 1),
                         "y": round(cy, 1), "cells": cs, "nfhs_name": (r["nfhs"] or {}).get("nfhs_name"),
                         "yields": r["yields"], "jobs": {i: int(v) for i, v in r["jobs"].items()},
                         "v": [None if cols.get(c[0]) is None else round(float(cols[c[0]]), 2) for c in EXPLORER_COLS]})
    C.write_json("districts.json", {
        "columns": [{"id": a, "label": b, "unit": u, "format": f, "source": s, "group": g}
                    for a, b, u, f, s, g in EXPLORER_COLS],
        "industries": [{"id": i, "label": lab, "yield": y} for i, lab, _, y in INDUSTRIES],
        "rows": out_rows})
    snap = snapper(grid, ctx)
    # resources, infrastructure
    res_items, fuel_totals = sites.power_plants(grid, lambda c: snap(c) is not None)
    for it in res_items:
        it["cell"] = snap(it["cell"])
    air = sites.airports(grid, lambda c: snap(c) is not None)
    for a in air:
        a["cell"] = snap(a["cell"])
    prt = sites.ports(grid, snap)
    infra = {"airports": air, "ports": prt}
    C.write_json("resources.json", {
        "types": [{"id": t[0], "name": t[1], "category": t[2], "unit": t[3], "rule": t[4]} for t in sites.RESOURCE_TYPES],
        "items": res_items, "national_mw_by_fuel": fuel_totals,
        "note": "WRI Global Power Plant Database v1.3 (data up to about 2019-2021). Solar and wind have grown several-fold since; these are mapped sites only. Mines are not mapped: no open, geocoded national mine list was found."})
    C.write_json("infrastructure.json", infra)
    # states & nation
    states_out, nation = state_tables(rows, st_econ, ctx, res_items)
    cities = citybuild.build_cities(grid, rows, ctx, infra, st_econ, snap)
    wonders = build_wonders(grid, snap)
    C.write_json("wonders.json", wonders)
    hz = ctx["hazards"]
    C.write_json("hazards.json", {
        "quakes": [{"t": q["t"], "lon": q["lon"], "lat": q["lat"], "mag": q["mag"], "place": q["place"]}
                   for q in hz["quake_list"] if q["mag"] >= 6.0],
        "n_quakes_m5": hz["n_quakes"], "n_storms": hz["n_storms"],
        "storms": sorted([{"name": s["name"], "year": s["year"], "max_kt": s["max"]} for s in hz["storm_list"]],
                         key=lambda s: -s["max_kt"])[:40]})
    nation["cities"] = len(cities)
    C.write_json("states.json", states_out)
    C.write_json("nation.json", nation)
    write_sources()
    print("districts %d, states %d, cities %d, resources %d, wonders %d" % (
        len(rows), len(states_out), len(cities), len(res_items), len(wonders["wonders"])))


def state_tables(rows, st_econ, ctx, res_items):
    mpi = economy.parse_mpi()
    life = economy.parse_life()
    unemp, unemp_label = economy.unemployment()
    out = []
    for s in ctx["states"]:
        rs = [r for r in rows if r["state"] == s]
        jobs = {i: sum(r["jobs"][i] for r in rs) for i in IND_IDS}
        pop = sum(r["pop"] for r in rs)
        se = st_econ.get(s, {})
        g = se.get("gsdp")
        hh = sum(r["households"] for r in rs)
        out.append({
            "name": s, "abbr": C.STATE_ABBR.get(s), "population": int(pop), "districts": len(rs),
            "yields": yields_of(jobs, g), "jobs": {k: int(v) for k, v in jobs.items()},
            "workers": int(sum(r["workers"] for r in rs)), "gdp": g, "gdp_year": se.get("gsdp_year"),
            "gsva": {k: se.get("gsva_" + k) for k in ("agri", "industry", "manufacturing", "services")},
            "literacy": pct(sum(r["literate"] for r in rs), pop), "urban": pct(sum(r["urban_hh"] for r in rs), hh),
            "mpi_headcount": (mpi.get(s) or {}).get("mpi_headcount"),
            "life_expectancy": (life.get(s) or (None, None))[0], "life_period": (life.get(s) or (None, None))[1],
            "unemployment_urban": (unemp.get(s) or (None, None))[0], "unemployment_year": (unemp.get(s) or (None, None))[1],
            "power_mw_mapped": int(sum(it["value"] for it in res_items if ctx["owner"][it["cell"]] == ctx["st_idx"][s])),
        })
    for key in ("food", "production", "gold", "science", "culture"):
        order = sorted([o for o in out if o["yields"][key]], key=lambda o: -o["yields"][key])
        for k, o in enumerate(order):
            o.setdefault("ranks", {})[key] = k + 1
    pop = sum(o["population"] for o in out)
    tot_jobs = {i: sum(r["jobs"][i] for r in rows) for i in IND_IDS}
    gsdp = sum(o["gdp"] for o in out if o["gdp"])
    nation = {
        "name": "India", "population": int(pop), "population_vintage": "Census 2011",
        "yields": yields_of(tot_jobs, gsdp), "jobs": {k: int(v) for k, v in tot_jobs.items()},
        "workers": int(sum(r["workers"] for r in rows)), "gdp": gsdp,
        "gdp_note": "Sum of state GSDPs at current prices (RBI Handbook 2024-25), mostly 2023-24; states without a 2023-24 figure use their latest year; Lakshadweep and DNH&DD publish none.",
        "gdp_years": sorted({o["gdp_year"] for o in out if o["gdp_year"]}),
        "states_without_gdp": [o["name"] for o in out if not o["gdp"]],
        "literacy": pct(sum(r["literate"] for r in rows), pop),
        "mpi_headcount": (mpi.get("ALL INDIA") or {}).get("mpi_headcount"),
        "life_expectancy": (life.get("ALL INDIA") or (None,))[0],
        "unemployment_urban": (unemp.get("ALL INDIA") or (None,))[0], "unemployment_label": unemp_label,
        "districts": len(rows),
    }
    return out, nation


def build_wonders(grid, snap):
    heritage = sites.heritage_sites()
    parks = sites.largest_parks([h["name"] for h in heritage], n=10)
    from cities import load_geonames
    gn = {}
    for g in load_geonames():
        for k in g["keys"]:
            if k not in gn or g["pop"] > gn[k]["pop"]:
                gn[k] = g
    gn.update({C.norm_key("New Delhi"): gn.get("newdelhi") or gn.get("delhi")})
    insts = sites.place_institutions(sites.nirf_top(20), gn)
    w = []
    for h in heritage:
        c = snap(grid.cell_at_lonlat(h["lon"], h["lat"]))
        if c is not None:
            w.append(dict(h, rule="unesco", cell=c, short=h["name"]))
    for k, p in enumerate(parks):
        c = snap(grid.cell_at_lonlat(p["lon"], p["lat"]))
        if c is not None:
            w.append(dict(p, id="np-" + p["qid"], rule="national_park", kind="natural", rank=k + 1, cell=c))
    for it in insts:
        if "lon" not in it:
            continue
        c = snap(grid.cell_at_lonlat(it["lon"], it["lat"]))
        if c is not None:
            w.append(dict(it, id="nirf-" + it["nirf_id"], rule="university", kind="science", cell=c))
    rules = [
        {"id": "unesco", "text": "Every UNESCO World Heritage Site in India, from Wikidata's World Heritage IDs (component sites merged into one wonder per inscription). Placed at the inscription's first listed coordinate. The transnational Le Corbusier inscription is left out because Wikidata places it in Switzerland."},
        {"id": "national_park", "text": "The 10 largest national parks by area as recorded in Wikidata, not counting parks already listed as World Heritage Sites. No national park visitor statistics are published in a comparable form, so size is the rule."},
        {"id": "university", "text": "The top 20 institutions of the NIRF 2025 Overall ranking (Ministry of Education), at most 2 per city. Placed at the Wikidata coordinate of the same-named item, or else at the city."},
    ]
    return {"rules": rules, "wonders": w}
