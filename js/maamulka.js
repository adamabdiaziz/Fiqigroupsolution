/**
 * Fiqi Xirsi — portal dashboard.
 *
 * One page, several views. What a given role may do is decided by the Row
 * Level Security policies in the database; this file only decides what to
 * offer, so a hidden button is convenience, never protection. Every write
 * here can still be refused by Postgres, and that refusal is shown as-is.
 */
import { supabase } from './supabase-client.js';
import { requireAuth, renderWho, signOut, money, soDate, ROLE_LABEL, ROLE_BLURB } from './auth.js';

const $ = (id) => document.getElementById(id);
const views = $('views');
const toast = (m) => (window.fxToast ? window.fxToast(m) : undefined);

const FUNDS = ['Guud', 'Zakada', 'Sadaqo', 'Gaar'];
const ZAKAT_CATEGORIES = [
  'Fuqaraa', 'Masaakiin', 'Caamiliin', 'Muallafatu quluubuhum',
  'Riqaab', 'Gaarimiin', 'Fii sabiilillaah', 'Ibnu sabiil',
];
const METHODS = ['EVC Plus', 'Zaad', 'Sahal', 'eDahab', 'Dahabshiil', 'Taaj', 'Amal', 'Bangi', 'Lacag caddaan', 'Kale'];
const CATEGORIES = ['Biyo', 'Caafimaad', 'Waxbarasho', 'Masaajid', 'Agoon iyo Carmal', 'Abaar', 'Nabad', 'Aas iyo Duco', 'Dhisme', 'Kale'];

const EXPENSE_PILL = {
  'qabyo': 'pill-mute',
  'la gudbiyay': 'pill-warn',
  'la ansixiyay': 'pill-ok',
  'la diiday': 'pill-neg',
};
const CONTRIB_PILL = { 'la helay': 'pill-ok', 'ballanqaad': 'pill-warn', 'la joojiyay': 'pill-neg' };

let me = null;
const can = {
  record: () => ['maamule', 'xisaabiye'].includes(me.role),
  approve: () => ['maamule', 'guddi'].includes(me.role),
  staff: () => ['maamule', 'xisaabiye', 'guddi'].includes(me.role),
  admin: () => me.role === 'maamule',
};

/* --------------------------------------------------------------- helpers */

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};

/** Build a <select>; values are plain strings. */
const select = (id, options, { value, blank } = {}) => {
  const s = el('select', { id, className: 'p-select' });
  if (blank !== undefined) s.append(new Option(blank, ''));
  for (const o of options) s.append(new Option(o, o));
  if (value) s.value = value;
  return s;
};

const field = (labelText, control, hint) =>
  el('div', { className: 'p-field' },
    el('label', { htmlFor: control.id, textContent: labelText }),
    control,
    hint ? el('span', { className: 'hint', textContent: hint }) : null);

const pill = (text, cls) => el('span', { className: 'p-pill ' + cls, textContent: text });

const empty = (text) => el('div', { className: 'p-empty' }, el('p', { textContent: text }));

/** Turn a Postgres/PostgREST error into something a treasurer can act on. */
function dbMessage(error) {
  const m = error?.message || '';
  if (/Sanduuqa .* kuma filna/.test(m)) return m;           // our own Somali message
  if (m.includes('expenses_zakat_category_required'))
    return 'Kharashka zakada waa inuu leeyahay qaybta zakada ee uu ku baxayo.';
  if (m.includes('Qofka kharashka diiwaan geliyay'))
    return 'Qofka kharashka diiwaan geliyay ma ansixin karo isagu — waa inuu ansixiyo xubin guddi kale.';
  if (m.includes('Doorka iyo xaaladda'))
    return 'Doorarka waxaa bedeli kara maamulaha oo keliya.';
  if (m.includes('row-level security'))
    return 'Ogolaanshahaagu kuma filna hawshan.';
  if (m.includes('duplicate key') && m.includes('slug'))
    return 'Ololahan magaciisu hore ayuu u jiray. Dooro mid kale.';
  return m || 'Khalad baa dhacay. Isku day mar kale.';
}

async function run(promise, okMessage) {
  const { data, error } = await promise;
  if (error) { console.error('[fiqi]', error); throw new Error(dbMessage(error)); }
  if (okMessage) toast(okMessage);
  return data;
}

/* ----------------------------------------------------------------- modal */

const modal = $('modal');
const modalBox = $('modalBox');

function openModal(title, body, onSubmit, submitLabel = 'Kaydi') {
  modalBox.replaceChildren();
  const msg = el('p', { className: 'p-msg' });
  const btn = el('button', { className: 'p-btn p-btn-primary', textContent: submitLabel, type: 'submit' });

  const form = el('form', { className: 'p-grid', style: 'display:grid; gap:16px' },
    body,
    msg,
    el('div', { className: 'p-row p-row-end', style: 'margin-top:4px' },
      el('button', { className: 'p-btn p-btn-quiet', textContent: 'Jooji', type: 'button',
        onclick: closeModal }),
      btn));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    btn.disabled = true;
    const label = btn.textContent;
    btn.textContent = 'Waa la kaydinayaa…';
    try {
      await onSubmit();
      closeModal();
    } catch (error) {
      msg.textContent = '⚠ ' + error.message;
      msg.className = 'p-msg on p-msg-bad';
      btn.disabled = false;
      btn.textContent = label;
    }
  });

  modalBox.append(el('h3', { style: 'font-size:21px; margin-bottom:6px', textContent: title }), form);
  modal.hidden = false;
  setTimeout(() => modalBox.querySelector('input,select,textarea')?.focus(), 30);
}

function closeModal() { modal.hidden = true; modalBox.replaceChildren(); }
modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

/* ------------------------------------------------------------- data load */

const state = { campaigns: [], contributions: [], expenses: [], beneficiaries: [], profiles: [] };

async function loadAll() {
  const [campaigns, contributions, expenses] = await Promise.all([
    supabase.from('campaigns').select('*').order('created_at', { ascending: false }),
    supabase.from('contributions').select('*').order('received_on', { ascending: false }).limit(500),
    supabase.from('expenses').select('*').order('spent_on', { ascending: false }).limit(500),
  ]);
  state.campaigns = campaigns.data || [];
  state.contributions = contributions.data || [];
  state.expenses = expenses.data || [];

  if (can.staff()) {
    const b = await supabase.from('beneficiaries').select('*').order('created_at', { ascending: false }).limit(500);
    state.beneficiaries = b.data || [];
  }
  if (can.admin()) {
    const p = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
    state.profiles = p.data || [];
  }

  const pending = state.expenses.filter((e) => e.status === 'la gudbiyay').length;
  const dot = $('pendingDot');
  dot.style.display = pending ? '' : 'none';
  dot.textContent = String(pending);
}

