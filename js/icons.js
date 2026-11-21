/**
 * Fiqi Group — public-site icons.
 *
 * One rule: icons are line drawings in currentColor. They take the colour of
 * the text around them and never carry a colour of their own. No emoji, no
 * symbol characters standing in for icons. (The portal has the same set in
 * js/portal/ui.js.) The single exception on the site is Google's sign-in
 * mark, whose four colours Google's branding rules require.
 */
const P = {
  check:    '<path d="m4.5 10.3 3.6 3.6 7.4-7.6"/>',
  checkCircle: '<circle cx="10" cy="10" r="7.4"/><path d="m6.8 10.2 2.2 2.2 4.3-4.5"/>',
  alert:    '<path d="M10 3.2 17.6 16.4H2.4L10 3.2z"/><path d="M10 8.2v3.6M10 14.1v.1"/>',
  close:    '<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>',
  arrow:    '<path d="M4 10h11m0 0-4-4m4 4-4 4"/>',
  ext:      '<path d="M11 3.5h5.5V9M16.5 3.5 9 11M14 12.5v3.5a1 1 0 0 1-1 1H4.5a1 1 0 0 1-1-1V7.5a1 1 0 0 1 1-1H8"/>',
  pin:      '<path d="M10 17.5s-5.5-4.2-5.5-9a5.5 5.5 0 0 1 11 0c0 4.8-5.5 9-5.5 9Z"/><circle cx="10" cy="8.4" r="2.1"/>',
  calendar: '<rect x="3" y="4.5" width="14" height="12.5" rx="2"/><path d="M3 8.5h14M7 2.8v3.2M13 2.8v3.2"/>',
  lock:     '<rect x="4" y="9" width="12" height="8" rx="1.8"/><path d="M6.8 9V6.5a3.2 3.2 0 0 1 6.4 0V9"/>',
  flag:     '<path d="M4.5 17V3.5M4.5 4h9l-1.8 3.2L13.5 10.5h-9"/>',
  caps:     '<path d="M10 3.5 4 10h3.5v3.5h5V10H16L10 3.5z"/><path d="M7.5 16.5h5"/>',
  copy:     '<rect x="7" y="7" width="9.5" height="9.5" rx="1.8"/><path d="M13 7V5a1.5 1.5 0 0 0-1.5-1.5h-6.5A1.5 1.5 0 0 0 3.5 5v6.5A1.5 1.5 0 0 0 5 13h2"/>',
  send:     '<path d="M17 3 8.5 11.5M17 3l-5.2 14-3.3-5.5L3 8.2 17 3z"/>',
  download: '<path d="M10 3.5v9m0 0-3.5-3.5M10 12.5l3.5-3.5M4 15.5h12"/>',
};

/** An SVG element for DOM code. */
export function icon(name, size = 16) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  for (const [k, v] of Object.entries({ width: size, height: size, viewBox: '0 0 20 20', fill: 'none', stroke: 'currentColor',
    'stroke-width': 1.7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' })) s.setAttribute(k, v);
  s.innerHTML = P[name] || '';
  return s;
}

/** The same icon as an HTML string. */
export const iconHTML = (name, size = 16) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;
