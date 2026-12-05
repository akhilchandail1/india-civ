// Minimap: the cached terrain layer, the viewport rectangle, click/drag to jump.
export function initMinimap(A) {
  const cv = document.getElementById('minimap'), ctx = cv.getContext('2d');
  const dpr = Math.min(2, devicePixelRatio || 1);
  cv.width = 210 * dpr; cv.height = 226 * dpr;
  const { hex, cam, R } = A;
  const k = Math.min(210 / hex.width, 226 / hex.height), ox = (210 - hex.width * k) / 2, oy = (226 - hex.height * k) / 2;
  let need = true;
  const jump = (e) => {
    const r = cv.getBoundingClientRect();
    const x = (e.clientX - r.left - ox) / k, y = (e.clientY - r.top - oy) / k;
    cam.anim = null; cam.x = x; cam.y = y; cam.clamp(); cam.onChange();
  };
  let down = false;
  cv.addEventListener('pointerdown', (e) => { down = true; cv.setPointerCapture(e.pointerId); jump(e); });
  cv.addEventListener('pointermove', (e) => down && jump(e));
  cv.addEventListener('pointerup', () => { down = false; });
  return {
    mark() { need = true; },
    draw() {
      if (!need) return; need = false;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0f2c4c'; ctx.fillRect(0, 0, 210, 226);
      ctx.drawImage(R.base, ox, oy, hex.width * k, hex.height * k);
      const v = cam.visibleWorld();
      ctx.strokeStyle = '#ffe9b0'; ctx.lineWidth = 1.5;
      ctx.strokeRect(ox + v.x0 * k, oy + v.y0 * k, (v.x1 - v.x0) * k, (v.y1 - v.y0) * k);
    },
  };
}