const campaignName = (id) => state.campaigns.find((c) => c.id === id)?.title || '—';
const personName = (id) => state.profiles.find((p) => p.id === id)?.full_name || '—';

const sum = (rows, pick = (r) => r.amount) => rows.reduce((t, r) => t + Number(pick(r) || 0), 0);

/* ----------------------------------------------------------------- views */

function viewGuudmar() {
  const received = state.contributions.filter((c) => c.status === 'la helay');
  const pledged = state.contributions.filter((c) => c.status === 'ballanqaad');
  const approved = state.expenses.filter((e) => e.status === 'la ansixiyay');
  const waiting = state.expenses.filter((e) => e.status === 'la gudbiyay');

  const raised = sum(received);
  const spent = sum(approved);

  const tiles = el('div', { className: 'stat-row' },
    el('div', { className: 'stat stat-green' },
      el('div', { className: 'k', textContent: 'Wadarta la ururiyay' }),
      el('div', { className: 'v', textContent: money(raised) }),
      el('div', { className: 's', textContent: `${received.length} tabaruc` })),
    el('div', { className: 'stat' },
      el('div', { className: 'k', textContent: 'Wadarta la bixiyay' }),
      el('div', { className: 'v', textContent: money(spent) }),
      el('div', { className: 's', textContent: `${approved.length} kharash oo la ansixiyay` })),
    el('div', { className: 'stat stat-green' },
      el('div', { className: 'k', textContent: 'Haraaga' }),
      el('div', { className: 'v', textContent: money(raised - spent) }),
      el('div', { className: 's', textContent: 'Lacagta weli hartay' })),
    el('div', { className: waiting.length ? 'stat stat-warn' : 'stat' },
      el('div', { className: 'k', textContent: 'Sugaya ansixin' }),
      el('div', { className: 'v', textContent: String(waiting.length) }),
      el('div', { className: 's', textContent: pledged.length ? `${money(sum(pledged))} ballanqaad ah` : 'Wax sugaya ma jiro' })));

  // Per-fund breakdown — the zakat separation made visible.
  const fundRows = FUNDS.map((f) => {
    const r = sum(received.filter((c) => c.fund === f));
    const s = sum(approved.filter((e) => e.fund === f));
    return { fund: f, raised: r, spent: s, balance: r - s };
  }).filter((r) => r.raised || r.spent);

  const funds = el('div', { className: 'p-card p-section' },
    el('div', { className: 'p-card-head' },
      el('div', {},
        el('h3', { textContent: 'Sanduuqyada' }),
        el('p', { textContent: 'Zakada waa ka gooni lacagta guud — lamana isku dari karo.' }))),
    fundRows.length
      ? el('div', { className: 'p-table-wrap' },
          el('table', { className: 'p-table' },
            el('thead', {}, el('tr', {},
              el('th', { textContent: 'Sanduuq' }),
              el('th', { className: 'ta-end', textContent: 'La ururiyay' }),
              el('th', { className: 'ta-end', textContent: 'La bixiyay' }),
              el('th', { className: 'ta-end', textContent: 'Haraaga' }))),
            el('tbody', {}, fundRows.map((r) =>
              el('tr', {},
                el('td', {}, pill(r.fund, r.fund === 'Zakada' ? 'pill-info' : 'pill-mute')),
                el('td', { className: 'ta-end money', textContent: money(r.raised) }),
                el('td', { className: 'ta-end money', textContent: money(r.spent) }),
                el('td', { className: 'ta-end money ' + (r.balance ? 'money-pos' : ''), textContent: money(r.balance) }))))))
      : empty('Wali lacag lama diiwaan gelin.'));

  const recent = el('div', { className: 'p-card p-section' },
    el('div', { className: 'p-card-head' },
      el('div', {}, el('h3', { textContent: 'Dhaqdhaqaaqa ugu dambeeyay' }))),
    state.expenses.length || state.contributions.length
      ? el('div', { className: 'p-table-wrap' },
          el('table', { className: 'p-table' },
            el('thead', {}, el('tr', {},
              el('th', { textContent: 'Taariikh' }),
              el('th', { textContent: 'Nooc' }),
              el('th', { textContent: 'Faahfaahin' }),
              el('th', { className: 'ta-end', textContent: 'Qiime' }))),
            el('tbody', {}, [
              ...state.contributions.slice(0, 6).map((c) => ({ d: c.received_on, t: 'Tabaruc', n: c.is_anonymous ? 'Qarsoodi' : c.donor_name, a: c.amount, cur: c.currency, pos: true })),
              ...state.expenses.slice(0, 6).map((e) => ({ d: e.spent_on, t: 'Kharash', n: e.title, a: e.amount, cur: e.currency, pos: false })),
            ].sort((a, b) => String(b.d).localeCompare(String(a.d))).slice(0, 8).map((r) =>
              el('tr', {},
                el('td', { className: 'nowrap', textContent: soDate(r.d) }),
                el('td', {}, pill(r.t, r.pos ? 'pill-ok' : 'pill-mute')),
                el('td', { textContent: r.n }),
                el('td', { className: 'ta-end money ' + (r.pos ? 'money-pos' : ''), textContent: (r.pos ? '+' : '−') + money(r.a, r.cur).replace('$', '$') }))))))
      : empty('Wax dhaqdhaqaaq ah weli ma jiro.'));

  return el('div', {}, tiles, funds, recent);
}

function campaignSelect(id) {
  const s = el('select', { id, className: 'p-select' });
  for (const c of state.campaigns) s.append(new Option(c.title, c.id));
  return s;
}

