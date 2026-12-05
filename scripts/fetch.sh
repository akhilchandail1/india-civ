#!/usr/bin/env bash
# Download every raw input into data/raw/<source>/ (one fresh directory per source).
# Raw files are treated as untrusted data: nothing in data/raw is ever executed.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/data/raw"
mkdir -p "$R"
UA="Mozilla/5.0 (compatible; indiaciv-data-fetch)"
dl() { # dir file url
  mkdir -p "$R/$1"
  if [ -s "$R/$1/$2" ]; then echo "have $1/$2"; return; fi
  if curl -g -sSL --fail -A "$UA" --retry 5 --retry-delay 15 --retry-all-errors -m 600 -o "$R/$1/$2" "$3"; then
    echo "ok   $1/$2 $(wc -c <"$R/$1/$2")"
    printf '%s\t%s\t%s\n' "$1/$2" "$3" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$R/MANIFEST.tsv"
  else echo "FAIL $1/$2 <- $3"; rm -f "$R/$1/$2"; fi
}
GH=https://raw.githubusercontent.com
# --- Census of India 2011 (district Primary Census Abstract + houselisting, Kaggle "india-census" mirror)
dl census2011_pca india-districts-census-2011.csv $GH/nishusharma1608/India-Census-2011-Analysis/master/india-districts-census-2011.csv
# --- Census 2011 B-04 main+marginal workers by NIC-2008 industrial category (collated by Mint)
dl mint_workers all-workers-2011.csv $GH/mint-data/district-level-workers-data-census-2011/master/all-workers-2011.csv
# --- Survey of India index map: 2011 Census districts (DataMeet mirror)
for e in shp shx dbf prj; do
  dl soi_districts India-Districts-2011Census.$e https://github.com/datameet/maps/raw/master/Survey-of-India-Index-Maps/Boundaries/India-Districts-2011Census.$e
done
# --- NFHS-5 district fact sheets (2019-21), parsed to CSV
dl nfhs5 NFHS-5-Districts.csv $GH/pratapvardhan/NFHS-5/master/NFHS-5-Districts.csv
dl nfhs5 NFHS-5-States.csv $GH/pratapvardhan/NFHS-5/master/NFHS-5-States.csv
# --- NFHS-5 (2019-21) district fact sheets, all 707 districts, flattened to one CSV
dl nfhs5_full NFHS_5_India_Districts_Factsheet_Data.csv $GH/sthejas87/nfhs5DistrictAmenityAnalysis/HEAD/NFHS_5_India_Districts_Factsheet_Data.csv
# --- RBI Handbook of Statistics on Indian States 2024-25 (released 11 Dec 2025), Tables 7,9,10,13,21,29,33,41,49,140.
# rbidocs.rbi.org.in serves a JavaScript bot check to curl, so these xlsx files were retrieved with a
# headless browser service (Firecrawl, formats=["file"]) and saved as data/raw/rbi_hsis/T<n>.xlsx.
# File names on rbidocs: see data/raw/MANIFEST.tsv. This script only checks they are present.
for n in 7 9 10 13 21 29 33 41 49 140; do
  [ -s "$R/rbi_hsis/T$n.xlsx" ] && file "$R/rbi_hsis/T$n.xlsx" | grep -q 'Excel' || echo "MISSING rbi_hsis/T$n.xlsx (fetch manually, see comment)"
