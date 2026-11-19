# Fiqi Xirsi — Garasho Dhaqan iyo Guri Nabaddeed

Static website for Fiqi Xirsi, a Somali cultural organisation working on peace,
conflict resolution and community development. Plain HTML, CSS and ES modules —
no build step — with a [Supabase](https://supabase.com) backend for the three
features that need to store data.

| | |
|---|---|
| **Live site** | https://fiqigroup2026-dev.github.io/Fiqigroupsolution/ |
| **Supabase project** | `bqcvittywmifvpbhztnw` (eu-central-1) |
| **Local preview** | `npm install && npm run dev` → http://localhost:5173 |

---

## Pages

| File | What it is |
|---|---|
| `index.html` | Home page: hero, programmes, approach, impact stats, elders, news, get involved, contact form. |
| `diiwaanka-ceelasha.html` | **Diiwaanka Ceelasha** — the well registry. Searchable, filterable list of wells read from Supabase, plus a form to submit a new one for review. |
| `casuumadda-caaqillada.html` | **Casuumadda Caaqillada** — composes a Somali invitation for an elder, previews it, opens it in WhatsApp, and logs it. |

## Layout

```
.
├── index.html                      home page
├── diiwaanka-ceelasha.html         well registry
├── casuumadda-caaqillada.html      elder invitations
├── ololeyaasha.html                public accountability page
├── soo-gal.html                    sign in / sign up
├── maamulka.html                   portal dashboard
├── css/
│   ├── site.css                    shared stylesheet, public site
│   └── portal.css                  portal design layer: auth, dashboard, tables
├── js/
│   ├── config.js                   public Supabase URL + anon key
│   ├── supabase-client.js          shared browser client (supabase-js from CDN)
│   ├── site.js                     sticky nav, scroll reveals, count-up, toast
│   ├── contact-form.js             contact form → contact_messages
│   ├── wells.js                    registry list, filters, submissions
│   ├── invitations.js              invitation text, WhatsApp hand-off, logging
│   ├── auth.js                     session, roles, money and date formatting
│   ├── soo-gal.js                  sign in / sign up
│   ├── maamulka.js                 dashboard views and forms
│   └── ololeyaasha.js              public accountability page
├── assets/
│   ├── img/                        logo, hero, about, story, elders, news
│   ├── fonts/                      Spectral woff2 subsets (OFL, see archive note)
│   └── js/image-slot.js            <image-slot> custom element
├── scripts/dev-server.mjs          dependency-free static server for npm run dev
├── supabase/
│   ├── config.toml                 Supabase CLI config
│   └── migrations/                 schema, in order
└── archive/                        original single-file export (see below)
```

## Getting started

```bash
npm install          # installs the Supabase CLI only
npm run dev          # serves the site at http://localhost:5173
```

The pages load `supabase-js` from jsDelivr as an ES module, so they must be
served over HTTP — opening the `.html` files straight off disk will not work.

## The welfare portal

The portal is the accountability half of the site: it records who contributed,
what the money bought, and who approved the spending.

| Page | Who it is for |
|---|---|
| `ololeyaasha.html` | **Public.** Campaign totals, per-fund balances and every approved expense. No login. |
| `soo-gal.html` | Sign in or create an account. |
| `maamulka.html` | The dashboard. One page, several views, filtered by role. |

### Roles

| Role | Can |
|---|---|
| `maamule` (admin) | Everything, including changing other people's roles |
| `xisaabiye` (treasurer) | Record campaigns, contributions, expenses, beneficiaries |
| `guddi` (committee) | Approve or reject expenses — but never record them |
| `xubin` (member) | See their own contributions and the published reports |

New sign-ups always start as `xubin`. Only a `maamule` can promote anyone, and
the database rejects a user trying to promote themselves.

### The three rules the database enforces

These are triggers and policies, not UI checks, so they hold even if someone
calls the API directly:

1. **Nobody approves their own spending.** If the person who recorded an
   expense is the one approving it, Postgres refuses.
2. **A fund cannot be overdrawn.** Approving an expense fails if its own fund
   does not hold the money — so general spending can never quietly borrow from
   zakat, even when the campaign as a whole has a balance.
3. **Zakat stays separate.** A zakat expense must name one of the eight
   categories (Quran 9:60); a non-zakat expense must not carry one.

Funds are `Guud` (general), `Zakada` (zakat), `Sadaqo` (sadaqah) and `Gaar`
(earmarked). The eight zakat categories are recorded, not interpreted — the
schema deliberately encodes no ruling on contested questions, so the
organisation's own scholar decides and the record reflects that decision.

### Creating the first administrator

The role guard only applies to logged-in users, because something has to be
able to appoint the first `maamule` when none exists yet. From the Supabase SQL
editor:

```sql
update public.profiles set role = 'maamule'
where id = (select id from auth.users where email = 'you@example.com');
```

> **You need a second person.** Because no one may approve their own expense,
> a single admin cannot complete the spending flow alone. Appoint at least one
> real `guddi` member before recording expenses.

## Database

Six tables, all with Row Level Security enabled. The migrations in
`supabase/migrations/` are the source of truth and have already been applied to
the project above.

| Table | Public visitor can | Public visitor cannot |
|---|---|---|
| `contact_messages` | `INSERT` a message | read anything back |
| `wells` | `SELECT` rows where `is_approved = true`, `INSERT` with `is_approved = false` | read pending rows, approve its own submission |
| `invitations` | `INSERT` a log entry | read anything back |
| `profiles` | nothing | read or change anyone's role |
| `campaigns` | `SELECT` published ones | see drafts |
| `contributions` | nothing at all | see who gave, or how much |
| `expenses` | `SELECT` approved ones on published campaigns | see drafts or pending ones |
| `beneficiaries` | nothing at all | see who received help |

Two views carry the public numbers without exposing anyone: `campaign_totals`
(amounts and counts per campaign) and `fund_totals` (balance per fund). Both
are aggregate-only, which is what lets a stranger verify a total without
learning a single donor's name.

Two consequences worth knowing:

- **Nothing submitted through a form is publicly readable.** Contact messages
  and invitations have no `SELECT` policy at all, so names and phone numbers
  cannot be read with the anon key. Read them in the Supabase dashboard under
  *Table Editor*, or from a trusted backend with the `service_role` key.
- **The well registry is moderated.** A submission arrives with
  `is_approved = false` and stays invisible until someone flips the flag. The
  RLS policy rejects an insert that tries to set it `true`, so this cannot be
  bypassed from the browser.

To approve a submitted well:

```sql
update public.wells set is_approved = true where id = '<uuid>';
```

### Applying migrations

They are already applied. For future changes:

```bash
npm run db:link       # supabase link --project-ref bqcvittywmifvpbhztnw
npm run db:push       # applies anything new in supabase/migrations/
```

`db:link` and `db:push` need `SUPABASE_ACCESS_TOKEN` and the database password —
copy `.env.example` to `.env` and fill them in. `.env` is gitignored.

## Keys and secrets

`js/config.js` contains the Supabase URL and the **anon key**, and both are
committed on purpose. The anon key is a browser key: it grants exactly what the
RLS policies above allow and nothing more. It is not a secret.

The keys that *are* secrets — `service_role` and your personal access token —
bypass RLS entirely. They belong in `.env` or in CI secrets, never in a file
under `js/` and never in a commit.

## Deployment

There is no build step, so GitHub Pages can serve the repository root directly.
Enable it once under **Settings → Pages → Build and deployment**:

- **Source:** Deploy from a branch
- **Branch:** `main`, folder `/ (root)`

Every push to `main` then republishes the site. `.nojekyll` is committed so
Pages serves the files as-is instead of running them through Jekyll.

> An Actions-based workflow is the other option, but pushing a file under
> `.github/workflows/` requires a token with the `workflow` scope. The
> branch-based setting above needs no workflow file and no extra scope.

If the site ends up on a different domain, update `site_url` in
`supabase/config.toml`, the `<link rel="canonical">` in `index.html`, and the
URLs in `robots.txt` and `sitemap.xml`.

## Notes on the content

A few things are deliberately left as they were found, and are worth a decision
by someone who knows the organisation:

- **Nine elder photos and one news image are empty placeholders.** The slots
  `fx-elder-9` … `fx-elder-17` and `fx-news-3` in `index.html` have no image,
  so they render as captioned placeholders. Drop a file into `assets/img/` and
  add a `src="assets/img/…"` to the matching `<image-slot>` to fill one.
- **The impact numbers are placeholders** from the original design: 28 disputes
  resolved, 12k people reached, 40 trainings, 15 years. They are hard-coded in
  the `data-count` attributes in `index.html`.
- **Footer links for the privacy policy, terms and annual report point at `#`.**
  Those three pages do not exist yet.
- **Social links point at `#`.** Facebook, X and WhatsApp in the footer need
  real URLs.

### `<image-slot>`

The images sit inside a custom element, `assets/js/image-slot.js`, carried over
from the design tool the page was built in. It renders its `src` as a normal
image and is read-only outside that tool, so it works fine here. One trade-off:
because it draws into a shadow root, search engines and social previews do not
see those images — which is why the Open Graph tags point at
`assets/img/hero.webp` directly. Converting the slots to plain `<img>` tags
would fix that, at the cost of re-creating the circle and crop styling the
element provides.

### `archive/`

`archive/FQ Group – Fiqi Xirsi.html` is the original 1.6 MB single-file export
this repository was unpacked from, kept for provenance. Everything in it now
exists as a real file: 14 images, 20 Spectral font subsets and the
`image-slot.js` component were base64-encoded inside it. Its header carries the
SIL Open Font License covering the bundled Spectral fonts, which still applies
to the copies in `assets/fonts/`.
