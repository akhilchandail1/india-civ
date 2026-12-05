"""Checks on the built data in public/data (run scripts/build_data.py first).

Run:  .venv/bin/python -I -m unittest discover -s tests -v
"""
import json
import math
import os
import sys
import unittest

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, os.path.join(ROOT, "scripts", "pipeline"))
OUT = os.path.join(ROOT, "public", "data")


def load(name):
    with open(os.path.join(OUT, name + ".json"), encoding="utf-8") as f:
        return json.load(f)


class Totals(unittest.TestCase):
    """Totals against published national figures."""

    @classmethod
    def setUpClass(cls):
        cls.nation, cls.world, cls.states = load("nation"), load("world"), load("states")
        cls.districts, cls.cities = load("districts"), load("cities")["cities"]

    def test_population_matches_census_2011(self):
        # Census of India 2011 final population: 1,210,854,977
        self.assertEqual(self.nation["population"], 1210854977)
        self.assertEqual(sum(s["population"] for s in self.states), 1210854977)

    def test_hex_population_preserves_total(self):
        self.assertAlmostEqual(sum(self.world["pop"]) / 1210854977, 1.0, delta=1e-4)

    def test_district_count(self):
        self.assertEqual(len(self.districts["rows"]), 640)  # 2011 Census districts

    def test_gdp_close_to_national_accounts(self):
        # India's nominal GDP 2023-24 is about Rs 295-301 lakh crore (MoSPI); the sum of state GSDPs
        # differs from national GDP by construction, so allow a wide band.
        self.assertTrue(2.8e14 < self.nation["gdp"] < 3.2e14, self.nation["gdp"])

    def test_largest_agglomerations(self):
        by = {c["name"]: c for c in self.cities}
        self.assertEqual(by["Mumbai"]["population"], 18394912)  # Greater Mumbai UA, Census 2011
        self.assertEqual(by["Delhi"]["population"], 16349831)   # Delhi UA, Census 2011
        self.assertEqual(by["Kolkata"]["population"], 14057991)

    def test_class_one_urban_population(self):
        tot = sum(c["population"] for c in self.cities)
        self.assertTrue(2.5e8 < tot < 2.7e8, tot)
        self.assertGreaterEqual(len(self.cities), 455)

    def test_workers_b04_consistent_with_pca(self):
        # B-04 industry counts and the PCA worker total are separate Census tables: they should agree.
        nat_jobs = sum(self.nation["jobs"].values())
        self.assertAlmostEqual(nat_jobs / self.nation["workers"], 1.0, delta=0.01)


class Coverage(unittest.TestCase):
    """Join coverage between sources."""

    @classmethod
    def setUpClass(cls):
        cls.world, cls.districts = load("world"), load("districts")
        cls.cities, cls.res, cls.wonders = load("cities"), load("resources"), load("wonders")

    def test_every_district_has_hexes(self):
        self.assertTrue(all(r["cells"] for r in self.districts["rows"]))

    def test_nfhs_match_rate(self):
        rows = self.districts["rows"]
        rate = sum(1 for r in rows if r["nfhs_name"]) / len(rows)
        self.assertGreater(rate, 0.85, rate)

    def test_cities_and_sites_on_indian_land(self):
        W = self.world
        for c in self.cities["cities"]:
            self.assertEqual(W["water"][c["cell"]], 0, c["name"])
        for it in self.res["items"] + self.wonders["wonders"]:
            self.assertEqual(W["water"][it["cell"]], 0, it["name"])
        self.assertLessEqual(len(self.cities["skipped"]), 8)

    def test_official_boundary_extent(self):
        """The official depiction runs north of 36.5N in Ladakh (incl. areas not enumerated)."""
        import common as C
        g = C.Grid()
        lats = [C.unproject(*g.center_km(i))[1] for i, w in enumerate(self.world["water"]) if w == 0]
        self.assertGreater(max(lats), 36.5)
        self.assertLess(min(lats), 8.5)  # Kanyakumari / Nicobar
        names = {s["name"] for s in self.world["states"]}
        self.assertTrue({"Ladakh", "Jammu & Kashmir", "Telangana"} <= names)

    def test_unesco_sites(self):
        n = sum(1 for w in self.wonders["wonders"] if w["rule"] == "unesco")
        self.assertTrue(40 <= n <= 46, n)


class Values(unittest.TestCase):
    """Value sanity: ranges and no silent fills."""

    @classmethod
    def setUpClass(cls):
        cls.lenses = {l["id"]: l for l in load("lenses")["lenses"]}
        cls.world = load("world")

    def rng(self, lid, lo, hi):
        v = [x for x in self.lenses[lid]["values"] if x is not None]
        self.assertTrue(v, lid)
        self.assertGreaterEqual(min(v), lo, lid)
        self.assertLessEqual(max(v), hi, lid)

    def test_income_lens_has_real_values(self):
        L = self.lenses["gdp_pc"]
        v = [x for x in L["values"] if x is not None]
        self.assertGreater(len(set(v)), 300)
        self.assertGreater(min(v), 5000)  # rupees per person; zero would mean a broken join
        self.assertLess(L["domain"][0], L["domain"][1])

    def test_no_lens_is_constant(self):
        for lid, L in self.lenses.items():
            self.assertGreater(len({x for x in L["values"] if x is not None}), 1, lid)

    def test_ranges(self):
        self.rng("literacy", 20, 100)
        self.rng("sex_ratio", 600, 1300)
        for pct in ("urban", "tribes", "cars", "electricity", "graduates", "internet", "latrine", "lpg",
                    "forest", "farmland", "developed", "faith_minority"):
            self.rng(pct, 0, 100)
        self.rng("rain", 20, 12000)
        self.rng("cyclones", 0, 200)

    def test_lenses_only_on_land(self):
        W = self.world["water"]
        for l in self.lenses.values():
            for i, v in enumerate(l["values"]):
                if v is not None:
                    self.assertEqual(W[i], 0, l["id"])

    def test_lens_count_and_sources(self):
        self.assertGreaterEqual(len(self.lenses), 19)
        src = {s["id"] for s in load("sources")}
        alias = {"census2011", "rbi_hsis", "nfhs5", "ibtracs", "usgs_quakes", "modis_lc", "terraclimate"}
        for l in self.lenses.values():
            self.assertIn(l["source"], src | alias)
            self.assertIn(l["source"], src, "lens %s cites unknown source %s" % (l["id"], l["source"]))

    def test_unenumerated_area_has_no_census_values(self):
        W = self.world
        un = [i for i, w in enumerate(W["water"]) if w == 0 and W["district"][i] < 0]
        self.assertTrue(un, "expected hexes not enumerated in 2011")
        for i in un:
            self.assertIsNone(self.lenses["literacy"]["values"][i])

    def test_modelled_gdp_sums_to_states(self):
        st = {s["name"]: s for s in load("states")}
        rows = load("districts")["rows"]
        k = [c["id"] for c in load("districts")["columns"]].index("gdp")
        for name, s in st.items():
            if not s["gdp"]:
                continue
            tot = sum(r["v"][k] or 0 for r in rows if r["state"] == name)
            self.assertAlmostEqual(tot / s["gdp"], 1.0, delta=0.01, msg=name)


if __name__ == "__main__":
    unittest.main()
