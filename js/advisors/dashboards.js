// The nine advisors. Each renders tiles, a map lens switch, ranked lists and a linked chart.
import { esc, short, inr, int, pct } from '../format.js';
import { tile, sec, lensSwitch, rankBars, chartBlock, top } from './widgets.js';

const cityItems = (A, list, text) => list.map((c) => ({ label: c.name, tag: c.state, value: c._v, text: text(c), cells: c.footprint, onClick: () => A.openCity(c.id) }));
const sumBy = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
const cellsOf = (A, it) => [it.cell];
const SRC = (t) => `<div class="src">${t}</div>`;

export const ADVISORS = [
  { id: 'economy', group: 'wealth', role: 'Treasurer', name: 'Economy', icon: '🏦', color: '#b8892c', desc: 'Who makes what: state GDP, its sectors, and the districts that lead.',
    render(A, b) {
      const N = A.D.nation, S = A.D.states.filter((s) => s.gdp);
      const sec3 = ['agri', 'industry', 'services'].map((k) => sumBy(S, (s) => s.gsva[k]));
      const tot = sec3.reduce((a, x) => a + x, 0);
      b.innerHTML = sec('India', `<div class="tiles">${tile('GDP (sum of states)', inr(N.gdp), N.gdp_years.join(' / '))}${tile('Agriculture', pct(100 * sec3[0] / tot, 0), 'of GSVA')}${tile('Industry', pct(100 * sec3[1] / tot, 0), 'of GSVA')}</div>
        ${lensSwitch(A, b, [['gdp_pc', 'GDP/person ≈'], ['urban', 'Urban'], ['terrain', 'Terrain']])}`, `Services make ${pct(100 * sec3[2] / tot, 0)} of gross state value added.`)
        + sec('GSDP by state', rankBars(A, S.sort((x, y) => y.gdp - x.gdp).map((s) => ({ label: s.name, tag: s.gdp_year, value: s.gdp, text: inr(s.gdp), cells: cellsState(A, s.name), onClick: () => A.openState(s.name) }))), 'RBI Handbook 2024-25, current prices.')
        + sec('Richest districts (modelled)', rankBars(A, top(A, 'districts', 'gdp_pc', 12)), '≈ State GSVA split by Census 2011 workers per sector, divided by 2011 population. Relative, not exact; it overstates districts whose 2011 population has since grown slowly.')
        + sec('Income and degrees', chartBlock(A, 'districts', 'graduates', 'gdp_pc', { ylog: true, note: 'Districts, sized by population.' }))
        + SRC('Sources: RBI Handbook of Statistics on Indian States 2024-25 (Tables 21, 29, 41, 49); Census 2011 B-04.');
    } },
  { id: 'prosperity', group: 'wealth', role: 'Steward of the Hearth', name: 'Prosperity & Living', icon: '🏠', color: '#3f8f6a', desc: 'Homes, amenities and poverty: who has electricity, gas, toilets and a car.',
    render(A, b) {
      const R = A.D.districtRows, hh = (k) => sumBy(R, (r) => r.v[A.D.colIndex[k]] * r.v[A.D.colIndex.pop]) / sumBy(R, (r) => r.v[A.D.colIndex.pop]);
      b.innerHTML = sec('Homes in 2011', `<div class="tiles">${tile('Electric light', pct(hh('electricity'), 0), 'of households*')}${tile('LPG cooking', pct(hh('lpg'), 0), 'of households*')}${tile('Latrine', pct(hh('latrine'), 0), 'on premises*')}</div>
        ${lensSwitch(A, b, [['electricity', 'Electricity'], ['lpg', 'Clean cooking'], ['latrine', 'Toilets'], ['cars', 'Cars'], ['wellbeing', 'Wellbeing']])}`, '*Population-weighted district averages (Census 2011). These have changed a lot since 2011; NFHS-5 (2019-21) columns in the Explorer show the newer picture.')
        + sec('Poverty by state (MPI, 2019-21)', rankBars(A, A.D.states.filter((s) => s.mpi_headcount != null).sort((x, y) => y.mpi_headcount - x.mpi_headcount).map((s) => ({ label: s.name, value: s.mpi_headcount, text: s.mpi_headcount + '%', cells: cellsState(A, s.name), onClick: () => A.openState(s.name), color: '#c8642a' }))), 'NITI Aayog national Multidimensional Poverty Index headcount from NFHS-5, via the RBI Handbook.')
        + sec('Toilets and clean cooking', chartBlock(A, 'districts', 'latrine', 'lpg', { note: 'Census 2011.' }))
        + SRC('Sources: Census 2011 houselisting tables; NFHS-5; RBI Handbook 2024-25 (Table 10).');
    } },
  { id: 'commerce', group: 'wealth', role: 'Master of Trade', name: 'Commerce', icon: '⚓', color: '#2f6f9f', desc: 'Ports, airports, roads and rail, and the cities that live by trade.',
    render(A, b) {
      const I = A.D.infrastructure, big = I.airports.filter((a) => a.size === 2);
      const traders = A.D.cities.filter((c) => c.population > 3e5).map((c) => ({ ...c, _v: c.lq.trade + c.lq.transport })).sort((x, y) => y._v - x._v).slice(0, 10);
      A.S.layers.infra = true; A.S.layers.roads = true; A.S.layers.rail = true; A.redraw();
      b.innerHTML = sec('Gateways', `<div class="tiles">${tile('Large airports', big.length, 'scheduled service')}${tile('Medium airports', I.airports.length - big.length, 'scheduled service')}${tile('Mapped ports', I.ports.length, 'Natural Earth')}</div>
        ${lensSwitch(A, b, [['density', 'Population'], ['terrain', 'Terrain']])}`, 'Ports, airports, roads and railways are switched on. No passenger or cargo figures are mapped: no open, machine-readable national series was found.')
        + sec('Ports', rankBars(A, I.ports.sort((x, y) => x.scalerank - y.scalerank).map((p) => ({ label: p.name, value: 10 - p.scalerank, text: p.size === 2 ? 'major' : 'port', cells: [p.cell], onClick: () => A.flyToCell(p.cell, 2.5) }))), 'Ranked by Natural Earth display importance, not tonnage.')
        + sec('Large airports', rankBars(A, big.map((a) => ({ label: a.name, tag: a.code, value: 1, text: esc(a.city || ''), cells: [a.cell], onClick: () => A.flyToCell(a.cell, 2.5) }))))
        + sec('Trading cities', rankBars(A, cityItems(A, traders, (c) => `trade ×${c.lq.trade.toFixed(1)} · transport ×${c.lq.transport.toFixed(1)}`)), 'Cities over 300,000 people whose districts have the most trade and transport workers relative to India.')
        + SRC('Sources: OurAirports; Natural Earth (ports, roads, railroads); Census 2011 B-04.');
    } },
  { id: 'energy', group: 'wealth', role: 'Minister of Power', name: 'Energy & Resources', icon: '⚡', color: '#c9a22a', desc: 'Where the power comes from: coal, hydro, nuclear, gas, sun and wind.',
    render(A, b) {
      const F = A.D.resources.national_mw_by_fuel, tot = Object.values(F).reduce((a, x) => a + x, 0);
      const items = [...A.D.resources.items].sort((x, y) => y.value - x.value);
      A.S.resources = true; A.redraw();
      const col = { Coal: '#555', Hydro: '#3a9ad9', Solar: '#f6c945', Wind: '#8fd0e0', Gas: '#f08a3a', Nuclear: '#e8d44d', Biomass: '#6a9a3a', Oil: '#8a5a3a' };
      b.innerHTML = sec('Capacity in the database', `<div class="tiles">${tile('All plants', short(tot * 1e6).replace('T', ' TW').replace('B', ' GW').replace('M', ' MW'), 'WRI GPPD, India')}${tile('Coal share', pct(100 * F.Coal / tot, 0), 'of capacity')}${tile('Mapped sites', items.length, 'above size thresholds')}</div>`,
        'WRI Global Power Plant Database v1.3 reflects capacity around 2019-20; India has added large solar and wind capacity since, so renewables are understated.')
        + sec('By fuel', rankBars(A, Object.entries(F).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ label: k, value: v, text: `${int(v)} MW · ${pct(100 * v / tot, 0)}`, color: col[k] }))))
        + sec('Largest mapped sites', rankBars(A, items.slice(0, 15).map((it) => ({ label: it.name, tag: A.D.resType[it.type].name, value: it.value, text: int(it.value) + ' MW', cells: [it.cell], onClick: () => A.flyToCell(it.cell, 2.6) }))))
        + sec('Mapped capacity by state', rankBars(A, [...A.D.states].filter((s) => s.power_mw_mapped).sort((x, y) => y.power_mw_mapped - x.power_mw_mapped).slice(0, 15).map((s) => ({ label: s.name, value: s.power_mw_mapped, text: int(s.power_mw_mapped) + ' MW', cells: cellsState(A, s.name), onClick: () => A.openState(s.name) }))), 'Only the sites drawn on the map. Mines are not mapped: no open, geocoded national mine list was found.')
        + SRC('Source: World Resources Institute, Global Power Plant Database v1.3 (CC BY 4.0).');
    } },
  { id: 'people', group: 'people', role: 'Keeper of the Census', name: 'People', icon: '👥', color: '#8a5a9a', desc: 'Where people live, which cities grew fastest, and the balance of men and women.',
    render(A, b) {
      const C = A.D.cities, N = A.D.nation;
      const fast = C.filter((c) => c.population > 5e5 && c.growth != null).map((c) => ({ ...c, _v: c.growth })).sort((x, y) => y._v - x._v).slice(0, 10);
      const big = C.slice().sort((x, y) => y.population - x.population).slice(0, 10).map((c) => ({ ...c, _v: c.population }));
      b.innerHTML = sec('India in 2011', `<div class="tiles">${tile('People', short(N.population, 2), 'Census 2011')}${tile('In Class I cities', short(sumBy(C, (c) => c.population)), C.length + ' cities')}${tile('Districts', N.districts, 'in 2011')}</div>
        ${lensSwitch(A, b, [['density', 'Density'], ['urban', 'Urban'], ['sex_ratio', 'Sex ratio'], ['tribes', 'Tribes']])}`, 'India has not held a census since 2011; the 2021 round was postponed. All population figures here are 2011.')
        + sec('Biggest cities', rankBars(A, cityItems(A, big, (c) => short(c.population))))
        + sec('Fastest growing, 2001–2011', rankBars(A, cityItems(A, fast, (c) => '+' + (100 * c.growth).toFixed(0) + '%')), 'Cities of 500,000+. Some growth comes from boundary changes between censuses.')
        + sec('Density and urbanisation', chartBlock(A, 'districts', 'density', 'urban', { xlog: true }))
        + SRC('Sources: Census of India 2011 (PCA, A-04).');
    } },
  { id: 'knowledge', group: 'people', role: 'Royal Scholar', name: 'Knowledge', icon: '📜', color: '#3a6ab0', desc: 'Literacy, degrees, internet and the science workforce.',
    render(A, b) {
      const N = A.D.nation, sci = A.D.cities.filter((c) => c.population > 1e6).map((c) => ({ ...c, _v: c.lq.ict })).sort((x, y) => y._v - x._v).slice(0, 10);
      const unis = A.D.wonders.wonders.filter((w) => w.rule === 'university');
      b.innerHTML = sec('The Science yield', `<div class="tiles">${tile('Science workers', short(N.yields.science), 'ICT, finance & professional')}${tile('Literates', pct(N.literacy, 0), 'per 100, all ages')}${tile('Top institutions', unis.length, 'NIRF 2025 wonders')}</div>
        ${lensSwitch(A, b, [['literacy', 'Literacy'], ['graduates', 'Degrees'], ['internet', 'Internet']])}`, 'Science = Census 2011 workers in information & communication (J) and finance, real estate & professional services (K–M), which the Census reports together.')
        + sec('Tech cities (1M+)', rankBars(A, cityItems(A, sci, (c) => `ICT ×${c.lq.ict.toFixed(1)}`)), '×N = share of the district workforce in information & communication ÷ the national share.')
        + sec('Great institutions', rankBars(A, unis.map((u) => ({ label: u.name, tag: u.city, value: u.score, text: '#' + u.rank, cells: [u.cell], onClick: () => A.flyToCell(u.cell, 2.6) }))), 'NIRF 2025 Overall ranking, Ministry of Education.')
        + sec('Literacy and degrees', chartBlock(A, 'districts', 'literacy', 'graduates'))
        + SRC('Sources: Census 2011; NIRF 2025.');
    } },
  { id: 'culture', group: 'people', role: 'Keeper of Wonders', name: 'Culture', icon: '🪷', color: '#9a3a6a', desc: 'World Heritage, great national parks, faith and wellbeing.',
    render(A, b) {
      const W = A.D.wonders.wonders, R = A.D.districtRows, ci = A.D.colIndex, pop = sumBy(R, (r) => r.v[ci.pop]);
      const faith = ['hindu', 'muslim', 'christian', 'sikh', 'buddhist', 'jain'].map((k) => [k, sumBy(R, (r) => r.v[ci[k]] * r.v[ci.pop] / 100) / pop * 100]);
      A.S.layers.wonders = true; A.redraw();
      const wl = (rule) => W.filter((w) => w.rule === rule).map((w) => ({ label: w.name, tag: w.year ? 'inscribed ' + w.year : w.area_km2 ? int(w.area_km2) + ' km²' : '', value: 1, text: w.kind, cells: [w.cell], onClick: () => A.flyToCell(w.cell, 2.6) }));
      b.innerHTML = sec('Wonders', `<div class="tiles">${tile('World Heritage', W.filter((w) => w.rule === 'unesco').length, 'UNESCO sites')}${tile('National parks', W.filter((w) => w.rule === 'national_park').length, 'largest by area')}${tile('Institutions', W.filter((w) => w.rule === 'university').length, 'NIRF top 20')}</div>
        ${lensSwitch(A, b, [['faith_largest', 'Largest faith'], ['faith_minority', 'Religious mix'], ['wellbeing', 'Wellbeing']])}`)
        + sec('Faith in 2011', rankBars(A, faith.map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), value: v, text: v.toFixed(1) + '%' }))), 'Census 2011 religion tables.')
        + sec('UNESCO World Heritage Sites', rankBars(A, wl('unesco')), 'Every Indian inscription in Wikidata, by year.')
        + sec('Largest national parks', rankBars(A, wl('national_park')), 'Area as recorded in Wikidata; parks already World Heritage are not repeated.')
        + SRC('Sources: Wikidata (CC0); Census 2011; NFHS-5.');
    } },
  { id: 'land', group: 'people', role: 'Surveyor General', name: 'Land', icon: '⛰', color: '#4f8a3a', desc: 'Forest, farmland, desert and city: what covers the country, and how much rain falls on it.',
    render(A, b) {
      const W = A.D.world, land = W.water.map((w, i) => (w === 0 ? i : -1)).filter((i) => i >= 0);
      const avg = (k) => sumBy(land, (i) => W.cover[k][i]) / land.length;
      const biomes = {}; land.forEach((i) => { const f = W.tables.features[W.feature[i]], bb = W.tables.biomes[W.biome[i]]; const key = f !== 'none' ? f : bb; biomes[key] = (biomes[key] || 0) + 1; });
      b.innerHTML = sec('Land cover', `<div class="tiles">${tile('Farmland', pct(avg('crop'), 0), 'MODIS 2024')}${tile('Forest', pct(avg('forest'), 0), 'MODIS 2024')}${tile('Built-up', pct(avg('developed'), 1), 'MODIS 2024')}</div>
        ${lensSwitch(A, b, [['forest', 'Forest'], ['farmland', 'Farmland'], ['developed', 'Built-up'], ['rain', 'Rainfall'], ['terrain', 'Terrain']])}`, 'Shares of India\'s land hexes, from MODIS IGBP classes sampled at 37 points per hex. MODIS counts far less forest than India\'s Forest Survey because its classes need 60%+ tree cover.')
        + sec('Hexes by terrain', rankBars(A, Object.entries(biomes).sort((x, y) => y[1] - x[1]).map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), value: v, text: v + ' hexes', cells: land.filter((i) => (W.tables.features[W.feature[i]] !== 'none' ? W.tables.features[W.feature[i]] : W.tables.biomes[W.biome[i]]) === k) }))))
        + sec('Wettest districts', rankBars(A, top(A, 'districts', 'rain', 10)), 'TerraClimate v1.1, 1981-2010 normals.')
        + sec('Rain and forest', chartBlock(A, 'districts', 'rain', 'forest', { xlog: true }))
        + SRC('Sources: MODIS MCD12Q1 via NASA GIBS; TerraClimate; AWS Terrain Tiles.');
    } },
  { id: 'hazards', group: 'risk', role: 'Warden of Storms', name: 'Hazards', icon: '🌀', color: '#7a3a3a', desc: 'Cyclones and earthquakes: where they strike and how often.',
    render(A, b) {
      const H = A.D.hazards;
      b.innerHTML = sec('Since records began', `<div class="tiles">${tile('Cyclones', H.n_storms, '34+ kt, 1980–2024')}${tile('M5+ quakes', H.n_quakes_m5, 'in the region, 1970–2025')}${tile('M6+ listed', H.quakes.length, 'below')}</div>
        ${lensSwitch(A, b, [['cyclones', 'Cyclones'], ['quakes', 'Earthquakes']])}`, 'Counts are for a box around India (quakes) and the North Indian basin (storms), including neighbours and the sea.')
        + sec('Most cyclone-exposed districts', rankBars(A, top(A, 'districts', 'cyclones', 10), null), 'Storms passing within 75 km of a hex, max over the district\'s hexes.')
        + sec('Most quake-exposed districts', rankBars(A, top(A, 'districts', 'quakes', 10)))
        + sec('Strongest storms', rankBars(A, H.storms.slice(0, 12).map((s) => ({ label: s.name === 'NOT_NAMED' ? 'Unnamed' : s.name[0] + s.name.slice(1).toLowerCase(), tag: String(s.year), value: s.max_kt, text: s.max_kt + ' kt', color: '#c8342a' }))), 'Maximum sustained wind in IBTrACS (WMO agency, else JTWC).')
        + sec('Strongest earthquakes', rankBars(A, H.quakes.slice().sort((x, y) => y.mag - x.mag).slice(0, 12).map((q) => ({ label: q.place, tag: q.t.slice(0, 4), value: q.mag, text: 'M' + q.mag.toFixed(1), color: '#c86a2a' }))))
        + SRC('Sources: NOAA IBTrACS v04r01; USGS ComCat. India has no open district disaster-declaration series comparable to FEMA\'s, so declared disasters are not mapped.');
    } },
];

function cellsState(A, name) {
  const idx = A.D.stateIndex[name], out = [];
  A.D.world.owner.forEach((o, i) => { if (o === idx) out.push(i); });
  return out;
}
export { cellsOf };
