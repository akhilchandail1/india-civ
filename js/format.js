// Number formatting shared by every panel.
export function short(v, digits = 1) {
  if (v == null || !isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(a >= 1e14 ? 0 : digits) + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(a >= 1e11 ? 0 : digits) + 'B';
  if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e8 ? 0 : digits) + 'M';
  if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 0 : digits) + 'K';
  return String(Math.round(v));
}
export const int = (v) => (v == null || !isFinite(v) ? '—' : Math.round(v).toLocaleString('en-IN'));
export const pct = (v, d = 1) => (v == null || !isFinite(v) ? '—' : v.toFixed(d) + '%');
// Rupees: lakh crore for big values (1 lakh crore = 1e12), otherwise ₹ with K/L.
export function inr(v) {
  if (v == null || !isFinite(v)) return '—';
  if (v >= 1e12) return '₹' + (v / 1e12).toFixed(v >= 1e13 ? 1 : 2) + ' L cr';
  if (v >= 1e7) return '₹' + short(v / 1e7, 1).replace(/K$/, 'K') + ' cr';
  if (v >= 1e5) return '₹' + (v / 1e5).toFixed(2) + ' L';
  return '₹' + Math.round(v).toLocaleString('en-IN');
}
export function fmtBy(format, v) {
  if (v == null || (typeof v === 'number' && !isFinite(v))) return '—';
  switch (format) {
    case 'pct': return pct(v);
    case 'inr': return inr(v);
    case 'int': return int(v);
    case 'float': return v.toFixed(1);
    default: return typeof v === 'number' ? short(v) : String(v);
  }
}
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const growth = (g) => (g == null ? '—' : (g >= 0 ? '+' : '') + (100 * g).toFixed(1) + '%');
