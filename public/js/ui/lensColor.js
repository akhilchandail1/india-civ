// Maps a lens value to a colour on its ramp (2nd-98th percentile domain, log or linear).
const cache = new WeakMap();

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }

export function lensT(L, v) {
  if (v == null || !isFinite(v)) return null;
  let [a, b] = L.domain;
  if (L.scale === 'log') { a = Math.log10(Math.max(a, 1e-3)); b = Math.log10(Math.max(b, 1e-3)); v = Math.log10(Math.max(v, 1e-3)); }
  return b > a ? Math.max(0, Math.min(1, (v - a) / (b - a))) : 0.5;
}

export function rampColor(L, t, alpha = 1) {
  let ramp = cache.get(L);
  if (!ramp) { ramp = L.ramp.map(hexToRgb); cache.set(L, ramp); }
  const x = t * (ramp.length - 1), k = Math.min(ramp.length - 2, Math.floor(x)), f = x - k;
  const c = ramp[k].map((v, j) => v + (ramp[k + 1][j] - v) * f);
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
}

export function lensColor(L, v, range) {
  if (v == null || !isFinite(v)) return null;
  if (L.format === 'category') return L.colors[v] || '#888';
  const t = lensT(L, v);
  if (range && (t < range[0] - 1e-9 || t > range[1] + 1e-9)) return 'rgba(40,46,56,0.92)';
  return rampColor(L, t);
}
