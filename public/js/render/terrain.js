// Procedural hex art: base colours from biome/feature/elevation and small painted glyphs.
import { rng } from '../hex.js';

const BIOME = { grassland: [92, 146, 64], plains: [168, 166, 82], desert: [216, 194, 136], tundra: [150, 142, 120], snow: [232, 238, 242] };
const FEATURE_TINT = { forest: [58, 104, 48], jungle: [40, 92, 44], marsh: [88, 132, 110], farmland: [182, 178, 92], urban: [150, 144, 132], scrub: [170, 152, 96] };

export function cellColor(D, i) {
  const W = D.world, b = W.tables.biomes[W.biome[i]], f = W.tables.features[W.feature[i]];
  let c = BIOME[b] ? [...BIOME[b]] : [120, 120, 100];
  if (FEATURE_TINT[f]) c = mix(c, FEATURE_TINT[f], f === 'farmland' ? 0.55 : 0.7);
  const cov = W.cover;
  if (b !== 'snow' && cov.crop[i] > 30 && f !== 'farmland') c = mix(c, FEATURE_TINT.farmland, cov.crop[i] / 250);
  const e = W.elev[i];
  if (e > 2500 && b !== 'snow') c = mix(c, [140, 132, 118], Math.min(0.6, (e - 2500) / 3000));
  const r = rng(i * 7 + 3)();
  const k = 0.93 + r * 0.12;
  return [c[0] * k, c[1] * k, c[2] * k];
}

export function hillshade(D, hex, i) {
  const E = D.world.elev, nb = hex.neighbors(i);
  const nw = nb[2] >= 0 ? E[nb[2]] : E[i], se = nb[5] >= 0 ? E[nb[5]] : E[i];
  const w = nb[0] >= 0 ? E[nb[0]] : E[i], e = nb[1] >= 0 ? E[nb[1]] : E[i];
  const g = (nw - se) * 0.6 + (w - e) * 0.4;
  return Math.max(-0.22, Math.min(0.22, -g / 2200));
}

export function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shade = (c, k) => (k >= 0 ? mix(c, [255, 250, 235], k) : mix(c, [20, 18, 12], -k));

export function waterColor(D, hex, i) {
  const w = D.world.water[i];
  if (w === 2) return [58, 128, 178];
  const nb = hex.neighbors(i);
  const coast = nb.some((j) => j >= 0 && (D.world.water[j] === 0 || D.world.water[j] === 3));
  const depth = Math.max(0, -D.world.elev[i]);
  const t = Math.min(1, depth / 4000);
  let c = mix([44, 112, 160], [18, 48, 86], t);
  if (coast) c = mix(c, [64, 140, 178], 0.45);
  return c;
}

export function foreignColor(D, i) {
  const c = cellColor(D, i);
  return mix(c, [96, 98, 96], 0.62);
}

