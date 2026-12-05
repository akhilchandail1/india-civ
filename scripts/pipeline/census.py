"""District table: Census 2011 PCA + houselisting, B-04 workers by industry, NFHS-5 health."""
import csv
import difflib

from common import raw, num, norm_key, canon_state

# Census 2011 B-04 industrial categories (NIC-2008 sections) -> our industry groups
INDUSTRIES = [
    # id, label, columns in all-workers-2011.csv, yield
    ("cultivators", "Cultivators", ["Total_Cultivators"], "food"),
    ("farm_labour", "Farm labourers", ["Total_Labourers"], "food"),
    ("livestock", "Livestock, forestry & fishing", ["Total_Forestry"], "food"),
    ("mining", "Mining & quarrying", ["Total_B"], "production"),
    ("household_industry", "Household industry", ["Total_C_HHI"], "production"),
    ("manufacturing", "Factories (non-household)", ["Total_C_NonHHI"], "production"),
    ("utilities", "Power, gas & water", ["Total_DE"], None),
    ("construction", "Construction", ["Total_F"], "production"),
    ("trade", "Trade & repair", ["Total_G_HHI", "Total_G_NonHHI"], None),
    ("transport", "Transport & storage", ["Total_H"], None),
    ("hospitality", "Hotels & restaurants", ["Total_I"], None),
    ("ict", "Information & communication", ["Total_J_HHI", "Total_J_NonHHI"], "science"),
    ("finance_prof", "Finance, real estate & professional", ["Total_KM"], "science"),
    ("government", "Public administration & support", ["Total_NO"], None),
    ("edu_health", "Education & health", ["Total_PQ"], None),
    ("other_services", "Arts, personal & other services", ["Total_RU_HHI", "Total_RU_NonHHI"], "culture"),
]
IND_IDS = [i[0] for i in INDUSTRIES]

RELIGIONS = [("hindu", "Hindus"), ("muslim", "Muslims"), ("christian", "Christians"), ("sikh", "Sikhs"),
             ("buddhist", "Buddhists"), ("jain", "Jains"), ("other_rel", "Others_Religions")]

NFHS_COLS = {
    "electricity_nfhs": 11, "sanitation": 13, "clean_fuel": 14, "insured": 16, "women_10yr_school": 19,
    "institutional_births": 46, "vaccinated": 53, "stunted": 77, "child_anaemia": 85, "women_anaemia": 88,
}


def load_pca():
    rows = list(csv.DictReader(open(raw("census2011_pca", "india-districts-census-2011.csv"), encoding="utf-8")))
    out = {}
    for r in rows:
        g = lambda k: num(r[k]) or 0.0
        pop = g("Population")
        hh = g("Households")
        d = {
            "code": r["District code"].strip(),
            "pop": pop, "male": g("Male"), "female": g("Female"), "literate": g("Literate"),
            "sc": g("SC"), "st": g("ST"), "workers": g("Workers"), "main_workers": g("Main_Workers"),
            "female_workers": g("Female_Workers"),
            "households": hh, "urban_hh": g("Urban_Households"),
            "hh_internet": g("Households_with_Internet"), "hh_computer": g("Households_with_Computer"),
            "hh_lpg": g("LPG_or_PNG_Households"), "hh_electric": g("Housholds_with_Electric_Lighting"),
            "hh_car": g("Households_with_Car_Jeep_Van"), "hh_two_wheeler": g("Households_with_Scooter_Motorcycle_Moped"),
            "hh_tv": g("Households_with_Television"), "hh_phone": g("Households_with_Telephone_Mobile_Phone"),
            "hh_latrine": g("Having_latrine_facility_within_the_premises_Total_Households"),
            "hh_tap": g("Main_source_of_drinking_water_Tapwater_Households"),
            "hh_owned": g("Ownership_Owned_Households"), "hh_rented": g("Ownership_Rented_Households"),
            "graduates": g("Graduate_Education"), "edu_total": g("Total_Education"),
            "illiterate_edu": g("Illiterate_Education"),
            "age_0_29": g("Age_Group_0_29"), "age_30_49": g("Age_Group_30_49"), "age_50": g("Age_Group_50"),
        }
        for k, col in RELIGIONS:
            d[k] = g(col)
        d["rel_not_stated"] = g("Religion_Not_Stated")
        out[d["code"]] = d
    return out


def load_workers():
    out = {}
    with open(raw("mint_workers", "all-workers-2011.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            if r["Rural_or_Urban"].strip() != "Total" or r["Age"].strip() != "Total":
                continue
            code = str(int(r["District_Code"]))
            jobs = {}
            for iid, _, cols, _ in INDUSTRIES:
                jobs[iid] = sum(num(r[c]) or 0.0 for c in cols)
            out[code] = {"jobs": jobs, "workers_b04": num(r["Total_Workers"]) or 0.0}
    return out


def load_nfhs(districts):
    """Match NFHS-5 (2019-21) districts to 2011 districts by state + name. Returns {code: {...}}."""
    rows = list(csv.reader(open(raw("nfhs5_full", "NFHS_5_India_Districts_Factsheet_Data.csv"),
                                encoding="utf-8", errors="replace")))
    by_state = {}
    for r in rows[1:]:
        st = canon_state(r[1])
        if st in ("Telangana",):
            pass
        by_state.setdefault(st, []).append(r)
    out, used = {}, set()
    for d in districts:
        st = d["state"]
        cands = by_state.get(st, [])
        if st == "Telangana":
            cands = cands + by_state.get("Andhra Pradesh", [])
        if st == "Ladakh":
            cands = cands + by_state.get("Jammu & Kashmir", [])
        keys = {norm_key(r[0]): r for r in cands}
        k = norm_key(d["name"])
        hit = keys.get(k)
        if hit is None:
            m = difflib.get_close_matches(k, list(keys), n=1, cutoff=0.85)
            hit = keys[m[0]] if m else None
        if hit is None or id(hit) in used:
            continue
        used.add(id(hit))
        vals = {key: num(hit[col]) for key, col in NFHS_COLS.items()}
        vals["nfhs_name"] = hit[0].strip()
        out[d["code"]] = vals
    return out


def build_districts(geo_districts):
    """Join everything onto the 640 Census districts (geometry order preserved)."""
    pca, wk = load_pca(), load_workers()
    rows = []
    for gd in geo_districts:
        if gd["code"] == "0":
            continue
        p = pca[gd["code"]]
        w = wk[gd["code"]]
        rows.append(dict(p, name=gd["name"], state=gd["state"], jobs=w["jobs"], workers_b04=w["workers_b04"]))
    nf = load_nfhs(rows)
    for r in rows:
        r["nfhs"] = nf.get(r["code"])
    return rows
