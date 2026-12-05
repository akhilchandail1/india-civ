// Loads every JSON file and builds lookup tables used across the app.
const FILES = ['world', 'nation', 'states', 'districts', 'cities', 'lenses', 'resources', 'infrastructure', 'wonders', 'hazards', 'sources'];

export async function loadAll() {
  const out = {};
  // Fetch with a few retries: simple local servers (python -m http.server) can drop parallel connections.
  const get = async (f) => {
    for (let k = 0; ; k++) {
      try {
        const r = await fetch(`data/${f}.json`, { cache: 'no-cache' });
        if (!r.ok) throw new Error(`data/${f}.json: ${r.status}`);
        return await r.json();
      } catch (e) { if (k >= 3) throw e; await new Promise((res) => setTimeout(res, 200 * (k + 1))); }
    }
  };
  for (let k = 0; k < FILES.length; k += 4) {
    await Promise.all(FILES.slice(k, k + 4).map(async (f) => { out[f] = await get(f); }));
  }
  return index(out);
}

function index(D) {
  const W = D.world;
  D.n = W.water.length;
  D.cols = W.grid.cols;
  D.rows = W.grid.rows;
  D.R = W.grid.radius;
  D.stateByName = Object.fromEntries(D.states.map((s) => [s.name, s]));
  D.stateIndex = Object.fromEntries(W.states.map((s, i) => [s.name, i]));
  D.cityRules = D.cities.rules;
  D.cities = D.cities.cities;
  D.cityById = Object.fromEntries(D.cities.map((c) => [c.id, c]));
  D.districtRows = D.districts.rows;
  D.colIndex = Object.fromEntries(D.districts.columns.map((c, i) => [c.id, i]));
  D.lensById = Object.fromEntries(D.lenses.lenses.map((l) => [l.id, l]));
  // cell -> features
  D.resByCell = new Map();
  for (const r of D.resources.items) push(D.resByCell, r.cell, r);
  D.infraByCell = new Map();
  for (const a of D.infrastructure.airports) push(D.infraByCell, a.cell, a);
  for (const p of D.infrastructure.ports) push(D.infraByCell, p.cell, p);
  D.wonderByCell = new Map();
  for (const w of D.wonders.wonders) push(D.wonderByCell, w.cell, w);
  D.cityByCell = new Map(D.cities.map((c) => [c.cell, c]));
  D.resType = Object.fromEntries(D.resources.types.map((t) => [t.id, t]));
  return D;
}
function push(m, k, v) { if (!m.has(k)) m.set(k, []); m.get(k).push(v); }

export function districtValue(D, row, colId) {
  const i = D.colIndex[colId];
  return i == null ? null : row.v[i];
}
