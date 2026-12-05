"""world.json (grid, terrain, owners, lines) and lenses.json (per-hex lens values)."""
import math

import numpy as np

import common as C
import geo
import lenses as L
import sites

BIOMES = ["grassland", "plains", "desert", "tundra", "snow"]
FEATURES = ["none", "forest", "jungle", "marsh", "farmland", "urban", "scrub"]
RELIEF = ["flat", "hills", "mountains"]


def cell_state(grid, gd, cells, i):
    d = cells["district"][i]
    if d < 0:
        return None
    st = gd[d]["state"]
    if st is None:  # not enumerated in 2011 (under occupation); split by the 2019 UT map (approximate line)
        lon, lat = C.unproject(*grid.center_km(i))
        st = "Ladakh" if (lat > 34.85 or lon > 77.5) else "Jammu & Kashmir"
    return st


def classify(samples, i):
    cov = {k: samples["cover"][k][i] for k in samples["cover"]}
    e, emax, sd = samples["elev"][i], samples["emax"][i], samples["estd"][i]
    rain, temp = samples["rain"][i], samples["temp"][i]
    rain = 800.0 if not np.isfinite(rain) else rain
    temp = 22.0 if not np.isfinite(temp) else temp
    if cov["snow"] > 0.3 or e > 5200:
        base = "snow"
    elif e > 3300 and rain < 600:
        base = "tundra"
    elif cov["barren"] > 0.35 or (rain < 300 and temp > 15):
        base = "desert"
    elif rain > 1100 or cov["forest"] + cov["wetland"] > 0.5:
        base = "grassland"
    else:
        base = "plains"
    if cov["developed"] > 0.18:
        feat = "urban"
    elif cov["forest"] > 0.45:
        feat = "jungle" if (temp > 22 and rain > 1500) else "forest"
    elif cov["wetland"] > 0.3:
        feat = "marsh"
    elif cov["crop"] > 0.45:
        feat = "farmland"
    elif cov["shrub"] + cov["savanna"] > 0.5 and rain < 900:
        feat = "scrub"
    else:
        feat = "none"
    if sd > 380 or emax > 4200:
        rel = "mountains"
    elif sd > 110 or emax > 1600:
        rel = "hills"
    else:
        rel = "flat"
    return BIOMES.index(base), FEATURES.index(feat), RELIEF.index(rel)


