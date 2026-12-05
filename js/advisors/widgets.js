// Building blocks shared by advisor dashboards; every list and chart is linked to the map.
import { esc } from '../format.js';
import { level, fmtCol } from './levels.js';
import { scatter, pearson } from './charts.js';

export const tile = (k, v, s = '') => `<div class="tile"><div class="k">${esc(k)}</div><div class="v">${v}</div><div class="s">${s}</div></div>`;
export const sec = (title, html, note = '') => `<div class="p-sec"><h3>${esc(title)}</h3>${html}${note ? `<p class="note">${note}</p>` : ''}</div>`;

// Map lens switcher. lenses: [[lensId, label]]
export function lensSwitch(A, body, lenses) {
  const html = `<div class="ctrl"><span class="note" style="margin:0">MAP</span><span class="seg">${lenses.map(([id, l]) => `<button data-lens="${id}" class="${A.S.lens === id ? 'on' : ''}">${esc(l)}</button>`).join('')}</span></div>`;
  setTimeout(() => body.querySelectorAll('[data-lens]').forEach((b) => b.addEventListener('click', () => {
    A.setLens(b.dataset.lens); body.querySelectorAll('[data-lens]').forEach((x) => x.classList.toggle('on', x === b));
  })), 0);
  return html;
}

// Ranked bar list. items: [{label, value, text, cells, onClick}]
let barSeq = 0;
export function rankBars(A, items, max = null) {
  const id = 'rb' + (++barSeq), m = max || Math.max(...items.map((i) => i.value || 0)) || 1;
  setTimeout(() => {
    const host = document.getElementById(id);
    host?.querySelectorAll('.row').forEach((r, k) => {
      const it = items[k];
      r.addEventListener('mouseenter', () => A.highlightCells(it.cells || []));
      r.addEventListener('mouseleave', () => A.highlightCells([]));
      if (it.onClick) r.addEventListener('click', it.onClick);
    });
  }, 0);
  return `<div class="bars" id="${id}">${items.map((it) => `<div class="row ${it.onClick ? 'link' : ''}"><span class="lab">${esc(it.label)}${it.tag ? ` <small style="color:var(--muted)">${esc(it.tag)}</small>` : ''}</span><span class="num">${it.text}</span><div class="bar"><i style="width:${Math.max(0.5, 100 * (it.value || 0) / m).toFixed(1)}%;${it.color ? 'background:' + it.color : ''}"></i></div></div>`).join('')}</div>`;
}

// Linked scatter for a level with chosen x/y columns.
let chSeq = 0;
export function chartBlock(A, lev, x, y, opts = {}) {
  const id = 'ch' + (++chSeq), L = level(A, lev), C = Object.fromEntries(L.columns.map((c) => [c.id, c]));
  setTimeout(() => {
    const cv = document.getElementById(id); if (!cv) return;
    const byId = Object.fromEntries(L.rows.map((r) => [r.id, r]));
    const pts = L.rows.map((r) => ({ id: r.id, x: r.values[x], y: r.values[y], label: r.name, w: r.values.pop || r.values.population || 1,
      color: opts.color ? opts.color(r) : '#e3b45a', labelled: opts.label?.(r) }));
    const ch = scatter(cv, pts, { xlab: C[x].label, ylab: C[y].label, xlog: opts.xlog, ylog: opts.ylog, sized: true, robust: true,
      onHover: (p) => A.highlightCells(p ? byId[p.id].cells : []),
      onBrush: (ps) => A.highlightCells(ps.flatMap((p) => byId[p.id].cells)),
      onClick: (p) => (lev === 'cities' ? A.openCity(p.id) : lev === 'states' ? A.openState(p.id) : A.openState(A.D.districtRows.find((d) => d.code === p.id).state, byId[p.id].cell)) });
    A.onHoverCell = (cell) => { const hit = cell >= 0 && L.rows.find((r) => r.cells.includes(cell)); ch.select(hit ? hit.id : null); };
    const r = pearson(pts.map((p) => ({ x: opts.xlog ? Math.log10(p.x) : p.x, y: opts.ylog ? Math.log10(p.y) : p.y })));
    const n = document.getElementById(id + 'n'); if (n && r != null) n.textContent = `r = ${r.toFixed(2)} across ${L.noun}. ${opts.note || ''}`;
  }, 0);
  return `<canvas class="chart" id="${id}"></canvas><p class="note" id="${id}n"></p>`;
}

export function top(A, lev, col, n = 10, asc = false, filter = () => true) {
  const L = level(A, lev), C = L.columns.find((c) => c.id === col);
  return L.rows.filter((r) => r.values[col] != null && filter(r)).sort((a, b) => (asc ? 1 : -1) * (a.values[col] - b.values[col])).slice(0, n)
    .map((r) => ({ label: r.name, tag: r.sub, value: r.values[col], text: fmtCol(C, r.values[col]), cells: r.cells,
      onClick: () => (lev === 'cities' ? A.openCity(r.id) : lev === 'states' ? A.openState(r.id) : A.openState(A.D.districtRows.find((d) => d.code === r.id).state, r.cell)) }));
}
