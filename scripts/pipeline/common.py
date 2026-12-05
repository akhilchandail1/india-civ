"""Shared paths, projection, hex-grid maths and small IO helpers for the India Civ data pipeline."""
import json
import math
import os
import re

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "public", "data")
CACHE = os.path.join(ROOT, "data", "cache")

# Albers equal-area conic tuned for India (standard parallels 12N and 30N).
PROJ = "+proj=aea +lat_1=12 +lat_2=30 +lat_0=22 +lon_0=82 +datum=WGS84 +units=m +no_defs"

HEX_R_KM = 25.0  # hex circumradius: 50 km corner to corner, as in the original
SQ3 = math.sqrt(3.0)

# Map extent in projected km (covers India, Sri Lanka and the borderlands).
X_MIN_KM, X_MAX_KM = -1650.0, 1750.0
Y_MIN_KM, Y_MAX_KM = -1950.0, 1700.0


def raw(*parts):
    return os.path.join(RAW, *parts)


_transformer = None


def project(lon, lat):
    """lon/lat (deg) -> projected km (x east, y north). Accepts scalars or numpy arrays."""
    global _transformer
    if _transformer is None:
        from pyproj import Transformer
        _transformer = Transformer.from_crs("EPSG:4326", PROJ, always_xy=True)
    x, y = _transformer.transform(lon, lat)
    try:
        return x / 1000.0, y / 1000.0
    except TypeError:
        return x / 1000.0, y / 1000.0


_inv = None


def unproject(xkm, ykm):
    global _inv
    if _inv is None:
        from pyproj import Transformer
        _inv = Transformer.from_crs(PROJ, "EPSG:4326", always_xy=True)
    return _inv.transform(xkm * 1000.0, ykm * 1000.0)


class Grid:
    """Pointy-top hexes in odd-row offset layout. World units are screen-like:
    wx = km east of X_MIN_KM, wy = km south of Y_MAX_KM (so y grows downward)."""

    def __init__(self, r=HEX_R_KM):
        self.r = r
        self.w = SQ3 * r          # horizontal spacing
        self.h = 1.5 * r          # vertical spacing
        self.width = X_MAX_KM - X_MIN_KM
        self.height = Y_MAX_KM - Y_MIN_KM
        self.cols = int(math.ceil(self.width / self.w)) + 1
        self.rows = int(math.ceil(self.height / self.h)) + 1
        self.n = self.cols * self.rows

    def center(self, i):
        row, col = divmod(i, self.cols)
        wx = col * self.w + (self.w / 2 if row % 2 else 0.0)
        wy = row * self.h
        return wx, wy

    def world_to_km(self, wx, wy):
        return wx + X_MIN_KM, Y_MAX_KM - wy

    def km_to_world(self, x, y):
        return x - X_MIN_KM, Y_MAX_KM - y

    def center_km(self, i):
        return self.world_to_km(*self.center(i))

    def corners(self, i):
        cx, cy = self.center(i)
        out = []
        for k in range(6):
            a = math.radians(60 * k - 30)
            out.append((cx + self.r * math.cos(a), cy + self.r * math.sin(a)))
        return out

    def cell_at(self, wx, wy):
        """Nearest hex centre (exact for hex tessellation via candidate search)."""
        row = int(round(wy / self.h))
        best, bd = -1, 1e18
        for rr in (row - 1, row, row + 1):
            if rr < 0 or rr >= self.rows:
                continue
            off = self.w / 2 if rr % 2 else 0.0
            col = int(round((wx - off) / self.w))
            for cc in (col - 1, col, col + 1):
                if 0 <= cc < self.cols:
                    x, y = cc * self.w + off, rr * self.h
                    d = (x - wx) ** 2 + (y - wy) ** 2
                    if d < bd:
                        best, bd = rr * self.cols + cc, d
        return best

    def cell_at_lonlat(self, lon, lat):
        x, y = project(lon, lat)
        return self.cell_at(*self.km_to_world(x, y))

    def neighbors(self, i):
        row, col = divmod(i, self.cols)
        if row % 2:
            d = [(0, -1), (0, 1), (-1, 0), (-1, 1), (1, 0), (1, 1)]
        else:
            d = [(0, -1), (0, 1), (-1, -1), (-1, 0), (1, -1), (1, 0)]
        out = []
        for dr, dc in d:
            r2, c2 = row + dr, col + dc
            if 0 <= r2 < self.rows and 0 <= c2 < self.cols:
                out.append(r2 * self.cols + c2)
        return out