def build_world(grid, gd, cells, samples, rows):
    n = grid.n
    water, dist = cells["water"], cells["district"]
    code_to_row = {r["code"]: k for k, r in enumerate(rows)}
    gd_to_row = [code_to_row.get(d["code"], -2) for d in gd]
    states = sorted({r["state"] for r in rows} | {"Ladakh", "Jammu & Kashmir"})
    st_idx = {s: k for k, s in enumerate(states)}
    owner = np.full(n, -1, dtype=int)
    drow = np.full(n, -1, dtype=int)
    for i in range(n):
        if water[i] == geo.WATER_LAND:
            st = cell_state(grid, gd, cells, i)
            owner[i] = st_idx[st]
            drow[i] = gd_to_row[dist[i]]
    # weights: share of each district's area that falls in each land cell
    pairs = geo.district_cell_weights(cells, gd)
    by_cell = [[] for _ in range(n)]
    for j, lst in enumerate(pairs):
        r = gd_to_row[j]
        if r < 0:
            continue
        for i, f in lst:
            by_cell[i].append((r, f))
    land_area = np.array([sum(a for j, a in cells["overlaps"][i].items()) if water[i] == 0 else 0.0 for i in range(n)])
    # district areas & populations per cell
    d_area = np.zeros(len(rows))
    for j, d in enumerate(gd):
        if gd_to_row[j] >= 0:
            d_area[gd_to_row[j]] = d["geom"].area
    for k, r in enumerate(rows):
        r["area_km2"] = float(d_area[k])
    pop_cell = np.zeros(n)
    for i in range(n):
        pop_cell[i] = sum(rows[r]["pop"] * f for r, f in by_cell[i])
    biome = np.zeros(n, dtype=int)
    feat = np.zeros(n, dtype=int)
    rel = np.zeros(n, dtype=int)
    for i in range(n):
        if water[i] == geo.WATER_LAND or water[i] == geo.WATER_FOREIGN:
            biome[i], feat[i], rel[i] = classify(samples, i) if water[i] == 0 else _foreign_class(samples, i)
    # state labels
    st_meta = []
    for s in states:
        idx = np.where(owner == st_idx[s])[0]
        xs = np.array([grid.center(i)[0] for i in idx])
        ys = np.array([grid.center(i)[1] for i in idx])
        st_meta.append({"name": s, "abbr": C.STATE_ABBR.get(s, s[:2].upper()), "cells": int(len(idx)),
                        "label": {"x": round(float(np.median(xs)), 1) if len(idx) else 0,
                                  "y": round(float(np.median(ys)), 1) if len(idx) else 0,
                                  "size": round(min(70.0, 14 + 3.2 * math.sqrt(len(idx))), 1)}})
    rivers = [{"name": rec.get("name_en") or rec.get("name") or "", "rank": int(rec.get("scalerank") or 9), "pts": pts}
              for _, rec, pts in geo.lines_from_zip(("ne_rivers", "ne_10m_rivers_lake_centerlines.zip"),
                                                    "ne_10m_rivers_lake_centerlines", lambda r: True, tol=1.5)]
    roads = [pts for _, rec, pts in geo.lines_from_zip(("ne_roads", "ne_10m_roads.zip"), "ne_10m_roads",
             lambda r: r.get("type") == "Major Highway" or (r.get("type") == "Road" and (r.get("scalerank") or 9) <= 4), tol=3)]
    rail = [pts for _, rec, pts in geo.lines_from_zip(("ne_rail", "ne_10m_railroads.zip"), "ne_10m_railroads",
            lambda r: (r.get("scalerank") or 10) <= 8, tol=3)]
    foreign_labels = {}
    for i, name in cells["foreign_owner"].items():
        foreign_labels.setdefault(name, []).append(grid.center(i))
    flabels = [{"name": k, "x": round(float(np.median([p[0] for p in v])), 1),
                "y": round(float(np.median([p[1] for p in v])), 1), "cells": len(v)}
               for k, v in foreign_labels.items() if len(v) >= 6]
    cover_out = {k: [int(round(samples["cover"][k][i] * 100)) if water[i] == 0 else 0 for i in range(n)]
                 for k in ["forest", "crop", "grass", "shrub", "savanna", "wetland", "developed", "barren", "snow"]}
    world = {
        "version": 1,
        "grid": {"radius": grid.r, "cols": grid.cols, "rows": grid.rows, "width": round(grid.width, 1),
                 "height": round(grid.height, 1), "proj": C.PROJ, "x_min_km": C.X_MIN_KM, "y_max_km": C.Y_MAX_KM},
        "water": water.tolist(), "owner": owner.tolist(), "district": drow.tolist(),
        "elev": [int(round(v)) for v in samples["elev"]], "elev_max": [int(round(v)) for v in samples["emax"]],
        "biome": biome.tolist(), "feature": feat.tolist(), "relief": rel.tolist(),
        "pop": [int(round(v)) for v in pop_cell], "land_km2": [int(round(v)) for v in land_area],
        "rain": [None if not np.isfinite(v) else int(round(v)) for v in samples["rain"]],
        "temp": [None if not np.isfinite(v) else round(float(v), 1) for v in samples["temp"]],
        "cover": cover_out,
        "tables": {"biomes": BIOMES, "features": FEATURES, "relief": RELIEF},
        "states": st_meta, "foreign": flabels,
        "foreign_owner": {str(k): v for k, v in cells["foreign_owner"].items()},
        "rivers": rivers, "roads": roads, "rail": rail,
    }
    size = C.write_json("world.json", world)
    print("world.json %.0f KB, land hexes %d" % (size / 1024, int((water == 0).sum())))
    ctx = {"states": states, "st_idx": st_idx, "owner": owner, "drow": drow, "by_cell": by_cell,
           "land_area": land_area, "pop_cell": pop_cell, "samples": samples}
    build_lenses(grid, rows, ctx)
    return ctx


def _foreign_class(samples, i):
    try:
        return classify(samples, i)
    except Exception:
        return 1, 0, 0


