/**
 * waafi-webhook — WaafiPay's signed notifications.
 *
 * Deployed with --no-verify-jwt: WaafiPay has no Supabase key. Instead every
 * real event is authenticated by its HMAC-SHA256 signature, keyed with the
 * secret WaafiPay issued when the portal registered this URL. Anything
 * unsigned, mis-signed or older than five minutes is refused.
 *
 *   webhook.test   -> 200 (unsigned by design; touches nothing)
 *   authorization  -> credits the payment, once, if the amount matches
 *   declined       -> marks a still-pending attempt declined
 *   void / refund  -> marks the payment reversed; the contribution becomes
 *                     'la joojiyay' so it leaves every public total
 *
 * Every event is stored in webhook_events by its event id, so WaafiPay's
 * retries (up to 8) are processed once.
 */
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import { verifyWebhook, readEvent, sameAmount } from '../_shared/waafi.ts';
import { credit, type Intent } from '../_shared/credit.ts';

const ok = (body: unknown = { ok: true }, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return ok({ error: 'method' }, 405);

  const raw = await req.text();                 // the exact bytes that were signed
  if (raw.length > 64_000) return ok({ error: 'too large' }, 413);
  let payload: any;
  try { payload = JSON.parse(raw); } catch { return ok({ error: 'bad json' }, 400); }

  const ev = readEvent(payload);
  if (ev.kind === 'test') return ok();          // registration ping: 1-second timeout, answer at once

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // ---- authenticate --------------------------------------------------
  const { data: sec } = await admin.from('integration_secrets').select('value').eq('name', 'waafi_webhook_secret').maybeSingle();
  if (!sec?.value) return ok({ error: 'not configured' }, 503);   // retried later
  const eventId = req.headers.get('x-webhook-event-id');
  const v = await verifyWebhook({
    secret: sec.value, rawBody: raw,
    signature: req.headers.get('x-webhook-signature'),
    timestamp: req.headers.get('x-webhook-timestamp'),
    eventId,
  });
  if (!v.ok) return ok({ error: v.reason }, 401);

  // ---- once per event id ---------------------------------------------
  const pay = payload?.payment || {};
  const ins = await admin.from('webhook_events').insert({
    event_id: eventId, event: String(payload.event || '').slice(0, 40),
    status: 'received', reference_id: pay.reference_id ? String(pay.reference_id).slice(0, 50) : null, payload,
  });
  if (ins.error) {
    if (ins.error.code !== '23505') return ok({ error: 'store failed' }, 500);
    const { data: prev } = await admin.from('webhook_events').select('status').eq('event_id', eventId).single();
    if (prev && !String(prev.status).startsWith('error')) return ok({ duplicate: true });
    // a previous attempt failed part-way: process it again
  }
  const mark = (status: string) => admin.from('webhook_events').update({ status: status.slice(0, 200) }).eq('event_id', eventId);

  const byRef = async (ref: string | null) => ref
    ? (await admin.from('payment_intents').select('*').eq('reference_id', ref).maybeSingle()).data
    : null;
  const byTx = async (tx: string) =>
    (await admin.from('payment_intents').select('*').eq('waafi_transaction_id', tx).maybeSingle()).data;

  try {
    if (ev.kind === 'ignore') { await mark('ignored: ' + ev.reason); return ok(); }

    if (ev.kind === 'paid') {
      const it = (await byRef(ev.reference)) || (await byTx(ev.transactionId));
      if (!it) { await mark('unmatched'); return ok(); }
      if (it.status === 'reversed') { await mark('ignored: already reversed'); return ok(); }
      if (!sameAmount(ev.amount, it.amount) || ev.currency !== 'USD') {
        // Do not credit a figure we did not ask for: leave it for a person.
        await admin.from('payment_intents').update({
          waafi_message: `Hubin: WaafiPay wuxuu sheegay ${ev.amount} ${ev.currency}, codsiguna wuxuu ahaa ${it.amount} USD`,
        }).eq('id', it.id);
        await mark('mismatch');
        return ok();
      }
      await credit(admin, it as Intent, ev.transactionId, ev.fees);
      await mark('credited');
      return ok();
    }

    if (ev.kind === 'declined') {
      const it = await byRef(ev.reference);
      if (it && it.status === 'pending') {
        await admin.from('payment_intents').update({ status: 'declined', waafi_code: ev.status, waafi_message: `webhook: ${ev.status}` })
          .eq('id', it.id).eq('status', 'pending');
      }
      await mark(it ? 'declined' : 'unmatched');
      return ok();
    }

    if (ev.kind === 'reversed') {
      const it = await byTx(ev.originalTransactionId);
      if (!it) { await mark('unmatched'); return ok(); }
      if (ev.partial) {
        // A partial refund cannot be expressed by cancelling the whole gift;
        // flag it so the treasurer records it as an expense with the receipt.
        await admin.from('payment_intents').update({ waafi_message: `Qayb ayaa la celiyay: ${ev.amount} USD` }).eq('id', it.id);
        await mark('partial refund');
        return ok();
      }
      await admin.from('payment_intents').update({ status: 'reversed', waafi_message: `${ev.via}: ${ev.amount} USD` }).eq('id', it.id);
      if (it.contribution_id) {
        const { error } = await admin.from('contributions').update({ status: 'la joojiyay' }).eq('id', it.contribution_id);
        if (error) throw error;
      }
      await mark('reversed');
      return ok();
    }

    return ok();
  } catch (e) {
    await mark('error: ' + (e as Error).message);
    return ok({ error: 'processing failed' }, 500);   // WaafiPay retries
  }
});
