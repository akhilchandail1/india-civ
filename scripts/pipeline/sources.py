"""sources.json: every input with publisher, URL, vintage, licence, what it feeds, and the files fetched."""
import csv
import hashlib
import os

import common as C

SOURCES = [
    ("census2011", "Census of India 2011: Primary Census Abstract and Houselisting tables (district level)",
     "Office of the Registrar General & Census Commissioner, India",
     "https://censusindia.gov.in/", "Government Open Data License - India (GODL); mirrored from the Kaggle 'india-census' compilation",
     "Census 2011 (enumerated Feb 2011; India has not held a census since)",
     ["Population, density, sex ratio, SC/ST, literacy, education", "Household amenities (electricity, LPG, latrine, water, internet, vehicles)",
      "Religion lenses", "District Explorer"]),
    ("census2011_b04", "Census of India 2011, B-04: workers by industrial category (NIC-2008 sections), district level",
     "Office of the Registrar General & Census Commissioner, India (collated by Mint)",
     "https://github.com/mint-data/district-level-workers-data-census-2011", "GODL-India; collation MIT licence (attribute Census 2011 and Mint)",
     "Census 2011", ["Food, Production, Science and Culture yields", "City districts (location quotients)", "City citizens"]),
    ("census2011_a04", "Census of India 2011, A-04: towns and urban agglomerations of Class I (100,000+)",
     "Office of the Registrar General & Census Commissioner, India",
     "https://censusindia.gov.in/nada/index.php/catalog/42876", "GODL-India", "Census 2011 (with 2001 for growth)",
     ["Cities and their populations", "City growth 2001-2011", "City member districts"]),
    ("soi_districts", "Survey of India index map: districts of the 2011 Census",
     "Survey of India (via DataMeet 'maps' repository)", "https://github.com/datameet/maps/tree/master/Survey-of-India-Index-Maps",
     "Survey of India data; DataMeet repository CC BY 4.0", "2011 boundaries",
     ["India's outline (official depiction incl. all of J&K and Ladakh)", "District and state borders", "Hex ownership"]),
    ("nfhs5", "National Family Health Survey 5 (2019-21): district fact sheets",
     "Ministry of Health & Family Welfare / IIPS (flattened CSV from a public GitHub repository)",
     "https://github.com/sthejas87/nfhs5DistrictAmenityAnalysis", "GODL-India (underlying fact sheets)", "2019-21",
     ["Wellbeing lens", "Health and NFHS columns in the Explorer"]),
    ("rbi_hsis", "Handbook of Statistics on Indian States 2024-25", "Reserve Bank of India",
     "https://www.rbi.org.in/Scripts/AnnualPublications.aspx?head=Handbook+of+Statistics+on+Indian+States",
     "RBI publication (reproduced with attribution)", "Released 11 Dec 2025; GSDP mostly 2023-24 (base 2011-12)",
     ["Gold yield (GSDP)", "Modelled district/city GDP", "State panels: MPI, life expectancy, unemployment"]),
    ("wri_gppd", "Global Power Plant Database v1.3", "World Resources Institute",
     "https://datasets.wri.org/dataset/globalpowerplantdatabase", "CC BY 4.0", "v1.3 (2021; capacity data up to ~2019-20)",
     ["Energy resources on the map", "Energy advisor"]),
    ("ourairports", "OurAirports airport list", "OurAirports", "https://ourairports.com/data/", "Public domain",
     "Downloaded Dec 2026", ["Airports (large and medium with scheduled service)", "Aerodrome districts"]),
    ("ne", "Natural Earth 1:10m: land, countries, lakes, rivers, roads, railroads, ports", "Natural Earth",
     "https://www.naturalearthdata.com/", "Public domain", "v5", ["Neighbouring land and coasts", "Rivers, roads, railways", "Ports"]),
    ("terrain", "Terrain Tiles (terrarium encoding), zoom 6", "Mapzen / AWS Open Data (SRTM, GMTED, ETOPO1 derived)",
     "https://registry.opendata.aws/terrain-tiles/", "Various open licences; see attribution on the registry page", "Static",
     ["Elevation, hills and mountains"]),
    ("modis_lc", "MODIS MCD12Q1 land cover type (IGBP), 2024, via NASA GIBS", "NASA / USGS LP DAAC",
     "https://gibs.earthdata.nasa.gov/", "NASA data: no restrictions", "2024", ["Biomes and features", "Forest, farmland and built-up lenses"]),
    ("terraclimate", "TerraClimate v1.1 monthly climate, 1981-2010", "Climatology Lab (Abatzoglou et al. 2018)",
     "https://www.climatologylab.org/terraclimate.html", "CC BY 4.0", "1981-2010 means of yearly files", ["Rainfall lens", "Terrain classification"]),
    ("usgs_quakes", "ANSS Comprehensive Earthquake Catalog (ComCat), M5+", "U.S. Geological Survey",
     "https://earthquake.usgs.gov/fdsnws/event/1/", "Public domain", "1970-2025", ["Earthquakes lens", "Hazards advisor"]),
    ("ibtracs", "IBTrACS v04r01, North Indian basin", "NOAA NCEI", "https://www.ncei.noaa.gov/products/international-best-track-archive",
     "Public domain", "1980-2024 tracks", ["Cyclones lens", "Hazards advisor"]),
    ("wikidata", "Wikidata: World Heritage Sites, national parks and universities in India", "Wikimedia Foundation",
     "https://query.wikidata.org/", "CC0", "Queried Dec 2026", ["Wonders (UNESCO sites, largest national parks)", "University coordinates"]),
    ("nirf", "NIRF 2025 Overall ranking", "Ministry of Education, Government of India",
     "https://www.nirfindia.org/Rankings/2025/OverallRanking.html", "Government publication", "2025",
     ["University wonders"]),
    ("geonames", "GeoNames cities15000 gazetteer", "GeoNames", "https://www.geonames.org/", "CC BY 4.0", "Downloaded Dec 2026",
     ["City coordinates", "State capitals"]),
]

