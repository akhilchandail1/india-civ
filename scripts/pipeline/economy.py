"""State economy from the RBI Handbook of Statistics on Indian States 2024-25, and the modelled
district GDP split. District GDP is NOT published consistently in India, so district/city 'Gold'
is an apportionment of official state GSVA by Census-2011 workers in each broad sector."""
import re

import openpyxl

from common import raw, num, canon_state

YEAR_RE = re.compile(r"^(19|20)\d\d-\d\d$")


def read_rbi(table):
    """Return {sheet_subtitle: {state: {year_label: value}}} for an RBI handbook table."""
    wb = openpyxl.load_workbook(raw("rbi_hsis", "T%d.xlsx" % table), data_only=True)
    out = {}
    for ws in wb.worksheets:
        rows = [[c for c in r] for r in ws.iter_rows(values_only=True)]
        sub = " ".join(str(c) for r in rows[1:4] for c in r if isinstance(c, str) and c.strip().startswith("(")).strip()
        cols = {}
        data = out.setdefault(sub, {})
        for r in rows:
            labels = {j: str(c).strip() for j, c in enumerate(r) if c is not None}
            yrs = {j: v for j, v in labels.items() if YEAR_RE.match(v.split()[0] if v else "")}
            if len(yrs) >= 2:
                cols = {j: v.split()[0] for j, v in yrs.items()}
                continue
            if not cols:
                continue
            name = next((str(c).strip() for c in r if isinstance(c, str) and c.strip()), None)
            st = canon_state(name) if name else None
            if name and name.upper().startswith("ALL INDIA"):
                st = "ALL INDIA"
            if not st:
                continue
            for j, y in cols.items():
                v = num(r[j]) if j < len(r) else None
                if v is not None:
                    data.setdefault(st, {})[y] = v
    return out


def merged(table, sub_filter=None):
    out = {}
    for sub, d in read_rbi(table).items():
        if sub_filter and sub_filter.lower() not in sub.lower():
            continue
        for st, ys in d.items():
            out.setdefault(st, {}).update(ys)
    return out


def latest(series, prefer=None):
    if not series:
        return None, None
    if prefer and prefer in series:
        return series[prefer], prefer
    y = max(series)
    return series[y], y


def state_economy():
    """Per state: GSDP (₹), sector GSVA, MPI, unemployment, life expectancy, tourists, power."""
    ref = "2023-24"
    gsdp = merged(21)
    agri, manu, ind, serv = merged(29), merged(33), merged(41), merged(49)
    mpi = read_rbi(10)
    unemp = read_rbi(9)
    life = read_rbi(7)
    tour = merged(13)
    power = merged(140)
    states = {}
    for st in set(gsdp) | set(agri):
        if st == "ALL INDIA":
            continue
        g, gy = latest(gsdp.get(st), ref)
        rec = {"gsdp": g * 1e5 if g else None, "gsdp_year": gy}
        for key, tab in (("agri", agri), ("manufacturing", manu), ("industry", ind), ("services", serv)):
            v, y = latest(tab.get(st), gy or ref)
            rec["gsva_" + key] = v * 1e5 if v else None
            rec["gsva_year"] = y
        states[st] = rec
    return states, {"gsdp": gsdp, "mpi": mpi, "unemp": unemp, "life": life, "tour": tour, "power": power}


def parse_mpi():
    """Table 10 has no year headers; read headcount ratio (NFHS-5) = 4th number on each state row."""
    wb = openpyxl.load_workbook(raw("rbi_hsis", "T10.xlsx"), data_only=True)
    out = {}
    for r in wb.worksheets[0].iter_rows(values_only=True):
        name = next((str(c).strip() for c in r if isinstance(c, str) and c.strip()), None)
        st = canon_state(name) if name else ("ALL INDIA" if name and name.upper().startswith("ALL INDIA") else None)
        if name and name.upper().startswith("ALL INDIA"):
            st = "ALL INDIA"
        nums = [num(c) for c in r if num(c) is not None]
        if st and len(nums) >= 6:
            out[st] = {"mpi_headcount_nfhs4": nums[0], "mpi_headcount": nums[3], "mpi": nums[5]}
    return out


def parse_life():
    """Table 7: latest period, 'Total' column (every third value)."""
    wb = openpyxl.load_workbook(raw("rbi_hsis", "T7.xlsx"), data_only=True)
    out = {}
    for ws in wb.worksheets:
        period = None
        for r in ws.iter_rows(values_only=True):
            per = [str(c).strip() for c in r if isinstance(c, str) and re.match(r"^\d{4}-\d{2}", str(c).strip())]
            if per:
                period = per
                continue
            name = next((str(c).strip() for c in r if isinstance(c, str) and c.strip()), None)
            st = "ALL INDIA" if name and name.upper().startswith("ALL INDIA") else canon_state(name)
            vals = [num(c) for c in r[2:]] if st else []
            if st and period and len(vals) >= 3 * len(period):
                for k, p in enumerate(period):
                    t = vals[3 * k + 2]
                    if t is not None:
                        out.setdefault(st, {})[p] = t
    return {st: latest(v) for st, v in out.items()}


def unemployment():
    """Urban unemployment rate (PLFS, usual status adjusted), persons if present else male."""
    t = read_rbi(9)
    pick = None
    for sub in t:
        if "person" in sub.lower() or "overall" in sub.lower():
            pick = sub
    pick = pick or next(iter(t))
    return {st: latest(v) for st, v in t[pick].items()}, pick


def apportion_gdp(states_econ, districts):
    """District GDP ≈ Σ_sector state GSVA_sector × district share of the state's Census-2011 workers in
    that sector, scaled so districts sum to state GSDP. Returns {code: gdp}."""
    sec_jobs = {
        "agri": ["cultivators", "farm_labour", "livestock"],
        "industry": ["mining", "household_industry", "manufacturing", "utilities", "construction"],
        "services": ["trade", "transport", "hospitality", "ict", "finance_prof", "government", "edu_health",
                     "other_services"],
    }
    tot = {}
    for d in districts:
        t = tot.setdefault(d["state"], {k: 0.0 for k in sec_jobs})
        for k, ids in sec_jobs.items():
            t[k] += sum(d["jobs"][i] for i in ids)
    out = {}
    for d in districts:
        se = states_econ.get(d["state"])
        if not se or not se.get("gsdp"):
            out[d["code"]] = None
            continue
        parts = {k: se.get("gsva_" + k) for k in sec_jobs}
        if any(v is None for v in parts.values()):
            out[d["code"]] = None
            continue
        gsva = sum(parts.values())
        v = 0.0
        for k, ids in sec_jobs.items():
            w = sum(d["jobs"][i] for i in ids)
            if tot[d["state"]][k] > 0:
                v += parts[k] * w / tot[d["state"]][k]
        out[d["code"]] = v * se["gsdp"] / gsva if gsva else None
    return out
