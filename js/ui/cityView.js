// City View: the right-hand dashboard for one city, plus its footprint and district plaques on the map.
import { esc, short, int, inr, growth, pct } from '../format.js';
import { yieldTiles, industryBars } from './statePanel.js';
import { badgeOf } from '../render/banners.js';

const ICON = { Campus: '🔬', 'Commercial Hub': '🏦', 'Industrial Zone': '🏭', 'Artisan Quarter': '🧵', Mine: '⛏', Bazaar: '🛍', 'Transit Hub': '🚉',
  'Entertainment Complex': '🎡', 'Government Plaza': '🏛', Academy: '🎓', 'Theater Square': '🎭', Neighborhood: '🏘', Dam: '⚡', 'Plantation & Fishery': '🌴', Harbor: '⚓', Aerodrome: '✈' };
const DESC = { Campus: 'information & communication', 'Commercial Hub': 'finance, real estate & professional services', 'Industrial Zone': 'factories', 'Artisan Quarter': 'household industry',
  Mine: 'mining & quarrying', Bazaar: 'trade & repair', 'Transit Hub': 'transport & storage', 'Entertainment Complex': 'hotels & restaurants', 'Government Plaza': 'public administration & support',
  Academy: 'education & health', 'Theater Square': 'arts, personal & other services', Neighborhood: 'construction', Dam: 'power, gas & water', 'Plantation & Fishery': 'plantations, livestock, forestry & fishing' };

function figures(groups, per) {
  const person = (col) => `<svg viewBox="0 0 10 16"><circle cx="5" cy="3.2" r="2.6" fill="${col}"/><path d="M1 15 L1.6 8.2 Q5 5.6 8.4 8.2 L9 15 Z" fill="${col}"/></svg>`;
  return `<div class="figures">${groups.flatMap((g) => Array.from({ length: Math.round(g.n / per) }, () => person(g.color))).join('')}</div>`;
}
function stack(parts) {
  const tot = parts.reduce((a, p) => a + p.v, 0) || 1;
  return `<div class="stack">${parts.map((p) => `<i style="width:${(100 * p.v / tot).toFixed(2)}%;background:${p.color}"></i>`).join('')}</div>
    <div class="legend-row">${parts.map((p) => `<span><i style="background:${p.color}"></i>${esc(p.label)} ${(100 * p.v / tot).toFixed(0)}%</span>`).join('')}</div>`;
}

