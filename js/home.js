/**
 * Fiqi Group — live data on the landing page.
 *
 * Read from public, aggregate-only views; nothing here is typed into the
 * HTML. When the ledger is still empty the page says so in words instead of
 * printing "$0.00" — a row of zeros reads as "this organisation raised
 * nothing", which is the wrong message for an organisation about to start.
 */
import { supabase } from './supabase-client.js';
import { money } from './auth.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const arrow = () => {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('width', '14'); s.setAttribute('height', '14'); s.setAttribute('viewBox', '0 0 20 20'); s.setAttribute('fill', 'none');
  s.innerHTML = '<path d="M4 10h11m0 0-4-4m4 4-4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
};

function ago(iso) {
  if (!iso) return null;
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 864e5);
  if (d <= 0) return 'Maanta';
  if (d === 1) return 'Shalay';
  if (d < 30) return `${d} maalmood ka hor`;
  return new Date(iso).toLocaleDateString('en-GB');
}

/* ---------------------------------------------------------- ledger card */
function ledger(rows, approvedCount, lastApproved) {
  const box = $('ledgerBody');
  if (!box) return;
  const raised = rows.reduce((t, r) => t + Number(r.total_raised || 0), 0);
  const spent = rows.reduce((t, r) => t + Number(r.total_spent || 0), 0);
  const gifts = rows.reduce((t, r) => t + Number(r.contributor_count || 0), 0);

  if (!rows.length || !raised) {
    box.replaceChildren(
      el('p', { className: 'hm-ledger-empty', textContent: rows.length
        ? 'Ololaha waa furan yahay — tabaruca ugu horreeya marka la diiwaan geliyo, halkan ayuu si toos ah uga muuqanayaa.'
        : 'Diiwaanku wuxuu furmayaa marka ololaha ugu horreeya la daabaco. Lacag kasta oo timaadda iyo meesha ay tagto halkan ayay ka muuqan doontaa.' }),
      el('a', { href: 'xisaabtanka.html' }, 'Sida uu u shaqeeyo ', arrow()));
    return;
  }
  const last = [lastApproved, ...rows.map((r) => r.last_gift_at)].filter(Boolean).sort().pop();
  box.replaceChildren(
    el('div', { className: 'hm-ledger-v', textContent: money(raised) }),
    el('div', { className: 'hm-ledger-s', textContent: `la helay · ${gifts} tabaruc · ${rows.length} olole` }),
    el('div', { className: 'hm-ledger-rows' },
      el('div', {}, el('span', { textContent: 'Kharash la ansixiyay' }), el('b', { textContent: `${money(spent)} · ${approvedCount}` })),
      el('div', {}, el('span', { textContent: 'Haraaga' }), el('b', { textContent: money(raised - spent) })),
      last ? el('div', {}, el('span', { textContent: 'Isbeddelkii u dambeeyay' }), el('b', { textContent: ago(last) })) : null),
    el('a', { href: 'ololeyaasha.html' }, 'Eeg diiwaanka oo dhan ', arrow()));
}

/* ------------------------------------------------------------ campaigns */
function campaignCard(c) {
  const raised = Number(c.total_raised || 0);
  const goal = Number(c.goal_amount || 0);
  const pct = goal ? Math.min(100, (raised / goal) * 100) : 0;
  return el('a', { className: 'hm-camp', href: `olole.html?olole=${encodeURIComponent(c.slug)}` },
    el('div', { className: 'hm-camp-img' },
      c.cover_url ? el('img', { src: c.cover_url, alt: '', loading: 'lazy' }) : null,
      el('span', { textContent: c.status === 'xiran' ? 'La xiray' : c.category })),
    el('div', { className: 'hm-camp-b' },
      el('h3', { textContent: c.title }),
      c.summary ? el('p', { textContent: c.summary }) : null,
      el('div', { className: 'hm-camp-m' },
        goal ? el('div', { className: 'hm-bar' }, el('i', { style: `width:${Math.max(1.5, pct)}%` })) : null,
        el('div', { className: 'hm-camp-f' },
          el('b', { textContent: money(raised, c.currency) }),
          el('span', { textContent: goal ? `${Math.round(pct)}% ee ${money(goal, c.currency)}` : `${c.contributor_count || 0} tabaruc` })))));
}

(async () => {
  try {
    const [totals, spends, wells] = await Promise.all([
      supabase.from('campaign_totals').select('*'),
      supabase.from('expenses_public').select('approved_at', { count: 'exact' }).order('approved_at', { ascending: false }).limit(1),
      supabase.from('wells').select('status'),
    ]);
    if (totals.error) throw totals.error;
    const rows = totals.data || [];

    ledger(rows, spends.count || 0, spends.data?.[0]?.approved_at);

    // Open campaigns first, then the best-funded.
    const grid = $('liveCampaigns');
    const featured = [...rows].sort((a, b) =>
      (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1) || Number(b.total_raised) - Number(a.total_raised)).slice(0, 3);
    if (featured.length) grid.replaceChildren(...featured.map(campaignCard));
    else { grid.hidden = true; $('campPreview').hidden = false; }

    // Wells: approved rows only, which is all the public can read.
    const w = wells.data || [];
    $('wellCount').textContent = String(w.length);
    $('wellOk').textContent = String(w.filter((x) => x.status === 'Shaqaynaya').length);
    $('wellFix').textContent = String(w.filter((x) => ['Dayactir u baahan', 'Burbursan'].includes(x.status)).length);
  } catch (error) {
    console.error('[fiqi] landing data failed:', error);
    const box = $('ledgerBody');
    if (box) box.replaceChildren(el('p', { className: 'hm-ledger-empty', textContent: 'Diiwaanka lama soo dejin karin hadda. Isku day mar kale.' }));
    $('campPreview').hidden = false;
  }
})();
