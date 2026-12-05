"""Boundaries -> hex grid. Every hex gets an owner (state), a district and a water/foreign flag.

India's outline is the union of the Survey of India 2011-Census district index map, which follows
the official depiction (all of Jammu & Kashmir and Ladakh). Neighbouring land comes from Natural
Earth and is clipped so it never overlaps India's official outline."""
import zipfile

import numpy as np
import shapefile
import shapely
from shapely.geometry import Point, Polygon, shape, box
from shapely.ops import unary_union
from shapely.strtree import STRtree

from common import Grid, raw, project, X_MIN_KM, Y_MAX_KM, STATE_FIX, TELANGANA_2011, LADAKH_2011

WATER_LAND, WATER_OCEAN, WATER_LAKE, WATER_FOREIGN = 0, 1, 2, 3


def _to_world(geom):
    """Project a lon/lat shapely geometry into world km (x right, y down)."""
    def f(coords):
        x, y = project(coords[:, 0], coords[:, 1])
        return np.column_stack([np.asarray(x) - X_MIN_KM, Y_MAX_KM - np.asarray(y)])
    return shapely.transform(geom, f)


def _read_shp_from_zip(zpath, stem):
    z = zipfile.ZipFile(zpath)
    names = {n.rsplit(".", 1)[-1].lower(): n for n in z.namelist() if n.rsplit("/", 1)[-1].startswith(stem)}
    r = shapefile.Reader(shp=z.open(names["shp"]), dbf=z.open(names["dbf"]), shx=z.open(names["shx"]),
                         encoding="utf-8", encodingErrors="replace")
    fields = [f[0] for f in r.fields[1:]]
    for sr in r.iterShapeRecords():
        yield shape(sr.shape.__geo_interface__), dict(zip(fields, sr.record))


def load_districts():
    """Census-2011 districts (SoI index map). Returns list of dicts with world-space geometry."""
    r = shapefile.Reader(raw("soi_districts", "India-Districts-2011Census"), encoding="latin-1")
    out = []
    for sr in r.iterShapeRecords():
        name, st, _, _, code = sr.record
        code = str(code).strip()
        geom = shape(sr.shape.__geo_interface__)
        if not geom.is_valid:
            geom = geom.buffer(0)
        st = STATE_FIX.get(st, st)
        if code in TELANGANA_2011:
            st = "Telangana"
        if code in LADAKH_2011:
            st = "Ladakh"
        if code == "0":  # 'Data Not Available': areas not enumerated (under occupation), shown as India
            st = None
        out.append({"code": code, "name": name.strip(), "state": st, "ll": geom, "geom": _to_world(geom)})
    return out


def assign_unenumerated_state(districts):
    """The un-enumerated polygon is split between J&K and Ladakh by nearest enumerated district."""
    named = [d for d in districts if d["state"]]
    tree = STRtree([d["geom"] for d in named])
    for d in districts:
        if d["state"] is None:
            parts = list(getattr(d["geom"], "geoms", [d["geom"]]))
            d["parts_state"] = []
            for p in parts:
                j = tree.nearest(p.representative_point())
                d["parts_state"].append((p, named[j]["state"]))


