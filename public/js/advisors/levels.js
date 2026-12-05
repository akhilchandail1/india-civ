// Uniform tables (columns + rows) for the three Explorer levels: states, cities, districts.
const cache = {};

export function level(A, id) {
  if (cache[id]) return cache[id];
  const { D } = A;
  let out;
  if (id === 'districts') {
    const cols = D.districts.columns;
    out = {
      noun: 'districts', columns: cols,
      rows: D.districtRows.map((r) => ({ id: r.code, name: r.name, sub: D.stateByName[r.state]?.abbr || r.state, cells: r.cells, cell: r.cells[0],
        values: Object.fromEntries(cols.map((c, k) => [c.id, r.v[k]])) })),
    };
  } else if (id === 'cities') {
    const cols = [
      ['population', 'Population', 'int'], ['growth', 'Growth 2001–11', 'pct'], ['gdp', 'GDP ≈ (districts)', 'inr'], ['gdp_pc', 'GDP/person ≈', 'inr'],
      ['graduates', 'Graduates per 100', 'pct'], ['literacy', 'Literates per 100', 'pct'], ['sex_ratio', 'Sex ratio', 'int'],
      ['science', 'Science yield', 'int'], ['production', 'Production yield', 'int'], ['food', 'Food yield', 'int'],
      ['lq_ict', 'ICT ×N', 'float2'], ['lq_manufacturing', 'Factories ×N', 'float2'], ['lq_finance_prof', 'Finance & prof. ×N', 'float2'],
      ['internet', 'Internet homes', 'pct'], ['lpg', 'LPG homes', 'pct'], ['latrine', 'Latrine homes', 'pct'],
    ].map(([i, l, f]) => ({ id: i, label: l, format: f, unit: '' }));
    out = {
      noun: 'cities', columns: cols,
      rows: D.cities.map((c) => ({ id: c.id, name: c.name, sub: D.stateByName[c.state]?.abbr || c.state, cells: c.footprint, cell: c.cell, values: {
        population: c.population, growth: c.growth == null ? null : 100 * c.growth, gdp: c.yields.gold, gdp_pc: c.yields.gold ? c.yields.gold / c.district_pop : null,
        graduates: c.people.graduates, literacy: c.people.literacy, sex_ratio: c.people.sex_ratio, science: c.yields.science, production: c.yields.production,
        food: c.yields.food, lq_ict: c.lq.ict, lq_manufacturing: c.lq.manufacturing, lq_finance_prof: c.lq.finance_prof,
        internet: c.people.homes.internet, lpg: c.people.homes.lpg, latrine: c.people.homes.latrine } })),
    };
  } else {
    const cols = [
      ['population', 'Population', 'int'], ['gdp', 'GSDP', 'inr'], ['gdp_pc', 'GSDP per person', 'inr'], ['literacy', 'Literates per 100', 'pct'],
      ['urban', 'Urban households', 'pct'], ['mpi_headcount', 'MPI poor', 'pct'], ['life_expectancy', 'Life expectancy', 'float'],
      ['unemployment_urban', 'Urban unemployment', 'pct'], ['food', 'Food yield', 'int'], ['production', 'Production yield', 'int'],
      ['science', 'Science yield', 'int'], ['culture', 'Culture yield', 'int'], ['power_mw_mapped', 'Mapped power, MW', 'int'], ['districts', 'Districts (2011)', 'int'],
    ].map(([i, l, f]) => ({ id: i, label: l, format: f, unit: '' }));
    out = {
      noun: 'states', columns: cols,
      rows: D.states.map((s) => {
        const idx = D.stateIndex[s.name], cells = [];
        D.world.owner.forEach((o, i) => { if (o === idx) cells.push(i); });
        return { id: s.name, name: s.name, sub: s.abbr, cells, cell: cells[Math.floor(cells.length / 2)], values: {
          population: s.population, gdp: s.gdp, gdp_pc: s.gdp ? s.gdp / s.population : null, literacy: s.literacy, urban: s.urban, mpi_headcount: s.mpi_headcount,
          life_expectancy: s.life_expectancy, unemployment_urban: s.unemployment_urban == null ? null : s.unemployment_urban / 10, food: s.yields.food,
          production: s.yields.production, science: s.yields.science, culture: s.yields.culture, power_mw_mapped: s.power_mw_mapped, districts: s.districts } };
      }),
    };
  }
  cache[id] = out;
  return out;
}

export function fmtCol(col, v) {
  if (v == null || !isFinite(v)) return '—';
  if (col.format === 'float2') return v.toFixed(2);
  if (col.format === 'pct') return v.toFixed(1) + '%';
  if (col.format === 'float') return v.toFixed(1);
  if (col.format === 'inr') return inrShort(v);
  if (Math.abs(v) >= 1e5) return (v >= 1e7 ? (v / 1e6).toFixed(0) + 'M' : (v / 1e6).toFixed(2) + 'M');
  return Math.round(v).toLocaleString('en-IN');
}
function inrShort(v) {
  if (v >= 1e12) return '₹' + (v / 1e12).toFixed(1) + 'L cr';
  if (v >= 1e7) return '₹' + Math.round(v / 1e7).toLocaleString('en-IN') + ' cr';
  return '₹' + Math.round(v).toLocaleString('en-IN');
}