export function openCityView(A, id, fly = true) {
  const { D, S } = A, c = D.cityById[id];
  if (!c) return;
  S.city = id; S.state = null; S.highlight = new Set(); S.footprint = c.footprint;
  placePlaques(A, c);
  const N = D.nation, rules = D.cityRules;
  const [col] = badgeOf(c);
  const nat = (k) => N.jobs ? Object.values(N.jobs).reduce((a, b) => a + b, 0) : 1;
  const citTot = c.citizens.reduce((a, b) => a + b.workers, 0) || 1;
  const natCit = c.citizens.map((g) => ({ ...g, nat: g.id && sumJobs(N.jobs, ciIds(D, g.id)) / nat() }));
  const stand = natCit.map((g) => ({ ...g, ratio: (g.workers / citTot) / (g.nat || 1) })).sort((a, b) => b.ratio - a.ratio)[0];
  const per = Math.max(1, Math.ceil(citTot / 36 / 1000) * 1000);
  const age = c.people.age, ageTot = age.reduce((a, b) => a + b, 0) || 1;
  const rel = c.people.religion;
  const RC = { hindu: '#f28c28', muslim: '#2e9e5b', christian: '#4a7fd4', sikh: '#e8c547', buddhist: '#c0392b', jain: '#9b59b6', other_rel: '#95a5a6' };
  const RN = { hindu: 'Hindu', muslim: 'Muslim', christian: 'Christian', sikh: 'Sikh', buddhist: 'Buddhist', jain: 'Jain', other_rel: 'Other' };
  const dnames = c.districts_2011.map((d) => d.name).join(', ');
  const gdppc = c.yields.gold ? c.yields.gold / c.district_pop : null;
  const near = nearby(A, c);
  const peers = [c, ...c.peers.map((p) => D.cityById[p])];
  const el = document.getElementById('right-panel');
  el.innerHTML = `<div class="p-head" style="border-left:4px solid ${col}"><div class="p-kicker">City View · ${c.is_ua ? 'urban agglomeration' : 'city'}${c.capital ? ' · ★ capital' : ''}</div>
      <div class="p-title">${esc(c.name)}</div><div class="p-sub">${esc(c.census_name.replace(/[$@*#]/g, '').trim())} · ${esc(c.state)}</div>
      <span class="badge-pill" style="border-color:${col}">◈ ${esc(c.badge)}</span><button class="close-x">✕</button></div>
    <div class="p-sec"><div class="tiles two">
      <div class="tile"><div class="k">Population 2011</div><div class="v">${int(c.population)}</div><div class="s">${growth(c.growth)} since 2001 (Census)</div></div>
      <div class="tile"><div class="k">GDP ≈ (district${c.districts_2011.length > 1 ? 's' : ''})</div><div class="v">${inr(c.yields.gold)}</div><div class="s">${gdppc ? inr(gdppc) + ' per person, modelled' : 'not available'}</div></div></div>
      <div class="tiles" style="grid-template-columns:repeat(4,1fr);margin-top:6px">${['population', 'gold', 'growth', 'science'].map((k) => `<div class="tile" style="text-align:center"><div class="v">#${c.ranks[k]}</div><div class="k">${k === 'gold' ? 'GDP ≈' : k}</div></div>`).join('')}</div>
      <p class="note">Ranks among ${D.cities.length} Class I cities. Economy and people figures below are for ${esc(dnames)} district${c.districts_2011.length > 1 ? 's' : ''} (${short(c.district_pop)} people, urban and rural), which the Census lists for this ${c.is_ua ? 'agglomeration' : 'city'}.</p></div>
    <div class="tabs">${['Citizens', 'Districts', 'Economy', 'Workforce', 'Resources', 'Compare'].map((t, k) => `<button data-t="${t}" class="${k === 0 ? 'on' : ''}">${t}</button>`).join('')}</div>
    <div class="p-sec" id="cv-Citizens"><h3>Citizens</h3><div class="tiles">
      <div class="tile"><div class="v">${pct(c.people.literacy, 0)}</div><div class="k">literates</div><div class="s">India ${pct(N.literacy, 0)}</div></div>
      <div class="tile"><div class="v">${pct(c.people.graduates, 1)}</div><div class="k">graduates</div><div class="s">per 100 counted</div></div>
      <div class="tile"><div class="v">${c.people.sex_ratio}</div><div class="k">sex ratio</div><div class="s">F per 1,000 M</div></div></div>
      <div class="civ-d" style="margin-top:8px"><div class="ico">★</div><div><div class="ds">STANDOUT CITIZENS</div><div class="nm">${esc(stand.label)}</div>
        <div class="ds">${(100 * stand.workers / citTot).toFixed(1)}% of workers here, ${(100 * stand.nat).toFixed(1)}% nationally: ${stand.ratio.toFixed(1)}× the Indian share.</div></div><div></div></div>
      <h3 style="margin-top:12px">Workforce</h3>${figures(c.citizens.map((g) => ({ n: g.workers, color: g.color })), per)}
      ${stack(c.citizens.map((g) => ({ v: g.workers, color: g.color, label: g.label })))}
      <p class="note">Each figure ≈ ${short(per)} workers · ${short(citTot)} in all (Census 2011 B-04).</p>
      <h3 style="margin-top:12px">Generations</h3>${figures([{ n: age[0], color: '#f2c94c' }, { n: age[1], color: '#5cb8f0' }, { n: age[2], color: '#c9b8a6' }], Math.max(1, Math.ceil(ageTot / 24 / 1000) * 1000))}
      ${stack([{ v: age[0], color: '#f2c94c', label: '0–29' }, { v: age[1], color: '#5cb8f0', label: '30–49' }, { v: age[2], color: '#c9b8a6', label: '50+' }])}
      <p class="note">The Census age bands published in this table are coarse: 0–29, 30–49 and 50+.</p>
      <h3 style="margin-top:12px">Faith</h3>${stack(Object.keys(RN).map((k) => ({ v: rel[k], color: RC[k], label: RN[k] })).filter((p) => p.v > 0))}
      <h3 style="margin-top:12px">Homes</h3><div class="bars">${homeRows(c)}</div>
      ${c.people.wellbeing != null ? `<p class="note">NFHS-5 wellbeing index ${c.people.wellbeing.toFixed(0)} (100 = average district).</p>` : ''}</div>
    <div class="p-sec" id="cv-Districts"><h3>Districts</h3>
      ${c.civ_districts.map((d) => `<div class="civ-d"><div class="ico">${ICON[d.district] || '◆'}</div><div><div class="nm">${esc(d.district)}</div><div class="ds">${d.industry ? `${esc(DESC[d.district] || '')} · ${short(d.jobs)} workers, ${(100 * d.share).toFixed(1)}%` : esc(d.rule === 'port' ? 'Port of ' + d.site : d.site)}</div></div><div class="lqv">${d.lq ? '×' + d.lq.toFixed(1) : ''}</div></div>`).join('') || '<p class="note">No industry passes the rule: the workforce is spread like the nation\'s.</p>'}
      <p class="note">An industry group becomes a district when its share of local workers is at least ${rules.lq_min}× the national share and at least ${(100 * rules.share_min).toFixed(1)}% of local workers (top ${rules.max} by ×N). Harbor: a mapped port within 30 km of the city's hexes; Aerodrome: a large airport. The city's badge is its strongest district. On the map, district plaques are schematic.</p></div>
    <div class="p-sec" id="cv-Economy"><h3>Economy</h3>${yieldTiles(c.yields, c.ranks, D.cities.length, 'GDP ≈')}
      <p class="note">Food, Production, Science and Culture are worker counts (Census 2011). GDP is modelled from state GSVA (RBI, mostly 2023-24) by sector shares of district workers.</p>
      <div class="bars">${c.districts_2011.map((d) => `<div class="row"><span class="lab">${esc(d.name)} district</span><span class="num">${short(d.pop)} people</span></div>`).join('')}</div></div>
    <div class="p-sec" id="cv-Workforce"><h3>Workforce</h3>${industryBars(D, c.jobs, N.jobs)}</div>
    <div class="p-sec" id="cv-Resources"><h3>Resources &amp; wonders</h3>${near || '<p class="note">No mapped power plant, wonder, port or airport within 40 km.</p>'}
      <p class="note">Mapped sites within 40 km of the city centre. Power plants: WRI database (to ~2020).</p></div>
    <div class="p-sec" id="cv-Compare"><h3>Compare</h3><p class="note">The five cities closest in population.</p>
      <table class="t"><thead><tr><th>City</th><th class="n">People</th><th class="n">Growth</th><th class="n">GDP/person ≈</th><th class="n">Graduates</th></tr></thead><tbody>
      ${peers.map((p) => `<tr data-city="${p.id}" class="${p.id === c.id ? 'hl' : ''}"><td>${esc(p.name)} <small style="color:var(--muted)">${esc(p.state)}</small></td><td class="n">${short(p.population)}</td><td class="n">${growth(p.growth)}</td><td class="n">${p.yields.gold ? inr(p.yields.gold / p.district_pop) : '—'}</td><td class="n">${pct(p.people.graduates)}</td></tr>`).join('')}</tbody></table></div>
    <div class="src">Sources: Census of India 2011 (A-04, PCA, B-04, houselisting); RBI Handbook 2024-25; NFHS-5; WRI GPPD; OurAirports; Natural Earth. <a style="color:#8cc8ff;cursor:pointer" id="cv-alm">Almanac ›</a></div>`;
  el.classList.remove('hidden');
  A.setInsets();
  el.scrollTop = 0;
  el.querySelector('.close-x').addEventListener('click', () => { S.plaques = null; A.closeRight(); });
  el.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
    el.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
    const sec = el.querySelector('#cv-' + b.dataset.t); el.scrollTo({ top: sec.offsetTop - 44, behavior: 'smooth' });
  }));
  el.querySelectorAll('[data-city]').forEach((r) => r.addEventListener('click', () => openCityView(A, r.dataset.city)));
  el.querySelectorAll('[data-cell]').forEach((r) => r.addEventListener('click', () => A.flyToCell(+r.dataset.cell, 3)));
  el.querySelector('#cv-alm').addEventListener('click', () => document.getElementById('btn-almanac').click());
  if (fly) A.cam.flyTo(A.hex.cx[c.cell], A.hex.cy[c.cell], Math.max(A.cam.scale, 3.2));
  A.redraw(); A.scheduleHash();
}

function ciIds(D, gid) { return D.cityRules?.citizens?.find((g) => g.id === gid)?.industries || []; }
function sumJobs(jobs, ids) { return ids.reduce((a, i) => a + (jobs[i] || 0), 0); }

function homeRows(c) {
  const lab = { electricity: 'Electric lighting', lpg: 'LPG / piped gas', latrine: 'Latrine on premises', tap: 'Tap water', internet: 'Internet', car: 'Car', two_wheeler: 'Two-wheeler', rented: 'Rented home' };
  return Object.entries(c.people.homes).map(([k, v]) => `<div class="row"><span class="lab">${lab[k]}</span><span class="num">${v.toFixed(1)}%</span><div class="bar"><i style="width:${v}%"></i></div></div>`).join('');
}

function nearby(A, c) {
  const { D, hex } = A, out = [];
  const x0 = hex.cx[c.cell], y0 = hex.cy[c.cell];
  const add = (it, label, detail) => { const d = Math.hypot(hex.cx[it.cell] - x0, hex.cy[it.cell] - y0); if (d <= 40) out.push({ d, html: `<div class="civ-d" data-cell="${it.cell}" style="cursor:pointer"><div class="ico">${label}</div><div><div class="nm">${esc(it.name)}</div><div class="ds">${detail}</div></div><div>›</div></div>` }); };
  for (const r of D.resources.items) add(r, '⚡', `${esc(D.resType[r.type].name)} · ${int(r.value)} MW`);
  for (const w of D.wonders.wonders) add(w, '🏛', w.rule === 'unesco' ? 'UNESCO World Heritage Site' : w.rule === 'university' ? `NIRF 2025 #${w.rank}` : 'National park');
  for (const a of D.infrastructure.airports) add(a, '✈', `Airport ${esc(a.code)}`);
  for (const p of D.infrastructure.ports) add(p, '⚓', 'Port');
  return out.sort((a, b) => a.d - b.d).slice(0, 12).map((o) => o.html).join('');
}

function placePlaques(A, c) {
  const { hex, S } = A;
  const ring = [...new Set([...c.footprint, ...hex.neighbors(c.cell)])].filter((i) => i >= 0 && i !== c.cell && A.D.world.water[i] === 0)
    .sort((a, b) => Math.hypot(hex.cx[a] - hex.cx[c.cell], hex.cy[a] - hex.cy[c.cell]) - Math.hypot(hex.cx[b] - hex.cx[c.cell], hex.cy[b] - hex.cy[c.cell]));
  S.plaques = c.civ_districts.slice(0, ring.length).map((d, k) => ({ cell: ring[k], label: d.district, icon: ICON[d.district] || '◆' }));
}
