// Bottom bar, lens chooser, legend (with range filter) and map-layer toggles.
import { esc, fmtBy } from '../format.js';
import { rampColor, lensT } from './lensColor.js';

const $ = (s) => document.querySelector(s);
const LAYERS = [['roads', 'Roads', '🛣'], ['rail', 'Railways', '🚆'], ['infra', 'Ports & airports', '⚓'], ['wonders', 'Wonders', '🏛'], ['districts', 'District borders', '▦']];

export function initLenses(A) {
  const { D, S } = A;
  document.querySelectorAll('#bottombar [data-lens]').forEach((b) => b.addEventListener('click', () => setLens(A, b.dataset.lens)));
  $('[data-toggle=resources]').addEventListener('click', (e) => { S.resources = !S.resources; e.currentTarget.classList.toggle('on', S.resources); A.redraw(); });
  $('[data-toggle=layers]').addEventListener('click', () => { $('#lens-menu').classList.add('hidden'); $('#layers-menu').classList.toggle('hidden'); });
  $('#btn-lenses').addEventListener('click', () => { $('#layers-menu').classList.add('hidden'); $('#lens-menu').classList.toggle('hidden'); });
  const lm = $('#layers-menu');
  const renderLayers = () => {
    lm.innerHTML = '<h4>Map layers</h4>' + LAYERS.map(([k, lab, ic]) => `<div class="switch-row" data-k="${k}"><span>${ic} ${lab}</span><span class="switch ${S.layers[k] ? 'on' : ''}"></span></div>`).join('');
    lm.querySelectorAll('.switch-row').forEach((r) => r.addEventListener('click', () => { S.layers[r.dataset.k] = !S.layers[r.dataset.k]; renderLayers(); A.redraw(); }));
    $('#layer-count').textContent = Object.values(S.layers).filter(Boolean).length;
  };
  renderLayers();
  const groups = D.lenses.groups;
  const btn = (id, name, emoji, ramp) => `<button class="lens-btn" data-id="${id}">${emoji} ${esc(name)}<span class="ramp" style="background:linear-gradient(90deg,${ramp.join(',')})"></span></button>`;
  const col = (gs) => gs.map((g) => {
    const ls = D.lenses.lenses.filter((l) => l.group === g.id);
    return `<div class="lens-group"><h5>${esc(g.name)}</h5><div class="items">${ls.map((l) => btn(l.id, l.name, l.emoji, l.format === 'category' ? l.colors : l.ramp)).join('')}</div></div>`;
  }).join('');
  $('#lens-menu').innerHTML = `<div class="head"><h3>CHOOSE A LENS</h3><button class="close-x" id="lens-x">✕</button></div>
    <div class="lens-grid"><div><div class="lens-group"><h5>Base map</h5><div class="items">${btn('terrain', 'Terrain', '⛰', ['#5c9240', '#a8a652', '#d8c288'])}</div></div>${col(groups.slice(0, 4))}</div><div>${col(groups.slice(4))}</div></div>`;
  $('#lens-x').addEventListener('click', () => $('#lens-menu').classList.add('hidden'));
  $('#lens-menu').querySelectorAll('.lens-btn').forEach((b) => b.addEventListener('click', () => setLens(A, b.dataset.id)));
  syncButtons(A);
}

function syncButtons(A) {
  document.querySelectorAll('#bottombar [data-lens]').forEach((b) => b.classList.toggle('on', b.dataset.lens === A.S.lens));
  document.querySelectorAll('#lens-menu .lens-btn').forEach((b) => b.classList.toggle('on', b.dataset.id === A.S.lens));
}

export function setLens(A, id) {
  if (id !== 'terrain' && !A.D.lensById[id]) id = 'terrain';
  A.S.lens = id; A.S.legendRange = null; A.R.invalidateLens();
  syncButtons(A); renderLegend(A); A.redraw(); A.scheduleHash();
  A.onLensChange?.(id);
}

export function cycleLens(A, dir) {
  const ids = ['terrain', ...A.D.lenses.lenses.map((l) => l.id)];
  const k = (ids.indexOf(A.S.lens) + dir + ids.length) % ids.length;
  setLens(A, ids[k]);
}

export function renderLegend(A) {
  const el = $('#legend'), L = A.D.lensById[A.S.lens];
  if (!L) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  if (L.format === 'category') {
    el.innerHTML = `<div class="t"><span>${L.emoji} ${esc(L.name)}</span><button class="info" title="About">i</button></div>
      <div class="cats">${L.categories.map((c, k) => `<span><i style="background:${L.colors[k]}"></i>${esc(c)}</span>`).join('')}</div>
      <div class="desc hidden">${esc(L.description)}</div>`;
  } else {
    const stops = Array.from({ length: 11 }, (_, k) => rampColor(L, k / 10)).join(',');
    el.innerHTML = `<div class="t"><span>${L.emoji} ${esc(L.name)}</span><button class="info" title="About">i</button></div>
      <div class="bar" style="background:linear-gradient(90deg,${stops})"></div>
      <div class="ticks"><span>≤ ${fmtBy(L.format, L.domain[0])}</span><span>${fmtBy(L.format, mid(L))}</span><span>≥ ${fmtBy(L.format, L.domain[1])}</span></div>
      <div class="unit">${esc(L.unit)} · hover or drag the scale to show only that range</div>
      <div class="desc hidden">${esc(L.description)}<br><br>Colours span the 2nd–98th percentile of hexes.</div>`;
    const bar = el.querySelector('.bar');
    let down = null;
    const tAt = (e) => Math.max(0, Math.min(1, (e.clientX - bar.getBoundingClientRect().left) / bar.offsetWidth));
    bar.addEventListener('pointermove', (e) => {
      if (down != null) { const t = tAt(e); A.S.legendRange = [Math.min(down, t), Math.max(down, t)]; }
      else { const t = tAt(e); A.S.legendRange = [Math.max(0, t - 0.06), Math.min(1, t + 0.06)]; }
      A.R.invalidateLens(); A.redraw();
    });
    bar.addEventListener('pointerdown', (e) => { down = tAt(e); bar.setPointerCapture(e.pointerId); });
    bar.addEventListener('pointerup', () => { down = null; });
    bar.addEventListener('pointerleave', () => { if (down == null) { A.S.legendRange = null; A.R.invalidateLens(); A.redraw(); } });
  }
  el.querySelector('.info').addEventListener('click', () => el.querySelector('.desc').classList.toggle('hidden'));
}

function mid(L) {
  if (L.scale === 'log') return Math.sqrt(Math.max(L.domain[0], 1e-3) * L.domain[1]);
  return (L.domain[0] + L.domain[1]) / 2;
}
export { lensT };
