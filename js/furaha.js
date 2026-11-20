/**
 * Fiqi Group — choose a password from a one-time link (furaha.html).
 *
 * Reached from the invite or reset link an administrator sends. The auth
 * library turns the link into a short session; this page uses that session
 * to set the password, then sends the person into the portal.
 *
 * Password policy follows current NIST guidance: a length floor (12), no
 * composition rules, a check against obvious and context-specific choices,
 * and paste allowed so password managers work.
 */
import { supabase } from './supabase-client.js';

const $ = (id) => document.getElementById(id);
const sections = ['s-loading', 's-form', 's-done', 's-bad'];
const show = (id) => { for (const s of sections) $(s).hidden = s !== id; };

const hash = new URLSearchParams(String(window.__authHash || '').replace(/^#/, ''));
const linkType = hash.get('type'); // 'invite' | 'recovery' | null

const ROLE_LABEL = { maamule: 'Maamule', xisaabiye: 'Xisaabiye', guddi: 'Xubin guddi', xubin: 'Xubin' };

/* ------------------------------------------------------------- strength */
const COMMON = [
  'password', 'passw0rd', '123456789012', '1234567890', 'qwertyuiop', 'qwertyuiopas', 'iloveyou',
  'letmein', 'welcome', 'admin', 'abcdefghijkl', '000000000000', '111111111111',
  'fiqixirsi', 'fiqi xirsi', 'soomaaliya', 'somalia', 'buurtinle', 'nugaal', 'puntland', 'garowe', 'mogadishu',
];
let personal = [];

function assess(pw) {
  const p = pw.toLowerCase();
  if (!pw) return { level: 0, text: 'Ugu yaraan 12 xaraf. Calaamado looma baahna — dhererka ayaa muhiim ah.' };
  if (/^(.)\1+$/.test(pw)) return { level: 1, text: 'Hal xaraf oo soo noqnoqda si fudud ayaa loo saadaalin karaa.' };
  if (COMMON.some((c) => p.replace(/[^a-z0-9 ]/g, '').includes(c.replace(/[^a-z0-9 ]/g, '')) && p.length < c.length + 6)) {
    return { level: 1, text: 'Furahan aad buu caan u yahay ama wuxuu ku dhisan yahay magac la yaqaan. Dooro mid kale.' };
  }
  if (personal.some((x) => x.length >= 3 && p.includes(x))) return { level: 1, text: 'Ha ku darin magacaaga ama iimaylkaaga furaha.' };
  if (pw.length < 12) return { level: 1, text: `Weli ${12 - pw.length} xaraf ayaa ka dhiman.` };
  if (pw.length < 16) return { level: 2, text: 'Waa la aqbali karaa. Dheeri kaliya ayaa ka dhigaya mid adag.' };
  if (pw.length < 20) return { level: 3, text: 'Wanaagsan.' };
  return { level: 4, text: 'Aad u adag.' };
}

$('pw1').addEventListener('input', () => {
  const r = assess($('pw1').value);
  $('meter').dataset.level = String(r.level);
  $('pwHint').textContent = r.text;
});

for (const t of document.querySelectorAll('[data-toggle]')) {
  t.addEventListener('click', () => {
    const input = $(t.dataset.toggle);
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    t.textContent = reveal ? 'Qari' : 'Muuji';
    t.setAttribute('aria-pressed', String(reveal));
    t.setAttribute('aria-label', reveal ? 'Qari furaha' : 'Muuji furaha');
  });
}

/* ---------------------------------------------------------------- boot */
let profile = null;

(async () => {
  // A link that has expired or was already used comes back as an error.
  const code = hash.get('error_code') || hash.get('error');
  if (code) {
    show('s-bad');
    if (/expired/i.test(code) || /expired/i.test(hash.get('error_description') || '')) {
      $('badTitle').textContent = 'Xiriirkan wuu dhacay';
    }
    return;
  }

  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { show('s-bad'); return; }

  const { data: p } = await supabase.from('profiles').select('full_name, role').eq('id', session.user.id).maybeSingle();
  profile = p;
  personal = [session.user.email?.split('@')[0], ...(p?.full_name || '').toLowerCase().split(/\s+/)].filter(Boolean).map((x) => x.toLowerCase());

  if (linkType === 'recovery') {
    $('formTitle').textContent = 'Dooro furo cusub';
    $('formLead').textContent = 'Furahaagii hore ma sii shaqaynayo marka aad kaydiso kan cusub.';
  } else if (p?.full_name) {
    $('formTitle').textContent = `Ku soo dhawoow, ${p.full_name.split(' ')[0]}`;
  }

  const who = $('who');
  const av = Object.assign(document.createElement('span'), { className: 'av', textContent: (p?.full_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() });
  const txt = document.createElement('span');
  txt.append(Object.assign(document.createElement('b'), { textContent: p?.full_name || session.user.email }),
    Object.assign(document.createElement('small'), { textContent: `${session.user.email} · ${ROLE_LABEL[p?.role] || 'Xubin'}` }));
  who.replaceChildren(av, txt);

  show('s-form');
  $('pw1').focus();
})();

/* -------------------------------------------------------------- submit */
$('setForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('setMsg');
  msg.hidden = true;
  const a = $('pw1').value;
  const b = $('pw2').value;
  const r = assess(a);

  const fail = (text, el) => { msg.textContent = text; msg.hidden = false; el?.setAttribute('aria-invalid', 'true'); el?.focus(); };
  if (a.length < 12) return fail('Furuhu waa inuu ugu yaraan 12 xaraf ahaadaa.', $('pw1'));
  if (r.level < 2) return fail(r.text, $('pw1'));
  if (a !== b) return fail('Labada furo isma laha.', $('pw2'));

  const btn = $('setBtn');
  btn.disabled = true;
  btn.textContent = 'Waa la kaydinayaa…';
  const { error } = await supabase.auth.updateUser({ password: a });
  if (error) {
    btn.disabled = false;
    btn.textContent = 'Kaydi oo gal portalka';
    const m = (error.message || '').toLowerCase();
    if (m.includes('same') || m.includes('different')) return fail('Furaha cusub waa inuu ka duwan yahay kii hore.', $('pw1'));
    if (m.includes('weak') || m.includes('characters')) return fail('Furahan aad buu u fudud yahay. Dooro mid ka dheer.', $('pw1'));
    if (m.includes('session') || m.includes('jwt') || error.status === 401) { show('s-bad'); return; }
    return fail('Lama kaydin karin. Isku day mar kale.', null);
  }

  if (['maamule', 'xisaabiye'].includes(profile?.role)) $('mfaTip').hidden = false;
  $('doneLead').textContent = linkType === 'recovery' ? 'Furahaaga cusub waa la kaydiyay.' : 'Akoonkaaga waa diyaar. Waxaad hadda geli kartaa portalka.';
  show('s-done');
});
