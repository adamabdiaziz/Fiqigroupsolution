/**
 * Unit tests for the WaafiPay helpers. Run with:  node supabase/functions/_shared/waafi.test.ts
 * (Node 22.18+ strips the TypeScript types itself.)
 */
import {
  normalizePhone, detectWallet, newReference, purchaseBody, readPurchase,
  verifyWebhook, safeEqual, declineMessage,
  endpoint, sameAmount, readEvent, readLookup, registerWebhookBody, lookupBody,
} from './waafi.ts';

let pass = 0;
let fail = 0;
const t = (name: string, cond: boolean, detail = '') => {
  if (cond) pass++; else fail++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`);
};

// phone numbers
t('international with spaces', normalizePhone('+252 61 512 3456') === '252615123456');
t('local with leading 0', normalizePhone('0615123456') === '252615123456');
t('bare 9 digits', normalizePhone('615123456') === '252615123456');
t('00 prefix', normalizePhone('00252 63 412 3456') === '252634123456');
t('too short rejected', normalizePhone('61512345') === null);
t('letters only rejected', normalizePhone('hello') === null);
t('leading-zero subscriber rejected', normalizePhone('252061512345') === null);

// wallets
t('61 -> EVC Plus', detectWallet('252615123456') === 'EVC Plus');
t('77 -> EVC Plus', detectWallet('252775123456') === 'EVC Plus');
t('63 -> Zaad', detectWallet('252634123456') === 'Zaad');
t('90 -> Sahal', detectWallet('252907123456') === 'Sahal');
t('unknown prefix -> Kale (still sent)', detectWallet('252655123456') === 'Kale');

// references must satisfy the database CHECK ^[A-Za-z0-9._-]{8,50}$
const refs = Array.from({ length: 200 }, () => newReference());
t('references match DB rule', refs.every((r) => /^[A-Za-z0-9._-]{8,50}$/.test(r)), refs[0]);
t('references are unique', new Set(refs).size === refs.length);

// request envelope
const body = purchaseBody({ merchantUid: 'M1', apiUserId: 'U1', apiKey: 'K1', baseUrl: 'x' }, { phone: '252615123456', amount: 10, reference: 'FX-1', description: 'd' });
t('envelope: API_PURCHASE', body.serviceName === 'API_PURCHASE' && body.schemaVersion === '1.0' && body.channelName === 'WEB');
t('envelope: wallet + payer', body.serviceParams.paymentMethod === 'MWALLET_ACCOUNT' && body.serviceParams.payerInfo.accountNo === '252615123456');
t('envelope: amount two decimals, USD', body.serviceParams.transactionInfo.amount === '10.00' && body.serviceParams.transactionInfo.currency === 'USD');

// replies — the documented success example, then near misses
const ok = readPurchase({ responseCode: '2001', errorCode: '0', responseMsg: 'RCS_SUCCESS', params: { state: 'APPROVED', transactionId: '1268666', merchantCharges: '0.1' } });
t('documented success -> approved', ok.kind === 'approved' && ok.transactionId === '1268666' && ok.charges === 0.1);
t('2001 but DECLINED state -> not a payment', readPurchase({ responseCode: '2001', errorCode: '0', params: { state: 'DECLINED', transactionId: '9' } }).kind === 'declined');
t('APPROVED but no transaction id -> not a payment', readPurchase({ responseCode: '2001', errorCode: '0', params: { state: 'APPROVED' } }).kind === 'declined');
t('error code set -> not a payment', readPurchase({ responseCode: '5206', errorCode: 'E10205', responseMsg: 'Insufficient balance', params: {} }).kind === 'declined');
t('empty reply -> not a payment', readPurchase(null).kind === 'declined');
t('balance message in Somali', declineMessage({ code: 'E1', message: 'Insufficient balance' }).includes('Haraaga'));

// webhook signatures
const secret = 'whsec_test_123';
const raw = '{"event":"authorization","payment":{"reference_id":"FX-1","status":"APPROVED"}}';
const now = 1795000000;
const sign = async (ts: string, id: string, b: string) => {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${ts}.${id}.${b}`))), (x) => x.toString(16).padStart(2, '0')).join('');
};
const good = await sign(String(now), 'evt_1', raw);
t('valid signature accepted', (await verifyWebhook({ secret, rawBody: raw, signature: good, timestamp: String(now), eventId: 'evt_1', nowSec: now + 10 })).ok);
t('uppercase hex accepted', (await verifyWebhook({ secret, rawBody: raw, signature: good.toUpperCase(), timestamp: String(now), eventId: 'evt_1', nowSec: now })).ok);
t('tampered body rejected', !(await verifyWebhook({ secret, rawBody: raw.replace('APPROVED', 'APPROVEX'), signature: good, timestamp: String(now), eventId: 'evt_1', nowSec: now })).ok);
t('different event id rejected', !(await verifyWebhook({ secret, rawBody: raw, signature: good, timestamp: String(now), eventId: 'evt_2', nowSec: now })).ok);
t('wrong secret rejected', !(await verifyWebhook({ secret: 'other', rawBody: raw, signature: good, timestamp: String(now), eventId: 'evt_1', nowSec: now })).ok);
t('older than 5 minutes rejected', !(await verifyWebhook({ secret, rawBody: raw, signature: good, timestamp: String(now), eventId: 'evt_1', nowSec: now + 301 })).ok);
t('missing signature rejected', !(await verifyWebhook({ secret, rawBody: raw, signature: null, timestamp: String(now), eventId: 'evt_1', nowSec: now })).ok);
t('safeEqual length mismatch', !safeEqual('abc', 'abcd'));

