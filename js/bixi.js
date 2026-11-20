/**
 * Fiqi Group — "Bixi hadda": a donor pays from their own mobile wallet
 * (EVC Plus, Zaad, Sahal) through WaafiPay, without leaving the page.
 *
 * The browser never sees a WaafiPay key. It sends the gift details to the
 * waafi-bixi Edge Function, which records the attempt, asks WaafiPay to put
 * a PIN prompt on the donor's phone, and — only once WaafiPay approves —
 * writes the contribution. The public totals then include it like any other.
 *
 * Shown only when an administrator has switched online payments on.
 */
import { icon } from './icons.js';
import { supabase } from './supabase-client.js';
import { money } from './auth.js';

const PRESETS = [10, 25, 50, 100];
const FUNDS = [
  ['Guud', 'Guud', 'Halka ugu baahida badan'],
  ['Sadaqo', 'Sadaqo', 'Sadaqo ikhtiyaari ah'],
  ['Zakada', 'Zakaat', 'Sanduuq gooni ah, siddeedda qaybood oo keliya'],
];
const POLL_MS = 4000;
const GIVE_UP_MS = 3 * 60_000;

const el = (tag, props = {}, ...kids) => {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids.flat()) if (k != null) n.append(k);
  return n;
};

/** Mirrors the server's rule so mistakes show before anything is sent. */
function normalizePhone(input) {
  let d = String(input || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('252')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^[1-9][0-9]{8}$/.test(d) ? d : null;
}
function walletName(d) {
  const p = d.slice(0, 2);
  if (p === '61' || p === '77') return 'EVC Plus';
  if (p === '63') return 'Zaad';
  if (p === '90') return 'Sahal';
  return null;
}
const pretty = (d) => `+252 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`;
const masked = (d) => `+252 ${d.slice(0, 2)} ••• ${d.slice(-4)}`;

async function call(body) {
  const { data, error } = await supabase.functions.invoke('waafi-bixi', { body });
  if (error) {
    let msg = '';
    try { msg = (await error.context.json()).error; } catch { /* not JSON */ }
    if (!msg && error.context?.status === 404) msg = 'Adeegga lacag-bixinta weli lama daabicin.';
    const e = new Error(msg || 'Xiriirka lama helin. Hubi internetkaaga oo isku day mar kale.');
    // No reply at all: the attempt may have been recorded and the PIN sent.
    e.offline = !error.context;
    throw e;
  }
  return data;
}

/**
 * Open the payment dialog for one campaign.
 * @param {{campaign_id:string,title:string,currency:string}} c
 * @param {{note?:string, onPaid?:()=>void}} opts
 */
export function openGive(c, opts = {}) {
  const dlg = el('dialog', { className: 'gv', 'aria-labelledby': 'gv-title' });
  const body = el('div', { className: 'gv-body' });
  const close = el('button', { type: 'button', className: 'gv-x', 'aria-label': 'Xir', onclick: () => dlg.close() }, icon('close', 18));
  dlg.append(close, body);
  document.body.append(dlg);
  dlg.addEventListener('close', () => { stop = true; dlg.remove(); });
  let stop = false;

  const funds = FUNDS.filter(([k]) => k !== 'Zakada' || c.zakat_eligible);
  const amt0 = Number(opts.amount);
  const state = {
    amount: amt0 >= 1 && amt0 <= 2000 ? Math.round(amt0 * 100) / 100 : 25,
    fund: funds.some(([k]) => k === opts.fund) ? opts.fund : 'Guud',
    name: '', anon: false, phone: '',
  };

  /* ------------------------------------------------------------ form */
  function form(errorText) {
    const amountOut = el('b', {});
    const submit = el('button', { type: 'submit', className: 'gv-pay' });
    const err = el('p', { className: 'gv-err', role: 'alert', textContent: errorText || '' });
    const custom = el('input', {
      type: 'number', inputMode: 'decimal', min: '1', max: '2000', step: '1', placeholder: 'Qiime kale',
      className: 'gv-custom', 'aria-label': 'Qiime kale (USD)',
      value: PRESETS.includes(state.amount) ? '' : String(state.amount),
    });
    const chips = PRESETS.map((v) => el('button', {
      type: 'button', className: 'gv-chip', textContent: `$${v}`,
      onclick: () => { state.amount = v; custom.value = ''; sync(); },
    }));
    custom.addEventListener('input', () => { state.amount = Number(custom.value) || 0; sync(); });

    const fundRow = el('div', { className: 'gv-funds', role: 'radiogroup', 'aria-label': 'Sanduuqa' },
      funds.map(([key, label, hint]) => {
        const r = el('input', { type: 'radio', name: 'gv-fund', value: key, checked: state.fund === key, onchange: () => { state.fund = key; } });
        return el('label', { className: 'gv-fund' }, r, el('span', {}, el('b', { textContent: label }), el('small', { textContent: hint })));
      }));

    const name = el('input', { type: 'text', autocomplete: 'name', maxLength: 160, value: state.name, placeholder: 'Magacaaga', oninput: (e) => { state.name = e.target.value; } });
    const anon = el('input', { type: 'checkbox', checked: state.anon, onchange: (e) => { state.anon = e.target.checked; } });
    const phone = el('input', { type: 'tel', inputMode: 'tel', autocomplete: 'tel-national', value: state.phone, placeholder: '61 512 3456' });
    const walletHint = el('small', { className: 'gv-hint' });
    const phoneSync = () => {
      state.phone = phone.value;
      const d = normalizePhone(phone.value);
      walletHint.textContent = d ? `${walletName(d) || 'Lambar'} · ${pretty(d)}` : 'Lambarka xisaabta lacagta ee aad ka bixinayso';
    };
    phone.addEventListener('input', phoneSync);
    phoneSync();

    function sync() {
      for (const [i, b] of chips.entries()) b.setAttribute('aria-pressed', String(state.amount === PRESETS[i]));
      const ok = state.amount >= 1 && state.amount <= 2000;
      amountOut.textContent = ok ? money(state.amount, 'USD') : '—';
      submit.textContent = ok ? `Bixi ${money(state.amount, 'USD')}` : 'Dooro qiime';
      submit.disabled = !ok;
    }

    const f = el('form', { className: 'gv-form', noValidate: true },
      el('p', { className: 'gv-kick', textContent: 'Tabaruc online' }),
      el('h2', { id: 'gv-title', textContent: c.title }),
      el('fieldset', {}, el('legend', { textContent: 'Qiimaha (USD)' }), el('div', { className: 'gv-chips' }, chips, custom)),
      el('fieldset', {}, el('legend', { textContent: 'Sanduuqa' }), fundRow),
      el('div', { className: 'gv-grid' },
        el('label', { className: 'gv-field' }, el('span', { textContent: 'Magaca' }), name),
        el('label', { className: 'gv-field' }, el('span', { textContent: 'Lambarka telefoonka' }),
          el('div', { className: 'gv-tel' }, el('i', { textContent: '+252' }), phone), walletHint)),
      el('label', { className: 'gv-check' }, anon, el('span', { textContent: 'Ha muujin magacayga bogga dadweynaha' })),
      err,
      submit,
      el('p', { className: 'gv-fine' },
        document.createTextNode('Telefoonkaaga ayaa lagu weydiin doonaa PIN-ka. Lacagta waxaa qaada WaafiPay — '),
        el('b', { textContent: 'Fiqi Group ma arko PIN-kaaga.' }),
        opts.note ? document.createTextNode(' ' + opts.note) : null));

    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const d = normalizePhone(phone.value);
      const nm = name.value.trim();
      if (!(state.amount >= 1 && state.amount <= 2000)) return show(form('Lacagtu waa inay u dhaxaysaa $1 iyo $2,000.'));
      if (Math.round(state.amount * 100) / 100 !== state.amount) return show(form('Isticmaal ugu badnaan laba jajab tobanle.'));
      if (!d) return show(form('Lambarka telefoonku sax ma aha. Tusaale: 61 512 3456'));
      if (nm.length < 2 && !state.anon) return show(form('Geli magacaaga, ama dooro in aan magacaaga la muujin.'));
      pay(d, nm);
    });

    sync();
    return f;
  }

  /* --------------------------------------------------------- waiting */
  function waiting(d) {
    return el('div', { className: 'gv-wait', 'aria-live': 'polite' },
      el('div', { className: 'gv-phone', 'aria-hidden': 'true' }, el('span', {})),
      el('h2', { id: 'gv-title', textContent: 'Eeg telefoonkaaga' }),
      el('p', {}, document.createTextNode('Codsi ayaa loo diray '), el('b', { textContent: masked(d) }),
        document.createTextNode(`. Geli PIN-kaaga si aad u xaqiijiso ${money(state.amount, 'USD')}.`)),
      el('p', { className: 'gv-fine', textContent: 'Ha xirin daaqaddan. Inta badan waxay qaadataa hal daqiiqo.' }));
  }

  function done(r) {
    const link = `rasiid.html?r=${encodeURIComponent(r.receipt_token)}`;
    opts.onPaid?.();
    return el('div', { className: 'gv-done' },
      el('div', { className: 'gv-tick', 'aria-hidden': 'true' }, icon('check', 30)),
      el('h2', { id: 'gv-title', textContent: 'Mahadsanid' }),
      el('p', {}, document.createTextNode(`${money(r.amount ?? state.amount, 'USD')} ayaa la helay oo lagu daray `), el('b', { textContent: c.title }), document.createTextNode('.')),
      el('a', { className: 'gv-pay', href: link, target: '_blank', rel: 'noopener', textContent: 'Fur rasiidkaaga' }),
      el('p', { className: 'gv-fine', textContent: `Tixraac: ${r.reference}` }));
  }

  function declined(message) {
    return el('div', { className: 'gv-done' },
      el('div', { className: 'gv-tick gv-tick-no', 'aria-hidden': 'true', textContent: '!' }),
      el('h2', { id: 'gv-title', textContent: 'Lacag lama bixin' }),
      el('p', { textContent: message || 'Lacag-bixintu ma dhicin.' }),
      el('p', { className: 'gv-fine', textContent: 'Wax lacag ah lagama jarin xisaabtaada.' }),
      el('button', { type: 'button', className: 'gv-pay', textContent: 'Isku day mar kale', onclick: () => show(form()) }));
  }

  function unsure(reference) {
    return el('div', { className: 'gv-done' },
      el('div', { className: 'gv-tick gv-tick-wait', 'aria-hidden': 'true', textContent: '…' }),
      el('h2', { id: 'gv-title', textContent: 'Weli lama xaqiijin' }),
      el('p', { textContent: 'Haddii aad PIN-ka gelisay oo lacag lagaa jaray, si toos ah ayaa loo diiwaan gelin doonaa marka WaafiPay xaqiijiyo — looma baahna inaad mar kale bixiso.' }),
      el('p', {}, document.createTextNode('Tixraacaaga: '), el('b', { textContent: reference })),
      el('p', { className: 'gv-fine', textContent: 'Haddii aad su\'aal qabto, tixraacan noogu soo dir WhatsApp.' }));
  }

  const show = (node) => { body.replaceChildren(node); node.querySelector('input,button,a')?.focus({ preventScroll: true }); };

  /* ------------------------------------------------------------ flow */
  async function pay(d, nm) {
    show(waiting(d));
    let reference = null;
    let settled = false;
    const finish = (r) => {
      if (settled || stop) return;
      settled = true;
      if (r.state === 'approved') show(done(r));
      else if (r.state === 'declined') show(declined(r.message));
      else show(unsure(r.reference || reference || '—'));
    };

    // The server records the attempt and answers at once with a reference;
    // the PIN prompt is sent from there. The page then only polls.
    try {
      const r = await call({
        action: 'start', campaign_id: c.campaign_id, amount: state.amount, fund: state.fund,
        donor_name: nm, is_anonymous: state.anon, phone: d, fundraiser: opts.fundraiser || null,
      });
      reference = r.reference;
      if (r.state !== 'pending') return finish(r);
    } catch (e) {
      if (!stop) show(e.offline ? unsure('—') : form(e.message));
      return;
    }

    const t0 = Date.now();
    while (!settled && !stop && Date.now() - t0 < GIVE_UP_MS) {
      await new Promise((ok) => setTimeout(ok, POLL_MS));
      try {
        const r = await call({ action: 'status', reference });
        if (r.state !== 'pending') finish(r);
      } catch { /* a dropped poll is fine: try again */ }
    }
    finish({ state: 'pending', reference });
  }

  show(form());
  dlg.showModal();
}
