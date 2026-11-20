# Email — connecting a sender

Without a mail server of its own, Supabase can only send auth email to the
project's own team. That is why invites and password resets have been links
the admin sends by WhatsApp. Connecting a sender fixes that, and unlocks the
Somali, Fiqi Group-branded templates in `supabase/templates/`. Supabase's free
plan refuses custom templates until a custom sender is connected.

## Option A — Gmail (free, no domain needed) · recommended to start

Uses the organisation's Gmail account, e.g. `fiqigroup2026@gmail.com`.
Gmail allows roughly 500 messages a day. That is plenty for invites,
password resets and receipts.

1. Sign in to that Google account and turn on **2-Step Verification**
   (myaccount.google.com → Security).
2. Create an **App password**: myaccount.google.com/apppasswords, then name it
   "Supabase". Google shows a 16-character password once. Copy it.
3. In Supabase → **Authentication → Emails → SMTP Settings**, turn on
   *Enable custom SMTP* and enter:

   | Field | Value |
   |---|---|
   | Sender email | `fiqigroup2026@gmail.com` |
   | Sender name | `Fiqi Group` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | `fiqigroup2026@gmail.com` |
   | Password | the 16-character app password |

   Paste the password **only there**. Never put it in chat, in this repo or in
   WhatsApp.
4. Still under Authentication → Emails, raise **Rate limits → emails per hour**
   from 2 to about 30.
5. Tell the developer it is done. The templates are then applied in one step
   from `supabase/templates/`.

## Option B — your own domain (better delivery, later)

When the organisation has a domain (e.g. `fiqigroup.org`, about $10/year),
use a transactional email service such as Resend (3,000/month free) or Brevo
(300/day free). Verify the domain with the DNS records they give you, then
put their SMTP host, port, user and key in the same Supabase form. Mail from
your own domain is less likely to land in spam than mail from a Gmail
address.

## What changes once it is connected

- Portal invites and password resets can be sent by email, as well as by
  WhatsApp link.
- People get emails in Somali, with the Fiqi Group emblem and a plain-text
  fallback link.
- "Furaha ma ilaawday?" on the sign-in page can send a reset email directly,
  instead of asking the admin.
