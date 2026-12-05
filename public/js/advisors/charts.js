// Scatter plot on canvas with hover, linked highlight and drag-to-select.
import { short } from '../format.js';

export function scatter(canvas, pts, o = {}) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = canvas.clientWidth || 400, H = canvas.clientHeight || 300;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  const m = { l: 48, r: 10, t: 10, b: 34 };
  const ok = pts.filter((p) => isFinite(p.x) && isFinite(p.y) && (!o.xlog || p.x > 0) && (!o.ylog || p.y > 0));
  const tx = (v) => (o.xlog ? Math.log10(v) : v), ty = (v) => (o.ylog ? Math.log10(v) : v);
  const q = (arr, f) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(f * (s.length - 1))]; };
  const xs = ok.map((p) => tx(p.x)), ys = ok.map((p) => ty(p.y));
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (o.robust && ok.length > 20) { x0 = q(xs, 0.005); x1 = q(xs, 0.995); y0 = q(ys, 0.005); y1 = q(ys, 0.995); }
  if (x1 === x0) { x1 += 1; x0 -= 1; } if (y1 === y0) { y1 += 1; y0 -= 1; }
  const px = (v) => m.l + (tx(v) - x0) / (x1 - x0) * (W - m.l - m.r), py = (v) => H - m.b - (ty(v) - y0) / (y1 - y0) * (H - m.t - m.b);
  const rmax = Math.max(...ok.map((p) => p.w || 1));
  const rad = (p) => (o.sized ? 2 + 9 * Math.sqrt((p.w || 1) / rmax) : 3);
  let hover = null, sel = null, brush = null, hl = new Set();
  const fmtAxis = (v, log) => short(log ? Math.pow(10, v) : v);
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = '#1f3048'; ctx.fillStyle = '#7f93aa'; ctx.font = '10px Inter, sans-serif'; ctx.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const gx = m.l + k / 4 * (W - m.l - m.r), gy = m.t + k / 4 * (H - m.t - m.b);
      ctx.beginPath(); ctx.moveTo(gx, m.t); ctx.lineTo(gx, H - m.b); ctx.moveTo(m.l, gy); ctx.lineTo(W - m.r, gy); ctx.stroke();
      ctx.textAlign = 'center'; ctx.fillText(fmtAxis(x0 + k / 4 * (x1 - x0), o.xlog), gx, H - m.b + 12);
      ctx.textAlign = 'right'; ctx.fillText(fmtAxis(y1 - k / 4 * (y1 - y0), o.ylog), m.l - 4, gy + 3);
    }
    ctx.textAlign = 'center'; ctx.fillStyle = '#b8c6d6'; ctx.fillText(o.xlab || '', (W + m.l) / 2, H - 6);
    ctx.save(); ctx.translate(11, (H - m.b) / 2); ctx.rotate(-Math.PI / 2); ctx.fillText(o.ylab || '', 0, 0); ctx.restore();
    const order = [...ok].sort((a, b) => (b.w || 0) - (a.w || 0));
    for (const p of order) {
      const on = hl.size === 0 || hl.has(p.id);
      ctx.globalAlpha = on ? 0.85 : 0.15;
      ctx.fillStyle = p.color || '#e3b45a';
      ctx.beginPath(); ctx.arc(px(p.x), py(p.y), rad(p), 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const p of ok.filter((p) => p.label && p.labelled)) { ctx.fillStyle = '#e8e2d4'; ctx.textAlign = 'left'; ctx.fillText(p.label, px(p.x) + rad(p) + 2, py(p.y) - 2); }
    const focus = hover || sel;
    if (focus) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px(focus.x), py(focus.y), rad(focus) + 3, 0, 7); ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = '600 11px Inter, sans-serif'; ctx.textAlign = px(focus.x) > W * 0.7 ? 'right' : 'left';
      ctx.fillText(focus.label, px(focus.x) + (ctx.textAlign === 'right' ? -10 : 10), py(focus.y) - 8);
    }
    if (brush) { ctx.fillStyle = 'rgba(227,180,90,0.15)'; ctx.strokeStyle = '#e3b45a'; ctx.fillRect(brush.x0, brush.y0, brush.x1 - brush.x0, brush.y1 - brush.y0); ctx.strokeRect(brush.x0, brush.y0, brush.x1 - brush.x0, brush.y1 - brush.y0); }
  }
  const nearest = (x, y) => { let b = null, bd = 144; for (const p of ok) { const d = (px(p.x) - x) ** 2 + (py(p.y) - y) ** 2; if (d < bd) { bd = d; b = p; } } return b; };
  const pos = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  canvas.onpointerdown = (e) => { const [x, y] = pos(e); brush = { x0: x, y0: y, x1: x, y1: y, sx: x, sy: y }; canvas.setPointerCapture(e.pointerId); };
  canvas.onpointermove = (e) => {
    const [x, y] = pos(e);
    if (brush) { brush.x0 = Math.min(brush.sx, x); brush.x1 = Math.max(brush.sx, x); brush.y0 = Math.min(brush.sy, y); brush.y1 = Math.max(brush.sy, y); draw(); return; }
    const p = nearest(x, y); if (p !== hover) { hover = p; draw(); o.onHover?.(p); }
  };
  canvas.onpointerup = (e) => {
    if (!brush) return;
    const b = brush; brush = null;
    if (b.x1 - b.x0 < 4 && b.y1 - b.y0 < 4) { const p = nearest(...pos(e)); if (p) o.onClick?.(p); hl = new Set(); o.onBrush?.([]); draw(); return; }
    const inside = ok.filter((p) => px(p.x) >= b.x0 && px(p.x) <= b.x1 && py(p.y) >= b.y0 && py(p.y) <= b.y1);
    hl = new Set(inside.map((p) => p.id)); draw(); o.onBrush?.(inside);
  };
  canvas.onpointerleave = () => { if (hover) { hover = null; draw(); o.onHover?.(null); } };
  draw();
  return { select(id) { sel = ok.find((p) => p.id === id) || null; draw(); }, setHighlight(ids) { hl = new Set(ids); draw(); } };
}

export function pearson(pts) {
  const ok = pts.filter((p) => isFinite(p.x) && isFinite(p.y));
  const n = ok.length; if (n < 3) return null;
  const mx = ok.reduce((a, p) => a + p.x, 0) / n, my = ok.reduce((a, p) => a + p.y, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (const p of ok) { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; }
  return sxy / Math.sqrt(sxx * syy);
}
