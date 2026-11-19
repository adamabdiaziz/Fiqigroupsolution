/**
 * Fiqi Xirsi — sign in (soo-gal.html).
 *
 * Two steps: password, then — only for accounts that have turned it on — a
 * six-digit code from an authenticator app. There is no open sign-up: an
 * administrator creates accounts and sends a one-time link (furaha.html).
 *
 * Error copy never says whether an email address has an account: "email or
 * password is wrong" either way, so the form can't be used to discover who
 * is registered.
 */
import { supabase } from './supabase-client.js';

const $ = (id) => document.getElementById(id);
const steps = { pw: $('step-pw'), code: $('step-2fa'), forgot: $('step-forgot') };

function show(name) {
  for (const [k, el] of Object.entries(steps)) el.hidden = k !== name;
  const focus = { pw: 'email', code: 'code', forgot: 'forgotBack' }[name];
  setTimeout(() => $(focus)?.focus(), 30);
}

function say(id, text) {
  const el = $(id);
  el.textContent = text;
  el.hidden = !text;
}

/** Only ever return to a page of this site. */
function destination() {
  const want = new URLSearchParams(location.search).get('ku-noqo');
  if (want && /^[\w.-]+\.html([?#][\w%=&.#-]*)?$/.test(want)) return want;
  return 'maamulka.html';
}

function busy(btn, on, label) {
  btn.disabled = on;
  btn.replaceChildren(...(on ? [Object.assign(document.createElement('span'), { className: 'af-spin' }), document.createTextNode(' Fadlan sug…')] : [document.createTextNode(label)]));
}

/** After a password sign-in: is a second step needed? */
async function next() {
  const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2') { show('code'); return; }
  location.replace(destination());
}

/* --------------------------------------------------------- show / hide */
for (const t of document.querySelectorAll('[data-toggle]')) {
  t.addEventListener('click', () => {
    const input = $(t.dataset.toggle);
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    t.textContent = reveal ? 'Qari' : 'Muuji';
    t.setAttribute('aria-pressed', String(reveal));
    t.setAttribute('aria-label', reveal ? 'Qari furaha' : 'Muuji furaha');
    input.focus();
  });
}

/* ------------------------------------------------------------ password */
$('pwForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  say('pwMsg', '');
  const email = $('email').value.trim();
  const pw = $('pw').value;
  const btn = $('pwBtn');
  $('email').setAttribute('aria-invalid', String(!email));
  $('pw').setAttribute('aria-invalid', String(!pw));
  if (!email || !pw) { say('pwMsg', 'Geli iimaylkaaga iyo furahaaga.'); return; }

  busy(btn, true);
  const { error } = await supabase.auth.signInWithPassword({ email, password: pw });
  if (error) {
    const m = (error.message || '').toLowerCase();
    let text = 'Iimaylka ama furaha waa khaldan yahay.';
    if (error.status === 429 || m.includes('rate limit') || m.includes('too many')) text = 'Isku day badan ayaa la sameeyay. Sug dhowr daqiiqo, kadibna isku day mar kale.';
    else if (m.includes('email not confirmed')) text = 'Akoonkan weli lama dhammaystirin. Fur xiriirka maamulaha kuu soo diray si aad u doorato furahaaga.';
    else if (m.includes('failed to fetch') || m.includes('network')) text = 'Internetka ayaa go’ay. Hubi xiriirkaaga oo isku day mar kale.';
    say('pwMsg', text);
    $('pw').value = '';
    // A short pause after a failure blunts rapid guessing from this form.
    setTimeout(() => busy(btn, false, 'Soo gal'), 1200);
    $('pw').focus();
    return;
  }
  busy(btn, false, 'Soo gal');
  await next();
});

/* ---------------------------------------------------------- 2FA code */
$('code').addEventListener('input', (e) => {
  e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (e.target.value.length === 6) $('codeForm').requestSubmit();
});

$('codeForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  say('codeMsg', '');
  const code = $('code').value.trim();
  const btn = $('codeBtn');
  if (code.length !== 6) { say('codeMsg', 'Koodku waa lix lambar.'); return; }

  busy(btn, true);
  const { data: f, error: le } = await supabase.auth.mfa.listFactors();
  const factor = (f?.totp || []).find((x) => x.status === 'verified');
  if (le || !factor) { busy(btn, false, 'Xaqiiji'); say('codeMsg', 'Xaqiijinta labaad lama helin. Ka bax oo dib u soo gal.'); return; }

  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) {
    busy(btn, false, 'Xaqiiji');
    say('codeMsg', error.status === 429 ? 'Isku day badan. Sug hal daqiiqo.' : 'Koodku waa khaldan yahay ama wuu dhacay. Geli kan hadda app-ka ka muuqda.');
    $('code').value = '';
    $('code').focus();
    return;
  }
  location.replace(destination());
});

$('codeCancel').addEventListener('click', async () => {
  await supabase.auth.signOut();
  $('code').value = '';
  show('pw');
});

/* -------------------------------------------------------------- forgot */
$('forgotBtn').addEventListener('click', () => show('forgot'));
$('forgotBack').addEventListener('click', () => show('pw'));

(async function contacts() {
  const { data: s } = await supabase.from('org_settings').select('phone, whatsapp, email, org_name').eq('id', 1).maybeSingle();
  const box = $('forgotContact');
  const line = $('contactLine');
  if (!s) return;
  const wa = String(s.whatsapp || s.phone || '').replace(/\D/g, '');
  const items = [];
  if (wa) {
    const a = document.createElement('a');
    a.className = 'af-btn';
    a.href = `https://wa.me/${wa}?text=${encodeURIComponent(`Asc, furaha portalka ${s.org_name || 'Fiqi Xirsi'} waan ilaaway. Fadlan ii soo dir xiriir cusub.`)}`;
    a.target = '_blank'; a.rel = 'noopener';
    a.textContent = 'Weydii maamulaha — WhatsApp';
    items.push(a);
  }
  if (s.phone) {
    const a = document.createElement('a');
    a.className = 'af-btn af-btn-sec';
    a.href = `tel:${s.phone.replace(/\s/g, '')}`;
    a.textContent = `Wac ${s.phone}`;
    items.push(a);
  }
  box.replaceChildren(...items);
  if (s.phone && line) line.append(document.createTextNode(` · ${s.phone}`));
})();

/* ---------------------------------------------------------------- boot */
(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) { show('pw'); return; }
  await next();
})();
