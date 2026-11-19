/**
 * Fiqi Xirsi — the live figures on the landing page.
 *
 * These come straight from the ledger rather than being typed into the HTML,
 * so the number a visitor sees is the number the database holds. If the fetch
 * fails the tiles say so plainly instead of showing a stale or invented total.
 */
import { supabase } from './supabase-client.js';
import { money } from './auth.js';

const set = (key, value) => {
  const el = document.querySelector(`[data-live="${key}"]`);
  if (el) el.textContent = value;
};

const make = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};

/** A campaign card that links to its own shareable page. */
function campaignCard(c) {
  const raised = Number(c.total_raised || 0);
  const goal = Number(c.goal_amount || 0);
  const pct = c.percent_funded != null ? Number(c.percent_funded) : (goal ? Math.min(100, raised / goal * 100) : 0);

  return make('a', {
    className: 'card2',
    href: `olole.html?olole=${encodeURIComponent(c.slug)}`,
    style: 'text-decoration:none; display:block',
  },
    make('div', { className: 'p-spread', style: 'margin-bottom:10px' },
      make('span', { className: 'cmp-cat', textContent: c.category }),
      make('span', {
        className: 'p-pill ' + (c.status === 'xiran' ? 'pill-mute' : 'pill-ok'),
        textContent: c.status === 'xiran' ? 'La xiray' : 'Furan',
      })),
    make('h3', { style: 'margin-top:12px', textContent: c.title }),
    c.summary ? make('p', { textContent: c.summary }) : null,
    make('div', { style: 'margin-top:18px' },
      goal ? make('div', { className: 'cmp-bar', style: 'height:8px' }, make('i', { style: `width:${Math.max(1.5, pct)}%` })) : null,
      make('div', { style: 'display:flex;justify-content:space-between;gap:12px;font-size:14px;margin-top:10px' },
        make('b', { style: 'color:var(--mint-700);font-variant-numeric:tabular-nums', textContent: money(raised, c.currency) }),
        make('span', { className: 'p-muted', textContent: goal ? `${Math.round(pct)}% ee ${money(goal, c.currency)}` : `${c.contributor_count || 0} tabaruc` }))),
    make('span', { className: 'card-link', style: 'margin-top:14px', textContent: 'Eeg faahfaahinta →' }));
}

(async () => {
  try {
    const { data, error } = await supabase
      .from('campaign_totals')
      .select('*')
      .order('status', { ascending: true })
      .order('total_raised', { ascending: false });
    if (error) throw error;

    const rows = data || [];

    // Open campaigns first, then the most recently funded.
    const grid = document.getElementById('liveCampaigns');
    const note = document.getElementById('liveCampaignsNote');
    if (grid) {
      const featured = [...rows].sort((a, b) =>
        (a.status === 'furan' ? 0 : 1) - (b.status === 'furan' ? 0 : 1)).slice(0, 3);
      if (featured.length) {
        grid.replaceChildren(...featured.map(campaignCard));
        if (note) note.style.display = 'none';
      } else {
        grid.replaceChildren();
        if (note) {
          note.style.display = '';
          note.textContent = 'Weli olole la daabacay ma jiro. Marka mid la furo, halkan ayuu ka muuqan doonaa.';
        }
      }
    }
    const raised = rows.reduce((t, r) => t + Number(r.total_raised || 0), 0);
    const spent = rows.reduce((t, r) => t + Number(r.total_spent || 0), 0);
    const givers = rows.reduce((t, r) => t + Number(r.contributor_count || 0), 0);

    set('raised', money(raised));
    set('spent', money(spent));
    set('campaigns', String(rows.length));
    set('contributors', String(givers));

    const statsNote = document.getElementById('liveNote');
    if (statsNote) {
      statsNote.textContent = rows.length
        ? 'Si toos ah ayaa loo soo dejiyay diiwaanka.'
        : 'Weli olole lama daabicin — tiradu way bedelayaan marka la bilaabo.';
    }
  } catch (error) {
    console.error('[fiqi] live totals failed:', error);
    for (const k of ['raised', 'spent', 'campaigns', 'contributors']) set(k, '—');
    const note = document.getElementById('liveNote');
    if (note) note.textContent = 'Tirooyinka lama soo dejin karin hadda.';
  }
})();
