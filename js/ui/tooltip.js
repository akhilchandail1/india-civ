// Hover tooltip for hexes, icons and banners.
import { short, esc, fmtBy, int, inr, growth } from '../format.js';

const TERR = { grassland: 'Grassland', plains: 'Plains', desert: 'Desert', tundra: 'Cold desert', snow: 'Snow & ice' };
const FEAT = { forest: 'Forest', jungle: 'Rainforest', marsh: 'Marsh', farmland: 'Farmland', urban: 'City', scrub: 'Scrub', none: '' };

export function terrainName(D, i) {
  const W = D.world, b = W.tables.biomes[W.biome[i]], f = W.tables.features[W.feature[i]], r = W.tables.relief[W.relief[i]];
  if (r === 'mountains') return b === 'snow' ? 'Snowy mountains' : 'Mountains';
  const rel = r === 'hills' ? 'Hills' : '';
  return [FEAT[f], rel, TERR[b]].filter(Boolean).slice(0, 2).join(' · ') || TERR[b];
}

export function tooltipFor(A, cell, hit) {
  const { D, S } = A;
  if (hit) {
    const it = hit.item;
    if (hit.cat === 'city') return `<b>${esc(it.name)}</b> <span class="sub">${esc(it.state)}</span><br>${int(it.population)} people (Census 2011, ${it.is_ua ? 'urban agglomeration' : 'city'})<br><span class="sub">${esc(it.badge)} · growth 2001–11 ${growth(it.growth)}</span><br><span class="sub">Click to open the City View</span>`;
    if (hit.cat === 'res') { const t = D.resType[it.type]; return `<b>${esc(it.name)}</b><br>${esc(t.name)} · <span class="val">${int(it.value)} MW</span><br><span class="sub">${esc(it.detail || '')}</span>`; }
    if (hit.cat === 'infra') return it.kind === 'airport' ? `<b>${esc(it.name)}</b> (${esc(it.code)})<br><span class="sub">${it.size === 2 ? 'Large' : 'Medium'} airport with scheduled service · OurAirports</span>` : `<b>Port of ${esc(it.name)}</b><br><span class="sub">Natural Earth ports layer</span>`;
    if (hit.cat === 'wonder') {
      const rule = it.rule === 'unesco' ? `UNESCO World Heritage Site${it.year ? ', inscribed ' + it.year : ''}` : it.rule === 'national_park' ? `National park, ${int(it.area_km2)} km² (#${it.rank} by area)` : `NIRF 2025 Overall rank #${it.rank} · ${esc(it.city)}`;
      return `<b>${esc(it.name)}</b><br><span class="sub">${rule}</span>`;
    }
  }
  if (cell < 0) return null;
  const W = D.world, w = W.water[cell];
  if (w === 1) return null;
  if (w === 2) return '<b>Lake</b>';
  if (w === 3) return `<b>${esc(W.foreign_owner[cell] || 'Neighbouring country')}</b><br><span class="sub">${terrainName(D, cell)} · ${int(W.elev[cell])} m</span>`;
  const st = W.states[W.owner[cell]].name, dr = W.district[cell] >= 0 ? D.districtRows[W.district[cell]] : null;
  let h = `<b>${terrainName(D, cell)}</b> · ${int(W.elev[cell])} m<br>${dr ? esc(dr.name) + ' district, ' : '<span class="warn">Not enumerated in 2011</span>, '}${esc(st)}`;
  const L = D.lensById[S.lens];
  if (L) {
    const v = L.values[cell];
    const shown = L.format === 'category' ? (v == null ? '—' : L.categories[v]) : fmtBy(L.format, v);
    h += `<br>${L.emoji} ${esc(L.name)}: <span class="val">${shown}</span> <span class="sub">${esc(L.format === 'category' ? '' : L.unit)}</span>`;
  } else {
    h += dr ? `<br><span class="sub">≈ ${short(W.pop[cell])} people in this hex (district totals spread by area)</span>` : '<br><span class="sub">No Census 2011 count for this area</span>';
  }
  const res = D.resByCell.get(cell);
  if (res) h += '<br>' + res.map((r) => `◆ ${esc(r.name)} <span class="val">${short(r.value)} MW</span>`).join('<br>');
  h += `<br><span class="sub">Click to open ${esc(st)}</span>`;
  return h;
}
export { inr };