def build_lenses(grid, rows, ctx):
    n = grid.n
    by_cell, land_area = ctx["by_cell"], ctx["land_area"]
    out_lenses = []
    land = ctx["owner"] >= 0

    def add(meta, vals, extra=None):
        (lid, grp, name, emoji, unit, fmt, scale, hi, ramp, src, desc) = meta
        vals = np.where(land, vals, np.nan)
        if src in ("census2011", "rbi_hsis", "nfhs5"):  # hexes mostly not enumerated in 2011: no Census value
            vals = np.where(ctx["drow"] >= 0, vals, np.nan)
        rec = {"id": lid, "group": grp, "name": name, "emoji": emoji, "unit": unit, "format": fmt, "scale": scale,
               "higher_is": hi, "ramp": L.RAMPS[ramp], "source": src, "description": desc,
               "domain": [round(v, 4) for v in L.domain(vals)],
               "values": [None if not np.isfinite(v) else (round(float(v), 2) if abs(v) < 1000 else int(round(v)))
                          for v in vals]}
        if extra:
            rec.update(extra)
        out_lenses.append(rec)

    for (lid, grp, name, emoji, unit, fmt, scale, hi, ramp, src, nk, dk, mult, desc) in L.DISTRICT_LENSES:
        if nk == "pop" and dk == "_area":
            vals = np.where(land_area > 0, ctx["pop_cell"] / np.maximum(land_area, 1e-9), np.nan)
        else:
            num = [r.get(nk) for r in rows]
            den = [r.get(dk) if dk != "pop2011" else r["pop"] for r in rows]
            vals = L.ratio_mix(num, den, by_cell, n) * mult
        add((lid, grp, name, emoji, unit, fmt, scale, hi, ramp, src, desc), vals)
    wb = L.wellbeing(rows)
    for r, v in zip(rows, wb):
        r["wellbeing"] = None if not np.isfinite(v) else round(float(v), 1)
    add(L.NFHS_LENS[:10] + (L.NFHS_LENS[10],), L.mix(list(wb), by_cell, n))
    # Faith: largest religion and minority share
    rel_keys = ["hindu", "muslim", "christian", "sikh", "buddhist", "jain", "other_rel"]
    rel_names = ["Hindu", "Muslim", "Christian", "Sikh", "Buddhist", "Jain", "Other faiths"]
    cat = np.full(n, np.nan)
    minority = np.full(n, np.nan)
    for i in range(n):
        if not by_cell[i]:
            continue
        tot = np.zeros(len(rel_keys))
        for r, f in by_cell[i]:
            tot += np.array([rows[r][k] for k in rel_keys]) * f
        if tot.sum() > 0:
            cat[i] = int(np.argmax(tot))
            minority[i] = 100 * (1 - tot.max() / tot.sum())
    add(("faith_largest", "faith", "Largest faith", "🛕", "largest religion by followers", "category", "linear",
         "neutral", "neutral", "census2011",
         "The religion with the most followers in the hex (Census 2011 religion tables, districts mixed by area)."),
        cat, {"categories": rel_names, "colors": ["#f28c28", "#2e9e5b", "#4a7fd4", "#e8c547", "#c0392b", "#9b59b6", "#95a5a6"]})
    add(("faith_minority", "faith", "Religious mix", "🕊️", "share not of the largest faith", "pct", "linear",
         "neutral", "neutral", "census2011",
         "Share of residents who do not follow the hex's largest religion (Census 2011). High values mean a mixed population."),
        minority)
    # Hazards
    land_cells = np.where(land)[0]
    hz = sites.hazard_counts(grid, land_cells)
    cy = np.full(n, np.nan)
    qk = np.full(n, np.nan)
    cy[land_cells] = hz["cyclones"]
    qk[land_cells] = hz["quakes"]
    ctx["hazards"] = hz
    add(("cyclones", "hazards", "Cyclones", "🌀", "storms passing within 75 km since 1980", "int", "linear", "bad", "bad",
         "ibtracs", "Tropical cyclones and depressions with winds of at least 34 knots (IMD/WMO best track in NOAA IBTrACS v04r01) whose track passed within 75 km of the hex centre, 1980 to 2024, each storm counted once."),
        cy)
    add(("quakes", "hazards", "Earthquakes", "🌋", "M5+ quakes within 75 km since 1970", "int", "linear", "bad", "bad",
         "usgs_quakes", "Earthquakes of magnitude 5 or more (USGS ComCat) with an epicentre within 75 km of the hex centre, 1970 to 2025."),
        qk)
    # Land cover and climate
    s = ctx["samples"]
    add(("forest", "land", "Forest", "🌳", "share of land", "pct", "linear", "neutral", "green", "modis_lc",
         "Share of the hex sampled as forest (MODIS MCD12Q1 IGBP classes 1-5, 2024, 500 m)."), 100 * s["cover"]["forest"])
    add(("farmland", "land", "Farmland", "🌾", "share of land", "pct", "linear", "neutral", "green", "modis_lc",
         "Share of the hex sampled as cropland or cropland mosaic (MODIS IGBP classes 12 and 14, 2024)."),
        100 * (s["cover"]["crop"]))
    add(("developed", "land", "Built-up", "🏗️", "share of land", "pct", "log", "neutral", "people", "modis_lc",
         "Share of the hex sampled as urban and built-up land (MODIS IGBP class 13, 2024)."), 100 * s["cover"]["developed"])
    add(("rain", "land", "Rainfall", "🌧️", "mm per year", "int", "log", "neutral", "rain", "terraclimate",
         "Mean annual precipitation, 1981-2010 means (TerraClimate v1.1). Likely too high in some mountain areas such as Ladakh."), s["rain"])
    lens_doc = {"vintage": "Census 2011 unless noted", "groups": [{"id": g, "name": nm} for g, nm in L.GROUPS],
                "lenses": out_lenses}
    size = C.write_json("lenses.json", lens_doc)
    print("lenses.json %.0f KB, %d lenses" % (size / 1024, len(out_lenses)))
