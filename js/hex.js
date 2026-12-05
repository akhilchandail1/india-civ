// Pointy-top hexes, odd rows shifted right. World units are km (x right, y down), same as the pipeline.
export class Hex {
  constructor(D) {
    this.R = D.R; this.cols = D.cols; this.rows = D.rows; this.n = D.n;
    this.w = Math.sqrt(3) * this.R; this.h = 1.5 * this.R;
    this.width = D.world.grid.width; this.height = D.world.grid.height;
    this.cx = new Float32Array(this.n); this.cy = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) {
      const row = Math.floor(i / this.cols), col = i % this.cols;
      this.cx[i] = col * this.w + (row % 2 ? this.w / 2 : 0);
      this.cy[i] = row * this.h;
    }
    this.corner = [];
    for (let k = 0; k < 6; k++) { const a = (Math.PI / 180) * (60 * k - 30); this.corner.push([Math.cos(a), Math.sin(a)]); }
  }
  cellAt(x, y) {
    const row = Math.round(y / this.h);
    let best = -1, bd = 1e18;
    for (let r = row - 1; r <= row + 1; r++) {
      if (r < 0 || r >= this.rows) continue;
      const off = r % 2 ? this.w / 2 : 0;
      const col = Math.round((x - off) / this.w);
      for (let c = col - 1; c <= col + 1; c++) {
        if (c < 0 || c >= this.cols) continue;
        const dx = c * this.w + off - x, dy = r * this.h - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = r * this.cols + c; }
      }
    }
    return bd <= this.R * this.R * 1.05 ? best : -1;
  }
  neighbors(i) {
    const row = Math.floor(i / this.cols), col = i % this.cols;
    const d = row % 2 ? [[0, -1], [0, 1], [-1, 0], [-1, 1], [1, 0], [1, 1]] : [[0, -1], [0, 1], [-1, -1], [-1, 0], [1, -1], [1, 0]];
    const out = [];
    for (const [dr, dc] of d) {
      const r = row + dr, c = col + dc;
      out.push(r >= 0 && r < this.rows && c >= 0 && c < this.cols ? r * this.cols + c : -1);
    }
    return out;
  }
  // Edge k of cell i (between corner k and k+1) and the neighbour across it.
  edgeNeighbor(i, k) {
    const row = Math.floor(i / this.cols), col = i % this.cols, odd = row % 2;
    // corners at -30,30,90,150,210,270 deg: edges face E, SE, SW, W, NW, NE
    const dirs = odd ? [[0, 1], [1, 1], [1, 0], [0, -1], [-1, 0], [-1, 1]] : [[0, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0]];
    const [dr, dc] = dirs[k];
    const r = row + dr, c = col + dc;
    return r >= 0 && r < this.rows && c >= 0 && c < this.cols ? r * this.cols + c : -1;
  }
  path(ctx, i, scale = 1, ox = 0, oy = 0, rr = this.R) {
    const x = this.cx[i] * scale + ox, y = this.cy[i] * scale + oy, r = rr * scale;
    ctx.moveTo(x + this.corner[0][0] * r, y + this.corner[0][1] * r);
    for (let k = 1; k < 6; k++) ctx.lineTo(x + this.corner[k][0] * r, y + this.corner[k][1] * r);
    ctx.closePath();
  }
}

// Deterministic per-cell pseudo-random numbers for procedural art.
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return (s >>> 0) / 4294967296; };
}
