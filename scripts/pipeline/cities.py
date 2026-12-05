"""Cities: Census 2011 Class I towns and urban agglomerations (A-04), placed with GeoNames."""
import csv
import difflib
import io
import re
import zipfile

import openpyxl

from common import raw, canon_state, norm_key

STRIP = re.compile(r"\b(U\.?\s?A\.?|UA|M\.?\s?Corp\.?|M\.?\s?Cl\.?|CMC|TMC|NP|CT|Cantt?\.?|\(M\)|M)\b|[$#@*†‡]+|\(.*?\)", re.I)


def _clean(name):
    s = STRIP.sub(" ", str(name)).replace("Bruhat", "").replace("Greater", "")
    s = re.sub(r"[^A-Za-z0-9 .\-&']", " ", s)
    s = re.sub(r"(\s+(\d+|X[a-z]?|[a-z]))+\s*$", "", s.strip())
    return re.sub(r"\s+", " ", s).strip(" .,-&")


def parse_a04():
    """Return Class I entries with 2011/2001 populations and the district/state text."""
    ws = openpyxl.load_workbook(raw("census2011_a04", "CLASS_I.xlsx"), read_only=True).worksheets[0]
    rows = list(ws.iter_rows(values_only=True, max_col=11))
    out = []
    i = 0
    while i < len(rows):
        r = rows[i]
        if isinstance(r[0], (int, float)) and isinstance(r[1], str) and r[1].strip() and r[3] is not None:
            name = r[1].strip()
            place = [str(r[2]).strip()] if r[2] else []
            series = {}
            j = i
            while j < len(rows):
                rr = rows[j]
                if j > i and (isinstance(rr[0], (int, float)) or (rr[1] and str(rr[1]).strip())):
                    break
                if j > i and rr[2]:
                    place.append(str(rr[2]).strip())
                yr = re.findall(r"(\d{4})", str(rr[3])) if rr[3] is not None else []
                if yr and isinstance(rr[6], (int, float)):
                    series[int(yr[0])] = int(rr[6])
                j += 1
            text = " ".join(p for p in place if p)
            st_m = re.findall(r"\(([^()]*)\)\s*$", text)
            state = canon_state(st_m[-1]) if st_m else None
            dist_text = re.sub(r"\([^()]*\)\s*$", "", text).strip()
            if 2011 in series:
                out.append({
                    "sl": int(r[0]), "census_name": name, "name": _clean(name), "state": state,
                    "district_text": dist_text, "pop": series[2011], "pop2001": series.get(2001),
                    "is_ua": bool(re.search(r"U\.?\s?A", name)),
                })
            i = j
            continue
        i += 1
    return out


def load_geonames():
    z = zipfile.ZipFile(raw("geonames", "cities15000.zip"))
    adm = {}
    for line in open(raw("geonames_admin1", "admin1CodesASCII.txt"), encoding="utf-8"):
        p = line.rstrip("\n").split("\t")
        if p[0].startswith("IN."):
            adm[p[0][3:]] = canon_state(p[1])
    out = []
    with z.open("cities15000.txt") as f:
        for line in io.TextIOWrapper(f, encoding="utf-8"):
            p = line.rstrip("\n").split("\t")
            if p[8] != "IN":
                continue
            names = {p[1], p[2]} | {a for a in p[3].split(",") if a and a.isascii()}
            out.append({"name": p[1], "keys": {norm_key(n) for n in names if n}, "lat": float(p[4]),
                        "lon": float(p[5]), "state": adm.get(p[10]), "pop": int(p[14] or 0),
                        "capital": p[7] in ("PPLA", "PPLC"), "national_capital": p[7] == "PPLC"})
    return out


# Census spellings whose modern GeoNames name differs too much for fuzzy matching
RENAMES = {
    "bangalore": "bengaluru", "mysore": "mysuru", "gurgaon": "gurugram", "trivandrum": "thiruvananthapuram",
    "thiruvananthapuram": "thiruvananthapuram", "kochi": "kochi", "allahabad": "prayagraj",
    "bombay": "mumbai", "calcutta": "kolkata", "madras": "chennai", "poona": "pune",
    "vadodara": "vadodara", "baroda": "vadodara", "bellary": "ballari", "belgaum": "belagavi",
    "gulbarga": "kalaburagi", "hubli": "hubballi", "hublidharwad": "hubballi", "shimoga": "shivamogga",
    "tumkur": "tumakuru", "mangalore": "mangaluru", "bijapur": "vijayapura", "kozhikode": "kozhikode",
    "thrissur": "thrissur", "kannur": "kannur", "gaya": "gaya", "faizabad": "ayodhya",
}


def geocode(cities, gn):
    by_state = {}
    for g in gn:
        by_state.setdefault(g["state"], []).append(g)
    for c in cities:
        cands = by_state.get(c["state"], [])
        if c["state"] in ("Telangana", "Andhra Pradesh"):
            cands = by_state.get("Andhra Pradesh", []) + by_state.get("Telangana", [])
        if c["state"] is None:
            cands = gn
        parts = re.split(r"[-–/]| and ", c["name"])
        keys = [norm_key(c["name"])] + [norm_key(p) for p in parts if p.strip()]
        keys = [RENAMES.get(k, k) for k in keys if k]
        hit = None
        for k in keys:
            m = [g for g in cands if k in g["keys"]]
            if m:
                hit = max(m, key=lambda g: g["pop"])
                break
        if hit is None and keys:
            allk = {k2: g for g in cands for k2 in g["keys"]}
            m = difflib.get_close_matches(keys[0], list(allk), n=1, cutoff=0.8)
            if m:
                hit = allk[m[0]]
        if hit:
            c["lat"], c["lon"], c["geonames"] = hit["lat"], hit["lon"], hit["name"]
            c["capital"], c["national_capital"] = hit["capital"], hit["national_capital"]
            if c["state"] is None or (c["state"] == "Andhra Pradesh" and hit["state"] == "Telangana"):
                c["state"] = hit["state"]
    return cities


def member_districts(c, districts):
    """District codes named in the A-04 'District' text (fuzzy, within the city's state)."""
    text = c["district_text"].replace("(Sub)", " Suburban").replace("&", ",")
    tokens = [t.strip() for t in re.split(r"[,\n]| and ", text) if t.strip()]
    pool = [d for d in districts if d["state"] == c["state"] or
            (c["state"] in ("Andhra Pradesh", "Telangana") and d["state"] in ("Andhra Pradesh", "Telangana"))]
    keyed = {norm_key(d["name"]): d for d in pool}
    hits = []
    if "nine districts" in text.lower() and c["state"] == "Delhi":
        return [d["code"] for d in pool]
    for t in tokens:
        k = norm_key(t)
        if not k:
            continue
        d = keyed.get(k)
        if d is None:
            m = difflib.get_close_matches(k, list(keyed), n=1, cutoff=0.8)
            d = keyed[m[0]] if m else None
        if d and d["code"] not in hits:
            hits.append(d["code"])
    return hits
