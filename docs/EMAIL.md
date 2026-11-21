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

## Connecting Gmail (free, no domain needed)

Uses the organisation's Gmail account, e.g. `fiqigroup2026@gmail.com`. Gmail
allows about 500 messages a day.

1. Sign in to that Google account and turn on **2-Step Verification**
   (myaccount.google.com → Security).
2. Create an **App password** at myaccount.google.com/apppasswords and name it
   "Fiqi Group". Google shows a 16-character password once. Copy it without
   the spaces.
3. In Supabase, open the project, then **Edge Functions → Secrets**, and add:

   | Name | Value |
   |---|---|
   | `SMTP_USER` | `fiqigroup2026@gmail.com` |
   | `SMTP_PASS` | the 16-character app password |
   | `SMTP_FROM` | optional: `Fiqi Group <fiqigroup2026@gmail.com>` |

   Paste the password **only there**. Never put it in chat, in this repo or in
   WhatsApp. `SMTP_HOST` (default `smtp.gmail.com`) and `SMTP_PORT` (default
   `465`) only need setting for a different provider. Supabase blocks ports
   25 and 587.
4. In the portal, go to **Dejinta → Email** and press
   **Dir email tijaabo ah**. A test email arrives in your inbox within a minute.

If the test fails with "Username and Password not accepted", the password is
the normal Gmail password rather than an app password, or 2-Step Verification
is off.

## Later: your own domain (better delivery)

With a domain (e.g. `fiqigroup.org`, about $10 a year), use a transactional
service such as Resend or Brevo. Verify the domain with their DNS records,
then change `SMTP_HOST`, `SMTP_PORT` (465), `SMTP_USER`, `SMTP_PASS` and
`SMTP_FROM` in the same Secrets page. Mail from your own domain is less likely
to land in spam.

## Supabase Auth email (optional)

The portal does not rely on Supabase's built-in mailer. Invites and password
links are made by the `maamul-isticmaale` function and sent through the
setup above. Configure **Authentication → Emails → SMTP Settings** with the same
values only if a feature that uses Auth's own mail (for example, email change
confirmation) is turned on. The Somali templates for that are in
`supabase/templates/`.
