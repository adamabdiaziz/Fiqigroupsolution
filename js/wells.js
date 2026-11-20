/**
 * Fiqi Group — Diiwaanka Ceelasha (well registry).
 *
 * Reads approved wells from public.wells and lets a visitor submit a new one
 * for review. The RLS policies in supabase/migrations/20261119090100_wells.sql
 * mean an anonymous visitor can only SELECT rows where is_approved = true and
 * can only INSERT rows with is_approved = false, so moderation is enforced by
 * the database rather than by this script.
 */
import { icon } from './icons.js';
import { supabase, GENERIC_ERROR } from './supabase-client.js';

/* These lists mirror the CHECK constraints on public.wells. Keep them in sync
   with the migration — a value missing here is simply unreachable in the UI,
   and a value not in the constraint is rejected by the database. */
const WELL_TYPES = [
  'Ceel gacmeed',
  'Ceel tuuban',
  'Berked',
  'War',
  'Ceel biyo-mareen',
  'Nooc kale',
];
const STATUSES = [
  'Shaqaynaya',
  'Dayactir u baahan',
  'Burbursan',
  'La qalajiyay',
  'Lama yaqaan',
];
const QUALITIES = ['Macaan', 'Cusbo leh', 'Wasakhaysan', 'Lama tijaabin'];

const PILL = {
  'Shaqaynaya': 'pill-ok',
  'Dayactir u baahan': 'pill-warn',
  'Burbursan': 'pill-bad',
  'La qalajiyay': 'pill-bad',
  'Lama yaqaan': 'pill-mute',
};

const $ = (id) => document.getElementById(id);
const toast = (m) => (window.fxToast ? window.fxToast(m) : undefined);

const gridEl = $('grid');
const stateEl = $('state');
const countEl = $('count');
const qEl = $('q');
const fRegion = $('f-region');
const fType = $('f-type');
const fStatus = $('f-status');

let wells = [];

/* ---------------------------------------------------------------- helpers */

/** Fill a <select> with options, keeping any existing first entry. */
function fillSelect(el, values, { placeholder } = {}) {
  if (!el) return;
  if (placeholder !== undefined) {
    el.innerHTML = '';
    el.append(new Option(placeholder, ''));
  }
  for (const v of values) el.append(new Option(v, v));
}

function showState(message) {
  if (gridEl) gridEl.hidden = true;
  if (!stateEl) return;
  stateEl.hidden = false;
  stateEl.textContent = message;
}

/* ------------------------------------------------------------- rendering */

function card(w) {
  const el = document.createElement('article');
  el.className = 'well-card';

  const place = [w.village, w.district, w.region].filter(Boolean).join(', ');

  const head = document.createElement('div');
  const h3 = document.createElement('h3');
  h3.textContent = w.name;
  const wt = document.createElement('div');
  wt.className = 'wt';
  wt.textContent = [w.well_type, place].filter(Boolean).join(' · ');
  head.append(h3, wt);

  const pill = document.createElement('span');
  pill.className = 'pill ' + (PILL[w.status] || 'pill-mute');
  pill.textContent = w.status;

  const rows = document.createElement('div');
  rows.className = 'well-rows';
  const facts = [
    ['Qoto-dheeraan', w.depth_m != null ? `${w.depth_m} m` : null],
    ['Guri u adeega', w.households_served != null ? String(w.households_served) : null],
    ['Tayada biyaha', w.water_quality],
    ['La qoday', w.year_built != null ? String(w.year_built) : null],
    [
      'Goobta',
      w.latitude != null && w.longitude != null
        ? `${Number(w.latitude).toFixed(4)}, ${Number(w.longitude).toFixed(4)}`
        : null,
    ],
  ].filter(([, v]) => v);

  for (const [k, v] of facts) {
    const row = document.createElement('div');
    const a = document.createElement('span');
    a.textContent = k;
    const b = document.createElement('span');
    b.textContent = v;
    row.append(a, b);
    rows.append(row);
  }

  el.append(head, pill);
  if (facts.length) el.append(rows);

  if (w.notes) {
    const note = document.createElement('p');
    note.className = 'muted';
    note.style.cssText = 'margin-top:12px; font-size:14px; line-height:1.55';
    note.textContent = w.notes;
    el.append(note);
  }
  return el;
}

