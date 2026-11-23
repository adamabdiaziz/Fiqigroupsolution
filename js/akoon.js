/**
 * Fiqi Group — "your account is ready" (akoon.html).
 *
 * Where the sign-up confirmation email (and Google sign-in from the app)
 * lands. The auth library turns the link into a session; this page greets
 * the person by name and offers the two ways on: open the app, or continue
 * on the website (staff go to the portal, members to the home page).
 */
import { supabase } from './supabase-client.js';

const $ = (id) => document.getElementById(id);
const show = (id) => { for (const s of ['s-loading', 's-done', 's-bad']) $(s).hidden = s !== id; };

const hash = new URLSearchParams(String(window.__authHash || '').replace(/^#/, ''));
const query = new URLSearchParams(String(window.__authQuery || '').replace(/^\?/, ''));
const failed = hash.get('error_description') || query.get('error_description');

async function main() {
  if (failed) { show('s-bad'); return; }
  // The library reads the link on load; give it a moment, then ask for the session.
  let session = null;
  for (let i = 0; i < 6 && !session; i++) {
    ({ data: { session } } = await supabase.auth.getSession());
    if (!session) await new Promise((r) => setTimeout(r, 400));
  }
  if (!session) { show('s-bad'); return; }

  const { data: me } = await supabase.from('profiles').select('full_name, role').eq('id', session.user.id).maybeSingle();
  const first = (me?.full_name || '').split(' ')[0];
  $('doneTitle').textContent = first ? `Ku soo dhawoow, ${first}` : 'Akoonkaaga waa diyaar';
  $('doneLead').textContent = 'Iimaylkaaga waa la xaqiijiyay. Hadda waxaad ku biirtay kooxda bulshada Fiqi Group — ka fur app-ka si aad u aragto wada-hadallada, ama ku sii wad website-ka.';
  if (me && ['maamule', 'xisaabiye', 'guddi'].includes(me.role)) {
    $('onWeb').href = 'maamulka.html';
    $('onWeb').textContent = 'Gal portalka';
  }
  history.replaceState(null, '', location.pathname);
  show('s-done');
}

main().catch(() => show('s-bad'));