function viewOloleyaal() {
  const head = el('div', { className: 'p-spread', style: 'margin-bottom:18px' },
    el('p', { className: 'p-muted', textContent: `${state.campaigns.length} olole` }),
    can.record()
      ? el('button', { className: 'p-btn p-btn-primary', textContent: '+ Olole cusub', onclick: formCampaign })
      : null);

  if (!state.campaigns.length) return el('div', {}, head, el('div', { className: 'p-card' }, empty('Wali olole lama abuurin.')));

  const cards = el('div', { style: 'display:grid; grid-template-columns:repeat(auto-fill,minmax(320px,1fr)); gap:18px' },
    state.campaigns.map((c) => {
      const raised = sum(state.contributions.filter((x) => x.campaign_id === c.id && x.status === 'la helay'));
      const spent = sum(state.expenses.filter((x) => x.campaign_id === c.id && x.status === 'la ansixiyay'));
      const pct = c.goal_amount ? Math.min(100, (raised / Number(c.goal_amount)) * 100) : 0;

      return el('article', { className: 'p-card p-card-hover' },
        el('div', { className: 'p-spread', style: 'margin-bottom:10px' },
          pill(c.status === 'furan' ? 'Furan' : c.status === 'xiran' ? 'Xiran' : 'Qabyo',
               c.status === 'furan' ? 'pill-ok' : c.status === 'xiran' ? 'pill-mute' : 'pill-warn'),
          c.is_published ? pill('La daabacay', 'pill-info') : pill('Lama daabicin', 'pill-mute')),
        el('h3', { style: 'font-size:19px; line-height:1.3', textContent: c.title }),
        el('p', { className: 'p-muted p-small', style: 'margin-top:4px', textContent: [c.category, c.location].filter(Boolean).join(' · ') }),
        c.goal_amount
          ? el('div', { style: 'margin-top:16px' },
              el('div', { className: 'p-progress' }, el('i', { style: `width:${pct}%` })),
              el('div', { className: 'p-progress-lab' },
                el('span', {}, el('b', { textContent: money(raised, c.currency) }), ' / ' + money(c.goal_amount, c.currency)),
                el('span', { textContent: Math.round(pct) + '%' })))
          : el('p', { style: 'margin-top:16px' }, el('b', { className: 'money', textContent: money(raised, c.currency) }), ' la ururiyay'),
        el('div', { className: 'p-row', style: 'margin-top:14px; gap:18px; font-size:13.5px' },
          el('span', { className: 'p-muted' }, 'La bixiyay: ', el('b', { className: 'money', textContent: money(spent, c.currency) })),
          el('span', { className: 'p-muted' }, 'Haraaga: ', el('b', { className: 'money', textContent: money(raised - spent, c.currency) }))),
        campaignActions(c));
    }));

  return el('div', {}, head, cards);
}

/** Share, edit and lifecycle controls for one campaign. */
function campaignActions(c) {
  const row = el('div', { className: 'p-row', style: 'margin-top:16px; gap:7px' });
  const shareUrl = `${location.origin}${location.pathname.replace(/maamulka\.html$/, '')}olole.html?olole=${encodeURIComponent(c.slug)}`;

  if (c.is_published) {
    row.append(
      el('a', {
        className: 'p-btn p-btn-quiet p-btn-sm', href: shareUrl, target: '_blank', rel: 'noopener',
        textContent: 'Fiiri bogga',
      }),
      el('button', {
        className: 'p-btn p-btn-quiet p-btn-sm', type: 'button', textContent: 'Koobi xiriirka',
        onclick: async (e) => {
          try {
            await navigator.clipboard.writeText(shareUrl);
            const b = e.currentTarget;
            b.textContent = '✓ La koobiyeeyay';
            toast('Xiriirka waa la koobiyeeyay');
            setTimeout(() => { b.textContent = 'Koobi xiriirka'; }, 2000);
          } catch { alertNote('Koobiga ma suurtoobin. Xiriirka waa: ' + shareUrl); }
        },
      }));
  }

  if (can.record()) {
    row.append(el('button', { className: 'p-btn p-btn-quiet p-btn-sm', textContent: 'Wax ka bedel', onclick: () => formCampaign(c) }));

    if (c.status === 'xiran') {
      row.append(el('button', {
        className: 'p-btn p-btn-quiet p-btn-sm', textContent: 'Dib u fur',
        onclick: () => lifecycle(c, 'furan'),
      }));
    } else {
      row.append(
        el('button', { className: 'p-btn p-btn-quiet p-btn-sm', textContent: 'Kordhi muddada', onclick: () => extendCampaign(c) }),
        el('button', { className: 'p-btn p-btn-danger p-btn-sm', textContent: 'Xir ololaha', onclick: () => closeCampaign(c) }));
    }
  }
  return row;
}

async function lifecycle(c, status) {
  try {
    await run(supabase.from('campaigns').update({ status }).eq('id', c.id),
      status === 'furan' ? 'Ololaha waa la dib u furay' : 'Waa la cusboonaysiiyay');
    await refresh();
  } catch (error) { alertNote(error.message); }
}