// ---------------------------------------------------------------- glyphs
function tree(ctx, x, y, s, col, dark) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x + s * 0.25, y + s * 0.75, s * 0.7, s * 0.3, 0, 0, 7); ctx.fill();
  ctx.fillStyle = rgb(dark);
  ctx.fillRect(x - s * 0.08, y, s * 0.16, s * 0.7);
  ctx.fillStyle = rgb(col);
  ctx.beginPath(); ctx.arc(x, y - s * 0.1, s * 0.62, 0, 7); ctx.fill();
  ctx.fillStyle = rgb(shade(col, 0.25), 0.9);
  ctx.beginPath(); ctx.arc(x - s * 0.2, y - s * 0.3, s * 0.28, 0, 7); ctx.fill();
}
function palm(ctx, x, y, s, col) {
  ctx.strokeStyle = rgb([90, 70, 40]); ctx.lineWidth = Math.max(1, s * 0.12);
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.7); ctx.quadraticCurveTo(x + s * 0.15, y, x, y - s * 0.4); ctx.stroke();
  ctx.fillStyle = rgb(col);
  for (let k = 0; k < 5; k++) {
    const a = -Math.PI / 2 + (k - 2) * 0.7;
    ctx.beginPath(); ctx.ellipse(x + Math.cos(a) * s * 0.4, y - s * 0.4 + Math.sin(a) * s * 0.25, s * 0.45, s * 0.14, a, 0, 7); ctx.fill();
  }
}
function mountain(ctx, x, y, s, base, snowy) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.55); ctx.lineTo(x + s * 1.15, y + s * 0.55); ctx.lineTo(x + s * 0.2, y - s * 0.5); ctx.fill();
  ctx.fillStyle = rgb(shade(base, -0.15));
  ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.5); ctx.lineTo(x, y - s * 0.9); ctx.lineTo(x + s, y + s * 0.5); ctx.closePath(); ctx.fill();
  ctx.fillStyle = rgb(shade(base, 0.18));
  ctx.beginPath(); ctx.moveTo(x - s, y + s * 0.5); ctx.lineTo(x, y - s * 0.9); ctx.lineTo(x - s * 0.1, y + s * 0.5); ctx.closePath(); ctx.fill();
  if (snowy) {
    ctx.fillStyle = 'rgba(250,252,255,0.95)';
    ctx.beginPath(); ctx.moveTo(x - s * 0.36, y - s * 0.38); ctx.lineTo(x, y - s * 0.9); ctx.lineTo(x + s * 0.36, y - s * 0.38);
    ctx.lineTo(x + s * 0.12, y - s * 0.45); ctx.lineTo(x - s * 0.05, y - s * 0.3); ctx.closePath(); ctx.fill();
  }
}
function hill(ctx, x, y, s, base) {
  ctx.fillStyle = rgb(shade(base, -0.14));
  ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.55, 0, Math.PI, 0); ctx.fill();
  ctx.fillStyle = rgb(shade(base, 0.12), 0.8);
  ctx.beginPath(); ctx.ellipse(x - s * 0.25, y - s * 0.1, s * 0.55, s * 0.35, 0, Math.PI, 0); ctx.fill();
}
function field(ctx, x, y, s, a, col) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.fillStyle = rgb(col);
  ctx.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
  ctx.strokeStyle = rgb(shade(col, -0.2), 0.7); ctx.lineWidth = Math.max(0.5, s * 0.08);
  for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-s, k * s * 0.2); ctx.lineTo(s, k * s * 0.2); ctx.stroke(); }
  ctx.restore();
}
function building(ctx, x, y, s, k) {
  const h = s * (0.8 + k * 1.6);
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - s * 0.3, y - s * 0.1, s * 1.1, s * 0.6);
  ctx.fillStyle = rgb([196, 188, 172]); ctx.fillRect(x - s * 0.5, y - h, s, h);
  ctx.fillStyle = rgb([150, 142, 128]); ctx.fillRect(x + s * 0.1, y - h, s * 0.4, h);
  ctx.fillStyle = rgb([170, 90, 60]); ctx.fillRect(x - s * 0.55, y - h - s * 0.15, s * 1.1, s * 0.2);
}
function dune(ctx, x, y, s, base) {
  ctx.strokeStyle = rgb(shade(base, -0.18), 0.8); ctx.lineWidth = Math.max(0.7, s * 0.12);
  ctx.beginPath(); ctx.moveTo(x - s, y); ctx.quadraticCurveTo(x - s * 0.3, y - s * 0.5, x + s * 0.2, y); ctx.quadraticCurveTo(x + s * 0.6, y - s * 0.3, x + s, y); ctx.stroke();
}
function reeds(ctx, x, y, s) {
  ctx.strokeStyle = 'rgba(40,90,70,0.9)'; ctx.lineWidth = Math.max(0.6, s * 0.08);
  for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(x + k * s * 0.2, y); ctx.lineTo(x + k * s * 0.28, y - s * (0.5 + Math.abs(k) * 0.1)); ctx.stroke(); }
  ctx.fillStyle = 'rgba(70,140,170,0.6)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.15, s * 0.8, s * 0.2, 0, 0, 7); ctx.fill();
}
function shrub(ctx, x, y, s, col) {
  ctx.fillStyle = rgb(shade(col, -0.3));
  ctx.beginPath(); ctx.arc(x, y, s * 0.35, 0, 7); ctx.arc(x + s * 0.4, y + s * 0.1, s * 0.25, 0, 7); ctx.fill();
}

