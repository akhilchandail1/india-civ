"""Point features: power plants (resources), airports and ports (infrastructure), earthquakes and
cyclone tracks (hazards), and wonders (UNESCO sites, largest national parks, NIRF top institutions)."""
import csv
import io
import json
import math
import re
import zipfile

from common import raw, num, norm_key, project
from geo import _read_shp_from_zip

IN_BBOX = (66.0, 5.0, 99.0, 38.0)


def _in_bbox(lon, lat):
    return IN_BBOX[0] <= lon <= IN_BBOX[2] and IN_BBOX[1] <= lat <= IN_BBOX[3]


# ---------------------------------------------------------------------------------- resources
RESOURCE_TYPES = [
    # id, name, category, unit, rule text, primary_fuel, per-plant threshold MW (None = per-hex sum)
    ("nuclear", "Nuclear plant", "energy", "MW", "Every nuclear plant in the database.", "Nuclear", 0),
    ("coal", "Coal power plant", "energy", "MW", "Coal plants of at least 1,000 MW.", "Coal", 1000),
    ("gas", "Gas power plant", "energy", "MW", "Gas plants of at least 400 MW.", "Gas", 400),
    ("hydro", "Hydroelectric dam", "energy", "MW", "Hydro plants of at least 250 MW.", "Hydro", 250),
    ("solar", "Solar farms", "energy", "MW", "Solar capacity summed per hex, shown where a hex has at least 100 MW.", "Solar", None),
    ("wind", "Wind farms", "energy", "MW", "Wind capacity summed per hex, shown where a hex has at least 150 MW.", "Wind", None),
]
HEX_SUM_MIN = {"solar": 100, "wind": 150}


def power_plants(grid, cell_ok):
    z = zipfile.ZipFile(raw("wri_gppd", "global_power_plant_database_v_1_3.zip"))
    rows = [r for r in csv.DictReader(io.TextIOWrapper(z.open("global_power_plant_database.csv"), encoding="utf-8"))
            if r["country"] == "IND"]
    items, hexsum, by_fuel = [], {}, {}
    for r in rows:
        r["name"] = re.sub(r"^[A-Za-z0-9]+\}\s*", "", r["name"]).strip()
        lon, lat, mw = float(r["longitude"]), float(r["latitude"]), float(r["capacity_mw"])
        by_fuel[r["primary_fuel"]] = by_fuel.get(r["primary_fuel"], 0.0) + mw
        cell = grid.cell_at_lonlat(lon, lat)
        if not cell_ok(cell):
            continue
        for tid, _, _, _, _, fuel, thr in RESOURCE_TYPES:
            if r["primary_fuel"] != fuel:
                continue
            if thr is None:
                h = hexsum.setdefault((tid, cell), {"mw": 0.0, "plants": []})
                h["mw"] += mw
                h["plants"].append((mw, r["name"]))
            elif mw >= thr:
                yr = num(r["commissioning_year"])
                det = "%s%s" % (r["owner"] + ", " if r["owner"] else "", "online %d" % yr if yr else "")
                items.append({"type": tid, "name": r["name"], "cell": cell, "value": round(mw),
                              "lon": lon, "lat": lat, "detail": det.strip(", ")})
    for (tid, cell), h in hexsum.items():
        if h["mw"] >= HEX_SUM_MIN[tid]:
            h["plants"].sort(reverse=True)
            name = h["plants"][0][1]
            det = "%d plants incl. %s" % (len(h["plants"]), ", ".join(p[1] for p in h["plants"][:3]))
            lon, lat = None, None
            items.append({"type": tid, "name": name, "cell": cell, "value": round(h["mw"]), "detail": det})
    totals = {k: round(v) for k, v in by_fuel.items()}
    return items, totals


