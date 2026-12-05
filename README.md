# India as a strategy game

A Civilization-style hex map of India built from public data: districts, cities, GDP, workforce,
terrain, power plants, heritage sites, hazards. Inspired by Andrej Karpathy's
[usaciv](https://karpathy.ai/usaciv/); this is an independent reimplementation with its own code and art.

**Live:** https://akhilchandail1.github.io/india-civ/

**Source:** https://github.com/akhilchandail1/india-civ

## System design

A static site with no backend, database or API keys. An offline Python pipeline turns public datasets into
JSON files; the browser downloads those files and does all drawing and interaction itself.

```mermaid
flowchart LR
  S["Public data sources<br/>Census, RBI, NFHS-5,<br/>boundaries, rasters, hazards"] -->|scripts/fetch.sh| R[("data/raw")]
  R -->|scripts/build_data.py| P["Python pipeline"]
  P <--> C[("data/cache")]
  P --> J[("public/data/*.json")]
  J -->|HTTP GET| B["Browser app<br/>ES modules + canvas"]
  H["GitHub Pages<br/>(gh-pages branch)"] -->|serves public/| B
```

### Build time (Python)

| Stage | Modules | What it does |
|---|---|---|
| Grid | `common`, `geo` | Projects India (Albers equal-area) onto an 80 × 99 hex grid and assigns each hex a district, state and land/water type |
| Sampling | `raster` | Samples elevation, land cover, rainfall and temperature per hex (cached) |
| Joins | `census`, `economy` | Builds the 640 district rows and splits state GDP down to districts (modelled) |
| World | `world`, `lenses`, `sites` | Classifies terrain, computes lens values, places power plants, ports, airports, wonders and hazards |
| Tables | `tables`, `citybuild`, `cities`, `sources` | Writes district, state, city, national and source files |

### Run time (browser)

| Layer | Files | Role |
|---|---|---|
| Bootstrap and data | `main.js`, `data.js` | Loads the JSON files, builds lookup tables, holds the view state |
| Rendering | `render/`, `camera.js`, `hex.js` | Draws the map on a canvas, using cached layers at low zoom; handles pan and zoom |
| Interface | `ui/` | Top bar, lenses, search, tooltips, state and city panels, minimap, Almanac |
| Advisors | `advisors/` | Dashboards, charts and the data Explorer |
| Shareable state | `urlstate.js` | Keeps lens, selection and camera position in the URL hash |

### Design choices

- **Precomputed data:** heavy geospatial work happens once at build time, so the site can be served by any static host.
- **No front-end build step:** plain ES modules, with no framework or bundler.
- **Traceability:** `public/data/sources.json` records sources and licences, and modelled figures are marked ≈ in the UI.
- **Deployment:** `git subtree push --prefix public origin gh-pages`.

## Run

The site is static. Serve `public/` with any web server:

```bash
cd public && python3 -m http.server 8765 --bind 127.0.0.1
# open http://127.0.0.1:8765/
```

(Opening `index.html` from the file system will not work: browsers block `fetch` of local JSON.)

## Rebuild the data

```bash
python3 -m venv .venv
.venv/bin/pip install numpy shapely pyshp pillow pyproj openpyxl
scripts/fetch.sh                                  # downloads into data/raw/<source>/ and logs MANIFEST.tsv
.venv/bin/python -I scripts/build_data.py         # writes public/data/*.json (add --fresh to recompute caches)
.venv/bin/python -I -m unittest discover -s tests -v
```

Two inputs cannot be fetched by `fetch.sh` because the sites refuse scripted downloads; they were
retrieved with a headless browser service and are recorded in `data/raw/MANIFEST.tsv`:
the RBI Handbook of Statistics on Indian States 2024-25 tables (`data/raw/rbi_hsis/T*.xlsx`) and the
NIRF 2025 ranking page (`data/raw/nirf/OverallRanking2025.md`). The Census A-04 workbook and Wikidata
queries are fetched by the script (Wikidata may rate-limit; rerun later).

## Layout

- `scripts/fetch.sh` – downloads; `scripts/sparql/` – Wikidata queries
- `scripts/build_data.py` – pipeline entry; `scripts/pipeline/` – modules (grid, rasters, census, economy, cities, sites, lenses, sources)
- `public/` – the site: `js/render` (map, terrain art, banners, icons), `js/ui` (panels, lenses, search, almanac), `js/advisors` (nine advisors + Explorer)
- `tests/` – checks on the built data
- `data/raw/` – downloads (untrusted, never executed); `data/cache/` – pipeline caches

## Data and caveats

- Districts are the 640 districts of the **2011 Census**, India's latest census. Most social and workforce figures are 2011.
- Boundaries: Survey of India index map of 2011 districts (official depiction, all of J&K and Ladakh). Areas not enumerated in 2011 are shown as India with no Census values; they are split between J&K and Ladakh on an approximate line.
- GDP is official at state level (RBI Handbook, mostly 2023-24). District and city GDP is **modelled** (state sector GVA split by Census workers) and marked ≈ in the UI.
- Health: NFHS-5 (2019-21) district fact sheets matched to 2011 districts by name.
- Power plants: WRI Global Power Plant Database v1.3 (~2019-20), before the recent solar build-out. Mines and defence sites are not mapped.
- Rainfall and temperature: 1981-2010 means computed from TerraClimate v1.1 yearly files. `fetch.sh` downloads about 280 MB for them and can take a while. Rainfall is likely too high in some mountain areas (Leh reads about 540 mm, well above station records).
- Full source list with URLs, vintages and licences: Almanac → Sources in the app, or `public/data/sources.json`.

## Data sources

| Source | Publisher | Used for | Licence / terms |
|---|---|---|---|
| [Census of India 2011](https://censusindia.gov.in/), district abstract and houselisting | Registrar General of India (via a public GitHub mirror) | Population, literacy, household amenities, religion | GODL-India |
| [Census 2011 B-04 workers](https://github.com/mint-data/district-level-workers-data-census-2011) | Registrar General of India, collated by Mint | Workforce yields | GODL-India; collation MIT |
| [Census 2011 A-04 towns](https://censusindia.gov.in/nada/index.php/catalog/42876) | Registrar General of India | Cities and their growth | GODL-India |
| [District boundaries](https://github.com/datameet/maps/tree/master/Survey-of-India-Index-Maps) | Survey of India, via DataMeet | Outline, districts, states | CC BY 4.0 (DataMeet) |
| [NFHS-5 district fact sheets](https://github.com/sthejas87/nfhs5DistrictAmenityAnalysis) | MoHFW / IIPS (public GitHub CSV) | Health and wellbeing | GODL-India |
| [Handbook of Statistics on Indian States](https://www.rbi.org.in/Scripts/AnnualPublications.aspx?head=Handbook+of+Statistics+on+Indian+States) | Reserve Bank of India | GDP and state indicators | Reproduced with attribution |
| [NIRF 2025 ranking](https://www.nirfindia.org/Rankings/2025/OverallRanking.html) | Ministry of Education | University wonders | Government publication |
| [Global Power Plant Database v1.3](https://datasets.wri.org/dataset/globalpowerplantdatabase) | World Resources Institute | Power plants | CC BY 4.0 |
| [TerraClimate v1.1](https://www.climatologylab.org/terraclimate.html) | Climatology Lab | Rainfall, temperature, terrain | CC BY 4.0 |
| [MODIS MCD12Q1 land cover](https://gibs.earthdata.nasa.gov/) | NASA / USGS | Biomes, forest, farmland, built-up | No restrictions |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Mapzen / AWS Open Data | Elevation, hills, mountains | Various open licences |
| [Natural Earth](https://www.naturalearthdata.com/) | Natural Earth | Coasts, neighbours, rivers, roads, rail, ports | Public domain |
| [OurAirports](https://ourairports.com/data/) | OurAirports | Airports | Public domain |
| [ComCat earthquakes](https://earthquake.usgs.gov/fdsnws/event/1/) | USGS | Earthquake lens | Public domain |
| [IBTrACS](https://www.ncei.noaa.gov/products/international-best-track-archive) | NOAA NCEI | Cyclone lens | Public domain |
| [Wikidata](https://query.wikidata.org/) | Wikimedia | Heritage sites, parks, universities | CC0 |
| [GeoNames](https://www.geonames.org/) | GeoNames | City coordinates | CC BY 4.0 |

## APIs and external services

None of these needs an API key.

| Service | When | Purpose |
|---|---|---|
| TerraClimate THREDDS / OPeNDAP | Data build | Download the India window of yearly climate grids |
| NASA GIBS WMS | Data build | Land-cover image and its colour map |
| USGS FDSN Event API | Data build | Earthquakes of magnitude 5+ |
| Wikidata SPARQL | Data build | Heritage sites, national parks, universities (`scripts/sparql/`) |
| AWS Terrain Tiles (S3) | Data build | Elevation tiles |
| Direct file downloads (GitHub, Natural Earth, NOAA, WRI, OurAirports, GeoNames, Census) | Data build | Raw datasets, listed in `scripts/fetch.sh` |
| Firecrawl (headless browser service) | One-off manual step | Retrieve the RBI tables and NIRF page; not called by any script |
| Google Fonts | In the browser | Cinzel and Inter typefaces |
| GitHub Pages | Hosting | Serves the static site |

## Third-party libraries and tools

The website uses **no JavaScript libraries or frameworks**: it is plain ES modules on standard browser APIs
(Canvas, Fetch, History, Clipboard).

The data pipeline uses these Python packages (versions tested with Python 3.9.6):

| Package | Version | Purpose |
|---|---|---|
| [NumPy](https://numpy.org/) | 2.0.2 | Array maths for grid and raster sampling |
| [Shapely](https://shapely.readthedocs.io/) | 2.0.7 | Geometry: hex-to-district overlap, unions, spatial index |
| [PyShp](https://github.com/GeospatialPython/pyshp) | 3.1.10 | Reading shapefiles (boundaries, Natural Earth) |
| [pyproj](https://pyproj4.github.io/pyproj/) | 3.6.1 | Map projection (Albers equal-area) |
| [Pillow](https://python-pillow.org/) | 11.3.0 | Reading elevation and land-cover images |
| [openpyxl](https://openpyxl.readthedocs.io/) | 3.1.5 | Reading Census and RBI Excel files |

Tools: Bash and `curl` for downloads, Python's `unittest` for tests, and `http.server` for local preview.

## Licence

The **code** is under the [MIT licence](LICENSE). The **data** in `public/data/` is derived from third-party sources and is
not covered by MIT: each source keeps its own terms, and reuse must credit it. In particular:

- District boundaries: Survey of India index maps via [DataMeet](https://github.com/datameet/maps) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/))
- Climate: [TerraClimate](https://www.climatologylab.org/terraclimate.html) (Abatzoglou et al. 2018, CC BY 4.0)
- Power plants: [WRI Global Power Plant Database](https://datasets.wri.org/dataset/globalpowerplantdatabase) (CC BY 4.0)
- Place coordinates: [GeoNames](https://www.geonames.org/) (CC BY 4.0)
- Census of India 2011 and NFHS-5 (Government Open Data License - India), Reserve Bank of India, NIRF (Ministry of Education)
- Natural Earth, OurAirports, USGS, NOAA, NASA (public domain or unrestricted); Wikidata (CC0); AWS Terrain Tiles (see its registry page)

The sources have been aggregated, reprojected and in places modelled; none of the publishers endorses this project.
