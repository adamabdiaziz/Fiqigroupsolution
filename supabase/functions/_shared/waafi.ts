/**
 * WaafiPay helpers shared by the waafi-bixi and waafi-webhook functions.
 * Deliberately free of imports so the logic can be unit-tested outside Deno.
 *
 * Request/response shapes follow WaafiPay's published docs:
 *   https://docs.waafipay.com/purchase-api
 *   https://docs.waafipay.com/webhooks
 * The production base URL is not published; it comes with the merchant
 * account and is read from the WAAFI_BASE_URL secret.
 */

export type Wallet = 'EVC Plus' | 'Zaad' | 'Sahal' | 'Kale';

/** "+252 61 512 3456", "0615123456", "615123456" -> "252615123456" or null. */
export function normalizePhone(input: string): string | null {
  let d = String(input || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('252')) d = d.slice(3);
  if (d.startsWith('0')) d = d.slice(1);
  return /^[1-9][0-9]{8}$/.test(d) ? `252${d}` : null;
}

/**
 * Which wallet a number belongs to, from its prefix. The prefix table comes
 * from open-source WaafiPay integrations (61/77 Hormuud EVC Plus, 63 Telesom
 * Zaad, 90 Golis Sahal), not from WaafiPay itself — it labels the record,
 * it never decides whether to charge. Unknown prefixes are still sent; the
 * wallet operator is the authority.
 */
export function detectWallet(phone252: string): Wallet {
  const p = phone252.slice(3, 5);
  if (p === '61' || p === '77') return 'EVC Plus';
  if (p === '63') return 'Zaad';
  if (p === '90') return 'Sahal';
  return 'Kale';
}

/** An unguessable reference in WaafiPay's allowed alphabet. */
export function newReference(now = new Date()): string {
  const day = now.toISOString().slice(0, 10).replace(/-/g, '');
  const rand = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14).toUpperCase();
  return `FX-${day}-${rand}`;
}

export interface Creds { merchantUid: string; apiUserId: string; apiKey: string; storeId?: string; hppKey?: string; baseUrl: string }

/** WaafiPay's endpoint: the secret may be the host or the full .../asm URL; https only. */
export function endpoint(baseUrl: string): string | null {
  try {
    const u = new URL(baseUrl.trim());
    if (u.protocol !== 'https:') return null;
    const path = u.pathname.replace(/\/+$/, '');
    u.pathname = path.endsWith('/asm') ? path : `${path}/asm`;
    return u.toString();
  } catch { return null; }
}

/** The common request envelope every WaafiPay service shares. */
export function envelope(serviceName: string, serviceParams: Record<string, unknown>) {
  return {
    schemaVersion: '1.0',
    requestId: crypto.randomUUID(),
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
    channelName: 'WEB',
    serviceName,
    serviceParams,
  };
}

/** The API_PURCHASE request, exactly as documented. */
export function purchaseBody(c: Creds, o: { phone: string; amount: number; reference: string; description: string }) {
  return envelope('API_PURCHASE', {
    merchantUid: c.merchantUid,
    apiUserId: c.apiUserId,
    apiKey: c.apiKey,
    paymentMethod: 'MWALLET_ACCOUNT',
    payerInfo: { accountNo: o.phone },
    transactionInfo: {
      referenceId: o.reference,
      invoiceId: o.reference,
      amount: o.amount.toFixed(2),
      currency: 'USD',
      description: o.description.slice(0, 255),
    },
  });
}

/** WEBHOOK_REGISTER — WaafiPay pings the URL once and returns the signing secret. */
export function registerWebhookBody(c: Creds, url: string) {
  return envelope('WEBHOOK_REGISTER', {
    merchantUid: c.merchantUid, storeId: c.storeId, hppKey: c.hppKey,
    url, description: 'Fiqi Xirsi - tabarucaadka ololeyaasha',
  });
}

/** HPP_GETTRANINFO — look a payment up by our own reference. */
export function lookupBody(c: Creds, reference: string) {
  return envelope('HPP_GETTRANINFO', {
    merchantUid: c.merchantUid, storeId: c.storeId, hppKey: c.hppKey, referenceId: reference,
  });
}

export type Outcome =
  | { kind: 'approved'; transactionId: string; charges: number | null }
  | { kind: 'declined'; code: string; message: string };

/**
 * Read a purchase reply. Approval needs ALL of: responseCode 2001,
 * errorCode 0 and state APPROVED — anything else is not a payment.
 */
export function readPurchase(r: any): Outcome {
  const p = r?.params || {};
  const state = String(p.state || '').toUpperCase();
  if (String(r?.responseCode) === '2001' && String(r?.errorCode ?? '0') === '0' && state === 'APPROVED' && p.transactionId) {
    const ch = Number(p.merchantCharges);
    return { kind: 'approved', transactionId: String(p.transactionId), charges: Number.isFinite(ch) ? ch : null };
  }
  return { kind: 'declined', code: String(r?.errorCode || r?.responseCode || 'unknown'), message: String(r?.responseMsg || 'Lacag-bixintu ma dhicin') };
}

