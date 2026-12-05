"""Raster sampling: elevation (terrain tiles), land cover (MODIS IGBP via GIBS) and climate (TerraClimate)."""
import glob
import math
import os
import re
import zipfile
import io

import numpy as np
from PIL import Image

from common import raw, unproject

Image.MAX_IMAGE_PIXELS = None


def _sample_points(grid, i, rings=3):
    """World-space sample points on a triangular lattice inside hex i (centre first)."""
    cx, cy = grid.center(i)
    step = grid.r * 0.85 / rings
    pts = [(cx, cy)]
    for q in range(-rings, rings + 1):
        for r in range(-rings, rings + 1):
            d = max(abs(q), abs(r), abs(q + r))
            if d == 0 or d > rings:
                continue
            pts.append((cx + step * (q + r / 2.0), cy + step * r * math.sqrt(3) / 2.0))
    return pts


def _lonlat_of(grid, pts):
    xs = np.array([p[0] for p in pts]) + 0.0
    ys = np.array([p[1] for p in pts]) + 0.0
    kx, ky = grid.world_to_km(xs, ys)
    lon, lat = unproject(np.asarray(kx), np.asarray(ky))
    return np.asarray(lon), np.asarray(lat)


class Terrain:
    """Mosaic of terrarium-encoded PNG tiles at zoom 6 (Web Mercator)."""

    def __init__(self):
        files = glob.glob(raw("terrain_z6", "6_*_*.png"))
        xy = [tuple(map(int, re.findall(r"6_(\d+)_(\d+)", os.path.basename(f))[0])) for f in files]
        self.x0, self.y0 = min(a for a, _ in xy), min(b for _, b in xy)
        nx, ny = max(a for a, _ in xy) - self.x0 + 1, max(b for _, b in xy) - self.y0 + 1
        self.z = 6
        self.img = np.zeros((ny * 256, nx * 256), dtype=np.float32)
        for f, (tx, ty) in zip(files, xy):
            a = np.asarray(Image.open(f).convert("RGB"), dtype=np.float32)
            e = a[:, :, 0] * 256 + a[:, :, 1] + a[:, :, 2] / 256 - 32768
            oy, ox = (ty - self.y0) * 256, (tx - self.x0) * 256
            self.img[oy:oy + 256, ox:ox + 256] = e

    def at(self, lon, lat):
        n = 2 ** self.z
        px = (np.asarray(lon) + 180) / 360 * n * 256 - self.x0 * 256
        lr = np.radians(np.asarray(lat))
        py = (1 - np.log(np.tan(lr) + 1 / np.cos(lr)) / math.pi) / 2 * n * 256 - self.y0 * 256
        px = np.clip(px.astype(int), 0, self.img.shape[1] - 1)
        py = np.clip(py.astype(int), 0, self.img.shape[0] - 1)
        return self.img[py, px]


# MODIS IGBP classes (value -> short key). 0 = water in the GIBS palette.
IGBP = {
    1: "forest", 2: "forest", 3: "forest", 4: "forest", 5: "forest",
    6: "shrub", 7: "shrub", 8: "savanna", 9: "savanna", 10: "grass", 11: "wetland",
    12: "crop", 13: "developed", 14: "crop", 15: "snow", 16: "barren", 17: "water",
}
COVER_KEYS = ["forest", "shrub", "savanna", "grass", "wetland", "crop", "developed", "snow", "barren", "water"]


class LandCover:
    def __init__(self):
        img = Image.open(raw("modis_lc", "igbp_2024.png")).convert("RGBA")
        self.a = np.asarray(img)
        xml = open(raw("modis_lc_cmap", "MODIS_IGBP_Land_Cover_Type.xml"), encoding="utf-8").read()
        self.lut = {}
        for m in re.finditer(r"<ColorMapEntry([^>]*)/?>", xml):
            attrs = dict(re.findall(r'(\w+)="([^"]*)"', m.group(1)))
            if "rgb" in attrs and "sourceValue" in attrs:
                r, g, b = map(int, attrs["rgb"].split(","))
                self.lut[(r, g, b)] = int(re.findall(r"\d+", attrs["sourceValue"])[0])
        # bbox of the WMS request: lat 5..38, lon 66..99
        self.lat0, self.lat1, self.lon0, self.lon1 = 5.0, 38.0, 66.0, 99.0

    def classes(self, lon, lat):
        h, w = self.a.shape[:2]
        px = ((np.asarray(lon) - self.lon0) / (self.lon1 - self.lon0) * w).astype(int).clip(0, w - 1)
        py = ((self.lat1 - np.asarray(lat)) / (self.lat1 - self.lat0) * h).astype(int).clip(0, h - 1)
        out = []
        for x, y in zip(px, py):
            r, g, b, al = self.a[y, x]
            if al == 0:
                out.append(None)
                continue
            v = self.lut.get((int(r), int(g), int(b)))
            out.append(IGBP.get(v) if v is not None else None)
        return out


