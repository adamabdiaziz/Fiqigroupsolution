# WaafiPay setup

Online donations use WaafiPay. Donors pay from EVC Plus, Zaad or Sahal, approving
with their PIN on their own phone. The code is in place and **switched off**.
It needs a merchant account, six secrets and one button press.

## 1. Get a merchant account

WaafiPay accounts are opened **in person** at a WAAFI office: Hormuud (EVC Plus),
Telesom (Zaad) or Golis (Sahal) / WAAFI SAB.

- **Ask first whether they accept an unregistered community organisation.** Bring the committee's ID documents, a letter describing Fiqi Xirsi, and the phone number that will receive settlements.
- **Ask for both a sandbox (test) and a live account.**
- **Ask for every one of these values:**

| Value | Supabase secret name |
|---|---|
| Merchant UID | `WAAFI_MERCHANT_UID` |
| API User ID | `WAAFI_API_USER_ID` |
| API Key | `WAAFI_API_KEY` |
| API URL (sandbox or live) | `WAAFI_BASE_URL` — e.g. `https://sandbox.waafipay.com` (the code appends `/asm`; https only) |
| Store ID | `WAAFI_STORE_ID` |
| HPP Key | `WAAFI_HPP_KEY` |

The live API URL is not published. WAAFI gives it to you with the live account.

## 2. Put the keys in Supabase, and nowhere else

Go to Supabase dashboard → **Edge Functions → Secrets → Add new secret**. Add
the six names above with their values.

Or use the CLI from a terminal on your own computer:

```sh
npx supabase secrets set --project-ref bqcvittywmifvpbhztnw \
  WAAFI_MERCHANT_UID=... WAAFI_API_USER_ID=... WAAFI_API_KEY=... \
  WAAFI_BASE_URL=https://sandbox.waafipay.com WAAFI_STORE_ID=... WAAFI_HPP_KEY=...
```

Do not put them in the repo, in `js/config.js`, in the portal, or in a chat
message. The functions read them at runtime. The portal shows only whether each
one is set.

Optional: set `RATE_LIMIT_SALT` to any long random string. Without it, the
rate limiter falls back to the service key as its salt.

## 3. Deploy the functions (once)

```sh
npx supabase functions deploy waafi-bixi    --project-ref bqcvittywmifvpbhztnw
npx supabase functions deploy waafi-webhook --project-ref bqcvittywmifvpbhztnw --no-verify-jwt
```

`waafi-webhook` must be deployed with `--no-verify-jwt`, because WaafiPay has no
Supabase key. It authenticates every event by its signature instead.
`supabase/config.toml` records the same setting.

## 4. Register the webhook

In the portal, go to **Dejinta → Online (WaafiPay)**. The checklist should show ✓
for all six secrets. Press **Diiwaan geli** next to "Webhook".

WaafiPay then pings
`https://bqcvittywmifvpbhztnw.supabase.co/functions/v1/waafi-webhook` and
returns a signing secret. The function stores that secret server-side in
`integration_secrets`.

If registration fails with a timeout, press it again. WaafiPay's ping allows
one second, and a cold function can miss it once.

## 5. Test in the sandbox

With the sandbox keys in place:

1. Switch on with **Shid lacag-bixinta online**. The portal warns that the keys are sandbox.
2. Open a published, open campaign. **Bixi hadda** now appears.
3. Pay $1 with a sandbox test number from WAAFI, and check the result:
   - the dialog shows "Mahadsanid" and a receipt;
   - the gift appears on the campaign page and in Tabaruca with method = the wallet;
   - Lacag-bixin online shows it as "La bixiyay".
4. Start a payment and decline it on the phone. Check that the dialog shows "Lacag lama bixin", and the portal shows "La diiday".
5. Ask WAAFI to reverse a test payment, or use their dashboard. Check that the gift becomes "La joojiyay" and leaves the public total.
6. **These sandbox gifts are real rows in the live ledger.** Before going live:
   - Ask the admin to reverse them through WaafiPay, so they show as `la joojiyay` with a full audit trail.
   - Or apply the sandbox keys to a separate Supabase project instead.

   A gateway payment cannot be deleted by hand; that is deliberate.

## 6. Go live

1. Replace the six secrets with the live values, including the live `WAAFI_BASE_URL`.
2. Press **Dib u diiwaan geli** for the webhook. Live and sandbox webhooks are separate.
3. Make a $1 live payment, and then reverse it.
4. Leave it on.

## How a payment flows

```
donor ─▶ Bixi hadda ─▶ waafi-bixi:start
                         ├─ checks: switched on · keys present · campaign open & published
                         ├─ rate limits (phone, caller, site-wide)
                         ├─ INSERT payment_intents (pending, our reference)  ◀─ always first
                         ├─ returns { reference }  ──▶ page polls waafi-bixi:status every 4 s
                         └─ background: API_PURCHASE ─▶ WaafiPay ─▶ PIN prompt on donor's phone
                                 ├─ APPROVED  ─▶ INSERT contributions (once, by intent id) ─▶ public totals
                                 ├─ DECLINED  ─▶ intent declined
                                 └─ no answer ─▶ stays pending (never guessed)

WaafiPay ─▶ waafi-webhook (signed)
              ├─ authorization ─▶ credit if not yet credited and amount matches
              ├─ declined      ─▶ mark a pending intent declined
              └─ void / refund ─▶ intent reversed, contribution 'la joojiyay'
```

## Day-to-day

The "Lacag-bixin online" view in the portal lists every attempt:

| Situation | What to do |
|---|---|
| **Hubin u baahan** (pending > 15 min) | Press **Hubi** to ask WaafiPay. If it was approved, it is credited on the spot. |
| Pending > 30 min and WaafiPay has no record | Press **Dhacay** ("not confirmed"). If WaafiPay later confirms it, the webhook still credits it. |
| "Qiimuhu kuma eka" (amount mismatch) | Contact WAAFI with the reference. The system will not credit a figure it did not ask for. |
| Partial refund | Record the refunded part as an expense with WAAFI's receipt. |

**Emergency stop:** Dejinta → Online → **Dami**. The button disappears from every
campaign immediately. Past payments are unaffected.

## Code

- `supabase/functions/_shared/waafi.ts`: phone and wallet rules, request envelopes, reply and event parsing, signature verification. It has no imports and is unit-tested: `node supabase/functions/_shared/waafi.test.ts`.
- `supabase/functions/_shared/credit.ts`: the one place a confirmed payment becomes a contribution.
- `supabase/functions/waafi-bixi/index.ts`: public `start` and `status`; staff `config`, `register_webhook`, `check` and `mark_expired`.
- `supabase/functions/waafi-webhook/index.ts`: signed events.
- `supabase/migrations/20261122090000_waafipay.sql`: `payment_intents`, `webhook_events`, `integration_secrets`, the switch, and the gateway guards.
- `js/bixi.js`: the donor dialog.
- `js/portal/views-online.js`: the portal list and the Dejinta card.