// endpoint
t('endpoint: host gets /asm', endpoint('https://sandbox.waafipay.com') === 'https://sandbox.waafipay.com/asm');
t('endpoint: full url kept', endpoint('https://api.example.so/asm/') === 'https://api.example.so/asm');
t('endpoint: http refused', endpoint('http://sandbox.waafipay.com') === null);
t('endpoint: junk refused', endpoint('not a url') === null);

// amounts
t('sameAmount 10 vs "10.00"', sameAmount(10, '10.00'));
t('sameAmount 0.1+0.2 vs 0.3', sameAmount(0.1 + 0.2, 0.3));
t('sameAmount 10 vs 10.01 differs', !sameAmount(10, 10.01));

// webhook events
t('event: test ping', readEvent({ event: 'webhook.test', message: 'hi' }).kind === 'test');
const paid = readEvent({ event: 'authorization', payment: { transaction_id: '77', amount: 25, currency: 'usd', status: 'approved', reference_id: 'FX-1', fees: 0.2 } });
t('event: approved authorization -> paid', paid.kind === 'paid' && paid.transactionId === '77' && paid.reference === 'FX-1' && paid.currency === 'USD');
t('event: authorization FAILED ignored', readEvent({ event: 'authorization', payment: { transaction_id: '77', amount: 25, status: 'FAILED' } }).kind === 'ignore');
t('event: transaction id "0" ignored', readEvent({ event: 'authorization', payment: { transaction_id: '0', amount: 25, status: 'APPROVED' } }).kind === 'ignore');
t('event: declined', readEvent({ event: 'declined', payment: { transaction_id: '0', status: 'DECLINED', reference_id: 'FX-1' } }).kind === 'declined');
const v = readEvent({ event: 'void', payment: { original_transaction_id: '77', amount: 25, status: 'CANCELLED' } });
t('event: void -> reversed', v.kind === 'reversed' && v.originalTransactionId === '77' && !v.partial);
const pr = readEvent({ event: 'refund', payment: { original_transaction_id: '77', amount: 5, status: 'APPROVED', is_partial: true } });
t('event: partial refund flagged', pr.kind === 'reversed' && pr.partial);
t('event: declined refund ignored', readEvent({ event: 'refund', payment: { original_transaction_id: '77', status: 'DECLINED' } }).kind === 'ignore');
t('event: unknown ignored', readEvent({ event: 'chargeback' }).kind === 'ignore');

// lookups
t('lookup approved', readLookup({ responseCode: '2001', params: { tranStatusDesc: 'APPROVED', transactionId: '9', amount: '25.00' } }).kind === 'approved');
t('lookup pending is not approved', readLookup({ responseCode: '2001', params: { tranStatusDesc: 'PENDING', transactionId: '9' } }).kind === 'other');
t('lookup error is not approved', readLookup({ responseCode: '5310', responseMsg: 'not found' }).kind === 'other');

// the new builders
const reg = registerWebhookBody({ merchantUid: 'M', apiUserId: 'U', apiKey: 'K', storeId: 'S', hppKey: 'H', baseUrl: 'x' }, 'https://x.supabase.co/functions/v1/waafi-webhook');
t('register envelope', reg.serviceName === 'WEBHOOK_REGISTER' && reg.serviceParams.storeId === 'S' && String(reg.serviceParams.url).endsWith('/waafi-webhook'));
t('lookup envelope', lookupBody({ merchantUid: 'M', apiUserId: 'U', apiKey: 'K', storeId: 'S', hppKey: 'H', baseUrl: 'x' }, 'FX-1').serviceParams.referenceId === 'FX-1');

console.log(`\n${pass}/${pass + fail} passed`);
if (fail) process.exitCode = 1;