def read_dap(path_dods, path_das, var):
    """Decode one OPeNDAP binary grid (time, lat, lon) -> (values with NaN for fill, lat, lon).

    Parsed by hand from the DAP2 layout: a text header, then XDR arrays, each prefixed by its length twice."""
    with open(path_das, encoding="utf-8") as f:
        block = re.search(r"\n    %s \{(.*?)\n    \}" % var, f.read(), re.S).group(1)
    attr = {k: float(v) for k, v in re.findall(r"(scale_factor|add_offset|_FillValue) (-?[\d.]+);", block)}
    with open(path_dods, "rb") as f:
        head, body = f.read().split(b"\nData:\n", 1)
    dims = [int(v) for v in re.findall(rb"\[time = (\d+)\]\[lat = (\d+)\]\[lon = (\d+)\]", head)[0]]
    pos = 0

    def take(dtype, n):
        nonlocal pos
        if int.from_bytes(body[pos:pos + 4], "big") != n:
            raise ValueError("unexpected array length in %s" % path_dods)
        a = np.frombuffer(body, dtype=dtype, count=n, offset=pos + 8)
        pos += 8 + a.nbytes
        return a

    # DAP2 sends both Int16 and Int32 arrays as 4-byte integers.
    v = take(">i4", dims[0] * dims[1] * dims[2]).astype(np.float64).reshape(dims)
    take(">f8", dims[0])
    lat, lon = take(">f8", dims[1]), take(">f8", dims[2])
    v = np.where(v == attr["_FillValue"], np.nan, v * attr["scale_factor"] + attr["add_offset"])
    return v, lat, lon


class Climate:
    """TerraClimate 1981-2010 means, built from the yearly files; India window sampled every 2/15 degree.

    (The ready-made 1981-2010 climatology files on the server hold data for January only.)"""

    YEARS = range(1981, 2011)

    def __init__(self):
        def year(var, y):
            stem = "%s_%d" % (var, y)
            v, lat, lon = read_dap(raw("terraclimate", stem + ".dods"), raw("terraclimate", stem + ".das"), var)
            filled = np.isfinite(v).sum(axis=(1, 2))
            if filled.min() == 0 or filled.min() < 0.99 * filled.max():
                raise ValueError("%s has months with missing data: %s" % (stem, filled.tolist()))
            return v, lat, lon

        prec = temp = 0.0
        for y in self.YEARS:
            p, self.lat, self.lon = year("ppt", y)
            prec = prec + p.sum(axis=0)
            temp = temp + (year("tmax", y)[0] + year("tmin", y)[0]).mean(axis=0) / 2.0
        self.prec, self.tavg = prec / len(self.YEARS), temp / len(self.YEARS)

    def at(self, lon, lat):
        """Nearest sample; NaN over sea and outside the downloaded window."""
        lon, lat = np.asarray(lon), np.asarray(lat)
        dx, dy = self.lon[1] - self.lon[0], self.lat[1] - self.lat[0]
        x = np.rint((lon - self.lon[0]) / dx).astype(int)
        y = np.rint((lat - self.lat[0]) / dy).astype(int)
        inside = (x >= 0) & (x < len(self.lon)) & (y >= 0) & (y < len(self.lat))
        x, y = x.clip(0, len(self.lon) - 1), y.clip(0, len(self.lat) - 1)
        return np.where(inside, self.prec[y, x], np.nan), np.where(inside, self.tavg[y, x], np.nan)


def sample_all(grid, water_mask_land):
    """Return per-cell elevation stats, cover fractions and climate for every cell."""
    terr, lc, clim = Terrain(), LandCover(), Climate()
    n = grid.n
    elev = np.zeros(n)
    emax = np.zeros(n)
    estd = np.zeros(n)
    cover = {k: np.zeros(n) for k in COVER_KEYS}
    rain = np.full(n, np.nan)
    temp = np.full(n, np.nan)
    for i in range(n):
        pts = _sample_points(grid, i, rings=3)
        lon, lat = _lonlat_of(grid, pts)
        e = terr.at(lon, lat)
        elev[i], emax[i], estd[i] = float(np.mean(e)), float(np.max(e)), float(np.std(e))
        if water_mask_land[i]:
            cls = lc.classes(lon, lat)
            valid = [c for c in cls if c]
            for c in valid:
                cover[c][i] += 1.0 / len(valid)
            p, t = clim.at(lon[:7], lat[:7])
            if not np.isfinite(p).any():  # coastal hex whose inner points fall on sea cells
                p, t = clim.at(lon, lat)
            if np.isfinite(p).any():
                rain[i] = float(np.nanmean(p))
                temp[i] = float(np.nanmean(t))
    return {"elev": elev, "emax": emax, "estd": estd, "cover": cover, "rain": rain, "temp": temp}
