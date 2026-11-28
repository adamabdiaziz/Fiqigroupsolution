/**
 * Everything the app reads from the public side of the database. These are
 * the same aggregate-only views the website uses — no phone numbers, no
 * private records. Staff data lives in src/lib/staff.ts.
 */
import { useEffect, useRef, useState } from 'react';

import { SITE } from './config';
import { supabase } from './supabase';

export type Impact = { amount: number; label: string };
export type Campaign = {
  campaign_id: string; slug: string; title: string; summary: string | null; description: string | null; category: string;
  status: 'furan' | 'xiran' | 'qabyo'; currency: string; goal_amount: number | null; starts_on: string | null; ends_on: string | null;
  closed_at: string | null; closed_note: string | null; location: string | null; cover_url: string | null; organiser: string | null;
  created_at: string; total_raised: number; total_pledged: number; contributor_count: number; last_gift_at: string | null;
  total_spent: number; expense_count: number; balance: number; percent_funded: number | null; days_left: number | null;
  impact: Impact[] | null;
  /** The campaign's country (branch); null = head office / everyone. */
  country: string | null;
};
export type Gift = {
  id: string; campaign_id: string; campaign_slug: string; display_name: string; is_anonymous: boolean; amount: number;
  currency: string; fund: string; received_on: string; created_at: string; dedication_kind: 'xus' | 'sharaf' | null; dedication_name: string | null;
};
export type Spend = {
  id: string; campaign_id: string; title: string; description: string | null; amount: number; currency: string; fund: string;
  spent_on: string; payee: string | null; zakat_category: string | null; approved_by_name: string | null;
};
export type Update = {
  id: string; campaign_id: string; campaign_slug: string; campaign_title: string; kind: 'war' | 'dhammays'; title: string; body: string | null;
  photos: string[] | null; happened_on: string | null; location: string | null; author_name: string | null; confirmed_by_name: string | null; created_at: string;
  country: string | null;
};
export type Support = { id: string; campaign_id: string; name: string; message: string; created_at: string };
export type Org = {
  org_name: string; tagline: string | null; phone: string | null; whatsapp: string | null; email: string | null; address: string | null;
  evc_number: string | null; zaad_number: string | null; sahal_number: string | null; edahab_number: string | null;
  hawala_details: string | null; bank_details: string | null; payment_note: string | null;
  online_payments_enabled: boolean; online_payment_note: string | null; nisab_usd: number | null;
};

const must = <T,>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message);
  return r.data as T;
};

export async function getCampaigns() {
  return must(await supabase.from('campaign_totals').select('*').order('created_at', { ascending: false })) as Campaign[];
}

export async function getCampaign(slug: string) {
  const c = must(await supabase.from('campaign_totals').select('*').eq('slug', slug).maybeSingle()) as Campaign | null;
  if (!c) return null;
  const [gifts, spends, updates, support, zak] = await Promise.all([
    supabase.from('contributions_public').select('*').eq('campaign_id', c.campaign_id).order('created_at', { ascending: false }).limit(200),
    supabase.from('expenses_public').select('*').eq('campaign_id', c.campaign_id).order('spent_on', { ascending: false }).limit(200),
    supabase.from('campaign_updates_public').select('*').eq('campaign_id', c.campaign_id).order('happened_on', { ascending: false }).limit(50),
    supabase.from('support_public').select('*').eq('campaign_id', c.campaign_id).order('created_at', { ascending: false }).limit(60),
    supabase.from('campaigns').select('zakat_eligible').eq('id', c.campaign_id).maybeSingle(),
  ]);
  return {
    campaign: c,
    gifts: (gifts.data || []) as Gift[],
    spends: (spends.data || []) as Spend[],
    updates: (updates.data || []) as Update[],
    support: (support.data || []) as Support[],
    zakat: Boolean((zak.data as { zakat_eligible?: boolean } | null)?.zakat_eligible),
  };
}

export async function getRecentGifts(limit = 8) {
  return must(await supabase.from('contributions_public').select('*').order('created_at', { ascending: false }).limit(limit)) as Gift[];
}

export async function getUpdates(limit = 10) {
  return must(await supabase.from('campaign_updates_public').select('*').order('created_at', { ascending: false }).limit(limit)) as Update[];
}

export async function getOrg() {
  return must(await supabase.from('org_settings')
    .select('org_name, tagline, phone, whatsapp, email, address, evc_number, zaad_number, sahal_number, edahab_number, hawala_details, bank_details, payment_note, online_payments_enabled, online_payment_note, nisab_usd')
    .eq('id', 1).maybeSingle()) as Org | null;
}

export type Event = {
  id: string; title: string; description: string | null; kind: 'kulan' | 'tababar' | 'xaflad' | 'duco' | 'mutadawac' | 'kale';
  starts_at: string; ends_at: string | null; location: string | null; online_url: string | null; cover_url: string | null;
  capacity: number | null; country: string | null; campaign_slug: string | null; campaign_title: string | null; going: number;
};

/** Published events still to come (and those that ended in the last month), soonest first. */
export async function getEvents() {
  return must(await supabase.from('events_public').select('*').order('starts_at', { ascending: true }).limit(100)) as Event[];
}

export async function getEvent(id: string) {
  return must(await supabase.from('events_public').select('*').eq('id', id).maybeSingle()) as Event | null;
}

export const eventEnd = (e: Pick<Event, 'starts_at' | 'ends_at'>) => new Date(e.ends_at || new Date(new Date(e.starts_at).getTime() + 3 * 3600e3).toISOString());

export async function getWells() {
  const r = await supabase.from('wells').select('status');
  return (r.data || []) as { status: string }[];
}

/** Public file URL for a storage path (campaign covers, update photos). */
export function publicFile(path?: string | null, bucket = 'olole-sawirro') {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith('/')) return SITE + path; // a site asset, e.g. /assets/img/hero.webp
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}

/** A tiny data hook: load, refresh (pull-to-refresh), error. Re-runs when `deps` change. */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const key = JSON.stringify(deps);
  const [s, setS] = useState<{ data: T | null; error: string | null; loading: boolean; refreshing: boolean }>({ data: null, error: null, loading: true, refreshing: false });
  const [n, setN] = useState(0);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  useEffect(() => {
    let alive = true;
    fnRef.current().then(
      (d) => { if (alive) setS({ data: d, error: null, loading: false, refreshing: false }); },
      (e) => {
        if (!alive) return;
        const m = /fetch|network/i.test(String((e as Error)?.message)) ? 'Internetka ayaa go’ay.' : 'Xogta lama soo dejin karin.';
        setS((x) => ({ ...x, error: m, loading: false, refreshing: false }));
      });
    return () => { alive = false; };
  }, [key, n]);
  return {
    ...s,
    refresh: () => { setS((x) => ({ ...x, refreshing: true })); setN((v) => v + 1); },
    reload: () => { setS((x) => ({ ...x, loading: true })); setN((v) => v + 1); },
    setData: (d: T) => setS((x) => ({ ...x, data: d })),
  };
}
