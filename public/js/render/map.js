// Main canvas renderer: cached terrain/lens layers at low zoom, direct painting at high zoom.
import { cellColor, hillshade, waterColor, foreignColor, paintGlyphs, paintCity, rgb, mix } from './terrain.js';
import { sprite } from './sprites.js';
import { drawBanners } from './banners.js';
import { lensColor } from '../ui/lensColor.js';

const BS = 0.8; // px per km of the cached layers
const OCEAN = '#12304f';

export class Renderer {
  constructor(D, hex, cam, canvas, S) {
    Object.assign(this, { D, hex, cam, canvas, S });
    this.ctx = canvas.getContext('2d');
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.colors = new Array(D.n);
    for (let i = 0; i < D.n; i++) this.colors[i] = this.baseColorOf(i);
    this.buildEdges();
    this.base = this.buildLayer((ctx) => this.paintBase(ctx));
    this.lensLayers = new Map();
    this.hits = [];
  }
  baseColorOf(i) {
    const { D, hex } = this, w = D.world.water[i];
    if (w === 1 || w === 2) return waterColor(D, hex, i);
    let c = w === 3 ? foreignColor(D, i) : cellColor(D, i);
    const hs = hillshade(D, hex, i);
    return hs >= 0 ? mix(c, [255, 248, 230], hs) : mix(c, [10, 12, 8], -hs);
  }
  buildLayer(paint) {
    const cv = document.createElement('canvas');
    cv.width = Math.ceil(this.hex.width * BS); cv.height = Math.ceil(this.hex.height * BS);
    const ctx = cv.getContext('2d');
    paint(ctx);
    return cv;
  }
  paintBase(ctx) {
    const { D, hex } = this;
    ctx.fillStyle = OCEAN; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (let i = 0; i < D.n; i++) {
      ctx.beginPath(); hex.path(ctx, i, BS, 0, 0, hex.R + 0.6);
      ctx.fillStyle = rgb(this.colors[i]); ctx.fill();
    }
    for (let i = 0; i < D.n; i++) {
      const w = D.world.water[i];
      if (w === 0 || w === 3) {
        ctx.save(); if (w === 3) ctx.globalAlpha = 0.45;
        paintGlyphs(ctx, D, i, hex.cx[i] * BS, hex.cy[i] * BS, hex.R * BS, this.colors[i]);
        ctx.restore();
      }
    }
    this.paintLines(ctx, BS, 0, 0, true);
  }
  lensLayer(id) {
    if (this.lensLayers.has(id)) return this.lensLayers.get(id);
    const L = this.D.lensById[id];
    const cv = this.buildLayer((ctx) => {
      for (let i = 0; i < this.D.n; i++) {
        const c = lensColor(L, L.values[i], this.S.legendRange);
        if (!c) continue;
        ctx.beginPath(); this.hex.path(ctx, i, BS, 0, 0, this.hex.R + 0.6); ctx.fillStyle = c; ctx.fill();
      }
    });
    this.lensLayers.set(id, cv);
    return cv;
  }
  invalidateLens() { this.lensLayers.clear(); }

