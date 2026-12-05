// Advisors: the council list and the frame every dashboard lives in.
import { esc } from '../format.js';
import { ADVISORS } from './dashboards.js';
import { renderExplorer } from './explorer.js';

const GROUPS = [['wealth', 'Wealth and work'], ['people', 'People and land'], ['risk', 'Risk'], ['own', 'Your own questions']];
export const EXPLORER = { id: 'explorer', role: 'Cartographer', name: 'Explorer', icon: '✧', color: '#5b3f8a', group: 'own', desc: 'Slice and dice every number: any level, any columns, any chart.' };
const ALL = () => [...ADVISORS, EXPLORER];

export function openAdvisor(A, id) {
  const { S } = A, el = document.getElementById('left-panel');
  if (id !== 'council' && !ALL().find((a) => a.id === id)) id = 'council';
  S.advisor = id; A.onHoverCell = null; A.highlightCells([]);
  const strip = `<div class="adv-strip"><button data-a="council" class="${id === 'council' ? 'on' : ''}" title="Council">👥</button>${ALL().map((a) => `<button data-a="${a.id}" class="${a.id === id ? 'on' : ''}" title="${esc(a.name)}" style="background:${a.id === id ? '' : a.color + '55'}">${a.icon}</button>`).join('')}<span class="sp"></span><button class="close-x" id="adv-x">✕</button></div>`;
  if (id === 'council') {
    el.innerHTML = strip + `<div class="p-head"><div class="p-kicker">Your council</div><div class="p-title">Advisors</div>
      <div class="p-sub">Each advisor opens a dashboard on one part of the real economy and society. Hover anything to see it on the map; hover the map to find it in the charts; click to drill in.</div></div>
      <div class="p-sec council">${GROUPS.map(([g, label]) => `<h5>${label}</h5>${ALL().filter((a) => a.group === g).map((a) => `<div class="adv" data-a="${a.id}"><div class="ico" style="background:radial-gradient(${a.color}, #0b1522)">${a.icon}</div><div><div class="role">${esc(a.role)}</div><div class="nm">${esc(a.name)}</div><div class="ds">${esc(a.desc)}</div></div></div>`).join('')}`).join('')}
      <p class="note" style="margin-top:12px">All figures are public data: Census of India 2011, RBI state statistics, NFHS-5, WRI power plants, MODIS land cover, TerraClimate, USGS and NOAA hazard records, Wikidata and NIRF. Each dashboard lists its sources and caveats at the bottom.</p></div>`;
  } else {
    const a = ALL().find((x) => x.id === id);
    el.innerHTML = strip + `<div class="p-head" style="display:grid;grid-template-columns:64px 1fr;gap:12px;align-items:center"><div class="council"><div class="adv" style="padding:0;border:0;background:none;grid-template-columns:1fr"><div class="ico" style="width:60px;height:60px;font-size:28px;background:radial-gradient(${a.color}, #0b1522)">${a.icon}</div></div></div>
      <div><div class="p-kicker">${esc(a.role)}</div><div class="p-title">${esc(a.name.toUpperCase())}</div><div class="p-sub">${esc(a.desc)}</div></div></div><div id="adv-body"></div>`;
    const body = el.querySelector('#adv-body');
    if (id === 'explorer') renderExplorer(A, body);
    else a.render(A, body);
  }
  el.classList.remove('hidden');
  A.setInsets();
  el.scrollTop = 0;
  el.querySelectorAll('[data-a]').forEach((b) => b.addEventListener('click', () => openAdvisor(A, b.dataset.a)));
  el.querySelector('#adv-x').addEventListener('click', () => { A.onHoverCell = null; A.closeLeft(); });
  A.redraw(); A.scheduleHash();
}