/** Push the end date out, or set one for the first time. */
function extendCampaign(c) {
  const base = c.ends_on && c.ends_on > new Date().toISOString().slice(0, 10)
    ? c.ends_on : new Date().toISOString().slice(0, 10);
  const plus = (days) => {
    const d = new Date(base + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  };
  const date = el('input', { id: 'x-date', className: 'p-input', type: 'date', value: plus(30) });

  const quick = el('div', { className: 'p-row', style: 'gap:7px' },
    [7, 14, 30, 60, 90].map((d) =>
      el('button', {
        className: 'p-btn p-btn-quiet p-btn-sm', type: 'button', textContent: `+${d} maalmood`,
        onclick: () => { date.value = plus(d); },
      })));

  openModal('Kordhi muddada', el('div', { style: 'display:grid; gap:16px' },
    el('p', { className: 'p-muted p-small', textContent: c.ends_on ? `Hadda wuxuu dhammaanayaa ${soDate(c.ends_on)}.` : 'Ololahan weli taariikh dhammaad ma laha.' }),
    quick,
    field('Taariikhda cusub ee dhammaadka', date)), async () => {
    if (!date.value) throw new Error('Fadlan dooro taariikh.');
    await run(supabase.from('campaigns').update({ ends_on: date.value, status: 'furan' }).eq('id', c.id), 'Muddada waa la kordhiyay');
    await refresh();
  }, 'Kordhi');
}

/** Closing is public: the note shown here appears on the campaign page. */
function closeCampaign(c) {
  const note = el('textarea', { id: 'x-note', className: 'p-textarea', maxLength: 1000,
    placeholder: 'Tusaale: Yoolkii waa la gaaray, ceelkana waa la dayactiray.' });
  openModal('Xir ololaha', el('div', { style: 'display:grid; gap:16px' },
    el('p', { className: 'p-note', textContent: 'Markaad xirto, tabaruc cusub lama sugayo. Qoraalkan hoose waxaa arka dadweynaha bogga ololaha.' }),
    field('Natiijada / sababta', note)), async () => {
    await run(supabase.from('campaigns').update({
      status: 'xiran',
      closed_note: note.value.trim() || null,
    }).eq('id', c.id), 'Ololaha waa la xiray');
    await refresh();
  }, 'Xir');
}

function formCampaign(existing) {
  const edit = existing && existing.id;
  const title = el('input', { id: 'c-title', className: 'p-input', type: 'text', maxLength: 200, required: true, value: edit ? existing.title : '' });
  const slug = el('input', { id: 'c-slug', className: 'p-input', type: 'text', maxLength: 120, required: true, value: edit ? existing.slug : '' });
  const cat = select('c-cat', CATEGORIES, { value: edit ? existing.category : 'Kale' });
  const status = el('select', { id: 'c-status', className: 'p-select' });
  for (const [v, l] of [['qabyo', 'Qabyo'], ['furan', 'Furan'], ['xiran', 'Xiran']]) status.append(new Option(l, v));
  if (edit) status.value = existing.status;
  const goal = el('input', { id: 'c-goal', className: 'p-input', type: 'number', min: '0', step: '0.01', value: edit && existing.goal_amount ? existing.goal_amount : '' });
  const cur = select('c-cur', ['USD', 'SOS'], { value: edit ? existing.currency : 'USD' });
  const loc = el('input', { id: 'c-loc', className: 'p-input', type: 'text', maxLength: 200, value: edit && existing.location ? existing.location : '' });
  const organiser = el('input', { id: 'c-org', className: 'p-input', type: 'text', maxLength: 160, value: edit && existing.organiser ? existing.organiser : '' });
  const starts = el('input', { id: 'c-starts', className: 'p-input', type: 'date', value: edit && existing.starts_on ? existing.starts_on : new Date().toISOString().slice(0, 10) });
  const ends = el('input', { id: 'c-ends', className: 'p-input', type: 'date', value: edit && existing.ends_on ? existing.ends_on : '' });
  const cover = el('input', { id: 'c-cover', className: 'p-input', type: 'url', maxLength: 500, value: edit && existing.cover_url ? existing.cover_url : '' });
  const summary = el('textarea', { id: 'c-sum', className: 'p-textarea', maxLength: 500, value: edit && existing.summary ? existing.summary : '' });
  const description = el('textarea', { id: 'c-desc', className: 'p-textarea', maxLength: 8000, style: 'min-height:150px', value: edit && existing.description ? existing.description : '' });
  const pub = el('input', { id: 'c-pub', type: 'checkbox', checked: edit ? existing.is_published : false, style: 'width:18px;height:18px;accent-color:#0a6e50' });

  // Keep the slug in step with the title until the user edits it themselves.
  let slugTouched = edit;
  slug.addEventListener('input', () => { slugTouched = true; });
  title.addEventListener('input', () => {
    if (slugTouched) return;
    slug.value = title.value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  });

  const body = el('div', { style: 'display:grid; gap:16px' },
    field('Cinwaanka ololaha', title),
    field('Sumadda (URL)', slug, 'Xarfo yar yar iyo jiido oo keliya, tusaale: biyo-buurtinle'),
    el('div', { className: 'p-grid-2' }, field('Qaybta', cat), field('Xaaladda', status)),
    el('div', { className: 'p-grid-2' }, field('Yoolka lacagta', goal, 'Ka tag madhan haddii yool la\'aan'), field('Lacagta', cur)),
    el('div', { className: 'p-grid-2' }, field('Bilaabmay', starts), field('Dhammaanaya', ends, 'Ka tag madhan haddii aan xad lahayn')),
    el('div', { className: 'p-grid-2' }, field('Goobta', loc), field('Mas\'uulka', organiser, 'Magaca qofka/guddiga hagaya')),
    field('Sawirka korka (link)', cover, 'URL sawir oo muuqda bogga ololaha'),
    field('Soo koobid', summary, 'Hal ama labo jumlo — waxay ka muuqataa kaadhka'),
    field('Sheekada buuxda', description, 'Waxa loo baahan yahay, sababta, iyo waxa la qorsheeyay'),
    el('label', { className: 'p-row', style: 'gap:10px; font-size:14.5px; cursor:pointer' }, pub,
      el('span', {}, el('b', { textContent: 'Tus dadweynaha' }),
        el('div', { className: 'p-muted p-small', textContent: 'Ololaha lama arko ilaa tan la calaamadiyo.' }))));

  openModal(edit ? 'Wax ka bedel ololaha' : 'Olole cusub', body, async () => {
    const payload = {
      title: title.value.trim(),
      slug: slug.value.trim(),
      category: cat.value,
      status: status.value,
      goal_amount: goal.value ? Number(goal.value) : null,
      currency: cur.value,
      starts_on: starts.value || null,
      ends_on: ends.value || null,
      location: loc.value.trim() || null,
      organiser: organiser.value.trim() || null,
      cover_url: cover.value.trim() || null,
      summary: summary.value.trim() || null,
      description: description.value.trim() || null,
      is_published: pub.checked,
    };
    if (payload.ends_on && payload.starts_on && payload.ends_on < payload.starts_on) {
      throw new Error('Taariikhda dhammaadku waa inay ka dambayso tan bilowga.');
    }
    if (payload.title.length < 3) throw new Error('Cinwaanku waa inuu ugu yaraan 3 xaraf ahaadaa.');
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(payload.slug)) throw new Error('Sumaddu waa inay ka koobnaato xarfo yar yar, lambaro iyo jiido oo keliya.');

    if (edit) await run(supabase.from('campaigns').update(payload).eq('id', existing.id), 'Ololaha waa la cusboonaysiiyay');
    else await run(supabase.from('campaigns').insert({ ...payload, created_by: me.id }), 'Ololaha waa la abuuray');
    await refresh();
  }, edit ? 'Cusboonaysii' : 'Abuur');
}

function viewTabaruc() {
  const rows = state.contributions;
  const head = el('div', { className: 'p-spread', style: 'margin-bottom:18px' },
    el('p', { className: 'p-muted', textContent: can.staff() ? `${rows.length} tabaruc` : 'Tabarucaada' }),
    can.record() && state.campaigns.length
      ? el('button', { className: 'p-btn p-btn-primary', textContent: '+ Diiwaan geli tabaruc', onclick: () => formContribution() })
      : null);

  if (!rows.length) {
    return el('div', {}, head, el('div', { className: 'p-card' },
      empty(can.staff() ? 'Wali tabaruc lama diiwaan gelin.' : 'Weli tabaruc kuuma diiwaan gashan.')));
  }

  const table = el('div', { className: 'p-table-wrap' },
    el('table', { className: 'p-table' },
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Taariikh' }),
        el('th', { textContent: 'Bixiyaha' }),
        el('th', { textContent: 'Ololaha' }),
        el('th', { textContent: 'Sanduuq' }),
        el('th', { textContent: 'Habka' }),
        el('th', { textContent: 'Xaalad' }),
        el('th', { className: 'ta-end', textContent: 'Qiime' }))),
      el('tbody', {}, rows.map((c) =>
        el('tr', {},
          el('td', { className: 'nowrap', textContent: soDate(c.received_on) }),
          el('td', {}, c.is_anonymous ? el('i', { className: 'p-muted', textContent: 'Qarsoodi' }) : document.createTextNode(c.donor_name)),
          el('td', { textContent: campaignName(c.campaign_id) }),
          el('td', {}, pill(c.fund, c.fund === 'Zakada' ? 'pill-info' : 'pill-mute')),
          el('td', { className: 'p-small p-muted' }, document.createTextNode(c.method), c.reference ? el('div', { className: 'p-small', textContent: c.reference }) : null),
          el('td', {}, pill(c.status, CONTRIB_PILL[c.status] || 'pill-mute')),
          el('td', { className: 'ta-end money money-pos', textContent: money(c.amount, c.currency) }))))));

  return el('div', {}, head, table);
}

