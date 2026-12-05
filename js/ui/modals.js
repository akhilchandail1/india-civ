// Help, Almanac (about, yields, states, terrain, lenses, resources, sources) and Share.
import { esc, short, inr, int, pct } from '../format.js';
import { YIELDS } from './topbar.js';

const $ = (s) => document.querySelector(s);
let APP;

export function initModals(A) {
  APP = A;
  $('#btn-help').addEventListener('click', () => openHelp(A));
  $('#btn-almanac').addEventListener('click', () => openAlmanac(A));
  $('#btn-share').addEventListener('click', () => openShare(A));
  $('#btn-advisors').addEventListener('click', () => A.openAdvisor('council'));
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal') closeModal(); });
}
export function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }

export function openHelp() {
  const k = (keys, text) => `<div class="k">${keys.map((x) => `<kbd>${x}</kbd>`).join(' ')}<br>${text}</div>`;
  $('#modal').innerHTML = `<div class="box small"><button class="close-x x">✕</button>
    <h2 style="font:600 20px var(--serif);color:var(--gold-2);margin:0 0 14px">? CONTROLS</h2>
    <div class="help-grid">
      <div><h4>MOVE</h4>${k(['Drag', '← ↑ → ↓', 'WASD'], 'Pan the map')}${k(['Scroll', '+', '−'], 'Zoom in and out')}${k(['Double-click'], 'Zoom in on a spot')}${k(['Two fingers'], 'Pinch to zoom, drag to pan (touch)')}${k(['Minimap'], 'Click or drag to jump')}</div>
      <div><h4>EXPLORE</h4>${k(['Click city'], 'Open the City View')}${k(['Click land'], 'Open that state, with the district under the cursor')}${k(['/', '⌘K'], 'Search cities, states and districts')}${k(['L', 'Shift L'], 'Next / previous lens')}${k(['Legend'], 'Hover or drag the scale to show only that range')}${k(['R'], 'Show or hide resources')}</div>
      <div><h4>PANELS</h4>${k(['?'], 'This help')}${k(['Esc'], 'Close help, search, menus, then the panel')}${k(['🏛'], 'Advisors and the Explorer')}</div>
    </div>
    <p class="note" style="margin-top:14px">Every number traces back to public data: open the <b>Almanac</b> for sources. The address bar always reopens this exact view.</p></div>`;
  $('#modal').classList.remove('hidden');
  $('#modal .x').addEventListener('click', closeModal);
}

