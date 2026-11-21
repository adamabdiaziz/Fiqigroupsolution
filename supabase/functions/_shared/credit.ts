/**
 * Turning a confirmed WaafiPay payment into a ledger entry — the one place
 * that does it, used by both the direct reply and the webhook.
 *
 * Idempotent by construction: contributions.payment_intent_id is UNIQUE in
 * the database, so if the direct reply and the webhook both arrive (or a
 * retry fires), the second insert is ignored and the existing row returned.
 */

// deno-lint-ignore no-explicit-any
type Client = any;

export interface Intent {
  id: string; reference_id: string; campaign_id: string; amount: number; currency: string; fund: string;
  donor_name: string; is_anonymous: boolean; payer_phone: string; wallet: string; status: string;
  fundraiser_id?: string | null;
  dedication_kind?: string | null; dedication_name?: string | null;
}

/** Today's date in East Africa Time (UTC+3), which is what donors see on their SMS. */
export function eatDate(now = new Date()): string {
  return new Date(now.getTime() + 3 * 3600_000).toISOString().slice(0, 10);
}

export async function credit(admin: Client, intent: Intent, transactionId: string, charges: number | null) {
  const row = {
    campaign_id: intent.campaign_id,
    donor_name: intent.donor_name,
    donor_phone: intent.payer_phone,
    is_anonymous: intent.is_anonymous,
    amount: intent.amount,
    currency: intent.currency,
    fund: intent.fund,
    method: intent.wallet,
    reference: transactionId,
    received_on: eatDate(),
    status: 'la helay',
    note: `WaafiPay · ${intent.reference_id}`,
    source: 'waafipay',
    payment_intent_id: intent.id,
    fundraiser_id: intent.fundraiser_id ?? null,
    dedication_kind: intent.dedication_name ? (intent.dedication_kind ?? null) : null,
    dedication_name: intent.dedication_kind ? (intent.dedication_name ?? null) : null,
  };

  const ins = await admin.from('contributions')
    .upsert(row, { onConflict: 'payment_intent_id', ignoreDuplicates: true })
    .select('id, receipt_token');
  if (ins.error) throw ins.error;

  let contribution = ins.data?.[0];
  if (!contribution) {
    const again = await admin.from('contributions').select('id, receipt_token').eq('payment_intent_id', intent.id).single();
    if (again.error) throw again.error;
    contribution = again.data;
  }

  const upd = await admin.from('payment_intents').update({
    status: 'approved',
    waafi_transaction_id: transactionId,
    merchant_charges: charges,
    contribution_id: contribution.id,
    waafi_message: null,
  }).eq('id', intent.id);
  if (upd.error) throw upd.error;

  return contribution as { id: string; receipt_token: string };
}
