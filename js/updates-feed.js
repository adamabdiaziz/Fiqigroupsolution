/**
 * Fiqi Group — public feed of campaign updates and proof of completed work.
 *
 * Reads campaign_updates_public, which only contains published posts on
 * published campaigns. A completion proof shows two names: who wrote it and
 * the second person who confirmed it — the same two-person rule as expenses.
 */
import { icon } from './icons.js';
import { supabase } from './supabase-client.js';
import { soDate } from './auth.js';

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};

export const photoUrl = (path) => supabase.storage.from('olole-sawirro').getPublicUrl(path).data.publicUrl;

/** Full-screen photo viewer; Esc or tap to close. */
function viewPhoto(src) {
  const d = el('dialog', { className: 'uf-view', onclick: () => d.close() },
    el('img', { src, alt: '' }));
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
}

export function updateItem(u, { showCampaign = false } = {}) {
  const proof = u.kind === 'dhammays';
  const photos = (u.photos || []).map((p) => {
    const src = photoUrl(p);
    return el('button', { type: 'button', className: 'uf-ph', 'aria-label': 'Weyneey sawirka', onclick: () => viewPhoto(src) },
      el('img', { src, alt: '', loading: 'lazy' }));
  });
  return el('article', { className: 'uf-item' + (proof ? ' uf-proof' : '') },
    el('div', { className: 'uf-dot', 'aria-hidden': 'true' }),
    el('div', { className: 'uf-main' },
      el('div', { className: 'uf-meta' },
        proof ? el('span', { className: 'uf-badge' }, icon('checkCircle', 14), document.createTextNode(' Shaqada waa la dhammeeyay')) : null,
        el('time', { dateTime: u.happened_on, textContent: soDate(u.happened_on) }),
        u.location ? el('span', { textContent: u.location }) : null),
      el('h3', { textContent: u.title }),
      showCampaign ? el('a', { className: 'uf-camp', href: `olole.html?olole=${encodeURIComponent(u.campaign_slug)}`, textContent: u.campaign_title }) : null,
      u.body ? el('div', { className: 'uf-body' }, u.body.split(/\n{2,}/).map((p) => el('p', { textContent: p.trim() }))) : null,
      photos.length ? el('div', { className: 'uf-photos' + (photos.length === 1 ? ' uf-one' : '') }, photos) : null,
      el('p', { className: 'uf-by' },
        document.createTextNode(`Waxaa qoray ${u.author_name || 'xubin'}`),
        proof && u.confirmed_by_name ? el('b', { textContent: ` · waxaa xaqiijiyay ${u.confirmed_by_name}` }) : null)));
}

export function updatesFeed(list, opts) {
  return el('div', { className: 'uf' }, list.map((u) => updateItem(u, opts)));
}
