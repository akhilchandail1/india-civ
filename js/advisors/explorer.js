// Explorer: any level, any columns, filters, a sortable table and a scatter plot, all linked to the map.
import { esc } from '../format.js';
import { level, fmtCol } from './levels.js';
import { scatter, pearson } from './charts.js';

const st = { level: 'districts', cols: { districts: ['pop', 'density', 'literacy', 'gdp_pc', 'wellbeing'], cities: ['population', 'growth', 'gdp_pc', 'graduates', 'lq_ict'], states: ['population', 'gdp', 'gdp_pc', 'literacy', 'mpi_headcount'] },
  sort: null, desc: true, filters: [], q: '', x: null, y: null, xlog: false, ylog: false };
const PRESETS = { districts: [['1M+ people', 'pop', '>', 1e6], ['Mostly urban', 'urban', '>', 50]], cities: [['1M+ people', 'population', '>', 1e6]], states: [['20M+ people', 'population', '>', 2e7]] };

export function renderExplorer(A, body) {
  const L = level(A, st.level), C = Object.fromEntries(L.columns.map((c) => [c.id, c]));
  const cols = st.cols[st.level];
  st.x = st.x && C[st.x] ? st.x : cols[0]; st.y = st.y && C[st.y] ? st.y : cols[3] || cols[1];
  const sortCol = st.sort && C[st.sort] ? st.sort : cols[0];
  const opt = (sel) => L.columns.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.label)}</option>`).join('');
  body.innerHTML = `<div class="p-sec"><h3>Explore the data</h3>
    <p class="note" style="margin-top:0">Choose what to compare, filter it, sort the table and plot any two columns. Hover a row or a point to see it on the map; drag across the chart to select a group.</p>
    <div class="ctrl"><span class="seg">${['states', 'cities', 'districts'].map((l) => `<button data-l="${l}" class="${l === st.level ? 'on' : ''}">${l[0].toUpperCase() + l.slice(1)}</button>`).join('')}</span>
      <button id="ex-cols">Columns (${cols.length})</button></div>
    <div id="ex-colpick" class="hidden" style="max-height:180px;overflow:auto;border:1px solid #24384f;border-radius:4px;padding:6px;margin:4px 0">${L.columns.map((c) => `<label style="display:block;font-size:12px"><input type="checkbox" value="${c.id}" ${cols.includes(c.id) ? 'checked' : ''}> ${esc(c.label)}</label>`).join('')}</div>
    <div class="ctrl">Filter <select id="ex-fc">${opt(cols[0])}</select><select id="ex-fo"><option>&gt;</option><option>&lt;</option></select><input id="ex-fv" placeholder="e.g. 1000000" size="9"><button id="ex-fadd">Add</button></div>
    <div class="chips">${(PRESETS[st.level] || []).map((p, k) => `<span class="chip" data-p="${k}">${esc(p[0])}</span>`).join('')}${st.filters.map((f, k) => `<span class="chip on" data-f="${k}">${esc(C[f[0]]?.label)} ${f[1]} ${f[2]} ✕</span>`).join('')}</div>
    <p id="ex-count" class="note"></p></div>
    <div class="p-sec"><h3>Table</h3><div class="ctrl"><input id="ex-q" placeholder="Search ${L.noun}" style="flex:1" value="${esc(st.q)}"><span id="ex-n" class="note"></span></div>
    <div class="tablewrap"><table class="t"><thead><tr><th>#</th><th>${L.noun === 'states' ? 'State' : L.noun === 'cities' ? 'City' : 'District'}</th>${cols.map((c) => `<th class="n" data-s="${c}">${esc(C[c].label)}${c === sortCol ? (st.desc ? ' ▾' : ' ▴') : ''}</th>`).join('')}</tr></thead><tbody id="ex-tb"></tbody></table></div></div>
    <div class="p-sec"><h3>Chart</h3><div class="ctrl">X <select id="ex-x">${opt(st.x)}</select><label><input type="checkbox" id="ex-xl" ${st.xlog ? 'checked' : ''}> log</label>
      Y <select id="ex-y">${opt(st.y)}</select><label><input type="checkbox" id="ex-yl" ${st.ylog ? 'checked' : ''}> log</label></div>
      <canvas class="chart" id="ex-chart"></canvas><p class="note" id="ex-r"></p>
      <p class="note">Sources and caveats for each column: District columns are Census 2011 unless the label says otherwise; ≈ marks modelled GDP. See the Almanac.</p></div>`;
  const rows = L.rows.filter((r) => st.filters.every(([c, o, v]) => { const x = r.values[c]; return x != null && (o === '>' ? x > v : x < v); }))
    .filter((r) => !st.q || r.name.toLowerCase().includes(st.q.toLowerCase()));
  const sorted = [...rows].sort((a, b) => { const x = a.values[sortCol], y = b.values[sortCol]; if (x == null) return 1; if (y == null) return -1; return st.desc ? y - x : x - y; });
  body.querySelector('#ex-count').textContent = `${rows.length.toLocaleString()} of ${L.rows.length.toLocaleString()} ${L.noun}`;
  body.querySelector('#ex-n').textContent = `${rows.length} shown`;
  const tb = body.querySelector('#ex-tb');
  tb.innerHTML = sorted.slice(0, 400).map((r, k) => `<tr data-id="${esc(r.id)}"><td>${k + 1}</td><td>${esc(r.name)} <small style="color:var(--muted)">${esc(r.sub)}</small></td>${cols.map((c) => `<td class="n">${fmtCol(C[c], r.values[c])}</td>`).join('')}</tr>`).join('');
  const byId = Object.fromEntries(L.rows.map((r) => [r.id, r]));
  // chart
  const pts = rows.map((r) => ({ id: r.id, x: r.values[st.x], y: r.values[st.y], label: r.name, w: r.values.pop || r.values.population || 1,
    color: '#e3b45a' }));
  const chart = scatter(body.querySelector('#ex-chart'), pts, { xlab: C[st.x].label, ylab: C[st.y].label, xlog: st.xlog, ylog: st.ylog, sized: true, robust: true,
    onHover: (p) => { A.highlightCells(p ? byId[p.id].cells : []); mark(p?.id); },
    onBrush: (ps) => A.highlightCells(ps.flatMap((p) => byId[p.id].cells)),
    onClick: (p) => open(A, st.level, byId[p.id]) });
  const r = pearson(pts.map((p) => ({ x: st.xlog ? Math.log10(p.x) : p.x, y: st.ylog ? Math.log10(p.y) : p.y })));
  body.querySelector('#ex-r').textContent = r == null ? '' : `Correlation r = ${r.toFixed(2)} across ${pts.filter((p) => isFinite(p.x) && isFinite(p.y)).length} ${L.noun}. Correlation is not causation.`;
  const mark = (id) => tb.querySelectorAll('tr').forEach((tr) => tr.classList.toggle('hl', tr.dataset.id === id));
  tb.querySelectorAll('tr').forEach((tr) => {
    tr.addEventListener('mouseenter', () => { A.highlightCells(byId[tr.dataset.id].cells); chart.select(tr.dataset.id); });
    tr.addEventListener('click', () => open(A, st.level, byId[tr.dataset.id]));
  });
  body.querySelector('.tablewrap').addEventListener('mouseleave', () => { A.highlightCells([]); chart.select(null); });
  // map hover -> table/chart
  A.onHoverCell = (cell) => {
    if (cell < 0) return;
    const hit = L.rows.find((r) => r.cells.includes(cell));
    if (hit) { chart.select(hit.id); mark(hit.id); }
  };
  // controls
  const rerender = () => renderExplorer(A, body);
  body.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => { st.level = b.dataset.l; st.filters = []; st.sort = null; st.x = st.y = null; st.q = ''; rerender(); }));
  body.querySelector('#ex-cols').addEventListener('click', () => body.querySelector('#ex-colpick').classList.toggle('hidden'));
  body.querySelectorAll('#ex-colpick input').forEach((cb) => cb.addEventListener('change', () => {
    st.cols[st.level] = [...body.querySelectorAll('#ex-colpick input:checked')].map((x) => x.value).slice(0, 8);
    if (!st.cols[st.level].length) st.cols[st.level] = [L.columns[0].id];
    rerender();
  }));
  body.querySelector('#ex-fadd').addEventListener('click', () => {
    const v = parseFloat(body.querySelector('#ex-fv').value);
    if (isFinite(v)) { st.filters.push([body.querySelector('#ex-fc').value, body.querySelector('#ex-fo').value === '<' ? '<' : '>', v]); rerender(); }
  });
  body.querySelectorAll('[data-p]').forEach((c) => c.addEventListener('click', () => { const p = PRESETS[st.level][+c.dataset.p]; st.filters.push([p[1], p[2], p[3]]); rerender(); }));
  body.querySelectorAll('[data-f]').forEach((c) => c.addEventListener('click', () => { st.filters.splice(+c.dataset.f, 1); rerender(); }));
  body.querySelectorAll('th[data-s]').forEach((th) => th.addEventListener('click', () => { if (st.sort === th.dataset.s) st.desc = !st.desc; else { st.sort = th.dataset.s; st.desc = true; } rerender(); }));
  const q = body.querySelector('#ex-q');
  q.addEventListener('change', () => { st.q = q.value; rerender(); });
  body.querySelector('#ex-x').addEventListener('change', (e) => { st.x = e.target.value; rerender(); });
  body.querySelector('#ex-y').addEventListener('change', (e) => { st.y = e.target.value; rerender(); });
  body.querySelector('#ex-xl').addEventListener('change', (e) => { st.xlog = e.target.checked; rerender(); });
  body.querySelector('#ex-yl').addEventListener('change', (e) => { st.ylog = e.target.checked; rerender(); });
}

function open(A, lev, r) {
  if (lev === 'cities') A.openCity(r.id);
  else if (lev === 'states') A.openState(r.id);
  else { A.openState(A.D.districtRows.find((d) => d.code === r.id).state, r.cell); A.flyToCell(r.cell, 1.8); }
}