const PAGES = {
  about: ['About this map', (A) => `<h2>📖 About this map</h2>
    <p>This is India drawn like a strategy game. Nothing is invented: every hex, city and number comes from public data, listed under <i>Sources</i>. Where a figure is modelled rather than published, the map says so.</p>
    <h3>How it's built</h3>
    <p>India is projected (Albers equal-area, standard parallels 12°N and 30°N) and cut into ${A.D.cols}×${A.D.rows} hexes, each 50 km corner to corner; ${A.D.world.water.filter((w) => w === 0).length.toLocaleString()} of them are Indian land. India's outline and its districts come from the Survey of India index map of the 2011 Census districts, which shows the official boundary including all of Jammu &amp; Kashmir and Ladakh. Areas not enumerated in 2011 (under occupation) are shown as Indian territory with no Census figures. Each hex belongs to the district covering most of it; district totals are spread over hexes by area.</p>
    <p><b>Districts</b> play the role that counties play in the US version: the ${A.D.districtRows.length} districts of the 2011 Census, India's last census. Many have since been split (there are 780+ today); NFHS-5 (2019-21) health data is matched back to 2011 districts by name.</p>
    <p><b>Cities</b> are the ${A.D.cities.length} Class I towns and urban agglomerations (100,000+ people) of the 2011 Census, placed with GeoNames. A city's economic figures come from the Census district(s) its agglomeration lies in.</p>
    <h3>Caveats</h3>
    <p class="warn">Most social and workforce numbers are from 2011 and are 15 years old. GDP is official at state level (mostly 2023-24); below the state it is modelled. Power plants come from the WRI database (about 2019-21), before India's recent solar boom. Mines and defence sites are not mapped.</p>
    <h3>Credit</h3>
    <p>Inspired by Andrej Karpathy's <a href="https://karpathy.ai/usaciv/" target="_blank" rel="noopener">usaciv</a>, which does the same for the United States. This India version is an independent reimplementation with its own code, data pipeline and drawn art.</p>
    <h3>Open source</h3>
    <p>The code and data pipeline are on <a href="https://github.com/akhilchandail1/india-civ" target="_blank" rel="noopener">GitHub</a>. The code is MIT licensed; the data keeps each source's own terms.</p>
    <h3>Controls</h3><p>Drag or WASD to pan · scroll, +/− or double-click to zoom · click a city or state · / to search · L to cycle lenses · R toggles resources · ? for all shortcuts · Esc closes.</p>`],
  yields: ['Yields', (A) => `<h2>Yields</h2><p>Civilization's yields, translated into Indian data. National values appear in the top bar; states, districts and cities have their own.</p>
    <table><tr><th>Yield</th><th>India</th><th>Meaning</th></tr>${YIELDS.map((y) => `<tr><td>${y.ic} ${y.label}</td><td>${y.get(A.D.nation)}</td><td>${y.tip(A.D.nation)}</td></tr>`).join('')}</table>
    <p class="note">Gold below state level is modelled: each state's GSVA by broad sector (agriculture, industry, services) is split over its districts by their share of the state's Census 2011 workers in that sector, then scaled to state GSDP. Treat district and city GDP as approximate.</p>`],
  states: ['States', (A) => `<h2>States &amp; Union Territories</h2><table><tr><th>Name</th><th>People (2011)</th><th>GSDP</th><th>Year</th><th>Literates</th><th>MPI poor</th></tr>
    ${[...A.D.states].sort((a, b) => b.population - a.population).map((s) => `<tr><td>${esc(s.name)}</td><td>${short(s.population)}</td><td>${inr(s.gdp)}</td><td>${s.gdp_year || '—'}</td><td>${pct(s.literacy, 0)}</td><td>${s.mpi_headcount == null ? '—' : s.mpi_headcount + '%'}</td></tr>`).join('')}</table>
    <p class="note">Telangana (2014) and Ladakh (2019) are shown as today's states; their 2011 districts are reassigned. Dadra &amp; Nagar Haveli and Daman &amp; Diu are merged as in 2020.</p>`],
  terrain: ['Terrain', () => `<h2>Terrain</h2><p>Each hex is sampled at 37 points. Elevation comes from AWS Terrain Tiles (SRTM/GMTED/ETOPO); land cover from MODIS MCD12Q1 (2024, IGBP classes, rendered by NASA GIBS); rainfall and temperature from TerraClimate 1981-2010 normals.</p>
    <table><tr><th>Type</th><th>Rule</th></tr>
    <tr><td>Mountains</td><td>elevation spread above 380 m, or a peak above 4,200 m</td></tr><tr><td>Hills</td><td>spread above 110 m, or a peak above 1,600 m</td></tr>
    <tr><td>Snow &amp; ice</td><td>30%+ snow/ice cover, or mean elevation above 5,200 m</td></tr><tr><td>Cold desert</td><td>above 3,300 m with under 600 mm rain</td></tr>
    <tr><td>Desert</td><td>35%+ barren, or under 300 mm rain and warm</td></tr><tr><td>Grassland</td><td>more than 1,100 mm rain, or mostly forest/wetland</td></tr><tr><td>Plains</td><td>everything else</td></tr>
    <tr><td>Forest / Rainforest</td><td>45%+ forest (rainforest if warmer than 22°C and wetter than 1,500 mm)</td></tr><tr><td>Farmland</td><td>45%+ cropland</td></tr><tr><td>City</td><td>18%+ built-up</td></tr><tr><td>Marsh</td><td>30%+ wetland</td></tr></table>`],
  lenses: ['Lenses', (A) => `<h2>Lenses</h2><table><tr><th>Lens</th><th>What it shows</th></tr>${A.D.lenses.lenses.map((l) => `<tr><td>${l.emoji} ${esc(l.name)}</td><td>${esc(l.description)}</td></tr>`).join('')}</table>`],
  resources: ['Resources', (A) => `<h2>Resources</h2><p>${esc(A.D.resources.note)}</p><table><tr><th>Type</th><th>Mapped</th><th>Rule</th></tr>
    ${A.D.resources.types.map((t) => `<tr><td>${esc(t.name)}</td><td>${A.D.resources.items.filter((i) => i.type === t.id).length}</td><td>${esc(t.rule)}</td></tr>`).join('')}</table>
    <h3>Wonders</h3>${A.D.wonders.rules.map((r) => `<p><b>${esc(r.id)}</b>: ${esc(r.text)}</p>`).join('')}
    <h3>Ports &amp; airports</h3><p>${A.D.infrastructure.airports.length} large and medium airports with scheduled service (OurAirports) and ${A.D.infrastructure.ports.length} ports from Natural Earth. No traffic figures are mapped.</p>`],
  sources: ['Sources', (A) => `<h2>Sources</h2>${A.D.sources.map((s) => `<h3>${esc(s.title)}</h3><p>${esc(s.publisher)} · <a href="${esc(s.homepage)}" target="_blank" rel="noopener">${esc(s.homepage)}</a><br>
    <b>Vintage:</b> ${esc(s.vintage)} · <b>Licence:</b> ${esc(s.license)}<br><b>Used for:</b> ${s.used_for.map(esc).join('; ')}</p>
    ${s.files.length ? `<table>${s.files.slice(0, 12).map((f) => `<tr><td>${esc(f.file)}</td><td style="word-break:break-all">${esc(f.url)}</td><td>${f.retrieved ? esc(f.retrieved.slice(0, 10)) : ''}</td></tr>`).join('')}</table>` : ''}`).join('')}`],
};

