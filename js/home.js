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

(async () => {
  try {
    const { data, error } = await supabase
      .from('campaign_totals')
      .select('total_raised, total_spent, contributor_count');
    if (error) throw error;

    const rows = data || [];
    const raised = rows.reduce((t, r) => t + Number(r.total_raised || 0), 0);
    const spent = rows.reduce((t, r) => t + Number(r.total_spent || 0), 0);
    const givers = rows.reduce((t, r) => t + Number(r.contributor_count || 0), 0);

    set('raised', money(raised));
    set('spent', money(spent));
    set('campaigns', String(rows.length));
    set('contributors', String(givers));

    const note = document.getElementById('liveNote');
    if (note) {
      note.textContent = rows.length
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
