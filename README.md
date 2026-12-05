# India as a strategy game

A Civilization-style hex map of India built from public data: districts, cities, GDP, workforce,
terrain, power plants, heritage sites, hazards. Inspired by Andrej Karpathy's
[usaciv](https://karpathy.ai/usaciv/); this is an independent reimplementation with its own code and art.

**Live:** https://akhilchandail1.github.io/india-civ/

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