def build_cells(grid, districts):
    extent = box(0, 0, grid.width, grid.height)
    india = unary_union([d["geom"] for d in districts]).buffer(0)
    land_parts, foreign_names = [], []
    for g, rec in _read_shp_from_zip(raw("ne_land", "ne_10m_land.zip"), "ne_10m_land"):
        g = _to_world(g.intersection(box(55, -5, 110, 45)))
        if not g.is_empty:
            land_parts.append(g.intersection(extent))
    land = unary_union(land_parts).buffer(0)
    foreign = land.difference(india.buffer(0.5)).buffer(0)
    countries = []
    for g, rec in _read_shp_from_zip(raw("ne_countries", "ne_10m_admin_0_countries.zip"), "ne_10m_admin_0_countries"):
        if g.intersects(box(55, -5, 110, 45)):
            gw = _to_world(g.intersection(box(55, -5, 110, 45))).intersection(extent)
            if not gw.is_empty and rec.get("ADM0_A3") != "IND":
                countries.append((rec.get("NAME_EN") or rec.get("NAME"), gw.buffer(0)))
    lakes = []
    for g, rec in _read_shp_from_zip(raw("ne_lakes", "ne_10m_lakes.zip"), "ne_10m_lakes"):
        if g.intersects(box(60, 0, 105, 45)):
            lakes.append(_to_world(g))
    lake_u = unary_union(lakes).buffer(0) if lakes else Polygon()

    polys = [Polygon(grid.corners(i)) for i in range(grid.n)]
    hex_area = polys[0].area
    dtree = STRtree([d["geom"] for d in districts])
    n = grid.n
    water = np.full(n, WATER_OCEAN, dtype=np.int8)
    district = np.full(n, -1, dtype=np.int32)
    india_frac = np.zeros(n)
    overlaps = [dict() for _ in range(n)]  # cell -> {district index: overlap area}
    india_p = shapely.prepared.prep(india)
    for i, hp in enumerate(polys):
        if not india_p.intersects(hp):
            continue
        for j in dtree.query(hp):
            a = districts[j]["geom"].intersection(hp).area
            if a > 1e-6:
                overlaps[i][int(j)] = a
        india_frac[i] = sum(overlaps[i].values()) / hex_area
    foreign_p = shapely.prepared.prep(foreign)
    lake_p = shapely.prepared.prep(lake_u)
    for i, hp in enumerate(polys):
        ff = foreign.intersection(hp).area / hex_area if foreign_p.intersects(hp) else 0.0
        lf = lake_u.intersection(hp).area / hex_area if lake_p.intersects(hp) else 0.0
        if india_frac[i] >= 0.4 or (india_frac[i] > 0.15 and india_frac[i] >= ff):
            water[i] = WATER_LAND
        elif lf > 0.5:
            water[i] = WATER_LAKE
        elif ff >= 0.35:
            water[i] = WATER_FOREIGN
        if water[i] == WATER_LAND:
            district[i] = max(overlaps[i], key=overlaps[i].get)
    # Lakes inside India
    for i in np.where(water == WATER_LAND)[0]:
        if lake_p.intersects(polys[i]) and lake_u.intersection(polys[i]).area / hex_area > 0.5:
            water[i] = WATER_LAKE
            district[i] = -1
    # Guarantee each district (small UTs, islands) owns at least one hex: its representative point.
    owned = set(district[district >= 0].tolist())
    for j, d in enumerate(districts):
        if j in owned:
            continue
        p = d["geom"].representative_point()
        c = grid.cell_at(p.x, p.y)
        if district[c] >= 0:  # steal only if the current owner keeps another cell
            cur = district[c]
            if (district == cur).sum() <= 1:
                c2 = [k for k in grid.neighbors(c) if district[k] < 0 or (district == district[k]).sum() > 1]
                if not c2:
                    continue
                c = c2[0]
        water[c] = WATER_LAND
        district[c] = j
        overlaps[c].setdefault(j, d["geom"].area)
    # country owner for foreign cells (for labels/tooltips)
    foreign_owner = {}
    ctree = STRtree([g for _, g in countries])
    for i in np.where(water == WATER_FOREIGN)[0]:
        cx, cy = grid.center(i)
        hit = ctree.query(Point(cx, cy).buffer(grid.r * 0.6))
        best = max(hit, key=lambda k: countries[k][1].intersection(polys[i]).area, default=None) if len(hit) else None
        if best is not None:
            foreign_owner[int(i)] = countries[best][0]
    return {
        "water": water, "district": district, "overlaps": overlaps, "hex_area": hex_area,
        "india": india, "foreign_owner": foreign_owner, "india_frac": india_frac,
    }


def district_cell_weights(cells, districts):
    """For spreading district totals over hexes: per district, list of (cell, share of district area)."""
    n_d = len(districts)
    tot = np.zeros(n_d)
    pairs = [[] for _ in range(n_d)]
    land = cells["water"] == WATER_LAND
    for i, ov in enumerate(cells["overlaps"]):
        if not land[i]:
            continue
        for j, a in ov.items():
            pairs[j].append((i, a))
            tot[j] += a
    for j in range(n_d):
        if not pairs[j]:
            continue
        pairs[j] = [(i, a / tot[j]) for i, a in pairs[j]]
    return pairs


def lines_from_zip(zname, stem, keep, extent_ll=(66, 5, 99, 38), tol=2.0):
    """Read a Natural Earth line layer, keep features where keep(rec) is truthy, project and simplify."""
    bb = box(*extent_ll)
    out = []
    for g, rec in _read_shp_from_zip(raw(*zname), stem):
        if not g.intersects(bb):
            continue
        k = keep(rec)
        if not k:
            continue
        gw = _to_world(g.intersection(bb)).simplify(tol)
        for part in getattr(gw, "geoms", [gw]):
            if part.geom_type != "LineString" or part.length < 15:
                continue
            pts = [round(v, 1) for xy in part.coords for v in xy]
            out.append((k, rec, pts))
    return out
