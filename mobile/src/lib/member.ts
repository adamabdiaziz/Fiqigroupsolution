/**
 * A member's own view: their membership row, their gifts, and whether
 * monthly dues are up to date. RLS only returns the signed-in person's rows.
 */
import { supabase } from './supabase';

export type Membership = { id: string; full_name: string; monthly_amount: number; currency: string; joined_on: string; is_active: boolean };
export type MyGift = {
  id: string; amount: number; currency: string; fund: string; received_on: string; status: string; campaign_id: string;
  receipt_token: string | null; member_id: string | null; period: string | null;
};

const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const addMonths = (m: string, n: number) => {
  const d = new Date(`${m}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
};

export async function loadMember(profileId: string) {
  const [m, gifts, camps] = await Promise.all([
    supabase.from('members').select('id, full_name, monthly_amount, currency, joined_on, is_active').eq('profile_id', profileId).maybeSingle(),
    supabase.from('contributions').select('id, amount, currency, fund, received_on, status, campaign_id, receipt_token, member_id, period')
      .eq('profile_id', profileId).order('received_on', { ascending: false }).limit(300),
    supabase.from('campaign_totals').select('campaign_id, title'),
  ]);
  const member = (m.data as Membership | null) || null;
  const list = ((gifts.data || []) as MyGift[]);
  const title = Object.fromEntries(((camps.data || []) as { campaign_id: string; title: string }[]).map((c) => [c.campaign_id, c.title]));
  const received = list.filter((g) => g.status === 'la helay');
  const total = received.reduce((s, g) => s + Number(g.amount), 0);

  let months: { month: string; paid: boolean; before: boolean }[] = [];
  let owed = 0;
  if (member) {
    const now = monthStart(new Date().toISOString().slice(0, 10));
    const paid = new Set(received.filter((g) => g.member_id === member.id && g.period).map((g) => g.period!.slice(0, 10)));
    const joined = monthStart(member.joined_on);
    months = Array.from({ length: 6 }, (_, i) => addMonths(now, i - 5)).map((mo) => ({ month: mo, paid: paid.has(mo), before: mo < joined }));
    for (let mo = joined; mo <= now; mo = addMonths(mo, 1)) if (!paid.has(mo) && mo < now) owed += Number(member.monthly_amount);
  }
  return { member, gifts: list, title, total, months, owed };
}

export const MONTHS_SO = ['Jan', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Lul', 'Ogo', 'Sep', 'Okt', 'Nof', 'Dis'];