function formContribution() {
  const camp = campaignSelect('t-camp');
  const donor = el('input', { id: 't-donor', className: 'p-input', type: 'text', maxLength: 160, required: true });
  const phone = el('input', { id: 't-phone', className: 'p-input', type: 'tel', maxLength: 32 });
  const amount = el('input', { id: 't-amt', className: 'p-input', type: 'number', min: '0.01', step: '0.01', required: true });
  const cur = select('t-cur', ['USD', 'SOS'], { value: 'USD' });
  const fund = select('t-fund', FUNDS, { value: 'Guud' });
  const method = select('t-method', METHODS, { value: 'EVC Plus' });
  const ref = el('input', { id: 't-ref', className: 'p-input', type: 'text', maxLength: 120 });
  const date = el('input', { id: 't-date', className: 'p-input', type: 'date', value: new Date().toISOString().slice(0, 10) });
  const status = el('select', { id: 't-status', className: 'p-select' });
  for (const [v, l] of [['la helay', 'La helay'], ['ballanqaad', 'Ballanqaad'], ['la joojiyay', 'La joojiyay']]) status.append(new Option(l, v));
  const anon = el('input', { id: 't-anon', type: 'checkbox', style: 'width:18px;height:18px;accent-color:#0a6e50' });
  const note = el('textarea', { id: 't-note', className: 'p-textarea', maxLength: 2000 });

  const body = el('div', { style: 'display:grid; gap:16px' },
    field('Ololaha', camp),
    el('div', { className: 'p-grid-2' }, field('Magaca bixiyaha', donor), field('Taleefan', phone)),
    el('div', { className: 'p-grid-2' }, field('Qiimaha', amount), field('Lacagta', cur)),
    el('div', { className: 'p-grid-2' }, field('Sanduuqa', fund, 'Zakada lama isku dari karo lacagta guud'), field('Habka lacag-bixinta', method)),
    el('div', { className: 'p-grid-2' }, field('Tixraaca', ref, 'Lambarka SMS-ka ama rasiidka'), field('Taariikhda', date)),
    field('Xaaladda', status),
    el('label', { className: 'p-row', style: 'gap:10px; font-size:14.5px; cursor:pointer' }, anon,
      el('span', {}, el('b', { textContent: 'Qarsoodi dadweynaha' }),
        el('div', { className: 'p-muted p-small', textContent: 'Magaca lama muujiyo, laakiin wuu ku jiraa diiwaanka.' }))),
    field('Qoraal dheeraad ah', note));

  openModal('Diiwaan geli tabaruc', body, async () => {
    if (!camp.value) throw new Error('Fadlan dooro ololaha.');
    const amt = Number(amount.value);
    if (!(amt > 0)) throw new Error('Qiimuhu waa inuu ka weyn yahay eber.');
    if (donor.value.trim().length < 2) throw new Error('Fadlan geli magaca bixiyaha.');

    await run(supabase.from('contributions').insert({
      campaign_id: camp.value,
      donor_name: donor.value.trim(),
      donor_phone: phone.value.trim() || null,
      amount: amt,
      currency: cur.value,
      fund: fund.value,
      method: method.value,
      reference: ref.value.trim() || null,
      received_on: date.value || new Date().toISOString().slice(0, 10),
      status: status.value,
      is_anonymous: anon.checked,
      note: note.value.trim() || null,
      recorded_by: me.id,
    }), 'Tabaruca waa la diiwaan geliyay');
    await refresh();
  });
}

function viewKharash() {
  const rows = state.expenses;
  const head = el('div', { className: 'p-spread', style: 'margin-bottom:18px' },
    el('p', { className: 'p-muted', textContent: `${rows.length} kharash` }),
    can.record() && state.campaigns.length
      ? el('button', { className: 'p-btn p-btn-primary', textContent: '+ Diiwaan geli kharash', onclick: () => formExpense() })
      : null);

  if (!rows.length) return el('div', {}, head, el('div', { className: 'p-card' }, empty('Wali kharash lama diiwaan gelin.')));

  const table = el('div', { className: 'p-table-wrap' },
    el('table', { className: 'p-table' },
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Taariikh' }),
        el('th', { textContent: 'Kharashka' }),
        el('th', { textContent: 'Ololaha' }),
        el('th', { textContent: 'Sanduuq' }),
        el('th', { textContent: 'Xaalad' }),
        el('th', { className: 'ta-end', textContent: 'Qiime' }),
        el('th', { textContent: '' }))),
      el('tbody', {}, rows.map((e) => {
        const actions = el('div', { className: 'p-row', style: 'gap:6px; justify-content:flex-end' });
        if (can.approve() && e.status === 'la gudbiyay') {
          actions.append(
            el('button', { className: 'p-btn p-btn-primary p-btn-sm', textContent: 'Ansixi', onclick: () => decide(e, 'la ansixiyay') }),
            el('button', { className: 'p-btn p-btn-danger p-btn-sm', textContent: 'Diid', onclick: () => decide(e, 'la diiday') }));
        }
        if (can.record() && ['qabyo', 'la diiday'].includes(e.status)) {
          actions.append(el('button', { className: 'p-btn p-btn-quiet p-btn-sm', textContent: 'Gudbi', onclick: () => submitForReview(e) }));
        }
        return el('tr', {},
          el('td', { className: 'nowrap', textContent: soDate(e.spent_on) }),
          el('td', {}, document.createTextNode(e.title),
            e.payee ? el('div', { className: 'p-small p-muted', textContent: e.payee }) : null,
            e.zakat_category ? el('div', { className: 'p-small p-muted', textContent: 'Zakat: ' + e.zakat_category }) : null),
          el('td', { textContent: campaignName(e.campaign_id) }),
          el('td', {}, pill(e.fund, e.fund === 'Zakada' ? 'pill-info' : 'pill-mute')),
          el('td', {}, pill(e.status, EXPENSE_PILL[e.status] || 'pill-mute')),
          el('td', { className: 'ta-end money', textContent: money(e.amount, e.currency) }),
          el('td', {}, actions));
      }))));

  const note = can.approve()
    ? el('p', { className: 'p-note p-section', textContent: 'Qofka kharashka diiwaan geliyay ma ansixin karo isagu. Kharashna lama ansixin karo haddii sanduuqiisu uusan haysan lacagta.' })
    : null;

  return el('div', {}, head, table, note);
}

