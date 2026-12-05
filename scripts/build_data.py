"""Build every JSON file in public/data from the raw downloads in data/raw.

Run:  .venv/bin/python -I scripts/build_data.py
(-I keeps the interpreter from importing anything from the working directory; the pipeline
package is added to sys.path explicitly from this script's own folder.)"""
import os
import pickle
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "pipeline"))

import numpy as np  # noqa: E402

import common as C  # noqa: E402
import geo  # noqa: E402
import raster  # noqa: E402
import census  # noqa: E402
import economy  # noqa: E402
import world  # noqa: E402
import tables  # noqa: E402


def cached(name, fn):
    os.makedirs(C.CACHE, exist_ok=True)
    p = os.path.join(C.CACHE, name + ".pkl")
    if os.path.exists(p) and "--fresh" not in sys.argv:
        with open(p, "rb") as f:
            return pickle.load(f)
    t = time.time()
    v = fn()
    with open(p, "wb") as f:
        pickle.dump(v, f)
    print("  computed %s in %.1fs" % (name, time.time() - t))
    return v


def main():
    grid = C.Grid()
    print("grid %d x %d = %d hexes" % (grid.cols, grid.rows, grid.n))
    gdist = geo.load_districts()
    cells = cached("cells", lambda: geo.build_cells(grid, gdist))
    land = cells["water"] == geo.WATER_LAND
    samples = cached("samples", lambda: raster.sample_all(grid, land))
    rows = census.build_districts(gdist)
    print("districts joined: %d" % len(rows))
    # GDP must be on the rows before the lenses (built inside build_world) read it.
    gdp = economy.apportion_gdp(economy.state_economy()[0], rows)
    for r in rows:
        r["gdp"] = gdp.get(r["code"])
    ctx = world.build_world(grid, gdist, cells, samples, rows)
    tables.build_tables(grid, gdist, cells, rows, ctx)
    print("done")


if __name__ == "__main__":
    main()
