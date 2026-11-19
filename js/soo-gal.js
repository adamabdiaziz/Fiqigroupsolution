/** Fiqi Xirsi — sign-in and sign-up behaviour for soo-gal.html. */
import { signIn, signUp, authMessage, currentProfile } from './auth.js';

const $ = (id) => document.getElementById(id);

/** Where to land after a successful sign-in. */
function destination() {
  const wanted = new URLSearchParams(location.search).get('ku-noqo');
  // Only ever return to a page of this site, never an absolute URL.
  if (wanted && /^[\w.-]+\.html(\?[\w%=&.-]*)?$/.test(wanted)) return wanted;
  return 'maamulka.html';
}

// Already signed in? Go straight through.
currentProfile().then((p) => {
  if (p) location.replace(destination());
});

/* ------------------------------------------------------------------ tabs */
const tabIn = $('tab-in');
const tabUp = $('tab-up');
const paneIn = $('pane-in');
const paneUp = $('pane-up');

function show(which) {
  const signingIn = which === 'in';
  tabIn.setAttribute('aria-selected', String(signingIn));
  tabUp.setAttribute('aria-selected', String(!signingIn));
  paneIn.hidden = !signingIn;
  paneUp.hidden = signingIn;
  $('formTitle').textContent = signingIn ? 'Ku soo dhawoow' : 'Samee akoon cusub';
  $('formLead').textContent = signingIn
    ? 'Geli iimaylkaaga iyo furahaaga si aad u gasho portalka.'
    : 'Buuxi faahfaahintaada si aad u hesho akoon.';
}
tabIn.addEventListener('click', () => show('in'));
tabUp.addEventListener('click', () => show('up'));

/* --------------------------------------------------------------- helpers */
const say = (el, text, ok) => {
  el.textContent = text;
  el.className = 'p-msg on ' + (ok ? 'p-msg-ok' : 'p-msg-bad');
};

const busy = (btn, on, labelBusy, label) => {
  btn.disabled = on;
  btn.textContent = on ? labelBusy : label;
};

/* --------------------------------------------------------------- sign in */
paneIn.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('in-msg');
  const btn = $('in-btn');
  const email = $('in-email').value.trim();
  const pw = $('in-pw').value;

  if (!email || !pw) {
    say(msg, 'Fadlan geli iimaylka iyo furaha.', false);
    return;
  }

  busy(btn, true, 'Waa la galayaa…', 'Soo gal');
  try {
    await signIn(email, pw);
    location.href = destination();
  } catch (error) {
    console.error('[fiqi] sign-in failed:', error);
    say(msg, authMessage(error), false);
    busy(btn, false, '', 'Soo gal');
  }
});

/* --------------------------------------------------------------- sign up */
paneUp.addEventListener('submit', async (e) => {
  e.preventDefault();
  const msg = $('up-msg');
  const btn = $('up-btn');
  const name = $('up-name').value.trim();
  const email = $('up-email').value.trim();
  const phone = $('up-phone').value.trim();
  const pw = $('up-pw').value;

  if (name.length < 2) { say(msg, 'Fadlan geli magacaaga oo dhan.', false); $('up-name').focus(); return; }
  if (!email)          { say(msg, 'Fadlan geli iimaylkaaga.', false); $('up-email').focus(); return; }
  if (pw.length < 8)   { say(msg, 'Furahu waa inuu ugu yaraan 8 xaraf ahaadaa.', false); $('up-pw').focus(); return; }

  busy(btn, true, 'Waa la diiwaan gelinayaa…', 'Iska diiwaan geli');
  try {
    await signUp(email, pw, name, phone);
    // With email confirmation on, there is no session yet; with it off there is.
    const profile = await currentProfile();
    if (profile) {
      location.href = destination();
      return;
    }
    say(msg, 'Akoonkaaga waa la sameeyay. Hubi iimaylkaaga si aad u xaqiijiso, ka dibna soo gal.', true);
    busy(btn, false, '', 'Iska diiwaan geli');
  } catch (error) {
    console.error('[fiqi] sign-up failed:', error);
    say(msg, authMessage(error), false);
    busy(btn, false, '', 'Iska diiwaan geli');
  }
});
