// Right-hand panel for a state, with the clicked district's profile.
import { esc, short, int, inr, pct, growth } from '../format.js';
import { districtValue } from '../data.js';

export const YI = { food: ['🌾', 'Food'], production: ['⚙', 'Production'], gold: ['🪙', 'GDP'], science: ['⚗', 'Science'], culture: ['🎭', 'Culture'] };

export function yieldTiles(y, ranks, of, gdpLabel) {
  return `<div class="yield-tiles">${Object.entries(YI).map(([k, [ic, lab]]) => `<div class="ytile ${k}"><div class="ic">${ic}</div><div class="v">${k === 'gold' ? inr(y[k]).replace(' L cr', 'L cr') : short(y[k])}</div><div class="k">${k === 'gold' ? gdpLabel || lab : lab}</div>${ranks && ranks[k] ? `<div class="r">#${ranks[k]} of ${of}</div>` : ''}</div>`).join('')}</div>`;
}

export function industryBars(D, jobs, natJobs) {
  const tot = Object.values(jobs).reduce((a, b) => a + b, 0) || 1, ntot = Object.values(natJobs).reduce((a, b) => a + b, 0);
  const ind = D.districts.industries;
  const rows = ind.map((i) => ({ ...i, v: jobs[i.id], sh: jobs[i.id] / tot, lq: (jobs[i.id] / tot) / (natJobs[i.id] / ntot) })).sort((a, b) => b.v - a.v);
  const max = rows[0].sh;
  return `<div class="bars">${rows.map((r) => `<div class="row"><span class="lab">${esc(r.label)}${r.lq >= 1.25 ? `<span class="lq hi">×${r.lq.toFixed(1)}</span>` : r.lq <= 0.6 ? `<span class="lq lo">×${r.lq.toFixed(1)}</span>` : ''}</span><span class="num">${short(r.v)} · ${(100 * r.sh).toFixed(1)}%</span><div class="bar"><i style="width:${(100 * r.sh / max).toFixed(1)}%"></i><b style="left:${Math.min(99, 100 * (natJobs[r.id] / ntot) / max).toFixed(1)}%"></b></div></div>`).join('')}</div>
    <p class="note">Census 2011 B-04, main and marginal workers by where they live. ×N = share of local workers in the industry ÷ its national share; tick = national share.</p>`;
}