PREFIX = {"census2011": ["census2011_pca"], "census2011_b04": ["mint_workers"], "census2011_a04": ["census2011_a04"],
          "soi_districts": ["soi_districts"], "nfhs5": ["nfhs5_full"], "rbi_hsis": ["rbi_hsis"], "wri_gppd": ["wri_gppd"],
          "ourairports": ["ourairports"], "ne": ["ne_"], "terrain": ["terrain_z6"], "modis_lc": ["modis_lc"],
          "terraclimate": ["terraclimate"], "usgs_quakes": ["usgs_quakes"], "ibtracs": ["ibtracs"], "wikidata": ["wd_"],
          "nirf": ["nirf"], "geonames": ["geonames"]}


def _sha(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def write_sources():
    manifest = []
    mpath = C.raw("MANIFEST.tsv")
    if os.path.exists(mpath):
        for row in csv.reader(open(mpath, encoding="utf-8"), delimiter="\t"):
            if len(row) >= 3:
                manifest.append(row)
    out = []
    for sid, title, pub, url, lic, vint, used in SOURCES:
        files = []
        for f, u, t in manifest:
            if any(f.startswith(p) for p in PREFIX[sid]) and not f.startswith("terrain_z6/") or (sid == "terrain" and f.startswith("terrain_z6/6_46_27")):
                p = C.raw(f)
                files.append({"file": f, "url": u, "retrieved": t, "bytes": os.path.getsize(p) if os.path.exists(p) else None,
                              "sha256": _sha(p) if os.path.exists(p) else None})
        if sid == "terraclimate":  # 180 yearly files: one summary line, like the terrain tiles
            files = [{"file": "terraclimate/{ppt,tmax,tmin}_{1981..2010}.dods (+ .das)",
                      "url": "http://thredds.northwestknowledge.net:8080/thredds/dodsC/TERRACLIMATE_ALL/data/"}]
        if sid == "terrain":
            n = sum(1 for f, _, _ in manifest if f.startswith("terrain_z6/"))
            files.append({"file": "terrain_z6/*.png (%d tiles, x 43-49, y 24-31)" % n,
                          "url": "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/{x}/{y}.png"})
        out.append({"id": sid, "title": title, "publisher": pub, "homepage": url, "license": lic, "vintage": vint,
                    "used_for": used, "files": files})
    C.write_json("sources.json", out)
