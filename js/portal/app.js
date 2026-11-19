/**
 * Fiqi Xirsi portal — boot, navigation and routing.
 *
 * The sidebar is grouped by job (money, people, community services,
 * administration) and filtered by role: a member sees a short personal
 * portal, not a wall of locked tabs. Badges show what is waiting.
 */
import { h, icon, closeDrawer, toast, initials } from './ui.js';
import { supabase, me, can, loadAll, store, ROLE, pendingExpenses, newMessages, pendingWells } from './data.js';
import * as M from './views-money.js';
import * as O from './views-ops.js';

/* ------------------------------------------------------------- the map */

const NAV = [
  { items: [
    { id: 'guudmar', label: 'Guudmar', icon: 'home', view: M.overview },
    { id: 'sugaya', label: 'Sugaya', icon: 'inbox', view: O.inbox, show: can.staff, badge: () => pendingExpenses().length + newMessages().length + pendingWells().length },
  ] },
  { label: 'Lacagta', items: [
    { id: 'ololeyaasha', label: 'Ololeyaasha', icon: 'flag', view: M.campaigns, show: can.staff },
    { id: 'tabaruca', label: 'Tabaruca', icon: 'heart', view: M.contributions },
    { id: 'kharashyada', label: 'Kharashyada', icon: 'receipt', view: M.expenses, show: can.staff, badge: () => pendingExpenses().length },
    { id: 'sanduuqyada', label: 'Sanduuqyada', icon: 'wallet', view: M.funds, show: can.staff },
  ] },
  { label: 'Dadka', show: can.staff, items: [
    { id: 'bixiyayaasha', label: 'Bixiyayaasha', icon: 'people', view: O.donors, show: can.staff },
    { id: 'ka-faaiidaystayaal', label: 'Ka faa’iidaystayaal', icon: 'user', view: O.beneficiaries, show: can.staff },
  ] },
  { label: 'Adeegyada bulshada', show: can.staff, items: [
    { id: 'ceelasha', label: 'Diiwaanka Ceelasha', icon: 'water', view: O.wells, show: can.staff, badge: () => pendingWells().length },
    { id: 'fariimaha', label: 'Fariimaha', icon: 'mail', view: O.messages, show: can.staff, badge: () => newMessages().length },
  ] },
  { label: 'Maamulka', show: can.staff, items: [
    { id: 'warbixino', label: 'Warbixino', icon: 'report', view: M.reports, show: can.staff },
    { id: 'dhaqdhaqaaqa', label: 'Dhaqdhaqaaqa', icon: 'pulse', view: O.activity, show: can.staff },
    { id: 'isticmaalayaasha', label: 'Isticmaalayaasha', icon: 'people', view: O.users, show: can.admin },
  ] },
  { label: 'Akoonka', items: [
    { id: 'dejinta', label: 'Dejinta', icon: 'gear', view: O.settings },
    { id: 'caawimaad', label: 'Caawimaad', icon: 'help', view: O.help },
    { id: 'public', label: 'Bogga dadweynaha', icon: 'globe', href: 'index.html' },
  ] },
];

const visible = (x) => !x.show || x.show();
const allItems = () => NAV.filter(visible).flatMap((g) => g.items.filter(visible));

/* ---------------------------------------------------------- navigation */

function renderNav(current) {
  const nav = document.getElementById('sideNav');
  nav.replaceChildren(...NAV.filter(visible).map((g) => {
    const items = g.items.filter(visible);
    if (!items.length) return null;
    return h('div', { class: 'side-group' },
      g.label ? h('div', { class: 'side-label', text: g.label }) : null,
      items.map((it) => {
        const n = it.badge ? it.badge() : 0;
        return h('a', {
          class: 'side-link',
          href: it.href || `#${it.id}`,
          target: it.href ? '_blank' : null,
          'aria-current': it.id === current ? 'page' : null,
        }, icon(it.icon), h('span', { text: it.label }),
          it.href ? icon('ext', 14) : h('span', { class: 'side-count', hidden: !n, text: String(n) }));
      }));
  }).filter(Boolean));
}

let current = 'guudmar';
let lastView = null;

const ctx = {
  go(id) { location.hash = id; },
  async refresh() { await loadAll(); render(); },
  async refreshQuiet() { await loadAll(); renderNav(current); },
  rerender() { render(); },
  /** Re-render, but keep the cursor in whatever search box was in use. */
  rerenderSoft() {
    const a = document.activeElement;
    const ph = a?.placeholder;
    const pos = a?.selectionStart;
    render();
    if (ph) {
      const again = [...document.querySelectorAll('#page input')].find((i) => i.placeholder === ph);
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch { /* not a text input */ } }
    }
  },
};

