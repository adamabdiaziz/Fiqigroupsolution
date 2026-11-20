/**
 * Fiqi Group — public organisation details, read from org_settings.
 *
 * The footer and the donation page show whatever an administrator has saved
 * in Dejinta. Nothing here is typed into the HTML, so changing a phone number
 * or adding a payment method in the portal changes the public site at once.
 * Empty fields are hidden rather than shown blank.
 */
import { supabase } from './supabase-client.js';

const digits = (v) => String(v || '').replace(/\D/g, '');

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  for (const k of kids) if (k != null) n.append(k);
  return n;
}

function fillChrome(s) {
  for (const a of document.querySelectorAll('[data-org-href]')) {
    const v = s[a.dataset.orgHref];
    if (v && /^https?:\/\//.test(v)) { a.href = v; a.target = '_blank'; a.rel = 'noopener'; a.hidden = false; }
  }
  for (const a of document.querySelectorAll('[data-org-wa]')) {
    const d = digits(s.whatsapp || s.phone);
    if (d) a.href = `https://wa.me/${d}`; else a.hidden = true;
  }
  for (const a of document.querySelectorAll('[data-org-tel]')) {
    const v = s[a.dataset.orgTel];
    if (v) { a.textContent = v; a.href = `tel:${v.replace(/\s/g, '')}`; }
  }
  for (const a of document.querySelectorAll('[data-org-mail]')) {
    const v = s[a.dataset.orgMail];
    const row = document.querySelector(`[data-org-row="${a.dataset.orgMail}"]`);
    if (v) { a.textContent = v; a.href = `mailto:${v}`; if (row) row.hidden = false; }
  }
}

/** The donation page's "how to send money" cards. */
function fillPayments(s) {
  const box = document.getElementById('payMethods');
  if (!box) return;

  const methods = [
    ['EVC Plus', s.evc_number, 'Hormuud — dir lacagta, kadibna noo soo dir tixraaca SMS-ka.'],
    ['Zaad', s.zaad_number, 'Telesom'],
    ['Sahal', s.sahal_number, 'Golis'],
    ['eDahab', s.edahab_number, 'Somtel'],
    ['Hawaala', s.hawala_details, 'Dahabshiil, Taaj, Amal — ku habboon qurbajoogta.'],
    ['Bangi', s.bank_details, null],
  ].filter(([, v]) => v && String(v).trim());

  if (!methods.length) {
    box.replaceChildren(el('div', { className: 'card2', style: 'text-align:center;padding:40px 26px;grid-column:1/-1' },
      el('h3', { textContent: 'Lambarrada lacag-bixinta weli lama daabicin', style: 'margin-top:0' }),
      el('p', { textContent: 'Si aad lacag u dirto, nala soo xiriir — waxaan kuu sheegaynaa habka saxda ah. Ha u dirin lacag lambar aan ururku si toos ah kuu siin.' }),
      (s.whatsapp || s.phone)
        ? el('a', { className: 'sh-btn sh-cta', href: `https://wa.me/${digits(s.whatsapp || s.phone)}?text=${encodeURIComponent('Asc, waxaan doonayaa inaan deeq bixiyo. Sideen lacagta u diraa?')}`, target: '_blank', rel: 'noopener', textContent: 'Weydii WhatsApp', style: 'margin-top:18px' })
        : null));
    return;
  }

  box.replaceChildren(...methods.map(([name, value, blurb]) => el('article', { className: 'card2' },
    el('div', { className: 'card-ic' }, el('b', { textContent: name.slice(0, 1), style: 'font-family:Spectral,Georgia,serif;font-size:19px' })),
    el('h3', { textContent: name }),
    blurb ? el('p', { textContent: blurb }) : null,
    el('p', { style: 'margin-top:12px;font-weight:600;color:var(--ink);white-space:pre-line;font-variant-numeric:tabular-nums', textContent: value }))));

  const note = document.getElementById('payNote');
  if (note && s.payment_note) { note.textContent = s.payment_note; note.hidden = false; }
}

(async () => {
  const { data: s, error } = await supabase.from('org_settings').select('*').eq('id', 1).maybeSingle();
  if (error || !s) return;
  fillChrome(s);
  fillPayments(s);
})();
