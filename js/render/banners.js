// City banners drawn on the canvas, thinned by zoom and collision.
import { short } from '../format.js';

export const BADGE = {
  'Tech city': ['#3d7fd9', '✦'], 'Finance city': ['#2f9e8f', '₹'], 'Factory city': ['#d9762f', '⚙'],
  'Artisan town': ['#c2577a', '✿'], 'Mining town': ['#7a6a5a', '⚒'], 'Market town': ['#d4a72c', '⚖'],
  'Transport hub': ['#5a8fae', '⇄'], 'Tourist town': ['#b05fc9', '☼'], 'Government town': ['#8a7fd0', '♜'],
  'College town': ['#4fa36a', '✎'], 'Service city': ['#a0659a', '♫'], 'Boomtown': ['#c98a4a', '▲'],
  'Power town': ['#e0c040', 'ϟ'], 'Plantation town': ['#5f9a3a', '❦'], Diversified: ['#7f8c99', '◈'],
};

export function badgeOf(c) { return BADGE[c.badge] || BADGE.Diversified; }

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

export function drawBanners(R, ctx, s, ox, oy) {
  const { D, hex, S, cam } = R;
  const minPop = Math.min(4e6, 1.0e6 * Math.pow(0.24 / s, 1.6));
  const H = Math.round(Math.max(17, Math.min(24, 15 + s * 3)));
  const placed = [];
  const list = D.cities.filter((c) => c.population >= minPop || c.id === S.city || c.capital && s > 0.5);
  list.sort((a, b) => (b.id === S.city) - (a.id === S.city) || b.population - a.population);
  for (const c of list) {
    const x = hex.cx[c.cell] * s + ox, y = hex.cy[c.cell] * s + oy;
    if (x < -150 || x > cam.vw + 150 || y < -30 || y > cam.vh + 30) continue;
    ctx.font = `700 ${H * 0.58}px Cinzel, serif`;
    const name = (c.national_capital ? '★ ' : '') + c.name;
    const pop = short(c.population);
    const nw = ctx.measureText(name).width;
    ctx.font = `700 ${H * 0.55}px Inter, sans-serif`;
    const pw = ctx.measureText(pop).width + H * 0.6;
    const w = pw + nw + H * 1.9;
    const bx = x - w / 2, by = y - H / 2 - (c.cell === S.hoverCityCell ? 1 : 0);
    if (placed.some((p) => bx < p.x + p.w + 10 && bx + w + 10 > p.x && by < p.y + p.h + 8 && by + H + 8 > p.y)) continue;
    placed.push({ x: bx, y: by, w, h: H });
    const [col, glyph] = badgeOf(c);
    const sel = c.id === S.city;
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
    rr(ctx, bx, by, w, H, H / 2); ctx.fillStyle = sel ? '#3a2c10' : 'rgba(12,22,36,0.94)'; ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = sel ? '#ffd56e' : 'rgba(214,178,106,0.75)'; ctx.lineWidth = sel ? 2 : 1; ctx.stroke();
    rr(ctx, bx + 1.5, by + 1.5, pw, H - 3, (H - 3) / 2); ctx.fillStyle = col; ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pop, bx + 1.5 + pw / 2, by + H / 2 + 0.5);
    ctx.font = `700 ${H * 0.58}px Cinzel, serif`; ctx.fillStyle = c.capital ? '#ffe7a8' : '#f2ead8';
    ctx.textAlign = 'left'; ctx.fillText(name, bx + pw + H * 0.45, by + H / 2 + 1);
    const gx = bx + w - H * 0.62, gy = by + H / 2;
    ctx.beginPath(); ctx.arc(gx, gy, H * 0.36, 0, 7); ctx.fillStyle = '#0b1522'; ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.fillStyle = col; ctx.font = `700 ${H * 0.5}px Inter, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(glyph, gx, gy + 0.5);
    R.hits.push({ x: bx, y: by, w, h: H, item: c, cat: 'city' });
  }
}
