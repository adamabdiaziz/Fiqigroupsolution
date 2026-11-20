/**
 * Fiqi Xirsi portal — Falanqayn (analytics).
 *
 * The questions a treasurer and committee actually ask, each answered by
 * one chart (with a table view behind it):
 *   - Are we raising more or less than before?         KPIs vs previous period
 *   - Does money out keep pace with money in?          paired columns, monthly
 *   - Are donors coming back?                          new vs returning, monthly
 *   - How do people pay?                               ranked bars by method
 *   - What size are gifts?                             gift-size distribution
 *   - Which campaigns carry the load?                  ranked bars by campaign
 *   - Where does the money sit?                        fund split
 *   - Are members keeping up their dues?               collection rate, monthly
 * USD only in the charts; any SOS is reported beside them, never mixed in.
 */
import { h, icon, seg, money, empty, today } from './ui.js';
import { store, received, approved, sum, campaignTitle } from './data.js';
import { columns, segmented, paired, hbars, FUND_COLOR, FUND_ORDER } from './charts.js';
import { standing } from './views-members.js';

const F = { months: 12 };
const MON = ['Jan', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Lul', 'Ago', 'Seb', 'Okt', 'Nof', 'Dis'];

const ym = (iso) => String(iso).slice(0, 7);
function addM(m, n) { const [y, mo] = m.split('-').map(Number); const d = new Date(Date.UTC(y, mo - 1 + n, 1)); return d.toISOString().slice(0, 7); }
const lab = (m) => `${MON[Number(m.slice(5, 7)) - 1]} ${m.slice(2, 4)}`;
const donorKey = (c) => { const d = String(c.donor_phone || '').replace(/\D/g, ''); return d.length >= 7 ? 'p' + d.slice(-9) : 'n' + c.donor_name.trim().toLowerCase(); };
const fmt = (v) => money(v);
const pctOf = (a, b) => (b ? (a / b) * 100 : 0);

function delta(now, before) {
  if (!before && !now) return null;
  if (!before) return { text: 'cusub', dir: 'up' };
  const d = ((now - before) / before) * 100;
  return { text: `${d >= 0 ? '+' : ''}${d.toFixed(Math.abs(d) < 10 ? 1 : 0)}%`, dir: d > 0.5 ? 'up' : d < -0.5 ? 'down' : 'flat' };
}

function kpi(k, v, sub, d) {
  return h('div', { class: 'kpi' },
    h('div', { class: 'kpi-k' }, h('i'), k),
    h('div', { class: 'kpi-v', text: v }),
    h('div', { class: 'kpi-s' },
      d ? h('span', { class: `dl dl-${d.dir}`, text: d.text }) : null, d ? ' ' : null, sub));
}

const panel = (title, sub, body, wide) => h('div', { class: 'panel' + (wide ? ' panel-wide' : '') },
  h('div', { class: 'panel-h' }, h('div', {}, h('h2', { text: title }), sub ? h('p', { text: sub }) : null)),
  h('div', { class: 'panel-pad' }, body));

export function analytics(ctx) {
  const usdRec = received().filter((c) => c.currency === 'USD');
  const usdOut = approved().filter((e) => e.currency === 'USD');
  const sosIn = sum(received().filter((c) => c.currency === 'SOS'));

  const nowM = ym(today());
  const first = usdRec.length ? usdRec.map((c) => ym(c.received_on)).sort()[0] : nowM;
  const span = F.months || Math.max(1, monthsBetween(first, nowM));
  const months = Array.from({ length: span }, (_, i) => addM(nowM, i - span + 1));
  const start = months[0];
  const prevStart = addM(start, -span);

  const inRange = (d, a, b) => ym(d) >= a && ym(d) <= b;
  const cur = usdRec.filter((c) => inRange(c.received_on, start, nowM));
  const prev = usdRec.filter((c) => inRange(c.received_on, prevStart, addM(start, -1)));
  const out = usdOut.filter((e) => inRange(e.spent_on, start, nowM));

  const seen = new Map();               // donor -> first month ever
  for (const c of [...usdRec].sort((a, b) => String(a.received_on).localeCompare(String(b.received_on)))) {
    const k = donorKey(c);
    if (!seen.has(k)) seen.set(k, ym(c.received_on));
  }
  const donorsCur = new Set(cur.map(donorKey));
  const donorsPrev = new Set(prev.map(donorKey));
  const newDonors = [...donorsCur].filter((k) => seen.get(k) >= start).length;
  const retained = [...donorsPrev].filter((k) => donorsCur.has(k)).length;

  const period = F.months ? `${F.months}-kii bilood ee u dambeeyay` : 'Wakhti kasta';
  const filter = seg([[6, '6 bilood'], [12, '12 bilood'], [0, 'Dhammaan']], F.months, (v) => { F.months = v; ctx.rerender(); });

  if (!usdRec.length && !usdOut.length) {
    return {
      title: 'Falanqayn', sub: 'Horumarka, isbeddellada iyo cidda wax bixisa — si toos ah uga dhalata diiwaanka.', actions: [],
      body: empty({ ic: 'report', title: 'Weli xog lagu falanqeeyo ma jirto',
        text: 'Marka tabarucyada iyo kharashyada la diiwaan geliyo, halkan waxaad ka arki doontaa: lacagta soo gashay iyo tan baxday bil kasta, bixiyayaasha cusub iyo kuwa soo laabtay, hababka lacag-bixinta, cabbirka tabarucyada iyo xubinnimada.' }),
    };
  }

  /* KPIs vs the previous equal period */
  const raised = sum(cur);
  const kpis = h('div', { class: 'kpis' },
    kpi('La ururiyay', money(raised), F.months ? `vs ${span} bilood ee ka horreeyay` : period, F.months ? delta(raised, sum(prev)) : null),
    kpi('Bixiyayaal', String(donorsCur.size), `${newDonors} cusub`, F.months ? delta(donorsCur.size, donorsPrev.size) : null),
    kpi('Celceliska tabaruca', cur.length ? money(raised / cur.length) : '—', `${cur.length} tabaruc`, F.months && prev.length ? delta(raised / Math.max(1, cur.length), sum(prev) / prev.length) : null),
    kpi('Ku soo laabashada', donorsPrev.size ? `${Math.round(pctOf(retained, donorsPrev.size))}%` : '—',
      donorsPrev.size ? `${retained} ka mid ah ${donorsPrev.size} bixiye mar kale ayay bixiyeen` : 'Muddo hore oo la barbardhigo ma jirto'));

  /* money in vs out, monthly */
  const flow = months.map((m) => ({
    label: lab(m),
    a: sum(cur.filter((c) => ym(c.received_on) === m)),
    b: sum(out.filter((e) => ym(e.spent_on) === m)),
  }));

  /* new vs returning donors, monthly */
  const donorFlow = months.map((m) => {
    const ks = new Set(cur.filter((c) => ym(c.received_on) === m).map(donorKey));
    let n = 0; let r = 0;
    for (const k of ks) (seen.get(k) === m ? n++ : r++);
    return { label: lab(m), a: n, b: r };
  });

  /* methods */
  const byMethod = new Map();
  for (const c of cur) byMethod.set(c.method, (byMethod.get(c.method) || 0) + Number(c.amount));
  const methods = [...byMethod].map(([label, value]) => ({ label, value, sub: `${cur.filter((c) => c.method === label).length}×` }));

  /* gift sizes (counts) */
  const BUCKETS = [[0, 10, '<$10'], [10, 25, '$10–25'], [25, 50, '$25–50'], [50, 100, '$50–100'], [100, 500, '$100–500'], [500, Infinity, '$500+']];
  const sizes = BUCKETS.map(([lo, hi, label]) => {
    const n = cur.filter((c) => Number(c.amount) >= lo && Number(c.amount) < hi).length;
    return { label, value: n, sub: `${Math.round(pctOf(n, cur.length))}% tabarucyada` };
  });

  /* campaigns */
  const byCamp = new Map();
  for (const c of cur) byCamp.set(c.campaign_id, (byCamp.get(c.campaign_id) || 0) + Number(c.amount));
  const camps = [...byCamp].map(([id, value]) => ({ label: campaignTitle(id), value }));

  /* funds */
  const funds = FUND_ORDER.map((f) => ({ name: f, value: sum(cur.filter((c) => c.fund === f)), color: FUND_COLOR[f] }));

  /* dues collection rate */
  const members = (store.members || []).filter((m) => m.is_active && m.currency === 'USD');
  const duesMonths = months.slice(-Math.min(6, months.length));
  const dues = members.length ? duesMonths.map((m) => {
    const due = members.filter((x) => x.joined_on.slice(0, 7) <= m);
    const paid = due.filter((x) => standing(x).paid.has(`${m}-01`)).length;
    return { label: lab(m), value: due.length ? Math.round(pctOf(paid, due.length)) : 0, sub: `${paid} ka mid ah ${due.length} xubnood` };
  }) : [];

  const count = (v) => `${v}`;
  return {
    title: 'Falanqayn',
    sub: 'Horumarka, isbeddellada iyo cidda wax bixisa — si toos ah uga dhalata diiwaanka.',
    actions: [],
    body: h('div', {},
      h('div', { class: 'bar' }, filter, h('span', { class: 'bar-count', text: period })),
      kpis,
      h('div', { class: 'grid-2 an-grid' },
        panel('Soo galay iyo baxay', 'Lacagta la helay iyo kharashka la ansixiyay, bil kasta (USD)',
          paired({ title: 'Soo galay iyo baxay bil kasta', data: flow, names: ['Soo galay', 'Baxay'], money: fmt }), true),
        panel('Bixiyayaasha cusub iyo kuwa soo laabtay', 'Bil kasta — bixiye kasta hal mar ayaa la tiriyaa bishii',
          paired({ title: 'Bixiyayaasha cusub iyo kuwa soo laabtay', data: donorFlow, names: ['Cusub', 'Soo laabtay'], money: count, fmtValue: count })),
        panel('Hababka lacag-bixinta', 'Inta lagu soo diray hab kasta',
          hbars({ title: 'Hababka lacag-bixinta', data: methods, money: fmt })),
        panel('Cabbirka tabarucyada', 'Imisa tabaruc ayaa ku dhacay qayb kasta',
          columns({ title: 'Cabbirka tabarucyada', data: sizes, money: (v) => `${v} tabaruc`, height: 200 })),
        panel('Ololeyaasha', 'Inta olole kasta la siiyay muddadan',
          hbars({ title: 'Ololeyaasha', data: camps, money: fmt, limit: 6 })),
        panel('Sanduuqyada', 'Sida lacagta muddadan loo qaybiyay',
          segmented({ title: 'Sanduuqyada', parts: funds, money: fmt })),
        dues.length ? panel('Xubinnimada', 'Boqolkiiba xubnaha bixiyay bil kasta',
          columns({ title: 'Xubinnimada la bixiyay', data: dues, money: (v) => `${v}%`, height: 200 })) : null),
      sosIn ? h('p', { class: 'note note-plain', style: 'margin-top:16px', text: `Shaxanka waa USD oo keliya. Shilin Soomaali (SOS) la helay: ${money(sosIn, 'SOS')} — gooni ayaa loo xisaabiyaa.` }) : null,
      h('p', { class: 'hint', style: 'margin-top:14px;display:flex;gap:6px;align-items:center' }, icon('lock', 14),
        'Tabarucyada la helay iyo kharashyada la ansixiyay oo keliya. Ballanqaadyada iyo kharashyada sugaya kuma jiraan.')),
  };
}

function monthsBetween(a, b) {
  const [y1, m1] = a.split('-').map(Number);
  const [y2, m2] = b.split('-').map(Number);
  return (y2 - y1) * 12 + (m2 - m1) + 1;
}