# ---------------------------------------------------------------------------- infrastructure
def airports(grid, cell_ok):
    out = []
    for r in csv.DictReader(open(raw("ourairports", "airports.csv"), encoding="utf-8")):
        if r["iso_country"] != "IN" or r["type"] not in ("large_airport", "medium_airport"):
            continue
        if r["scheduled_service"] != "yes":
            continue
        lon, lat = float(r["longitude_deg"]), float(r["latitude_deg"])
        cell = grid.cell_at_lonlat(lon, lat)
        if not cell_ok(cell):
            continue
        out.append({"kind": "airport", "name": r["name"], "code": r["iata_code"] or r["ident"],
                    "size": 2 if r["type"] == "large_airport" else 1, "cell": cell, "lon": lon, "lat": lat,
                    "city": r["municipality"]})
    return out


def ports(grid, cell_ok_or_coast):
    out = []
    for g, rec in _read_shp_from_zip(raw("ne_ports", "ne_10m_ports.zip"), "ne_10m_ports"):
        lon, lat = g.x, g.y
        if not _in_bbox(lon, lat):
            continue
        cell = grid.cell_at_lonlat(lon, lat)
        c2 = cell_ok_or_coast(cell)
        if c2 is None:
            continue
        sr = rec.get("scalerank") or rec.get("SCALERANK") or 9
        out.append({"kind": "port", "name": rec.get("name") or rec.get("NAME"), "cell": c2,
                    "size": 2 if int(sr) <= 6 else 1, "lon": lon, "lat": lat, "scalerank": int(sr)})
    return out


# -------------------------------------------------------------------------------------- hazards
def _dist_km(x1, y1, x2, y2):
    return math.hypot(x1 - x2, y1 - y2)


def quakes():
    out = []
    for r in csv.DictReader(open(raw("usgs_quakes", "quakes.csv"), encoding="utf-8")):
        out.append({"t": r["time"][:10], "lat": float(r["latitude"]), "lon": float(r["longitude"]),
                    "mag": float(r["mag"]), "place": r["place"]})
    return out


def cyclone_tracks(since=1980, min_kt=34):
    """IBTrACS North Indian basin storms with WMO-agency (IMD) wind >= 34 kt, points after `since`."""
    storms = {}
    with open(raw("ibtracs", "ibtracs.NI.list.v04r01.csv"), encoding="utf-8") as f:
        rd = csv.DictReader(f)
        next(rd)
        for r in rd:
            if int(r["SEASON"]) < since:
                continue
            w = num(r["WMO_WIND"])
            if w is None:
                w = num(r["USA_WIND"])
            s = storms.setdefault(r["SID"], {"name": r["NAME"], "year": int(r["SEASON"]), "pts": [], "max": 0})
            s["pts"].append((float(r["LON"]), float(r["LAT"]), w or 0))
            s["max"] = max(s["max"], w or 0)
    return [s for s in storms.values() if s["max"] >= min_kt]


def hazard_counts(grid, land_cells, radius_km=75):
    """Per land hex: M5+ earthquakes since 1970 and cyclones (>=34 kt) since 1980 passing within radius."""
    import numpy as np
    cx = np.array([grid.center_km(i)[0] for i in land_cells])
    cy = np.array([grid.center_km(i)[1] for i in land_cells])
    qs = quakes()
    qx, qy = project(np.array([q["lon"] for q in qs]), np.array([q["lat"] for q in qs]))
    qcount = np.zeros(len(land_cells))
    for x, y in zip(qx, qy):
        qcount += (np.hypot(cx - x, cy - y) <= radius_km)
    storms = cyclone_tracks()
    ccount = np.zeros(len(land_cells))
    for s in storms:
        px, py = project(np.array([p[0] for p in s["pts"]]), np.array([p[1] for p in s["pts"]]))
        # densify the track (6-hourly fixes can be ~100 km apart)
        dx, dy = [], []
        for k in range(len(px)):
            dx.append(px[k]); dy.append(py[k])
            if k + 1 < len(px):
                for t in (0.25, 0.5, 0.75):
                    dx.append(px[k] + (px[k + 1] - px[k]) * t); dy.append(py[k] + (py[k + 1] - py[k]) * t)
        dx, dy = np.array(dx), np.array(dy)
        hit = np.zeros(len(land_cells), dtype=bool)
        for x, y in zip(dx, dy):
            hit |= np.hypot(cx - x, cy - y) <= radius_km
        ccount += hit
    return {"quakes": qcount, "cyclones": ccount, "n_quakes": len(qs), "n_storms": len(storms),
            "quake_list": qs, "storm_list": storms}


