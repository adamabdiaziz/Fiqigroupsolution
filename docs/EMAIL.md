# Email: how it works and how to connect it

Fiqi Group sends its own email in Somali, using the Fiqi Group layout. It sends:

| Email | Goes to | Contains |
|---|---|---|
| New help request (*Codsi cusub*) | Administrators and committee (guddi) | Category, urgency, place, household size, reference. **No name, phone or story.** Staff read those in the portal, behind sign-in and 2-step verification. |
| Request received / status changed | The person who asked, only if they gave an email | Reference, category, status in plain words, link to the status page |
| New contact-form message | Administrators | Name, reason, contact, message. "Reply" goes straight to the sender when they gave an email. |
| Expense awaiting approval | Administrators and committee, except whoever submitted it | Title, amount, campaign, payee, who submitted it |
| Fundraiser page / words of support awaiting approval | Administrators | Name, title, text |
| Portal invite / new password link | The person invited | The one-time link (it is also shown to the admin for WhatsApp) |

Each type can be switched off in **Portal → Dejinta → Email**, and extra
addresses can be added there. That page also has a test button and the
**send log**. The log lists every email with its result and any error, and
has a retry button. Addresses in the log are masked, and email bodies are not stored.

## How it fits together

```
help request / message / expense saved
        │  database trigger
        ▼
email_outbox row (status: sugaya) ──pg_net──▶ Edge Function "ogeysiis"
                                               │ checks the key in integration_secrets
                                               │ builds the Somali email
                                               ▼
                                        SMTP (Gmail, port 465) ──▶ inbox
                                               │
                                               ▼
                               outbox row → la diray / khalad (+ error)
```

- Saving the request never waits on email. If sending fails, the request is
  still saved and the row shows *Khalad* with the reason.
- Failed rows are retried on the next email, or with **Isku day mar kale** in
  Dejinta (up to 5 attempts).
- The SMTP password is kept only in the Edge Function secrets. It is never
  stored in the database, the repo or the browser.

## Sending: Resend on fiqigroup.org (current)

Email goes out through [Resend](https://resend.com) from the organisation's own
domain, which is far less likely to land in spam than a Gmail address.

1. In Resend, the domain **fiqigroup.org** is added and verified. Its DNS
   records (DKIM `resend._domainkey`, and SPF/MX on `send.fiqigroup.org`)
   are published.
2. Supabase → Edge Functions → Secrets holds **`RESEND_API_KEY`**.
3. Optional secrets:
   - `MAIL_FROM`: default `Fiqi Group <ogeysiis@fiqigroup.org>`.
   - `MAIL_REPLY_TO`: where replies go. Without it, replies go to the email set in Dejinta → Ururka.
4. In the portal, go to **Dejinta → Email** and press **Dir email tijaabo ah**.

Several recipients each get their own copy (Resend's batch endpoint), so staff
addresses are never shown to one another. News emails to followers carry a
`List-Unsubscribe` header and a one-tap stop link.

### Fallback: Gmail SMTP

If `RESEND_API_KEY` is removed, the function falls back to SMTP. Set
`SMTP_USER` and `SMTP_PASS` (a Gmail *app password*); port 465 is used,
because Supabase blocks 25 and 587.

## The design

Every message uses one layout (`supabase/functions/_shared/mail.ts`):

- A deep-green header with the Fiqi Group mark.
- A colour strip that says what kind of message it is:
  - emerald for good news,
  - coral for urgent,
  - saffron for "needs your decision",
  - sky for information.
- A status badge and a serif headline.
- Where it helps, either a big figure (an amount, a reference) or the 4-step tracker of a help request.
- A facts card, one solid button that works in Outlook, and a quiet footer.
- Light by default, with dark mode in clients that support it.
- A plain-text version of every message.

## Supabase Auth email (optional)

The portal does not rely on Supabase's built-in mailer. Invites and password
links are made by the `maamul-isticmaale` function and sent through the
setup above. Configure **Authentication → Emails → SMTP Settings** with the same
values only if a feature that uses Auth's own mail (for example, email change
confirmation) is turned on. The Somali templates for that are in
`supabase/templates/`.