function render() {
  const id = location.hash.replace('#', '') || 'guudmar';
  const item = allItems().find((x) => x.id === id && x.view) || allItems()[0];
  current = item.id;
  renderNav(current);
  document.getElementById('crumb').textContent = item.label;
  document.title = `${item.label} — Fiqi Xirsi`;

  let v;
  try {
    v = item.view(ctx);
  } catch (error) {
    console.error('[fiqi] view failed:', error);
    v = { title: item.label, sub: '', actions: [], body: h('p', { class: 'err', text: 'Boggan wuu fashilmay. Cusboonaysii bogga; haddii ay sii socoto, la xiriir maamulaha.' }) };
  }

  const page = document.getElementById('page');
  page.replaceChildren(
    h('div', { class: 'page-head' },
      h('div', {}, h('h1', { text: v.title }), v.sub ? h('p', { text: v.sub }) : null),
      h('div', { style: 'display:flex;gap:8px;flex-wrap:wrap' }, v.actions || [])),
    v.body);
  document.getElementById('topAct').replaceChildren();
  if (lastView !== current) { window.scrollTo(0, 0); lastView = current; }
  closeSide();
}

/* --------------------------------------------------------------- mobile */

const side = () => document.getElementById('side');
function closeSide() {
  side().classList.remove('on');
  document.getElementById('menuBtn').setAttribute('aria-expanded', 'false');
}
document.getElementById('menuBtn').addEventListener('click', () => {
  const on = side().classList.toggle('on');
  document.getElementById('menuBtn').setAttribute('aria-expanded', String(on));
});
document.addEventListener('click', (e) => {
  if (side().classList.contains('on') && !side().contains(e.target) && e.target.id !== 'menuBtn' && !e.target.closest('#menuBtn')) closeSide();
});

window.addEventListener('hashchange', () => { closeDrawer(); render(); });

document.getElementById('signOut').addEventListener('click', async () => {
  await supabase.auth.signOut();
  location.href = 'soo-gal.html';
});

/* ----------------------------------------------------------------- boot */

function deny(title, text) {
  document.body.replaceChildren(h('div', { style: 'max-width:520px;margin:16vh auto;padding:0 24px;text-align:center;font-family:inherit' },
    h('img', { src: 'assets/img/logo.jpg', alt: '', width: 56, height: 56, style: 'border-radius:12px;margin-bottom:18px' }),
    h('h1', { style: 'font-size:26px', text: title }),
    h('p', { style: 'color:#6d7871;margin-top:10px;line-height:1.6', text }),
    h('p', { style: 'margin-top:22px;display:flex;gap:10px;justify-content:center' },
      h('a', { class: 'b b-sec', href: 'index.html', text: 'Bogga hore' }),
      h('button', { class: 'b b-pri', type: 'button', text: 'Ka bax', on: { click: async () => { await supabase.auth.signOut(); location.href = 'soo-gal.html'; } } }))));
}

(async () => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    location.replace(`soo-gal.html?ku-noqo=${encodeURIComponent('maamulka.html' + location.hash)}`);
    return;
  }

  // Anyone with 2FA turned on must finish the code step before entering.
  const aal = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (aal.data && aal.data.nextLevel === 'aal2' && aal.data.currentLevel !== 'aal2') {
    location.replace(`soo-gal.html?2fa=1&ku-noqo=${encodeURIComponent('maamulka.html' + location.hash)}`);
    return;
  }

  const { data: profile, error } = await supabase.from('profiles')
    .select('id, full_name, phone, role, is_active').eq('id', session.user.id).maybeSingle();
  if (error || !profile) { deny('Akoonka lama helin', 'Akoonkaaga xogtiisa lama soo dejin karin. Isku day mar kale, ama la xiriir maamulaha.'); return; }
  if (!profile.is_active) { deny('Akoonkaaga waa la joojiyay', 'Maamulaha ayaa joojiyay akoonkan. Haddii aad u malaynayso inay khalad tahay, la xiriir isaga.'); return; }

  me.profile = profile;
  document.getElementById('meName').textContent = profile.full_name;
  document.getElementById('meRole').textContent = ROLE[profile.role]?.label || profile.role;
  document.getElementById('meAv').textContent = initials(profile.full_name);

  try {
    await loadAll();
  } catch (e) {
    console.error(e);
    toast('Xogta qaar lama soo dejin karin');
  }
  render();

  // Keep badges honest if the tab is left open.
  setInterval(async () => {
    if (document.hidden || document.getElementById('drawer').classList.contains('on')) return;
    try { await loadAll(); renderNav(current); } catch { /* offline; try again next tick */ }
  }, 90_000);
})();
