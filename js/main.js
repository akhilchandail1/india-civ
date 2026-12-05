// Bootstrap: load data, build renderer, wire input, panels and URL state.
import { loadAll } from './data.js';
import { Hex } from './hex.js';
import { Camera } from './camera.js';
import { Renderer } from './render/map.js';
import { initTopbar } from './ui/topbar.js';
import { initLenses, setLens, cycleLens } from './ui/lenses.js';
import { tooltipFor } from './ui/tooltip.js';
import { initMinimap } from './ui/minimap.js';
import { initSearch } from './ui/search.js';
import { initModals, openHelp, openAlmanac, closeModal } from './ui/modals.js';
import { openStatePanel } from './ui/statePanel.js';
import { openCityView } from './ui/cityView.js';
import { openAdvisor } from './advisors/council.js';
import { readHash, writeHash } from './urlstate.js';

const $ = (s) => document.querySelector(s);

async function boot() {
  const D = await loadAll();
  const hex = new Hex(D);
  const cam = new Camera(hex.width, hex.height);
  const S = {
    lens: 'terrain', resources: true, layers: { roads: true, rail: true, infra: true, wonders: true, districts: true },
    hoverCell: -1, highlight: new Set(), footprint: null, city: null, state: null, advisor: null, legendRange: null,
  };
  const A = { D, hex, cam, S };
  const canvas = $('#map');
  const R = new Renderer(D, hex, cam, canvas, S);
  A.R = R;
  let dirty = true;
  A.redraw = () => { dirty = true; };
  cam.onChange = () => { dirty = true; A.minimap?.mark(); scheduleHash(); };
  let hashT = null;
  const scheduleHash = () => { clearTimeout(hashT); hashT = setTimeout(() => writeHash(A), 250); };
  A.scheduleHash = scheduleHash;

  A.setInsets = () => {
    cam.insetL = !$('#left-panel').classList.contains('hidden') && innerWidth > 760 ? $('#left-panel').offsetWidth : 0;
    cam.insetR = !$('#right-panel').classList.contains('hidden') && innerWidth > 760 ? $('#right-panel').offsetWidth : 0;
    $('#minimap-wrap').style.left = (cam.insetL + 12) + 'px';
    $('#bottombar').style.right = (cam.insetR + 12) + 'px';
    $('#legend').style.right = (cam.insetR + 12) + 'px';
    dirty = true;
  };
  A.closeRight = () => { $('#right-panel').classList.add('hidden'); S.city = null; S.state = null; S.footprint = null; A.setInsets(); scheduleHash(); };
  A.closeLeft = () => { $('#left-panel').classList.add('hidden'); S.advisor = null; S.highlight.clear(); A.setInsets(); scheduleHash(); };
  A.openCity = (id, fly = true) => openCityView(A, id, fly);
  A.openState = (name, cell) => openStatePanel(A, name, cell);
  A.openAdvisor = (id) => openAdvisor(A, id);
  A.setLens = (id) => setLens(A, id);
  A.flyToCell = (cell, scale) => cam.flyTo(hex.cx[cell], hex.cy[cell], scale);
  A.highlightCells = (cells) => { S.highlight = new Set(cells || []); dirty = true; };

  window.addEventListener('resize', () => { R.resize(); A.setInsets(); });
  R.resize(); cam.fit();

  initTopbar(A); initLenses(A); initSearch(A); initModals(A);
  A.minimap = initMinimap(A);

  // ---------------------------------------------------------------- pointer input
  let drag = null, moved = false;
  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
    drag = { x: e.clientX, y: e.clientY }; moved = false;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointers.has(e.pointerId)) {
      const prev = pointers.get(e.pointerId); pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (pointers.size === 2) {
        const [p1, p2] = [...pointers.values()], others = [...pointers.entries()].find(([k]) => k !== e.pointerId)[1];
        const d0 = Math.hypot(prev[0] - others[0], prev[1] - others[1]), d1 = Math.hypot(p1[0] - p2[0], p1[1] - p2[1]);
        if (d0 > 0) cam.zoomAt((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, d1 / d0);
        moved = true; return;
      }
      if (drag) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        if (moved) { canvas.classList.add('dragging'); cam.pan(dx, dy); drag = { x: e.clientX, y: e.clientY }; hideTip(); }
        return;
      }
    }
    hover(e.clientX, e.clientY);
  });
  const end = (e) => {
    pointers.delete(e.pointerId); canvas.classList.remove('dragging');
    if (drag && !moved && e.type === 'pointerup') click(e.clientX, e.clientY);
    drag = null;
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('pointerleave', () => { S.hoverCell = -1; hideTip(); dirty = true; });
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); cam.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))); }, { passive: false });
  canvas.addEventListener('dblclick', (e) => cam.flyTo(...cam.toWorld(e.clientX, e.clientY), cam.scale * 2.2, 400));

  const hitAt = (x, y) => { for (let k = R.hits.length - 1; k >= 0; k--) { const h = R.hits[k]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h; } return null; };
  const tip = $('#tooltip');
  const hideTip = () => tip.classList.add('hidden');
  function hover(x, y) {
    const h = hitAt(x, y);
    const [wx, wy] = cam.toWorld(x, y);
    const cell = hex.cellAt(wx, wy);
    if (cell !== S.hoverCell) { S.hoverCell = cell; dirty = true; A.onHoverCell?.(cell); }
    canvas.classList.toggle('pointer', !!h || (cell >= 0 && D.world.water[cell] === 0));
    const html = tooltipFor(A, cell, h);
    if (!html) return hideTip();
    tip.innerHTML = html; tip.classList.remove('hidden');
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.min(innerWidth - tw - 8, x + 14) + 'px';
    tip.style.top = Math.min(innerHeight - th - 8, y + 16) + 'px';
  }
  function click(x, y) {
    const h = hitAt(x, y);
    if (h?.cat === 'city') return A.openCity(h.item.id);
    const cell = hex.cellAt(...cam.toWorld(x, y));
    if (cell >= 0 && D.world.water[cell] === 0) {
      const city = D.cityByCell.get(cell);
      if (city && cam.scale > 0.6) return A.openCity(city.id);
      A.openState(D.world.states[D.world.owner[cell]].name, cell);
    }
  }

  // ---------------------------------------------------------------- keyboard
  const held = new Set();
  window.addEventListener('keydown', (e) => {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'select' || tag === 'textarea') { if (e.key === 'Escape') e.target.blur(); return; }
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || e.key === '/') { e.preventDefault(); $('#search').focus(); return; }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'w', 'a', 's', 'd'].includes(k)) { held.add(k); e.preventDefault(); }
    else if (k === '+' || k === '=') cam.zoomAt(cam.centerX(), cam.centerY(), 1.4);
    else if (k === '-' || k === '_') cam.zoomAt(cam.centerX(), cam.centerY(), 1 / 1.4);
    else if (k === 'l') cycleLens(A, e.shiftKey ? -1 : 1);
    else if (k === 'r') { S.resources = !S.resources; document.querySelector('[data-toggle=resources]').classList.toggle('on', S.resources); dirty = true; }
    else if (e.key === '?') openHelp(A);
    else if (k === 'escape') {
      if (!$('#modal').classList.contains('hidden')) closeModal();
      else if (!$('#search-results').classList.contains('hidden')) $('#search-results').classList.add('hidden');
      else if (!$('#lens-menu').classList.contains('hidden') || !$('#layers-menu').classList.contains('hidden')) { $('#lens-menu').classList.add('hidden'); $('#layers-menu').classList.add('hidden'); }
      else if (!$('#right-panel').classList.contains('hidden')) A.closeRight();
      else if (!$('#left-panel').classList.contains('hidden')) A.closeLeft();
    }
  });
  window.addEventListener('keyup', (e) => held.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => held.clear());

  // ---------------------------------------------------------------- loop
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(50, now - last); last = now;
    if (held.size) {
      const v = 0.6 * dt;
      cam.pan((held.has('arrowleft') || held.has('a') ? v : 0) - (held.has('arrowright') || held.has('d') ? v : 0),
        (held.has('arrowup') || held.has('w') ? v : 0) - (held.has('arrowdown') || held.has('s') ? v : 0));
    }
    if (cam.step(now)) dirty = true;
    if (dirty) { dirty = false; R.draw(); A.minimap?.draw(); }
    requestAnimationFrame(frame);
  }
  readHash(A);
  $('#loading').remove();
  requestAnimationFrame(frame);
  window.__app = A;
}

boot().catch((err) => {
  console.error(err);
  const l = document.getElementById('loading');
  if (l) l.textContent = 'Could not load data: ' + err.message;
});