async function decide(expense, status) {
  try {
    await run(supabase.from('expenses').update({ status }).eq('id', expense.id),
      status === 'la ansixiyay' ? 'Kharashka waa la ansixiyay' : 'Kharashka waa la diiday');
    await refresh();
  } catch (error) {
    toast(error.message);
    alertNote(error.message);
  }
}

async function submitForReview(expense) {
  try {
    await run(supabase.from('expenses').update({ status: 'la gudbiyay' }).eq('id', expense.id), 'Waa la gudbiyay ansixinta');
    await refresh();
  } catch (error) { alertNote(error.message); }
}

/** Surface a refusal that happened outside a modal. */
function alertNote(text) {
  openModal('Lama samayn karin', el('p', { className: 'p-note p-note-neg', textContent: text }), async () => {}, 'Waan fahmay');
}

function formExpense() {
  const camp = campaignSelect('e-camp');
  const title = el('input', { id: 'e-title', className: 'p-input', type: 'text', maxLength: 200, required: true });
  const amount = el('input', { id: 'e-amt', className: 'p-input', type: 'number', min: '0.01', step: '0.01', required: true });
  const cur = select('e-cur', ['USD', 'SOS'], { value: 'USD' });
  const fund = select('e-fund', FUNDS, { value: 'Guud' });
  const zakat = select('e-zakat', ZAKAT_CATEGORIES, { blank: '— dooro qaybta —' });
  const payee = el('input', { id: 'e-payee', className: 'p-input', type: 'text', maxLength: 200 });
  const date = el('input', { id: 'e-date', className: 'p-input', type: 'date', value: new Date().toISOString().slice(0, 10) });
  const receipt = el('input', { id: 'e-receipt', className: 'p-input', type: 'url', maxLength: 500 });
  const desc = el('textarea', { id: 'e-desc', className: 'p-textarea', maxLength: 4000 });

  const zakatField = field('Qaybta zakada', zakat, 'Waa qasab marka sanduuqu yahay Zakada (Quraan 9:60)');
  zakatField.hidden = true;
  fund.addEventListener('change', () => { zakatField.hidden = fund.value !== 'Zakada'; });

  const body = el('div', { style: 'display:grid; gap:16px' },
    field('Ololaha', camp),
    field('Kharashka', title),
    el('div', { className: 'p-grid-2' }, field('Qiimaha', amount), field('Lacagta', cur)),
    field('Sanduuqa', fund, 'Kharashku wuxuu ka baxayaa sanduuqan oo keliya'),
    zakatField,
    el('div', { className: 'p-grid-2' }, field('Loo bixiyay', payee), field('Taariikhda', date)),
    field('Rasiidka (link)', receipt, 'Sawirka rasiidka ama SMS-ka'),
    field('Faahfaahin', desc),
    el('p', { className: 'p-note', textContent: 'Kharashku wuxuu ku bilaabmayaa "La gudbiyay" — waxaa ansixiya xubin guddi oo aan adiga ahayn.' }));

  openModal('Diiwaan geli kharash', body, async () => {
    if (!camp.value) throw new Error('Fadlan dooro ololaha.');
    const amt = Number(amount.value);
    if (!(amt > 0)) throw new Error('Qiimuhu waa inuu ka weyn yahay eber.');
    if (title.value.trim().length < 3) throw new Error('Cinwaanka kharashku waa inuu ugu yaraan 3 xaraf ahaadaa.');
    if (fund.value === 'Zakada' && !zakat.value) throw new Error('Fadlan dooro qaybta zakada.');

    await run(supabase.from('expenses').insert({
      campaign_id: camp.value,
      title: title.value.trim(),
      amount: amt,
      currency: cur.value,
      fund: fund.value,
      zakat_category: fund.value === 'Zakada' ? zakat.value : null,
      payee: payee.value.trim() || null,
      spent_on: date.value || new Date().toISOString().slice(0, 10),
      receipt_url: receipt.value.trim() || null,
      description: desc.value.trim() || null,
      status: 'la gudbiyay',
      recorded_by: me.id,
    }), 'Kharashka waa la gudbiyay');
    await refresh();
  });
}

function viewSanduuq() {
  const received = state.contributions.filter((c) => c.status === 'la helay');
  const approved = state.expenses.filter((e) => e.status === 'la ansixiyay');

  const blocks = FUNDS.map((f) => {
    const r = sum(received.filter((c) => c.fund === f));
    const s = sum(approved.filter((e) => e.fund === f));
    const zakatSplit = f === 'Zakada'
      ? ZAKAT_CATEGORIES.map((z) => ({ z, v: sum(approved.filter((e) => e.fund === 'Zakada' && e.zakat_category === z)) })).filter((x) => x.v)
      : [];

    return el('div', { className: 'p-card p-section' },
      el('div', { className: 'p-card-head' },
        el('div', {},
          el('h3', {}, document.createTextNode(f === 'Guud' ? 'Sanduuqa guud' : f === 'Zakada' ? 'Sanduuqa zakada' : f === 'Sadaqo' ? 'Sanduuqa sadaqada' : 'Sanduuq gaar ah')),
          el('p', { textContent: f === 'Zakada' ? 'Waa in loo bixiyaa siddeedda qaybood ee Quraanka (9:60) oo keliya.' : f === 'Gaar' ? 'Lacag loo qoondeeyay ujeeddo gaar ah.' : '' })),
        pill(f, f === 'Zakada' ? 'pill-info' : 'pill-mute')),
      el('div', { className: 'stat-row' },
        el('div', { className: 'stat stat-green' }, el('div', { className: 'k', textContent: 'La ururiyay' }), el('div', { className: 'v', textContent: money(r) })),
        el('div', { className: 'stat' }, el('div', { className: 'k', textContent: 'La bixiyay' }), el('div', { className: 'v', textContent: money(s) })),
        el('div', { className: 'stat stat-green' }, el('div', { className: 'k', textContent: 'Haraaga' }), el('div', { className: 'v', textContent: money(r - s) }))),
      zakatSplit.length
        ? el('div', { style: 'margin-top:18px' },
            el('p', { className: 'p-eyebrow', style: 'margin-bottom:10px' }, 'Qaybaha zakada'),
            el('div', { className: 'p-table-wrap' },
              el('table', { className: 'p-table' },
                el('tbody', {}, zakatSplit.map((x) =>
                  el('tr', {}, el('td', { textContent: x.z }), el('td', { className: 'ta-end money', textContent: money(x.v) })))))))
        : null);
  });

  return el('div', {},
    el('p', { className: 'p-note', textContent: 'Sanduuq kasta wuu gooni yahay. Kharash lagama bixin karo sanduuq aan lacagtiisu ku filnayn, zakadana lagama amaahan karo lacagta guud.' }),
    blocks);
}

/**
 * Per-campaign statement: what came in, what went out, what is left, and
 * whether anything is still waiting on the committee. This is the view a
 * treasurer reads out at a meeting, so it downloads as CSV too.
 */