export function openAlmanac(A, page = 'about') {
  $('#modal').innerHTML = `<div class="box"><nav class="nav"><h2>ALMANAC</h2>${Object.entries(PAGES).map(([k, [t]]) => `<a data-p="${k}" class="${k === page ? 'on' : ''}">${t}</a>`).join('')}</nav>
    <div class="body">${PAGES[page][1](A)}</div><button class="close-x x">✕</button></div>`;
  $('#modal').classList.remove('hidden');
  $('#modal .x').addEventListener('click', closeModal);
  $('#modal').querySelectorAll('.nav a').forEach((a) => a.addEventListener('click', () => openAlmanac(A, a.dataset.p)));
}

function openShare(A) {
  $('#modal').innerHTML = `<div class="box small" style="width:420px"><button class="close-x x">✕</button>
    <h2 style="font:600 18px var(--serif);color:var(--gold-2);margin:0 0 12px">SHARE THIS VIEW</h2>
    <p class="note">The link reopens this lens, selection and position.</p>
    <div class="ctrl"><input id="share-url" style="flex:1" readonly value="${esc(location.href)}"><button id="copy-link">Copy link</button></div>
    <div class="ctrl"><button id="dl-png">Download picture (PNG)</button></div></div>`;
  $('#modal').classList.remove('hidden');
  $('#modal .x').addEventListener('click', closeModal);
  $('#copy-link').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(location.href); toast('Link copied'); } catch { $('#share-url').select(); toast('Press ⌘C to copy'); }
  });
  $('#dl-png').addEventListener('click', () => {
    A.R.draw();
    const a = document.createElement('a'); a.download = 'india-civ.png'; a.href = A.R.canvas.toDataURL('image/png'); a.click();
  });
}

export function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.add('hidden'), 1800);
}
export { int };
