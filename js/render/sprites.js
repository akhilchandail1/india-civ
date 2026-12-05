// Small medallion icons drawn once to offscreen canvases (all original vector art).
const cache = new Map();
const S = 64; // sprite resolution

const STYLE = {
  nuclear: ['#f2d34a', '#5a4a08'], coal: ['#3b3b3b', '#e6e6e6'], gas: ['#f08a3a', '#4a2208'], hydro: ['#3a9ad9', '#e8f6ff'],
  solar: ['#f6c945', '#6a4a00'], wind: ['#bfe6f0', '#1f5a6a'],
  cultural: ['#c9a24a', '#3a2a08'], natural: ['#4f9a4a', '#f0ffe8'], science: ['#4a7fd4', '#f0f6ff'],
  airport: ['#dfe6ee', '#22344a'], port: ['#2f6f9f', '#f0f8ff'],
};

function glyph(ctx, kind, fg) {
  ctx.fillStyle = fg; ctx.strokeStyle = fg; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const c = S / 2;
  switch (kind) {
    case 'nuclear':
      ctx.beginPath(); ctx.arc(c, c, 4, 0, 7); ctx.fill();
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2.094; ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, 15, a - 0.5, a + 0.5); ctx.closePath(); ctx.fill(); }
      break;
    case 'coal':
      ctx.beginPath(); ctx.moveTo(c - 14, c + 10); ctx.lineTo(c - 6, c - 8); ctx.lineTo(c + 4, c - 12); ctx.lineTo(c + 14, c + 2); ctx.lineTo(c + 6, c + 12); ctx.closePath(); ctx.fill();
      break;
    case 'gas':
      ctx.beginPath(); ctx.moveTo(c, c - 16); ctx.bezierCurveTo(c + 14, c - 2, c + 12, c + 14, c, c + 14); ctx.bezierCurveTo(c - 12, c + 14, c - 14, c - 2, c, c - 16); ctx.fill();
      break;
    case 'hydro':
      ctx.beginPath(); ctx.moveTo(c, c - 16); ctx.bezierCurveTo(c + 16, c + 2, c + 10, c + 15, c, c + 15); ctx.bezierCurveTo(c - 10, c + 15, c - 16, c + 2, c, c - 16); ctx.fill();
      break;
    case 'solar':
      ctx.beginPath(); ctx.arc(c, c, 8, 0, 7); ctx.fill();
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(c + Math.cos(a) * 12, c + Math.sin(a) * 12); ctx.lineTo(c + Math.cos(a) * 17, c + Math.sin(a) * 17); ctx.stroke(); }
      break;
    case 'wind':
      ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c, c + 18); ctx.stroke();
      for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2.094; ctx.beginPath(); ctx.moveTo(c, c); ctx.lineTo(c + Math.cos(a) * 16, c + Math.sin(a) * 16); ctx.stroke(); }
      break;
    case 'cultural': // temple shikhara
      ctx.beginPath(); ctx.moveTo(c - 13, c + 14); ctx.lineTo(c - 13, c + 4); ctx.lineTo(c - 7, c + 4); ctx.lineTo(c - 5, c - 6);
      ctx.quadraticCurveTo(c, c - 20, c + 5, c - 6); ctx.lineTo(c + 7, c + 4); ctx.lineTo(c + 13, c + 4); ctx.lineTo(c + 13, c + 14); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(c, c - 17); ctx.lineTo(c, c - 22); ctx.stroke();
      break;
    case 'natural': // tiger-stripe leaf / tree
      ctx.beginPath(); ctx.moveTo(c, c + 16); ctx.lineTo(c, c - 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c, c - 18); ctx.lineTo(c + 13, c + 4); ctx.lineTo(c - 13, c + 4); ctx.closePath(); ctx.fill();
      break;
    case 'science': // mortarboard
      ctx.beginPath(); ctx.moveTo(c - 17, c - 3); ctx.lineTo(c, c - 12); ctx.lineTo(c + 17, c - 3); ctx.lineTo(c, c + 6); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(c - 9, c + 2); ctx.lineTo(c - 9, c + 11); ctx.quadraticCurveTo(c, c + 16, c + 9, c + 11); ctx.lineTo(c + 9, c + 2); ctx.fill();
      break;
    case 'airport':
      ctx.beginPath(); ctx.moveTo(c, c - 17); ctx.lineTo(c + 3, c - 4); ctx.lineTo(c + 16, c + 3); ctx.lineTo(c + 16, c + 7); ctx.lineTo(c + 3, c + 3); ctx.lineTo(c + 2, c + 12);
      ctx.lineTo(c + 7, c + 16); ctx.lineTo(c - 7, c + 16); ctx.lineTo(c - 2, c + 12); ctx.lineTo(c - 3, c + 3); ctx.lineTo(c - 16, c + 7); ctx.lineTo(c - 16, c + 3); ctx.lineTo(c - 3, c - 4); ctx.closePath(); ctx.fill();
      break;
    case 'port': // anchor
      ctx.beginPath(); ctx.arc(c, c - 12, 4, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c, c - 8); ctx.lineTo(c, c + 15); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(c - 9, c - 3); ctx.lineTo(c + 9, c - 3); ctx.stroke();
      ctx.beginPath(); ctx.arc(c, c + 3, 13, 0.3, Math.PI - 0.3); ctx.stroke();
      break;
  }
}

export function sprite(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const [bg, fg] = STYLE[kind] || ['#888', '#fff'];
  const g = ctx.createRadialGradient(S * 0.4, S * 0.35, 4, S / 2, S / 2, S / 2);
  g.addColorStop(0, lighten(bg, 0.25)); g.addColorStop(1, bg);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.arc(S / 2 + 2, S / 2 + 3, S / 2 - 3, 0, 7); ctx.fill();
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(S / 2, S / 2, S / 2 - 4, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,200,0.9)'; ctx.lineWidth = 3; ctx.stroke();
  glyph(ctx, kind, fg);
  cache.set(kind, cv);
  return cv;
}
function lighten(hex, k) {
  const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = (v) => Math.round(v + (255 - v) * k);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
export const RES_EMOJI = { nuclear: '☢️', coal: '⛏️', gas: '🔥', hydro: '💧', solar: '☀️', wind: '🌬️' };
