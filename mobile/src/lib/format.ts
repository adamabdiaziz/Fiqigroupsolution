/** Money, dates and names — formatted the way the website formats them. */

export const money = (n: number | string | null | undefined, cur = 'USD') => {
  const v = Number(n || 0);
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? '−' : ''}${cur === 'SOS' ? 'SOS ' : '$'}${s}`;
};

/** Whole dollars for big display figures ($8,035). */
export const moneyShort = (n: number | string | null | undefined, cur = 'USD') => {
  const v = Math.round(Number(n || 0));
  return `${cur === 'SOS' ? 'SOS ' : '$'}${v.toLocaleString('en-US')}`;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Lul', 'Ogo', 'Sep', 'Okt', 'Nof', 'Dis'];
/** Compact figures for tight tiles: $950, $8,633, $15.8k, $1.2M. */
export const moneyCompact = (n: number | string | null | undefined, cur = 'USD') => {
  const v = Number(n || 0); const a = Math.abs(v); const sign = v < 0 ? '−' : ''; const p = cur === 'SOS' ? 'SOS ' : '$';
  if (a >= 1e6) return `${sign}${p}${(a / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (a >= 1e4) return `${sign}${p}${(a / 1e3).toFixed(1).replace(/\.0$/, '')}k`;
  return `${sign}${p}${Math.round(a).toLocaleString('en-US')}`;
};

export const soDate = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

export const ago = (iso?: string | null) => {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'Hadda';
  if (s < 3600) return `${Math.floor(s / 60)} daqiiqo ka hor`;
  if (s < 86400) return `${Math.floor(s / 3600)} saac ka hor`;
  const d = Math.floor(s / 86400);
  if (d === 1) return 'Shalay';
  if (d < 30) return `${d} maalmood ka hor`;
  return soDate(iso);
};

export const initials = (name?: string | null) =>
  String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

export const digits = (s: string) => String(s || '').replace(/\D/g, '');
export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s || '').trim());

/** International digits for tel: and wa.me — local Somali numbers get 252. */
export const intlPhone = (phone?: string | null) => {
  let d = digits(phone || '').replace(/^00/, '');
  if (d.startsWith('252')) return d;
  if (d.length === 10 && d.startsWith('0')) d = d.slice(1);
  return d.length === 9 && /^[1-9]/.test(d) ? `252${d}` : d;
};

export const today = () => new Date().toISOString().slice(0, 10);
