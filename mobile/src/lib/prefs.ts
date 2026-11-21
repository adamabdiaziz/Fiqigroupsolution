/**
 * Small things the app remembers on this phone only: the first-launch
 * introduction, saved campaigns, the donor's own receipts, and the private
 * key of their chat with the organisation. Nothing here is sent anywhere.
 */
import { authStorage } from './storage';

const KEY = 'fiqi-app:';
const store = () => authStorage as Storage | undefined;

export function getPref<T>(name: string, fallback: T): T {
  try {
    const v = store()?.getItem(KEY + name);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch { return fallback; }
}
export function setPref(name: string, value: unknown) {
  try { store()?.setItem(KEY + name, JSON.stringify(value)); } catch { /* storage unavailable */ }
}

export type SavedCampaign = { slug: string; title: string; at: string };
export type SavedReceipt = { token: string; title: string; amount: number; at: string };

export const saved = {
  list: () => getPref<SavedCampaign[]>('saved', []),
  has: (slug: string) => saved.list().some((x) => x.slug === slug),
  toggle: (slug: string, title: string) => {
    const l = saved.list();
    const on = l.some((x) => x.slug === slug);
    setPref('saved', on ? l.filter((x) => x.slug !== slug) : [{ slug, title, at: new Date().toISOString() }, ...l].slice(0, 50));
    return !on;
  },
};

export const receipts = {
  list: () => getPref<SavedReceipt[]>('receipts', []),
  add: (r: SavedReceipt) => setPref('receipts', [r, ...receipts.list().filter((x) => x.token !== r.token)].slice(0, 100)),
};
