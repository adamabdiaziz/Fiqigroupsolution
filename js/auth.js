/**
 * Fiqi Group — session and role handling, shared by every portal page.
 *
 * The role returned here drives what the UI offers, but it is never what
 * secures anything: every table has Row Level Security policies that check
 * the role again in the database. Hiding a button is a courtesy, not a lock.
 */
import { supabase } from './supabase-client.js';

export const ROLE_LABEL = {
  maamule: 'Maamule',
  xisaabiye: 'Xisaabiye',
  guddi: 'Xubin guddi',
  xubin: 'Xubin',
};

export const ROLE_BLURB = {
  maamule: 'Maamulaha guud',
  xisaabiye: 'Diiwaan geliyaha lacagta',
  guddi: 'Ansixiyaha kharashyada',
  xubin: 'Xubin bulsho',
};

/** The signed-in user's profile row, or null. Cached for the page's life. */
let cached;

export async function currentProfile() {
  if (cached !== undefined) return cached;
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return (cached = null);

  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, phone, role, is_active')
    .eq('id', session.user.id)
    .maybeSingle();

  if (error) {
    console.error('[fiqi] could not load the profile:', error);
    return (cached = null);
  }
  return (cached = data && data.is_active ? data : null);
}

export function clearProfileCache() {
  cached = undefined;
}

/**
 * Send anyone who is not signed in (or lacks the role) to the login page.
 * Returns the profile when access is allowed.
 */
export async function requireAuth(roles) {
  const profile = await currentProfile();
  if (!profile) {
    const back = encodeURIComponent(location.pathname.split('/').pop() + location.search);
    location.replace(`soo-gal.html?ku-noqo=${back}`);
    return null;
  }
  if (roles && roles.length && !roles.includes(profile.role)) {
    document.body.innerHTML =
      '<div style="max-width:560px;margin:18vh auto;padding:0 24px;text-align:center;font:15px/1.7 system-ui">' +
      '<h1 style="font-size:26px;margin-bottom:12px">Ogolaansho kuma filna</h1>' +
      '<p style="color:#64756c">Boggan waxaa geli kara doorar gaar ah oo keliya. ' +
      'Haddii aad u malaynayso inay tani qalad tahay, la xiriir maamulaha.</p>' +
      '<p style="margin-top:22px"><a href="maamulka.html" style="color:#2f5a4b;font-weight:600">&larr; Ku noqo guudmarka</a></p></div>';
    return null;
  }
  return profile;
}

export async function signIn(email, password) {
  clearProfileCache();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email, password, fullName, phone) {
  clearProfileCache();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { full_name: fullName, phone: phone || null } },
  });
  if (error) throw error;
}

export async function signOut() {
  await supabase.auth.signOut();
  clearProfileCache();
  location.href = 'index.html';
}

/** Somali message for the auth errors a visitor can actually hit. */
export function authMessage(error) {
  const raw = (error?.message || '').toLowerCase();
  if (raw.includes('invalid login')) return 'Iimaylka ama furaha waa khaldan yahay.';
  if (raw.includes('email not confirmed')) return 'Iimaylkaaga weli lama xaqiijin. Fadlan hubi sanduuqaaga iimaylka.';
  if (raw.includes('already registered') || raw.includes('already been registered')) return 'Iimaylkan hore ayaa loo diiwaan geliyay. Isku day inaad soo gasho.';
  if (raw.includes('password') && raw.includes('6')) return 'Furahu waa inuu ugu yaraan 6 xaraf ahaadaa.';
  if (raw.includes('weak password')) return 'Furahu aad buu u fudud yahay. Isticmaal mid ka adag.';
  if (raw.includes('rate limit') || raw.includes('too many')) return 'Isku dayo badan. Fadlan sug daqiiqado yar.';
  if (raw.includes('invalid') && raw.includes('email')) return 'Iimaylku sax ma aha.';
  return 'Khalad baa dhacay. Fadlan isku day mar kale.';
}

/** Render the signed-in person into a .who element, with a sign-out action. */
export function renderWho(el, profile) {
  if (!el || !profile) return;
  const initials = profile.full_name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  el.innerHTML = '';
  const txt = document.createElement('div');
  const nm = document.createElement('div');
  nm.className = 'nm';
  nm.textContent = profile.full_name;
  const rl = document.createElement('div');
  rl.className = 'rl';
  rl.textContent = ROLE_LABEL[profile.role] || profile.role;
  txt.append(nm, rl);

  const av = document.createElement('div');
  av.className = 'avatar';
  av.textContent = initials || '?';

  el.append(txt, av);
}

/** Format money the way every table and tile should show it. */
export function money(amount, currency = 'USD') {
  const n = Number(amount || 0);
  // A negative amount reads −$585.00, not $-585.00.
  const sign = n < 0 ? '−' : '';
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === 'SOS' ? `${sign}${s} SOS` : `${sign}$${s}`;
}

/** Somali long date from an ISO yyyy-mm-dd. */
const MONTHS = ['Jannaayo', 'Febraayo', 'Maarso', 'Abriil', 'Maajo', 'Juun',
  'Luuliyo', 'Agoosto', 'Sebtembar', 'Oktoobar', 'Nofembar', 'Diseembar'];

export function soDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return String(iso);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