def write_json(name, obj):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    return os.path.getsize(path)


def rnd(v, nd=1):
    if v is None:
        return None
    if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
        return None
    return round(v, nd)


def num(s):
    """Parse a number from a spreadsheet/CSV cell; None for blanks, '-', '.', 'NA'."""
    if s is None:
        return None
    if isinstance(s, (int, float)):
        return None if (isinstance(s, float) and math.isnan(s)) else float(s)
    s = str(s).strip().replace(",", "")
    s = re.sub(r"[()*#@$]", "", s).strip()
    if s in ("", "-", ".", "..", "NA", "na", "N.A.", "*"):
        return None
    try:
        return float(s)
    except ValueError:
        return None


# ---- state naming: Census 2011 names -> current (2026) states/UTs used for display -----------
STATE_FIX = {
    "Arunanchal Pradesh": "Arunachal Pradesh",
    "Andaman & Nicobar Island": "Andaman & Nicobar Islands",
    "Dadara & Nagar Havelli": "Dadra & Nagar Haveli and Daman & Diu",
    "Daman & Diu": "Dadra & Nagar Haveli and Daman & Diu",
    "NCT of Delhi": "Delhi",
    "Orissa": "Odisha",
    "Pondicherry": "Puducherry",
}
# 2011 Andhra Pradesh districts that are in Telangana since 2014 (Census 2011 district codes)
TELANGANA_2011 = {"532", "533", "534", "535", "536", "537", "538", "539", "540", "541"}
LADAKH_2011 = {"3", "4"}  # Leh (Ladakh), Kargil

STATE_ABBR = {
    "Andaman & Nicobar Islands": "AN", "Andhra Pradesh": "AP", "Arunachal Pradesh": "AR",
    "Assam": "AS", "Bihar": "BR", "Chandigarh": "CH", "Chhattisgarh": "CG",
    "Dadra & Nagar Haveli and Daman & Diu": "DH", "Delhi": "DL", "Goa": "GA", "Gujarat": "GJ",
    "Haryana": "HR", "Himachal Pradesh": "HP", "Jammu & Kashmir": "JK", "Jharkhand": "JH",
    "Karnataka": "KA", "Kerala": "KL", "Ladakh": "LA", "Lakshadweep": "LD",
    "Madhya Pradesh": "MP", "Maharashtra": "MH", "Manipur": "MN", "Meghalaya": "ML",
    "Mizoram": "MZ", "Nagaland": "NL", "Odisha": "OD", "Puducherry": "PY", "Punjab": "PB",
    "Rajasthan": "RJ", "Sikkim": "SK", "Tamil Nadu": "TN", "Telangana": "TS", "Tripura": "TR",
    "Uttar Pradesh": "UP", "Uttarakhand": "UK", "West Bengal": "WB",
}


def norm_key(s):
    """Loose key for matching names across sources."""
    s = (s or "").lower().replace("&", "and")
    s = re.sub(r"\b(the|of|nct|district|u\.?a\.?|ua|m\.?corp\.?|islands?)\b", " ", s)
    s = re.sub(r"[^a-z]", "", s)
    return s


STATE_ALIASES = {
    "andamanandnicobar": "Andaman & Nicobar Islands", "andamannicobar": "Andaman & Nicobar Islands",
    "dadraandnagarhaveli": "Dadra & Nagar Haveli and Daman & Diu",
    "damananddiu": "Dadra & Nagar Haveli and Daman & Diu",
    "dadraandnagarhavelianddamananddiu": "Dadra & Nagar Haveli and Daman & Diu",
    "dnhanddd": "Dadra & Nagar Haveli and Daman & Diu",
    "delhi": "Delhi", "orissa": "Odisha", "pondicherry": "Puducherry",
    "jammuandkashmir": "Jammu & Kashmir", "jammukashmir": "Jammu & Kashmir",
    "arunanchalpradesh": "Arunachal Pradesh", "uttaranchal": "Uttarakhand",
}


def canon_state(name):
    """Map any spelling of a state/UT to the display name used in STATE_ABBR (or None)."""
    if not name:
        return None
    k = norm_key(name)
    if k in STATE_ALIASES:
        return STATE_ALIASES[k]
    for full in STATE_ABBR:
        if norm_key(full) == k:
            return full
    return None
