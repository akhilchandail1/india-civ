// National yields in the top bar, each with an explanatory tooltip.
import { short, inr, esc } from '../format.js';

export const YIELDS = [
  { id: 'pop', ic: '👥', color: '#f0e6d0', label: 'Population', get: (n) => short(n.population, 2),
    tip: (n) => `${n.population.toLocaleString('en-IN')} people counted by the Census of India 2011, the latest census held.` },
  { id: 'food', ic: '🌾', color: 'var(--food)', label: 'Food', get: (n) => short(n.yields.food),
    tip: () => 'Food: workers in cultivation, farm labour, livestock, forestry and fishing (Census 2011, main + marginal workers).' },
  { id: 'production', ic: '⚙', color: 'var(--prod)', label: 'Production', get: (n) => short(n.yields.production),
    tip: () => 'Production: workers in mining, household industry, factories and construction (Census 2011).' },
  { id: 'gold', ic: '🪙', color: 'var(--goldy)', label: 'Gold', get: (n) => inr(n.yields.gold),
    tip: (n) => `Gold: GDP. Sum of state GSDPs at current prices, ${esc(n.gdp_years.join(' / '))} (RBI Handbook of Statistics on Indian States 2024-25). ${esc(n.states_without_gdp.join(', '))} publish no GSDP.` },
  { id: 'science', ic: '⚗', color: 'var(--sci)', label: 'Science', get: (n) => short(n.yields.science),
    tip: () => 'Science: workers in information & communication and in finance, real estate and professional services (Census 2011 sections J and K–M, which the Census does not split).' },
  { id: 'culture', ic: '🎭', color: 'var(--cult)', label: 'Culture', get: (n) => short(n.yields.culture),
    tip: () => 'Culture: workers in arts, recreation and other services, including domestic work (Census 2011 sections R–U, published together).' },
  { id: 'lit', ic: '📖', color: 'var(--lit)', label: 'Literates', get: (n) => n.literacy.toFixed(0) + '%',
    tip: () => 'Literates per 100 residents of all ages (Census 2011). The official literacy rate, which leaves out children under 7, is 74%.' },
  { id: 'mpi', ic: '⚖', color: '#f08a8a', label: 'Poor (MPI)', get: (n) => n.mpi_headcount.toFixed(1) + '%',
    tip: () => 'Share of people who are multidimensionally poor, NFHS-5 (2019-21), NITI Aayog national MPI, via the RBI Handbook.' },
];

export function initTopbar(A) {
  const n = A.D.nation, el = document.getElementById('yields');
  el.innerHTML = YIELDS.map((y) => `<span class="y" data-y="${y.id}" style="color:${y.color}"><span class="ic">${y.ic}</span>${y.get(n)}</span>`).join('');
  const tip = document.getElementById('tooltip');
  el.querySelectorAll('.y').forEach((s) => {
    const y = YIELDS.find((q) => q.id === s.dataset.y);
    s.addEventListener('mouseenter', () => {
      tip.innerHTML = `<b>${y.label}</b><br><span class="sub">${y.tip(n)}</span>`;
      tip.classList.remove('hidden');
      const r = s.getBoundingClientRect();
      tip.style.left = Math.min(innerWidth - 310, r.left) + 'px'; tip.style.top = (r.bottom + 6) + 'px';
    });
    s.addEventListener('mouseleave', () => tip.classList.add('hidden'));
  });
}