function render() {
  if (!gridEl) return;

  const q = (qEl?.value || '').trim().toLowerCase();
  const region = fRegion?.value || '';
  const type = fType?.value || '';
  const status = fStatus?.value || '';

  const shown = wells.filter((w) => {
    if (region && w.region !== region) return false;
    if (type && w.well_type !== type) return false;
    if (status && w.status !== status) return false;
    if (!q) return true;
    return [w.name, w.village, w.district, w.region, w.notes]
      .filter(Boolean)
      .some((v) => v.toLowerCase().includes(q));
  });

  gridEl.replaceChildren(...shown.map(card));

  if (countEl) {
    countEl.textContent = wells.length === 0
      ? 'Wali ceel lama diiwaan gelin.'
      : `${shown.length} ceel oo la muujiyay (${wells.length} guud ahaan)`;
  }

  if (!shown.length) {
    showState(wells.length ? 'Waxba lama helin — bedel raadinta ama filtarrada.' : 'Diiwaanku wali waa madhan. Noo soo dir ceelka ugu horreeya foomka hoose.');
  } else {
    stateEl.hidden = true;
    gridEl.hidden = false;
  }
}

/* ---------------------------------------------------------------- loading */

async function load() {
  try {
    const { data, error } = await supabase
      .from('wells')
      .select('id,name,well_type,region,district,village,latitude,longitude,depth_m,status,water_quality,households_served,year_built,notes')
      .order('region', { ascending: true, nullsFirst: false })
      .order('name', { ascending: true })
      .limit(1000);

    if (error) throw error;
    wells = data || [];

    // The region filter is built from whatever is actually in the registry.
    const regions = [...new Set(wells.map((w) => w.region).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'so')
    );
    fillSelect(fRegion, regions, { placeholder: 'Dhammaan' });

    render();
  } catch (error) {
    console.error('[fiqi] loading wells failed:', error);
    if (countEl) countEl.textContent = '';
    showState(GENERIC_ERROR);
  }
}

/* ------------------------------------------------------------ submissions */

function wireForm() {
  const form = $('wellForm');
  if (!form) return;

  const btn = $('wellBtn');
  const note = $('wellMsg');
  const label = btn ? btn.textContent : 'Soo dir ceelka';

  const say = (text, ok) => {
    if (!note) return;
    note.replaceChildren(icon(ok ? 'checkCircle' : 'alert', 16), document.createTextNode(' ' + text));
    note.style.color = ok ? 'var(--mint)' : '#b3261e';
    note.style.display = 'block';
  };

  const busy = (on) => {
    if (!btn) return;
    btn.disabled = on;
    btn.style.opacity = on ? '0.7' : '';
    btn.style.cursor = on ? 'wait' : '';
    btn.textContent = on ? 'Waa la dirayaa…' : label;
  };

  /** '' -> null, otherwise a finite number (or null when unparseable). */
  const num = (id) => {
    const raw = ($(id)?.value || '').trim();
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  };
  const text = (id) => {
    const v = ($(id)?.value || '').trim();
    return v || null;
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();

    const name = ($('w-name')?.value || '').trim();
    if (name.length < 2) {
      say('Fadlan geli magaca ceelka.', false);
      $('w-name')?.focus();
      return;
    }

    const payload = {
      name,
      well_type: $('w-type')?.value || 'Ceel gacmeed',
      status: $('w-status')?.value || 'Shaqaynaya',
      region: text('w-region'),
      district: text('w-district'),
      village: text('w-village'),
      latitude: num('w-lat'),
      longitude: num('w-lng'),
      depth_m: num('w-depth'),
      households_served: num('w-households'),
      year_built: num('w-year'),
      water_quality: $('w-quality')?.value || null,
      notes: text('w-notes'),
      // Explicit, so it is obvious the row starts unapproved. The RLS policy
      // rejects the insert outright if this is ever true.
      is_approved: false,
    };

    busy(true);
    try {
      const { error } = await supabase.from('wells').insert(payload);
      if (error) throw error;

      say('Mahadsanid! Ceelka waa la helay — waxaa la muujin doonaa marka la xaqiijiyo.', true);
      toast('Ceelka waa la soo diray — mahadsanid!');
      form.reset();
      syncFormSelects();
    } catch (error) {
      console.error('[fiqi] well submit failed:', error);
      say(GENERIC_ERROR, false);
      toast('Dirista way fashilantay — isku day mar kale.');
    } finally {
      busy(false);
    }
  });
}

/** Form selects carry no blank option, so reset() needs them re-seeded. */
function syncFormSelects() {
  fillSelect($('w-type'), WELL_TYPES, { placeholder: undefined });
  fillSelect($('w-status'), STATUSES, { placeholder: undefined });
  fillSelect($('w-quality'), QUALITIES, { placeholder: 'Lama dooran' });
}

/* -------------------------------------------------------------- bootstrap */

fillSelect(fType, WELL_TYPES, { placeholder: 'Dhammaan' });
fillSelect(fStatus, STATUSES, { placeholder: 'Dhammaan' });
$('w-type')?.replaceChildren();
$('w-status')?.replaceChildren();
$('w-quality')?.replaceChildren();
syncFormSelects();

for (const el of [qEl, fRegion, fType, fStatus]) {
  el?.addEventListener('input', render);
}

wireForm();
load();