  // Border segments, precomputed in world km.
  buildEdges() {
    const { D, hex } = this, W = D.world, own = W.owner, wat = W.water, dis = W.district;
    const E = { coast: [], nation: [], state: [], district: [] };
    for (let i = 0; i < D.n; i++) {
      if (wat[i] !== 0) continue;
      for (let k = 0; k < 6; k++) {
        const j = hex.edgeNeighbor(i, k);
        const a = hex.corner[k], b = hex.corner[(k + 1) % 6];
        const seg = [hex.cx[i] + a[0] * hex.R, hex.cy[i] + a[1] * hex.R, hex.cx[i] + b[0] * hex.R, hex.cy[i] + b[1] * hex.R];
        if (j < 0 || wat[j] === 1 || wat[j] === 2) E.coast.push(seg);
        else if (wat[j] === 3) E.nation.push(seg);
        else if (j > i && own[j] !== own[i]) E.state.push(seg);
        else if (j > i && dis[j] !== dis[i]) E.district.push(seg);
      }
    }
    this.edges = E;
  }
  strokeSegs(ctx, segs, s, ox, oy) {
    ctx.beginPath();
    for (const g of segs) { ctx.moveTo(g[0] * s + ox, g[1] * s + oy); ctx.lineTo(g[2] * s + ox, g[3] * s + oy); }
    ctx.stroke();
  }
  paintLines(ctx, s, ox, oy, baked) {
    const W = this.D.world, L = this.S.layers;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (const r of W.rivers) {
      const p = r.pts; if (p.length < 4) continue;
      ctx.strokeStyle = 'rgba(70,150,205,0.95)';
      ctx.lineWidth = Math.max(0.8, (10 - r.rank) * 0.32 * Math.sqrt(s));
      ctx.beginPath(); ctx.moveTo(p[0] * s + ox, p[1] * s + oy);
      for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k] * s + ox, p[k + 1] * s + oy);
      ctx.stroke();
    }
    if (baked) return;
    if (L.roads && s > 0.3) this.polylines(ctx, W.roads, s, ox, oy, 'rgba(240,222,180,0.55)', Math.max(0.8, 1.2 * Math.sqrt(s)));
    if (L.rail && s > 0.4) {
      ctx.setLineDash([3, 3]);
      this.polylines(ctx, W.rail, s, ox, oy, 'rgba(40,28,20,0.6)', Math.max(0.8, 1.1 * Math.sqrt(s)));
      ctx.setLineDash([]);
    }
  }
  polylines(ctx, list, s, ox, oy, col, w) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath();
    for (const p of list) { ctx.moveTo(p[0] * s + ox, p[1] * s + oy); for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k] * s + ox, p[k + 1] * s + oy); }
    ctx.stroke();
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.cam.resize(w, h);
  }

  draw() {
    const { ctx, cam, D, hex, S } = this;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = OCEAN; ctx.fillRect(0, 0, cam.vw, cam.vh);
    const s = cam.scale, [ox, oy] = cam.toScreen(0, 0);
    const lens = S.lens !== 'terrain' ? D.lensById[S.lens] : null;
    const direct = s > BS * 1.25;
    ctx.imageSmoothingEnabled = true;
    if (!direct) {
      ctx.drawImage(this.base, ox, oy, this.base.width * s / BS, this.base.height * s / BS);
      if (lens) { ctx.globalAlpha = 0.9; ctx.drawImage(this.lensLayer(lens.id), ox, oy, this.base.width * s / BS, this.base.height * s / BS); ctx.globalAlpha = 1; }
    } else {
      this.drawDirect(ctx, s, ox, oy, lens);
    }
    this.paintLines(ctx, s, ox, oy, !direct);
    if (direct) this.paintLines(ctx, s, ox, oy, true);
    // borders
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(225,240,250,0.55)'; ctx.lineWidth = Math.max(1, 1.4 * Math.sqrt(s)); this.strokeSegs(ctx, this.edges.coast, s, ox, oy);
    if (S.layers.districts && s > 0.55) { ctx.strokeStyle = 'rgba(30,25,15,0.35)'; ctx.lineWidth = 0.8; this.strokeSegs(ctx, this.edges.district, s, ox, oy); }
    ctx.strokeStyle = 'rgba(25,18,8,0.55)'; ctx.lineWidth = Math.max(2, 3.2 * Math.sqrt(s)); this.strokeSegs(ctx, this.edges.state, s, ox, oy);
    ctx.strokeStyle = 'rgba(255,226,160,0.75)'; ctx.lineWidth = Math.max(0.8, 1.2 * Math.sqrt(s)); ctx.setLineDash([4, 3]); this.strokeSegs(ctx, this.edges.state, s, ox, oy); ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(120,20,10,0.8)'; ctx.lineWidth = Math.max(3, 5 * Math.sqrt(s)); this.strokeSegs(ctx, this.edges.nation, s, ox, oy);
    ctx.strokeStyle = 'rgba(255,170,70,0.95)'; ctx.lineWidth = Math.max(1.2, 1.8 * Math.sqrt(s)); this.strokeSegs(ctx, this.edges.nation, s, ox, oy);
    this.drawHighlights(ctx, s, ox, oy);
    this.drawLabels(ctx, s, ox, oy);
    this.hits = [];
    this.drawIcons(ctx, s, ox, oy);
    drawBanners(this, ctx, s, ox, oy);
  }

  drawDirect(ctx, s, ox, oy, lens) {
    const { D, hex, cam } = this, v = cam.visibleWorld(60);
    const r0 = Math.max(0, Math.floor(v.y0 / hex.h) - 1), r1 = Math.min(hex.rows - 1, Math.ceil(v.y1 / hex.h) + 1);
    const c0 = Math.max(0, Math.floor(v.x0 / hex.w) - 1), c1 = Math.min(hex.cols - 1, Math.ceil(v.x1 / hex.w) + 1);
    const cells = [];
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cells.push(r * hex.cols + c);
    for (const i of cells) {
      ctx.beginPath(); hex.path(ctx, i, s, ox, oy, hex.R + 0.4 / s);
      ctx.fillStyle = rgb(this.colors[i]); ctx.fill();
      if (lens) { const c = lensColor(lens, lens.values[i], this.S.legendRange); if (c) { ctx.fillStyle = c; ctx.globalAlpha = 0.86; ctx.fill(); ctx.globalAlpha = 1; } }
    }
    if (lens) return;
    // subtle hex grid
    ctx.strokeStyle = 'rgba(0,0,0,0.10)'; ctx.lineWidth = 1;
    for (const i of cells) if (D.world.water[i] === 0) { ctx.beginPath(); hex.path(ctx, i, s, ox, oy); ctx.stroke(); }
    for (const i of cells) {
      const w = D.world.water[i];
      if (w === 0 || w === 3) {
        if (w === 3) ctx.globalAlpha = 0.45;
        const city = w === 0 && D.cityByCell.get(i);
        if (city && hex.R * s > 18) paintCity(ctx, i, hex.cx[i] * s + ox, hex.cy[i] * s + oy, hex.R * s, city.population);
        else paintGlyphs(ctx, D, i, hex.cx[i] * s + ox, hex.cy[i] * s + oy, hex.R * s, this.colors[i]);
        ctx.globalAlpha = 1;
      }
    }
  }

  drawHighlights(ctx, s, ox, oy) {
    const { hex, S } = this;
    const outline = (cells, fill, stroke, w) => {
      ctx.beginPath();
      for (const i of cells) hex.path(ctx, i, s, ox, oy, hex.R * 0.97);
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      ctx.strokeStyle = stroke; ctx.lineWidth = w; ctx.stroke();
    };
    if (S.footprint && S.footprint.length) outline(S.footprint, 'rgba(255,220,120,0.10)', 'rgba(255,214,110,0.95)', Math.max(1.5, 2.2 * Math.sqrt(s)));
    if (S.highlight && S.highlight.size) {
      const set = S.highlight;
      ctx.beginPath();
      for (const i of set) hex.path(ctx, i, s, ox, oy, hex.R + 0.3 / s);
      ctx.fillStyle = 'rgba(255,240,200,0.16)'; ctx.fill();
      ctx.beginPath();
      for (const i of set) for (let k = 0; k < 6; k++) {
        if (set.has(hex.edgeNeighbor(i, k))) continue;
        const a = hex.corner[k], b = hex.corner[(k + 1) % 6];
        ctx.moveTo((hex.cx[i] + a[0] * hex.R) * s + ox, (hex.cy[i] + a[1] * hex.R) * s + oy);
        ctx.lineTo((hex.cx[i] + b[0] * hex.R) * s + ox, (hex.cy[i] + b[1] * hex.R) * s + oy);
      }
      ctx.strokeStyle = 'rgba(20,14,4,0.7)'; ctx.lineWidth = 4; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,226,140,1)'; ctx.lineWidth = 2; ctx.stroke();
    }
    if (S.hoverCell >= 0 && this.D.world.water[S.hoverCell] === 0) outline([S.hoverCell], null, 'rgba(255,255,255,0.85)', 1.5);
    if (S.plaques && S.city && s > 1.2) this.drawPlaques(ctx, s, ox, oy);
  }
  drawPlaques(ctx, s, ox, oy) {
    const { hex } = this;
    for (const p of this.S.plaques) {
      const x = hex.cx[p.cell] * s + ox, y = hex.cy[p.cell] * s + oy + hex.R * s * 0.35;
      ctx.font = '600 11px Inter, sans-serif';
      const w = ctx.measureText(p.label).width + 30, h = 20;
      ctx.fillStyle = 'rgba(16,26,40,0.92)'; ctx.strokeStyle = 'rgba(255,214,110,0.9)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x - w / 2, y - h / 2, w, h, 4) : ctx.rect(x - w / 2, y - h / 2, w, h); ctx.fill(); ctx.stroke();
      ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#fff3d6';
      ctx.fillText(p.icon + ' ' + p.label, x - w / 2 + 7, y + 0.5);
    }
  }

  drawLabels(ctx, s, ox, oy) {
    const W = this.D.world;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const st of W.states) {
      const size = Math.min(st.label.size * s * 1.15, 18 + st.label.size * 0.3);
      if (size < 8 || s > 1.7 || st.cells < 2) continue;
      const name = st.name.toUpperCase().replace('DADRA & NAGAR HAVELI AND DAMAN & DIU', 'DNH & DD').replace('ANDAMAN & NICOBAR ISLANDS', 'A & N ISLANDS');
      if (size < 11 && st.cells < 25) continue;
      ctx.font = `600 ${size}px Cinzel, serif`;
      if ('letterSpacing' in ctx) ctx.letterSpacing = `${size * 0.18}px`;
      const x = st.label.x * s + ox, y = st.label.y * s + oy;
      ctx.lineWidth = Math.max(2, size * 0.12); ctx.strokeStyle = 'rgba(30,22,10,0.35)'; ctx.strokeText(name, x, y);
      ctx.fillStyle = 'rgba(255,246,222,0.62)'; ctx.fillText(name, x, y);
    }
    for (const f of W.foreign) {
      const size = Math.min(40, 6 + Math.sqrt(f.cells) * 1.6) * s * 2.2;
      if (size < 9 || size > 60) continue;
      ctx.font = `500 ${size}px Cinzel, serif`;
      ctx.fillStyle = 'rgba(220,220,215,0.45)'; ctx.fillText(f.name.toUpperCase(), f.x * s + ox, f.y * s + oy);
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }

  drawIcons(ctx, s, ox, oy) {
    const { D, hex, S } = this;
    const v = this.cam.visibleWorld(30);
    const size = Math.max(11, Math.min(30, 9 + s * 7));
    const place = (cell, kind, k, n, item, cat) => {
      const x = hex.cx[cell], y = hex.cy[cell];
      if (x < v.x0 || x > v.x1 || y < v.y0 || y > v.y1) return;
      const a = (k / Math.max(1, n)) * Math.PI * 2 + 0.6, off = n > 1 ? hex.R * 0.42 : 0;
      const sx = (x + Math.cos(a) * off) * s + ox, sy = (y + Math.sin(a) * off) * s + oy + (cat === 'res' ? hex.R * 0.25 * s : 0);
      ctx.drawImage(sprite(kind), sx - size / 2, sy - size / 2, size, size);
      this.hits.push({ x: sx - size / 2, y: sy - size / 2, w: size, h: size, item, cat });
    };
    if (S.resources && s > 0.17) {
      for (const [cell, items] of D.resByCell) {
        const shown = s > 0.5 ? items : items.filter((it) => it.value >= 1000);
        shown.forEach((it, k) => place(cell, it.type, k, shown.length, it, 'res'));
      }
    }
    if (S.layers.infra && s > 0.33) {
      for (const [cell, items] of D.infraByCell) {
        const shown = s > 0.8 ? items : items.filter((a) => a.size === 2);
        shown.forEach((it, k) => place(cell, it.kind, k + 1, shown.length + 1, it, 'infra'));
      }
    }
    if (S.layers.wonders && s > 0.17) {
      for (const [cell, items] of D.wonderByCell) {
        items.forEach((w, k) => place(cell, w.kind, k, items.length, w, 'wonder'));
      }
    }
  }
}