/** Somali wording for a declined payment. The raw code is kept for staff. */
export function declineMessage(o: { code: string; message: string }): string {
  const m = o.message.toLowerCase();
  if (m.includes('balance') || m.includes('insufficient')) return 'Haraaga xisaabtaadu kuma filna lacagtan.';
  if (m.includes('reject') || m.includes('cancel') || m.includes('declin')) return 'Lacag-bixinta waa la diiday ama waa la joojiyay telefoonka.';
  if (m.includes('timeout') || m.includes('time out') || m.includes('expired')) return 'Waqtigii PIN-ka wuu dhammaaday. Isku day mar kale.';
  if (m.includes('account') || m.includes('subscriber') || m.includes('invalid')) return 'Lambarkan lama heli karo ama ma laha xisaab lacageed.';
  return 'Lacag-bixintu ma dhicin. Isku day mar kale, ama dooro hab kale.';
}

/** Same money, to the cent. Never compare floats directly. */
export function sameAmount(a: unknown, b: unknown): boolean {
  const x = Number(a), y = Number(b);
  return Number.isFinite(x) && Number.isFinite(y) && Math.round(x * 100) === Math.round(y * 100);
}

export type Event =
  | { kind: 'test' }
  | { kind: 'paid'; reference: string | null; transactionId: string; amount: number; currency: string; fees: number | null }
  | { kind: 'declined'; reference: string | null; status: string }
  | { kind: 'reversed'; originalTransactionId: string; amount: number; partial: boolean; via: 'void' | 'refund' }
  | { kind: 'ignore'; reason: string };

/**
 * What a webhook asks us to do. Status values are compared
 * case-insensitively and unknown events are ignored, as the docs say.
 */
export function readEvent(p: any): Event {
  const event = String(p?.event || '').toLowerCase();
  if (event === 'webhook.test') return { kind: 'test' };
  const pay = p?.payment || {};
  const status = String(pay.status || '').toUpperCase();
  const tx = String(pay.transaction_id ?? '');
  const ref = pay.reference_id ? String(pay.reference_id) : null;
  const amount = Number(pay.amount);
  const fees = pay.fees == null ? null : Number(pay.fees);

  if (event === 'authorization') {
    if (status !== 'APPROVED') return { kind: 'ignore', reason: 'authorization ' + status };
    if (!tx || tx === '0') return { kind: 'ignore', reason: 'no transaction id' };
    if (!Number.isFinite(amount)) return { kind: 'ignore', reason: 'no amount' };
    return { kind: 'paid', reference: ref, transactionId: tx, amount, currency: String(pay.currency || '').toUpperCase(), fees: Number.isFinite(fees) ? fees : null };
  }
  if (event === 'declined') return { kind: 'declined', reference: ref, status };
  if (event === 'void' || event === 'refund') {
    const ok = event === 'void' ? status === 'CANCELLED' : status === 'APPROVED';
    const orig = String(pay.original_transaction_id ?? '');
    if (!ok) return { kind: 'ignore', reason: event + ' ' + status };
    if (!orig) return { kind: 'ignore', reason: 'no original transaction' };
    return { kind: 'reversed', originalTransactionId: orig, amount, partial: event === 'refund' && pay.is_partial === true, via: event };
  }
  return { kind: 'ignore', reason: 'unknown event ' + event };
}

/** Read an HPP_GETTRANINFO reply. Only an explicit APPROVED counts. */
export function readLookup(r: any):
  | { kind: 'approved'; transactionId: string; amount: number; currency: string }
  | { kind: 'other'; description: string } {
  const p = r?.params || {};
  const desc = String(p.tranStatusDesc || p.status || r?.responseMsg || 'lama garanayo');
  if (String(r?.responseCode) === '2001' && /APPROVED/i.test(String(p.tranStatusDesc || p.status || '')) && p.transactionId) {
    return { kind: 'approved', transactionId: String(p.transactionId), amount: Number(p.amount), currency: String(p.currency || 'USD').toUpperCase() };
  }
  return { kind: 'other', description: desc };
}

/* ------------------------------------------------------- webhook signing */

const enc = new TextEncoder();

function hex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison of two hex strings. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * WaafiPay's documented scheme: HMAC-SHA256 over
 * "{timestamp}.{event_id}.{raw body}", lowercase hex, sent in
 * X-Webhook-Signature. Rejects anything older than 5 minutes.
 */
export async function verifyWebhook(o: {
  secret: string; rawBody: string; signature: string | null; timestamp: string | null; eventId: string | null; nowSec?: number;
}): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!o.signature || !o.timestamp || !o.eventId) return { ok: false, reason: 'missing headers' };
  const ts = Number(o.timestamp);
  const now = o.nowSec ?? Math.floor(Date.now() / 1000);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 300) return { ok: false, reason: 'stale or bad timestamp' };
  const key = await crypto.subtle.importKey('raw', enc.encode(o.secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${o.timestamp}.${o.eventId}.${o.rawBody}`)));
  return safeEqual(mac, o.signature.trim().toLowerCase()) ? { ok: true } : { ok: false, reason: 'bad signature' };
}

/** A one-way fingerprint of the caller, for rate limiting without storing IPs. */
export async function fingerprint(ip: string, salt: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(`${salt}:${ip}`));
  return hex(d).slice(0, 32);
}