// Paint the glyphs of land cell i centred at (x,y) with hex radius r (px).
export function paintGlyphs(ctx, D, i, x, y, r, base) {
  if (r < 7) return;
  const W = D.world, f = W.tables.features[W.feature[i]], rel = W.relief[i], b = W.tables.biomes[W.biome[i]];
  const R = rng(i * 31 + 17);
  const n = Math.min(14, Math.max(3, Math.round(r / 6)));
  const pts = [];
  for (let k = 0; k < n * 3 && pts.length < n; k++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r * 0.68;
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.9;
    if (pts.every(([qx, qy]) => (qx - px) ** 2 + (qy - py) ** 2 > (r * 0.22) ** 2)) pts.push([px, py]);
  }
  pts.sort((a, b2) => a[1] - b2[1]);
  const s = Math.max(2.5, r * 0.16);
  if (rel === 2) {
    const m = Math.min(pts.length, r > 40 ? 5 : 3);
    const snowy = W.elev_max[i] > 4000 || b === 'snow';
    for (let k = 0; k < m; k++) mountain(ctx, pts[k][0], pts[k][1], s * (1.5 + R() * 0.6), shade(base, -0.05), snowy);
    return;
  }
  if (rel === 1 && f !== 'forest' && f !== 'jungle') {
    for (let k = 0; k < Math.min(3, pts.length); k++) hill(ctx, pts[k][0], pts[k][1] + s, s * 1.5, base);
  }
  const start = rel === 1 ? 2 : 0;
  for (let k = start; k < pts.length; k++) {
    const [px, py] = pts[k];
    if (f === 'forest') tree(ctx, px, py, s * (0.9 + R() * 0.3), shade([62, 112, 50], (R() - 0.5) * 0.2), [70, 50, 30]);
    else if (f === 'jungle') (R() < 0.4 ? palm(ctx, px, py, s * 1.2, [48, 120, 52]) : tree(ctx, px, py, s, [36, 96, 44], [60, 40, 20]));
    else if (f === 'farmland') field(ctx, px, py, s * 0.9, R() * 0.6 - 0.3, R() < 0.5 ? [202, 186, 92] : [132, 168, 70]);
    else if (f === 'urban') building(ctx, px, py, s * 0.7, R());
    else if (f === 'marsh') reeds(ctx, px, py, s);
    else if (f === 'scrub') shrub(ctx, px, py, s, base);
    else if (b === 'desert' && k % 2 === 0) dune(ctx, px, py, s, base);
    else if (b === 'tundra' && k % 3 === 0) shrub(ctx, px, py, s * 0.8, [130, 120, 100]);
    else if (k % 3 === 0 && b !== 'snow') shrub(ctx, px, py, s * 0.7, base);
  }
}

// A settlement: a ring of buildings whose count grows with population (city hexes only).
export function paintCity(ctx, i, x, y, r, pop) {
  const R = rng(i * 13 + 5), n = Math.min(18, Math.max(4, Math.round(Math.log10(pop) * 3 - 11)));
  ctx.fillStyle = 'rgba(120,112,100,0.55)';
  ctx.beginPath(); ctx.ellipse(x, y + r * 0.1, r * 0.62, r * 0.5, 0, 0, 7); ctx.fill();
  const pts = [];
  for (let k = 0; k < n; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * r * 0.5; pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, R()]); }
  pts.sort((a, b) => a[1] - b[1]);
  const big = Math.min(1, Math.log10(pop) / 7.3);
  for (const [px, py, q] of pts) building(ctx, px, py, r * 0.09, q * big * (1 - Math.hypot(px - x, py - y) / r));
}
