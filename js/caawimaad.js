/**
 * Fiqi Group — "Codso caawimaad": ask for help, and check on it later.
 *
 * Submits through submit_help_request(), a database function that validates
 * and throttles; the public has no access to the requests table itself.
 * The requester gets a reference (CC-XXXXXX); with it and the last four
 * digits of their phone they can see the status — nothing else.
 */
import { icon } from './icons.js';
import { supabase } from './supabase-client.js';
import { soDate } from './auth.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};
const svg = (d) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', '22'); s.setAttribute('height', '22'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor'); s.setAttribute('stroke-width', '1.6'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.innerHTML = d; return s; };

const CATS = [
  ['Caafimaad', 'Daawo, isbitaal, xanuun', '<path d="M12 21s-7-4.4-9.3-8.8C1.2 9 3 5 6.6 5c2 0 3.3 1.1 5.4 3.4C14.1 6.1 15.4 5 17.4 5 21 5 22.8 9 21.3 12.2 19 16.6 12 21 12 21z"/><path d="M12 9.5v5M9.5 12h5"/>'],
  ['Aas', 'Kharashka aaska iyo tacsida', '<path d="M12 3v18M7 8h10"/><path d="M5 21h14"/>'],
  ['Cunto', 'Raashin qoys', '<path d="M4 11h16a8 8 0 0 1-16 0z"/><path d="M8 7c0-1.5 1-2 1-3.5M12 7c0-1.5 1-2 1-3.5M16 7c0-1.5 1-2 1-3.5"/>'],
  ['Biyo', 'Biyo la’aan, ceel jaban', '<path d="M12 3s6 6.5 6 11a6 6 0 1 1-12 0c0-4.5 6-11 6-11z"/>'],
  ['Hoy', 'Guri, kiro, barakac', '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>'],
  ['Waxbarasho', 'Lacagta dugsiga, buugaag', '<path d="M3 8l9-4 9 4-9 4-9-4z"/><path d="M7 10v5c0 1.5 2.5 3 5 3s5-1.5 5-3v-5"/>'],
  ['Mag / Diya', 'Mag, diya, xal beeleed', '<path d="M12 3v18M5 7h14M5 7l-3 7a4 4 0 0 0 6 0L5 7zM19 7l-3 7a4 4 0 0 0 6 0l-3-7z"/>'],
  ['Khilaaf', 'Muran u baahan wadatashi', '<path d="M7 12h10M7 12l3-3M7 12l3 3M17 12l-3-3M17 12l-3 3"/><circle cx="12" cy="12" r="9.5"/>'],
  ['Kale', 'Wax kale', '<circle cx="12" cy="12" r="9.5"/><path d="M8 12h.01M12 12h.01M16 12h.01"/>'],
];

/* ---------------------------------------------------------------- form */

