// Pan / zoom camera with smooth fly-to. scale = screen px per km.
export class Camera {
  constructor(worldW, worldH) {
    this.ww = worldW; this.wh = worldH;
    this.x = worldW / 2; this.y = worldH / 2; this.scale = 0.2;
    this.minScale = 0.1; this.maxScale = 9;
    this.anim = null; this.onChange = () => {};
    this.vw = 1; this.vh = 1; this.insetL = 0; this.insetR = 0;
  }
  resize(w, h) { this.vw = w; this.vh = h; }
  fit() {
    const avail = this.vw - this.insetL - this.insetR;
    this.minScale = Math.min(avail / this.ww, (this.vh - 40) / this.wh) * 0.6;
    this.scale = Math.min(avail / (this.ww * 0.92), (this.vh - 60) / (this.wh * 0.9));
    this.x = this.ww * 0.5; this.y = this.wh * 0.5;
    this.clamp();
  }
  toScreen(wx, wy) { return [(wx - this.x) * this.scale + this.centerX(), (wy - this.y) * this.scale + this.centerY()]; }
  toWorld(sx, sy) { return [(sx - this.centerX()) / this.scale + this.x, (sy - this.centerY()) / this.scale + this.y]; }
  centerX() { return this.insetL + (this.vw - this.insetL - this.insetR) / 2; }
  centerY() { return 20 + this.vh / 2; }
  clamp() {
    this.scale = Math.max(this.minScale, Math.min(this.maxScale, this.scale));
    this.x = Math.max(0, Math.min(this.ww, this.x));
    this.y = Math.max(0, Math.min(this.wh, this.y));
  }
  pan(dx, dy) { this.anim = null; this.x -= dx / this.scale; this.y -= dy / this.scale; this.clamp(); this.onChange(); }
  zoomAt(sx, sy, factor) {
    this.anim = null;
    const [wx, wy] = this.toWorld(sx, sy);
    this.scale *= factor; this.clamp();
    const [nx, ny] = this.toWorld(sx, sy);
    this.x += wx - nx; this.y += wy - ny; this.clamp(); this.onChange();
  }
  flyTo(x, y, scale, ms = 700) {
    const from = { x: this.x, y: this.y, s: this.scale }, to = { x, y, s: Math.max(this.minScale, Math.min(this.maxScale, scale ?? this.scale)) };
    const t0 = performance.now();
    this.anim = (now) => {
      const t = Math.min(1, (now - t0) / ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      const ls = Math.log(from.s) + (Math.log(to.s) - Math.log(from.s)) * e;
      this.scale = Math.exp(ls); this.x = from.x + (to.x - from.x) * e; this.y = from.y + (to.y - from.y) * e;
      if (t >= 1) this.anim = null;
      this.onChange();
      return !!this.anim;
    };
    this.onChange();
  }
  step(now) { return this.anim ? this.anim(now) : false; }
  visibleWorld(pad = 0) {
    const [x0, y0] = this.toWorld(-pad, -pad), [x1, y1] = this.toWorld(this.vw + pad, this.vh + pad);
    return { x0, y0, x1, y1 };
  }
}
