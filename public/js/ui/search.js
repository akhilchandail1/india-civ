// Search box: cities, states and districts.
import { esc, short } from '../format.js';

export function initSearch(A) {
  const { D } = A;
  const input = document.getElementById('search'), box = document.getElementById('search-results');
  const items = [
    ...D.cities.map((c) => ({ kind: 'city', label: c.name, sub: `${c.state} · ${short(c.population)}`, key: c.name + ' ' + c.census_name, w: c.population, go: () => A.openCity(c.id) })),
    ...D.states.map((s) => ({ kind: 'state', label: s.name, sub: `State/UT · ${short(s.population)}`, key: s.name + ' ' + s.abbr, w: s.population * 2, go: () => A.openState(s.name) })),
    ...D.districtRows.map((d) => ({ kind: 'district', label: d.name, sub: `District · ${d.state}`, key: d.name, w: 0, go: () => { A.openState(d.state, d.cells[0]); A.flyToCell(d.cells[0], 1.6); } })),
  ];
  let sel = 0, cur = [];
  const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '');
  const render = () => {
    const q = norm(input.value.trim());
    if (!q) { box.classList.add('hidden'); return; }
    cur = items.filter((it) => norm(it.key).includes(q))
      .sort((a, b) => (norm(b.label).startsWith(q) - norm(a.label).startsWith(q)) || b.w - a.w).slice(0, 12);
    sel = 0;
    box.innerHTML = cur.length ? cur.map((it, k) => `<div class="r ${k === sel ? 'sel' : ''}" data-k="${k}"><span>${esc(it.label)}</span><small>${esc(it.sub)}</small></div>`).join('') : '<div class="r"><small>No match</small></div>';
    box.classList.remove('hidden');
    box.querySelectorAll('.r[data-k]').forEach((r) => r.addEventListener('mousedown', (e) => { e.preventDefault(); pick(+r.dataset.k); }));
  };
  const pick = (k) => { const it = cur[k]; if (!it) return; it.go(); input.value = ''; box.classList.add('hidden'); input.blur(); };
  input.addEventListener('input', render);
  input.addEventListener('blur', () => setTimeout(() => box.classList.add('hidden'), 100));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + cur.length) % Math.max(1, cur.length);
      box.querySelectorAll('.r').forEach((r, k) => r.classList.toggle('sel', k === sel));
    } else if (e.key === 'Enter') pick(sel);
  });
}