function form() {
  const state = { category: '', urgency: 'caadi' };
  const msg = el('p', { className: 'hp-err', role: 'alert', hidden: true });

  const tiles = el('div', { className: 'hp-cats', role: 'radiogroup', 'aria-label': 'Nooca caawimaadda' }, CATS.map(([name, hint, icon]) => {
    const b = el('button', { type: 'button', className: 'hp-cat', role: 'radio', ariaChecked: 'false' },
      el('span', { className: 'hp-cat-ic' }, svg(icon)), el('b', { textContent: name }), el('small', { textContent: hint }));
    b.addEventListener('click', () => {
      state.category = name;
      for (const x of tiles.children) x.setAttribute('aria-checked', String(x === b));
    });
    return b;
  }));

  const urg = el('div', { className: 'hp-seg', role: 'radiogroup', 'aria-label': 'Degdegga' }, [['caadi', 'Caadi'], ['degdeg', 'Degdeg — maalmo gudahood']].map(([v, l]) => {
    const b = el('button', { type: 'button', role: 'radio', ariaChecked: String(v === 'caadi'), textContent: l });
    b.addEventListener('click', () => { state.urgency = v; for (const x of urg.children) x.setAttribute('aria-checked', String(x === b)); });
    return b;
  }));

  const f = (label, input, hint) => el('label', { className: 'hp-field' }, el('span', { textContent: label }), input, hint ? el('small', { textContent: hint }) : null);
  const name = el('input', { autocomplete: 'name', maxLength: 160, required: true });
  const phone = el('input', { type: 'tel', inputMode: 'tel', autocomplete: 'tel', maxLength: 32, placeholder: '61 xxx xxxx', required: true });
  const village = el('input', { maxLength: 160, placeholder: 'Tusaale: Buurtinle' });
  const district = el('input', { maxLength: 160, placeholder: 'Tusaale: Nugaal' });
  const size = el('input', { type: 'number', min: 1, max: 100, inputMode: 'numeric', placeholder: '6' });
  const desc = el('textarea', { rows: 5, maxLength: 3000, placeholder: 'Maxaa dhacay? Maxaad u baahan tahay? Ma jiraa cid kale oo hore u caawisay?' });
  const count = el('small', { className: 'hp-count', textContent: '0 / 3000' });
  desc.addEventListener('input', () => { count.textContent = `${desc.value.length} / 3000`; });
  const other = el('input', { type: 'checkbox' });
  const consent = el('input', { type: 'checkbox', required: true });
  const go = el('button', { className: 'hp-btn', type: 'submit', textContent: 'Dir codsiga' });

  const node = el('form', { className: 'hp-form hp-request', noValidate: true },
    el('fieldset', {}, el('legend', { textContent: '1 · Maxaad u baahan tahay?' }), tiles),
    el('fieldset', {}, el('legend', { textContent: '2 · Xaaladda' }),
      urg,
      el('div', { className: 'hp-field' }, el('span', { textContent: 'Sharax' }), desc, count)),
    el('fieldset', {}, el('legend', { textContent: '3 · Sidee laguula soo xiriiraa?' }),
      el('div', { className: 'hp-two' }, f('Magacaaga', name), f('Taleefankaaga', phone, 'Xubin guddi ayaa ku wici doonta')),
      el('div', { className: 'hp-two' }, f('Tuulada / magaalada', village), f('Gobolka / degmada', district)),
      el('div', { className: 'hp-two' }, f('Imisa qof ayaa qoyska ku jira?', size), el('span')),
      el('label', { className: 'hp-check' }, other, el('span', { textContent: 'Waxaan u codsanayaa qof kale (qof aan qoys ahayn ama deris ah)' }))),
    el('label', { className: 'hp-check hp-consent' }, consent,
      el('span', {}, 'Waxaan oggolahay in guddiga Fiqi Group ay akhriyaan xogtan, ila soo xiriiraan, oo ay u isticmaalaan go’aanka caawimaadda oo keliya. ',
        el('a', { href: 'siyaasadda.html', textContent: 'Asturnaanta', target: '_blank', rel: 'noopener' }))),
    msg, go);

  node.addEventListener('submit', async (e) => {
    e.preventDefault();
    msg.hidden = true;
    const fail = (t, focus) => { msg.textContent = t; msg.hidden = false; focus?.focus(); };
    if (!state.category) return fail('Dooro nooca caawimaadda aad u baahan tahay.', tiles.firstChild);
    if (desc.value.trim().length < 10) return fail('Wax yar ka sheeg xaaladda (ugu yaraan 10 xaraf).', desc);
    if (name.value.trim().length < 2) return fail('Geli magacaaga.', name);
    if (phone.value.replace(/\D/g, '').length < 7) return fail('Geli taleefan sax ah si laguula soo xiriiro.', phone);
    if (!consent.checked) return fail('Fadlan calaamadee oggolaanshaha.', consent);
    go.disabled = true; go.textContent = 'Waa la dirayaa…';
    const { data: ref, error } = await supabase.rpc('submit_help_request', {
      p_full_name: name.value, p_phone: phone.value, p_village: village.value, p_district: district.value,
      p_category: state.category, p_urgency: state.urgency, p_household_size: size.value ? Number(size.value) : null,
      p_description: desc.value, p_for_someone_else: other.checked, p_consent: consent.checked,
    });
    if (error) {
      go.disabled = false; go.textContent = 'Dir codsiga';
      const m = error.message || '';
      return fail(m.includes('badan') ? m : m.includes('fetch') ? 'Internetka ayaa go’ay. Isku day mar kale.' : 'Codsiga lama diri karin. Hubi xogta oo isku day mar kale.');
    }
    done(ref, phone.value.replace(/\D/g, '').slice(-4), state.urgency);
  });
  return node;
}