done
# --- Natural Earth (public domain)
NE=https://naciscdn.org/naturalearth
dl ne_countries ne_10m_admin_0_countries.zip $NE/10m/cultural/ne_10m_admin_0_countries.zip
dl ne_land ne_10m_land.zip $NE/10m/physical/ne_10m_land.zip
dl ne_rivers ne_10m_rivers_lake_centerlines.zip $NE/10m/physical/ne_10m_rivers_lake_centerlines.zip
dl ne_lakes ne_10m_lakes.zip $NE/10m/physical/ne_10m_lakes.zip
dl ne_roads ne_10m_roads.zip $NE/10m/cultural/ne_10m_roads.zip
dl ne_rail ne_10m_railroads.zip $NE/10m/cultural/ne_10m_railroads.zip
# --- WRI Global Power Plant Database v1.3 (CC BY 4.0)
dl wri_gppd global_power_plant_database_v_1_3.zip https://wri-dataportal-prod.s3.amazonaws.com/manual/global_power_plant_database_v_1_3.zip
# --- OurAirports (public domain)
dl ourairports airports.csv https://davidmegginson.github.io/ourairports-data/airports.csv
# --- USGS earthquakes M5+ since 1970 within India's bounding box (public domain)
dl usgs_quakes quakes.csv "https://earthquake.usgs.gov/fdsnws/event/1/query.csv?starttime=1970-01-01&endtime=2026-01-01&minmagnitude=5&minlatitude=5&maxlatitude=38&minlongitude=66&maxlongitude=99&orderby=time-asc"
# --- NOAA IBTrACS v04r01, North Indian basin (public domain)
dl ibtracs ibtracs.NI.list.v04r01.csv https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.NI.list.v04r01.csv
# --- TerraClimate v1.1 yearly files 1981-2010 (CC BY 4.0): India window, every fourth 1/30-degree cell, via OPeNDAP
TC=http://thredds.northwestknowledge.net:8080/thredds/dodsC/TERRACLIMATE_ALL/data
for y in $(seq 1981 2010); do for v in ppt tmax tmin; do
  dl terraclimate "${v}_$y.das" "$TC/TerraClimate_${v}_$y.nc.das"
  dl terraclimate "${v}_$y.dods" "$TC/TerraClimate_${v}_$y.nc.dods?${v}[0:1:11][1315:4:2275][7430:4:8350]"
done; done
# --- MODIS MCD12Q1 IGBP land cover (2024) rendered by NASA GIBS WMS, plus its colour map (public domain)
dl modis_lc igbp_2024.png "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=MODIS_Combined_L3_IGBP_Land_Cover_Type_Annual&STYLES=&CRS=EPSG:4326&BBOX=5,66,38,99&WIDTH=2640&HEIGHT=2640&FORMAT=image/png&TIME=2024-01-01"
dl modis_lc_cmap MODIS_IGBP_Land_Cover_Type.xml https://gibs.earthdata.nasa.gov/colormaps/v1.3/MODIS_IGBP_Land_Cover_Type.xml
# --- Elevation: Mapzen/AWS Terrain Tiles (terrarium encoding, zoom 6), SRTM/GMTED/ETOPO derived
for x in $(seq 43 49); do for y in $(seq 24 31); do
  dl terrain_z6 "6_${x}_${y}.png" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/6/$x/$y.png"
done; done
# --- Census 2011 A-04: towns and UAs of Class I (100,000+), official xlsx from the Census NADA catalogue
dl census2011_a04 CLASS_I.xlsx "https://censusindia.gov.in/nada/index.php/catalog/42876/download/46544"
# --- GeoNames gazetteer (CC BY 4.0): coordinates for Census towns
dl geonames cities15000.zip https://download.geonames.org/export/dump/cities15000.zip
dl geonames_admin1 admin1CodesASCII.txt https://download.geonames.org/export/dump/admin1CodesASCII.txt
dl ne_ports ne_10m_ports.zip $NE/10m/cultural/ne_10m_ports.zip
# --- Wikidata SPARQL (CC0): UNESCO World Heritage Sites, national parks, universities in India
WQ=https://query.wikidata.org/sparql
wd() { mkdir -p "$R/$1"; [ -s "$R/$1/$2" ] && { echo "have $1/$2"; return; }
  curl -sSL --fail -A "$UA" -H 'Accept: application/sparql-results+json' --data-urlencode "query@$ROOT/scripts/sparql/$3" "$WQ" -o "$R/$1/$2" \
   && { echo "ok   $1/$2 $(wc -c <"$R/$1/$2")"; printf '%s\t%s\t%s\n' "$1/$2" "wikidata:$3" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$R/MANIFEST.tsv"; } || echo "FAIL $1/$2"; }
wd wd_heritage heritage.json heritage.rq
sleep 8; wd wd_parks parks.json parks.rq
sleep 8; wd wd_univ universities.json universities.rq
echo done
