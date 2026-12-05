// The address bar always describes the view: lens, selection, camera and open advisor.
export function writeHash(A) {
  const { S, cam } = A, p = new URLSearchParams();
  if (S.lens !== 'terrain') p.set('lens', S.lens);
  if (S.city) p.set('city', S.city);
  else if (S.state) p.set('state', S.state);
  if (S.advisor) p.set('advisor', S.advisor);
  p.set('at', `${Math.round(cam.x)},${Math.round(cam.y)},${Math.log2(cam.scale).toFixed(2)}`);
  history.replaceState(null, '', '#' + p.toString());
}

export function readHash(A) {
  const p = new URLSearchParams(location.hash.slice(1));
  if (p.get('lens')) A.setLens(p.get('lens'));
  if (p.get('advisor')) A.openAdvisor(p.get('advisor'));
  if (p.get('city') && A.D.cityById[p.get('city')]) { A.openCity(p.get('city'), false); if (!p.get('at')) { const c = A.D.cityById[p.get('city')]; setTimeout(() => A.cam.flyTo(A.hex.cx[c.cell], A.hex.cy[c.cell], 3.2), 300); } }
  else if (p.get('state') && A.D.stateByName[p.get('state')]) A.openState(p.get('state'));
  const at = (p.get('at') || '').split(',').map(Number);
  if (at.length === 3 && at.every(isFinite)) {
    A.cam.x = at[0]; A.cam.y = at[1]; A.cam.scale = Math.pow(2, at[2]); A.cam.anim = null; A.cam.clamp(); A.cam.onChange();
  }
}