# -------------------------------------------------------------------------------------- wonders
def _wd(name):
    return json.load(open(raw(*name), encoding="utf-8"))["results"]["bindings"]


def _pt(s):
    m = re.match(r"Point\(([-\d.]+) ([-\d.]+)\)", s)
    return float(m.group(1)), float(m.group(2))


NATURAL_WHS = {"1513", "1342", "337", "340", "338", "452", "335", "1406"}


def heritage_sites():
    groups = {}
    for b in _wd(("wd_heritage", "heritage.json")):
        whs = b.get("whs", {}).get("value")
        if not whs:
            continue
        base = re.match(r"\d+", whs).group(0)
        lon, lat = _pt(b["coord"]["value"])
        if not _in_bbox(lon, lat):
            continue
        g = groups.setdefault(base, {"names": {}, "year": None, "pts": []})
        lab = b["itemLabel"]["value"]
        g["names"][lab] = g["names"].get(lab, 0) + (2 if whs == base else 1)
        g["pts"].append((lon, lat))
        y = b.get("year", {}).get("value")
        if y and (g["year"] is None or int(y) < g["year"]):
            g["year"] = int(y)
    out = []
    for base, g in groups.items():
        name = max(g["names"], key=lambda k: (g["names"][k], len(k)))
        lon, lat = g["pts"][0]
        out.append({"id": "whs-" + base, "name": name, "whs": base, "year": g["year"], "lon": lon, "lat": lat,
                     "kind": "natural" if base in NATURAL_WHS else "cultural"})
    return sorted(out, key=lambda w: (w["year"] or 9999, w["name"]))


def largest_parks(exclude_names, n=10):
    best = {}
    for b in _wd(("wd_parks", "parks.json")):
        if "area" not in b:
            continue
        name = b["itemLabel"]["value"]
        a = float(b["area"]["value"]) / 1e6
        lon, lat = _pt(b["coord"]["value"])
        if not _in_bbox(lon, lat) or a <= 0:
            continue
        if name not in best or a > best[name]["area_km2"]:
            best[name] = {"name": name, "area_km2": round(a), "lon": lon, "lat": lat,
                          "qid": b["item"]["value"].rsplit("/", 1)[-1]}
    ex = {norm_key(e) for e in exclude_names}
    cand = [p for p in best.values() if norm_key(p["name"]) not in ex
            and not any(norm_key(p["name"]) in e or e in norm_key(p["name"]) for e in ex)]
    return sorted(cand, key=lambda p: -p["area_km2"])[:n]


def nirf_top(n=20, per_city=2):
    md = open(raw("nirf", "OverallRanking2025.md"), encoding="utf-8").read()
    names = re.findall(r"^\| (IR-[A-Z]-[A-Z]-\d+) \| ([^\n|]+)", md, re.M)
    tails = re.findall(r"\| \| ([^|]+) \| ([^|]+) \| ([\d.]+) \| (\d+) \|", md)
    out, seen = [], {}
    for (iid, name), (city, state, score, rank) in zip(names, tails):
        city = city.strip()
        if seen.get(city, 0) >= per_city:
            continue
        seen[city] = seen.get(city, 0) + 1
        out.append({"nirf_id": iid, "name": name.strip(), "city": city, "state": state.strip(),
                    "score": float(score), "rank": int(rank)})
        if len(out) >= n:
            break
    return out


def place_institutions(insts, gn_places):
    """Coordinates for NIRF institutions: Wikidata item with the same name, else the GeoNames city."""
    wd = {}
    for b in _wd(("wd_univ", "universities.json")):
        wd.setdefault(norm_key(b["itemLabel"]["value"]), _pt(b["coord"]["value"]))
    for it in insts:
        p = wd.get(norm_key(it["name"]))
        src = "wikidata"
        if p is None:
            g = gn_places.get(norm_key(it["city"]))
            p = (g["lon"], g["lat"]) if g else None
            src = "geonames city"
        if p:
            it["lon"], it["lat"], it["placed_by"] = p[0], p[1], src
    return insts
