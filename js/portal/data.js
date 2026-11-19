/**
 * Fiqi Xirsi portal — data access and permissions.
 *
 * `can` decides what the interface OFFERS. It is never what protects the
 * data: every table re-checks the role in Postgres through Row Level
 * Security, so a hidden button is a courtesy and a direct API call by a
 * member is still refused.
 */
import { supabase } from '../supabase-client.js';

export { supabase };

export const ROLE = {
  maamule: { label: 'Maamule', blurb: 'Maamulaha guud — wax walba, oo ay ku jiraan doorarka' },
  xisaabiye: { label: 'Xisaabiye', blurb: 'Wuxuu diiwaan geliyaa tabaruca iyo kharashyada' },
  guddi: { label: 'Xubin guddi', blurb: 'Wuxuu ansixiyaa ama diidaa kharashyada' },
  xubin: { label: 'Xubin', blurb: 'Wuxuu arkaa tabarucyadiisa iyo warbixinnada' },
};

export const FUNDS = ['Guud', 'Zakada', 'Sadaqo', 'Gaar'];
export const FUND_LABEL = { Guud: 'Guud', Zakada: 'Zakada', Sadaqo: 'Sadaqo', Gaar: 'Gaar (loo qoondeeyay)' };
export const ZAKAT = ['Fuqaraa', 'Masaakiin', 'Caamiliin', 'Muallafatu quluubuhum', 'Riqaab', 'Gaarimiin', 'Fii sabiilillaah', 'Ibnu sabiil'];
export const METHODS = ['EVC Plus', 'Zaad', 'Sahal', 'eDahab', 'Dahabshiil', 'Taaj', 'Amal', 'Bangi', 'Lacag caddaan', 'Kale'];
export const CATEGORIES = ['Biyo', 'Caafimaad', 'Waxbarasho', 'Masaajid', 'Agoon iyo Carmal', 'Abaar', 'Nabad', 'Aas iyo Duco', 'Dhisme', 'Kale'];
export const CAMPAIGN_STATUS = [['qabyo', 'Qabyo'], ['furan', 'Furan'], ['xiran', 'La xiray']];
export const CONTRIB_STATUS = [['la helay', 'La helay'], ['ballanqaad', 'Ballanqaad'], ['la joojiyay', 'La joojiyay']];
export const EXPENSE_STATUS = { 'qabyo': 'Qabyo', 'la gudbiyay': 'Sugaya ansixin', 'la ansixiyay': 'La ansixiyay', 'la diiday': 'La diiday' };
export const WELL_TYPES = ['Ceel gacmeed', 'Ceel tuuban', 'Berked', 'War', 'Ceel biyo-mareen', 'Nooc kale'];
export const WELL_STATUS = ['Shaqaynaya', 'Dayactir u baahan', 'Burbursan', 'La qalajiyay', 'Lama yaqaan'];

export const me = { profile: null };

export const can = {
  record: () => ['maamule', 'xisaabiye'].includes(me.profile?.role),
  approve: () => ['maamule', 'guddi'].includes(me.profile?.role),
  staff: () => ['maamule', 'xisaabiye', 'guddi'].includes(me.profile?.role),
  admin: () => me.profile?.role === 'maamule',
};

/** Everything the portal shows, loaded according to role. */
export const store = {
  campaigns: [], contributions: [], expenses: [], beneficiaries: [],
  profiles: [], invites: [], audit: [], messages: [], invitations: [],
  wells: [], settings: null, loadedAt: null,
};

async function q(promise, fallback = []) {
  const { data, error } = await promise;
  if (error) { console.warn('[fiqi] load:', error.message); return fallback; }
  return data ?? fallback;
}

export async function loadAll() {
  const staff = can.staff();
  const admin = can.admin();

  const jobs = {
    campaigns: q(supabase.from('campaigns').select('*').order('created_at', { ascending: false })),
    contributions: q(supabase.from('contributions').select('*').order('received_on', { ascending: false }).order('created_at', { ascending: false }).limit(2000)),
    expenses: q(supabase.from('expenses').select('*').order('spent_on', { ascending: false }).limit(2000)),
    settings: q(supabase.from('org_settings').select('*').eq('id', 1).maybeSingle(), null),
  };
  if (staff) {
    jobs.beneficiaries = q(supabase.from('beneficiaries').select('*').order('created_at', { ascending: false }).limit(2000));
    jobs.profiles = q(supabase.from('profiles').select('id, full_name, phone, role, is_active, created_at').order('full_name'));
    jobs.audit = q(supabase.from('audit_log').select('*').order('at', { ascending: false }).limit(400));
    jobs.messages = q(supabase.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(500));
    jobs.invitations = q(supabase.from('invitations').select('*').order('created_at', { ascending: false }).limit(500));
    jobs.wells = q(supabase.from('wells').select('*').order('created_at', { ascending: false }).limit(1000));
  }
  if (admin) jobs.invites = q(supabase.from('user_invites').select('*').order('created_at', { ascending: false }));

  const keys = Object.keys(jobs);
  const vals = await Promise.all(Object.values(jobs));
  keys.forEach((k, i) => { store[k] = vals[i]; });
  store.loadedAt = new Date();
  return store;
}

/** Run a write; throw a readable error, or return the data. */
export async function write(promise) {
  const { data, error } = await promise;
  if (error) throw error;
  return data;
}

/* ------------------------------------------------------------- lookups */

export const campaignById = (id) => store.campaigns.find((c) => c.id === id);
export const campaignTitle = (id) => campaignById(id)?.title || '—';
export const personName = (id) => store.profiles.find((p) => p.id === id)?.full_name
  || (id === me.profile?.id ? me.profile.full_name : '—');

export const sum = (rows, f = (r) => r.amount) => rows.reduce((t, r) => t + Number(f(r) || 0), 0);

export const received = () => store.contributions.filter((c) => c.status === 'la helay');
export const approved = () => store.expenses.filter((e) => e.status === 'la ansixiyay');
export const pendingExpenses = () => store.expenses.filter((e) => e.status === 'la gudbiyay');
export const newMessages = () => store.messages.filter((m) => m.status === 'new');
export const pendingWells = () => store.wells.filter((w) => !w.is_approved);

export function campaignMoney(id) {
  const r = sum(received().filter((c) => c.campaign_id === id));
  const s = sum(approved().filter((e) => e.campaign_id === id));
  const pledged = sum(store.contributions.filter((c) => c.campaign_id === id && c.status === 'ballanqaad'));
  return { raised: r, spent: s, balance: r - s, pledged };
}

export function fundMoney(fund, campaignId) {
  const rr = received().filter((c) => c.fund === fund && (!campaignId || c.campaign_id === campaignId));
  const ss = approved().filter((e) => e.fund === fund && (!campaignId || e.campaign_id === campaignId));
  const r = sum(rr); const s = sum(ss);
  return { raised: r, spent: s, balance: r - s };
}

export function publicUrl(slug) {
  const base = location.href.replace(/maamulka\.html.*$/, '');
  return `${base}olole.html?olole=${encodeURIComponent(slug)}`;
}

export function slugify(s) {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
}

/** Download rows as CSV, with a BOM so Excel reads Somali text correctly. */
export function downloadCsv(filename, header, rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const text = [header, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