function viewWarbixino() {
  const received = state.contributions.filter((c) => c.status === 'la helay');
  const approved = state.expenses.filter((e) => e.status === 'la ansixiyay');
  const waiting = state.expenses.filter((e) => e.status === 'la gudbiyay');

  const rows = state.campaigns.map((c) => {
    const r = sum(received.filter((x) => x.campaign_id === c.id));
    const s = sum(approved.filter((x) => x.campaign_id === c.id));
    const w = waiting.filter((x) => x.campaign_id === c.id).length;
    const z = sum(received.filter((x) => x.campaign_id === c.id && x.fund === 'Zakada'));
    return { c, raised: r, spent: s, balance: r - s, waiting: w, zakat: z,
             givers: received.filter((x) => x.campaign_id === c.id).length };
  });

  const csv = () => {
    const head = ['Ololaha', 'Xaalad', 'La daabacay', 'Tabaruc', 'La ururiyay', 'Zakada', 'La bixiyay', 'Haraaga', 'Sugaya ansixin'];
    const body = rows.map((r) => [
      r.c.title, r.c.status, r.c.is_published ? 'haa' : 'maya',
      r.givers, r.raised.toFixed(2), r.zakat.toFixed(2), r.spent.toFixed(2), r.balance.toFixed(2), r.waiting,
    ]);
    const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const text = [head, ...body].map((line) => line.map(esc).join(',')).join('\r\n');
    // ﻿ so Excel opens the Somali characters correctly.
    const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `fiqi-xirsi-warbixin-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast('Warbixinta waa la soo dejiyay');
  };

  const totals = {
    raised: sum(received), spent: sum(approved),
    zakat: sum(received.filter((c) => c.fund === 'Zakada')),
  };

  const head = el('div', { className: 'p-spread', style: 'margin-bottom:18px' },
    el('p', { className: 'p-muted', textContent: `${rows.length} olole · warbixin guud` }),
    rows.length ? el('button', { className: 'p-btn p-btn-quiet', textContent: '↓ Soo deji CSV', onclick: csv }) : null);

  if (!rows.length) return el('div', {}, head, el('div', { className: 'p-card' }, empty('Wali olole lama abuurin.')));

  const table = el('div', { className: 'p-table-wrap' },
    el('table', { className: 'p-table' },
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Ololaha' }),
        el('th', { className: 'ta-end', textContent: 'Tabaruc' }),
        el('th', { className: 'ta-end', textContent: 'La ururiyay' }),
        el('th', { className: 'ta-end', textContent: 'Zakada' }),
        el('th', { className: 'ta-end', textContent: 'La bixiyay' }),
        el('th', { className: 'ta-end', textContent: 'Haraaga' }),
        el('th', { className: 'ta-end', textContent: 'Sugaya' }))),
      el('tbody', {}, rows.map((r) =>
        el('tr', {},
          el('td', {}, document.createTextNode(r.c.title),
            el('div', { className: 'p-small p-muted', textContent: r.c.is_published ? 'La daabacay' : 'Lama daabicin' })),
          el('td', { className: 'ta-end money', textContent: String(r.givers) }),
          el('td', { className: 'ta-end money money-pos', textContent: money(r.raised, r.c.currency) }),
          el('td', { className: 'ta-end money', textContent: r.zakat ? money(r.zakat, r.c.currency) : '—' }),
          el('td', { className: 'ta-end money', textContent: money(r.spent, r.c.currency) }),
          el('td', { className: 'ta-end money', textContent: money(r.balance, r.c.currency) }),
          el('td', { className: 'ta-end' }, r.waiting ? pill(String(r.waiting), 'pill-warn') : document.createTextNode('—'))))),
      el('tfoot', {}, el('tr', { style: 'font-weight:600; background:var(--surface-2)' },
        el('td', { textContent: 'Wadarta' }),
        el('td', { className: 'ta-end money', textContent: String(received.length) }),
        el('td', { className: 'ta-end money money-pos', textContent: money(totals.raised) }),
        el('td', { className: 'ta-end money', textContent: money(totals.zakat) }),
        el('td', { className: 'ta-end money', textContent: money(totals.spent) }),
        el('td', { className: 'ta-end money', textContent: money(totals.raised - totals.spent) }),
        el('td', { className: 'ta-end', textContent: String(waiting.length) })))));

  return el('div', {}, head, table,
    el('p', { className: 'p-note p-section', textContent: 'Warbixintani waxay ka timid diiwaanka tooska ah. Tirooyinka dadweynuhu arko waa isku mid, marka laga reebo ololeyaasha aan la daabicin.' }));
}

function viewFaaiidaystayaal() {
  const rows = state.beneficiaries;
  const head = el('div', { className: 'p-spread', style: 'margin-bottom:18px' },
    el('p', { className: 'p-muted', textContent: `${rows.length} qof/qoys` }),
    can.record() && state.campaigns.length
      ? el('button', { className: 'p-btn p-btn-primary', textContent: '+ Ku dar', onclick: () => formBeneficiary() })
      : null);

  const privacy = el('p', { className: 'p-note p-note-warn', style: 'margin-bottom:18px',
    textContent: 'Xogtan waa qarsoodi. Weligeed lama muujiyo dadweynaha, xubnaha caadiga ahna ma arkaan.' });

  if (!rows.length) return el('div', {}, privacy, head, el('div', { className: 'p-card' }, empty('Weli cidna lama diiwaan gelin.')));

  const table = el('div', { className: 'p-table-wrap' },
    el('table', { className: 'p-table' },
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Magaca' }),
        el('th', { textContent: 'Goobta' }),
        el('th', { textContent: 'Qoyska' }),
        el('th', { textContent: 'Ololaha' }),
        el('th', { textContent: 'Caawimaadda' }))),
      el('tbody', {}, rows.map((b) =>
        el('tr', {},
          el('td', { textContent: b.full_name }),
          el('td', { className: 'p-small', textContent: [b.village, b.district].filter(Boolean).join(', ') || '—' }),
          el('td', { className: 'ta-end money', textContent: b.household_size ?? '—' }),
          el('td', { textContent: campaignName(b.campaign_id) }),
          el('td', { className: 'p-small', textContent: b.support_given || '—' }))))));

  return el('div', {}, privacy, head, table);
}

function formBeneficiary() {
  const camp = campaignSelect('b-camp');
  const name = el('input', { id: 'b-name', className: 'p-input', type: 'text', maxLength: 160, required: true });
  const phone = el('input', { id: 'b-phone', className: 'p-input', type: 'tel', maxLength: 32 });
  const village = el('input', { id: 'b-village', className: 'p-input', type: 'text', maxLength: 160 });
  const district = el('input', { id: 'b-district', className: 'p-input', type: 'text', maxLength: 160 });
  const size = el('input', { id: 'b-size', className: 'p-input', type: 'number', min: '1', max: '100', step: '1' });
  const support = el('input', { id: 'b-support', className: 'p-input', type: 'text', maxLength: 1000 });
  const note = el('textarea', { id: 'b-note', className: 'p-textarea', maxLength: 2000 });

  const body = el('div', { style: 'display:grid; gap:16px' },
    field('Ololaha', camp),
    field('Magaca', name),
    el('div', { className: 'p-grid-2' }, field('Taleefan', phone), field('Tirada qoyska', size)),
    el('div', { className: 'p-grid-2' }, field('Tuulada', village), field('Degmada', district)),
    field('Caawimaadda la siiyay', support),
    field('Qoraal', note));

  openModal("Ku dar ka faa'iidayste", body, async () => {
    if (!camp.value) throw new Error('Fadlan dooro ololaha.');
    if (name.value.trim().length < 2) throw new Error('Fadlan geli magaca.');
    await run(supabase.from('beneficiaries').insert({
      campaign_id: camp.value,
      full_name: name.value.trim(),
      phone: phone.value.trim() || null,
      village: village.value.trim() || null,
      district: district.value.trim() || null,
      household_size: size.value ? Number(size.value) : null,
      support_given: support.value.trim() || null,
      note: note.value.trim() || null,
      recorded_by: me.id,
    }), 'Waa la diiwaan geliyay');
    await refresh();
  });
}

function viewIsticmaalayaal() {
  const rows = state.profiles;
  const table = el('div', { className: 'p-table-wrap' },
    el('table', { className: 'p-table' },
      el('thead', {}, el('tr', {},
        el('th', { textContent: 'Magaca' }),
        el('th', { textContent: 'Taleefan' }),
        el('th', { textContent: 'Doorka' }),
        el('th', { textContent: 'Xaalad' }),
        el('th', { textContent: '' }))),
      el('tbody', {}, rows.map((p) => {
        const roleSel = el('select', { className: 'p-select', style: 'min-width:150px' });
        for (const r of ['maamule', 'xisaabiye', 'guddi', 'xubin']) roleSel.append(new Option(ROLE_LABEL[r], r));
        roleSel.value = p.role;
        roleSel.disabled = p.id === me.id;

        const save = el('button', {
          className: 'p-btn p-btn-quiet p-btn-sm', textContent: 'Kaydi',
          disabled: p.id === me.id,
          onclick: async () => {
            try {
              await run(supabase.from('profiles').update({ role: roleSel.value }).eq('id', p.id), 'Doorka waa la bedelay');
              await refresh();
            } catch (error) { alertNote(error.message); }
          },
        });

        return el('tr', {},
          el('td', {}, document.createTextNode(p.full_name),
            p.id === me.id ? el('span', { className: 'p-small p-muted', textContent: ' (adiga)' }) : null,
            el('div', { className: 'p-small p-muted', textContent: ROLE_BLURB[p.role] || '' })),
          el('td', { className: 'p-small', textContent: p.phone || '—' }),
          el('td', {}, roleSel),
          el('td', {}, pill(p.is_active ? 'Firfircoon' : 'Joojiyay', p.is_active ? 'pill-ok' : 'pill-mute')),
          el('td', { className: 'ta-end' }, save));
      }))));

  return el('div', {},
    el('p', { className: 'p-note', style: 'margin-bottom:18px', textContent: 'Doorarka waxaa bedeli kara maamulaha oo keliya. Naftaada doorkeeda ma bedeli kartid — waxaa bedela maamule kale.' }),
    table);
}

/* ------------------------------------------------------------ navigation */

const VIEWS = {
  guudmar: { title: 'Guudmar', lead: 'Xaaladda guud ee lacagta bulshada.', render: viewGuudmar },
  ololeyaal: { title: 'Ololeyaasha', lead: 'Mashaariicda iyo ololeyaasha lacag-ururinta.', render: viewOloleyaal },
  tabaruc: { title: 'Tabaruca', lead: 'Lacagta bulshadu ku biirisay.', render: viewTabaruc },
  kharash: { title: 'Kharashyada', lead: 'Meesha lacagtu u baxday iyo cidda ansixisay.', render: viewKharash },
  sanduuq: { title: 'Sanduuqyada', lead: 'Haraaga sanduuq kasta, zakadana gooni.', render: viewSanduuq },
  warbixino: { title: 'Warbixino', lead: 'Warbixin guud oo olole kasta — lana soo dejin karo.', render: viewWarbixino, staff: true },
  'faa-iidaystayaal': { title: "Ka faa'iidaystayaal", lead: 'Dadka la caawiyay — xog qarsoodi ah.', render: viewFaaiidaystayaal, staff: true },
  isticmaalayaal: { title: 'Isticmaalayaasha', lead: 'Xubnaha portalka iyo doorarkooda.', render: viewIsticmaalayaal, admin: true },
};

function go(name) {
  const v = VIEWS[name] || VIEWS.guudmar;
  if (v.admin && !can.admin()) return go('guudmar');
  if (v.staff && !can.staff()) return go('guudmar');

  $('viewTitle').textContent = v.title;
  $('viewLead').textContent = v.lead;
  for (const a of document.querySelectorAll('#dashNav a[data-view]')) {
    a.toggleAttribute('aria-current', a.dataset.view === name);
    if (a.dataset.view === name) a.setAttribute('aria-current', 'page');
  }
  views.replaceChildren(v.render());
}

async function refresh() {
  await loadAll();
  go(location.hash.replace('#', '') || 'guudmar');
}

window.addEventListener('hashchange', () => go(location.hash.replace('#', '') || 'guudmar'));
$('signOut').addEventListener('click', signOut);

/* ----------------------------------------------------------------- start */

(async () => {
  me = await requireAuth();
  if (!me) return;

  renderWho($('who'), me);

  // Trim the navigation to what this role may reach.
  if (!can.staff()) document.querySelector('[data-staff]')?.remove();
  if (!can.admin()) document.querySelector('[data-admin]')?.remove();

  views.replaceChildren(el('div', { className: 'p-card' },
    el('div', { className: 'p-skel', style: 'width:40%; margin-bottom:12px' }),
    el('div', { className: 'p-skel', style: 'width:75%; margin-bottom:12px' }),
    el('div', { className: 'p-skel', style: 'width:60%' })));

  try {
    await refresh();
  } catch (error) {
    console.error('[fiqi] dashboard failed to load:', error);
    views.replaceChildren(el('div', { className: 'p-card' },
      el('p', { className: 'p-note p-note-neg', textContent: 'Xogta lama soo dejin karin. Fadlan cusboonaysii boggan.' })));
  }
})();