export function openStatePanel(A, name, cell) {
  const { D, S } = A, st = D.stateByName[name];
  if (!st) return;
  S.state = name; S.city = null; S.footprint = null; S.plaques = null;
  const idx = D.stateIndex[name];
  const cells = [];
  D.world.owner.forEach((o, i) => { if (o === idx) cells.push(i); });
  S.highlight = new Set(cells);
  const dr = cell != null && D.world.district[cell] >= 0 ? D.districtRows[D.world.district[cell]] : null;
  const cities = D.cities.filter((c) => c.state === name).sort((a, b) => b.population - a.population);
  const dists = D.districtRows.filter((d) => d.state === name).sort((a, b) => districtValue(D, b, 'pop') - districtValue(D, a, 'pop'));
  const N = D.nation, el = document.getElementById('right-panel');
  const ofN = D.states.filter((s) => s.yields.gold).length;
  el.innerHTML = `<div class="p-head"><div class="p-kicker">${st.abbr} · state / union territory</div><div class="p-title">${esc(name)}</div>
      <div class="p-sub"><b style="color:#fff;font-size:15px">${int(st.population)}</b> people (2011) · ${int(st.workers)} workers · ${st.districts} districts (2011)</div>
      <button class="close-x">✕</button></div>
    <div class="p-sec"><h3>Yields · rank among states</h3>${yieldTiles(st.yields, st.ranks, ofN, `GSDP ${st.gdp_year || ''}`)}
      ${st.gdp ? '' : '<p class="warn note">No GSDP is published for this UT in the RBI Handbook.</p>'}</div>
    ${dr ? districtSection(D, dr) : ''}
    <div class="p-sec"><h3>Prosperity &amp; welfare</h3><div class="tiles">
      ${tile('GDP per person', st.gdp ? inr(st.gdp / st.population).replace('₹', '₹') : '—', 'GSDP ÷ 2011 people (overstates)')}
      ${tile('MPI poor', st.mpi_headcount == null ? '—' : st.mpi_headcount + '%', 'NFHS-5 · India ' + N.mpi_headcount + '%')}
      ${tile('Life expectancy', st.life_expectancy ? st.life_expectancy + ' yrs' : '—', (st.life_period || '') + ' · India ' + N.life_expectancy)}
      ${tile('Urban jobless', st.unemployment_urban == null ? '—' : (st.unemployment_urban / 10).toFixed(1) + '%', 'PLFS ' + (st.unemployment_year || '') + ', usual status')}
      ${tile('Literates', pct(st.literacy, 0), 'per 100, all ages')}
      ${tile('Urban', pct(st.urban, 0), 'of households')}</div>
      <p class="note">GSDP: RBI Handbook 2024-25 (current prices). MPI: NITI Aayog/NFHS-5. Life expectancy: SRS abridged life tables. Unemployment: PLFS, persons aged 15+, per 1,000 shown as %. Per-person GDP divides a recent GDP by the 2011 population, so it reads high.</p></div>
    <div class="p-sec"><h3>Top industries · where people work</h3>${industryBars(D, st.jobs, N.jobs)}</div>
    <div class="p-sec"><h3>Biggest cities</h3><div class="bars">${cities.slice(0, 10).map((c) => `<div class="row link" data-city="${c.id}"><span class="lab">${esc(c.name)} <small style="color:var(--muted)">${esc(c.badge)}</small></span><span class="num">${short(c.population)} · ${growth(c.growth)}</span></div>`).join('') || '<p class="note">No Class I city.</p>'}</div></div>
    <div class="p-sec"><h3>Districts (2011)</h3><div class="bars">${dists.map((d) => `<div class="row link" data-d="${d.code}"><span class="lab">${esc(d.name)}</span><span class="num">${short(districtValue(D, d, 'pop'))}</span></div>`).join('')}</div></div>
    <div class="src">Sources: Census of India 2011; RBI Handbook of Statistics on Indian States 2024-25; NFHS-5. Open the Almanac for links.</div>`;
  el.classList.remove('hidden');
  A.setInsets();
  el.scrollTop = 0;
  el.querySelector('.close-x').addEventListener('click', () => { A.closeRight(); S.highlight.clear(); A.redraw(); });
  el.querySelectorAll('[data-city]').forEach((r) => r.addEventListener('click', () => A.openCity(r.dataset.city)));
  el.querySelectorAll('[data-d]').forEach((r) => {
    const d = D.districtRows.find((x) => x.code === r.dataset.d);
    r.addEventListener('click', () => openStatePanel(A, name, d.cells[0]));
    r.addEventListener('mouseenter', () => A.highlightCells(d.cells));
    r.addEventListener('mouseleave', () => A.highlightCells(cells));
  });
  if (cell == null) {
    const xs = cells.map((i) => A.hex.cx[i]), ys = cells.map((i) => A.hex.cy[i]);
    const w = Math.max(...xs) - Math.min(...xs) + 60, h = Math.max(...ys) - Math.min(...ys) + 60;
    const avail = A.cam.vw - A.cam.insetL - A.cam.insetR;
    A.cam.flyTo((Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2, Math.min(3, Math.min(avail / w, (A.cam.vh - 80) / h)));
  }
  A.redraw(); A.scheduleHash();
}

const tile = (k, v, s) => `<div class="tile"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;

function districtSection(D, d) {
  const v = (id) => districtValue(D, d, id), c = D.districts.columns;
  const pick = ['pop', 'density', 'sex_ratio', 'urban', 'literacy', 'graduates', 'gdp_pc', 'electricity', 'latrine', 'lpg', 'internet', 'cars', 'stunted', 'institutional_births', 'wellbeing', 'st'];
  const fmt = (id) => { const col = c.find((x) => x.id === id), x = v(id); if (x == null) return '—'; return col.format === 'pct' ? x.toFixed(1) + '%' : col.format === 'inr' ? inr(x) : col.format === 'float' ? x.toFixed(0) : int(x); };
  return `<div class="p-sec"><h3>District · ${esc(d.name)}</h3><div class="tiles">${pick.map((id) => tile(c.find((x) => x.id === id).label.replace(' (modelled)', ' ≈'), fmt(id), '')).join('')}</div>
    <p class="note">${d.nfhs_name ? `Health figures: NFHS-5 district “${esc(d.nfhs_name)}”.` : '<span class="warn">No NFHS-5 district matched this 2011 district.</span>'} GDP per person is modelled (≈). All other figures Census 2011.</p></div>`;
}