function done(ref, last4, urgency) {
  const copy = el('button', { type: 'button', className: 'hp-btn hp-btn-sec', textContent: 'Koobi tixraaca' });
  copy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(ref); copy.replaceChildren(icon('check', 16), document.createTextNode(' La koobiyeeyay')); } catch { copy.textContent = ref; }
  });
  const keep = `Tixraaca codsigayga Fiqi Group: ${ref}. Xaaladda: ${location.origin}/caawimaad.html`;
  $('helpForm').replaceChildren(el('div', { className: 'hp-done' },
    el('div', { className: 'hp-done-ic', 'aria-hidden': 'true' }, icon('check', 30)),
    el('h2', { textContent: 'Codsigaaga waa la helay' }),
    el('p', { textContent: urgency === 'degdeg' ? 'Waxaa loo calaamadeeyay degdeg. Xubin guddi ayaa kula soo xiriiraysa sida ugu dhakhsaha badan.' : 'Xubin guddi ayaa eegaysa oo kula soo xiriiraysa. Inta badan waxay qaadataa dhowr maalmood.' }),
    el('div', { className: 'hp-ref' }, el('small', { textContent: 'Tixraacaaga' }), el('b', { textContent: ref })),
    el('p', { className: 'hp-fine', textContent: `Hayso tixraacan. Xaaladda waxaad ku eegi kartaa tixraaca iyo 4-ta lambar ee dambe ee taleefankaaga (${last4}).` }),
    el('div', { className: 'hp-done-acts' }, copy,
      el('a', { className: 'hp-btn hp-btn-sec', href: `https://wa.me/?text=${encodeURIComponent(keep)}`, target: '_blank', rel: 'noopener', textContent: 'U keydi WhatsApp' }))));
  $('stRef').value = ref;
  $('stPhone').value = last4;
  $('helpForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* -------------------------------------------------------------- status */

const STATUS = {
  'cusub': ['Waa la helay', 'Codsigaaga wuxuu sugayaa in la eego.'],
  'la eegayaa': ['La eegayaa', 'Xubin guddi ayaa eegaysa codsigaaga.'],
  'la ansixiyay': ['Waa la ansixiyay', 'Guddigu wuu ansixiyay. Waxaa laguula soo xiriiri doonaa sida caawimaadda loo bixinayo.'],
  'la caawiyay': ['Waa la caawiyay', 'Caawimaadda waa la bixiyay. Alle ha fududeeyo.'],
  'la diiday': ['Lama aqbalin', 'Guddigu ma aqbalin codsigan hadda. Wixii su’aal ah, nala soo xiriir.'],
  'la xiray': ['La xiray', 'Codsigan waa la xiray.'],
};

$('statusForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const out = $('statusOut');
  const ref = $('stRef').value.trim().toUpperCase();
  const last4 = $('stPhone').value.replace(/\D/g, '');
  if (!/^CC-[A-F0-9]{6}$/.test(ref) || last4.length !== 4) {
    out.replaceChildren(el('p', { className: 'hp-err', textContent: 'Geli tixraac sax ah (CC-XXXXXX) iyo 4 lambar.' }));
    return;
  }
  const { data, error } = await supabase.rpc('help_status', { p_ref: ref, p_phone_last4: last4 });
  if (error || !data?.length) {
    out.replaceChildren(el('p', { className: 'hp-err', textContent: 'Codsi lagama helin tixraacan iyo lambarradan. Hubi oo isku day mar kale.' }));
    return;
  }
  const r = data[0];
  const [title, text] = STATUS[r.status] || [r.status, ''];
  const order = ['cusub', 'la eegayaa', 'la ansixiyay', 'la caawiyay'];
  const at = order.indexOf(r.status);
  out.replaceChildren(el('div', { className: 'hp-st' },
    el('b', { textContent: title }),
    el('p', { textContent: text }),
    at >= 0 ? el('ol', { className: 'hp-track' }, order.map((s, i) => el('li', { className: i <= at ? 'on' : '', textContent: STATUS[s][0] }))) : null,
    el('small', { textContent: `${r.category} · la diray ${soDate(r.created_at)} · la cusboonaysiiyay ${soDate(r.updated_at)}` })));
});

$('helpForm').replaceChildren(form());

(async () => {
  const { data: s } = await supabase.from('org_settings').select('phone').eq('id', 1).maybeSingle();
  if (s?.phone) { const a = $('urgentTel'); a.href = `tel:${s.phone.replace(/\s/g, '')}`; a.textContent = s.phone; }
})();
