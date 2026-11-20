-- Fiqi Xirsi — lacag-bixinta online (WaafiPay)
--
-- Online payments are OFF until two things are true: an administrator has
-- switched them on in Dejinta, and the WaafiPay keys exist as Supabase
-- secrets. Either one missing and the "Bixi hadda" button never appears.
--
-- Flow:
--   1. A donor asks to pay -> a payment_intent row is written FIRST, with our
--      own unguessable reference, before WaafiPay is contacted. Nothing is
--      ever charged that we have no record of.
--   2. WaafiPay pushes a PIN prompt to the donor's phone.
--   3. On approval the contribution is written by the server, linked to the
--      intent. payment_intent_id is UNIQUE on contributions, so the same
--      payment can never be credited twice — not by a retry, not by the
--      webhook arriving after the direct reply, not by both at once.
--   4. WaafiPay's signed webhook confirms (or reverses) it later; events are
--      de-duplicated by their event id.
--
-- Nothing here is readable or writable by the public. Only the Edge
-- Functions (service role) write; staff can read, for reconciliation.

-- ---------------------------------------------------------- off switch --
alter table public.org_settings
  add column if not exists online_payments_enabled boolean not null default false,
  add column if not exists online_payment_note text
    check (online_payment_note is null or char_length(online_payment_note) <= 300);

comment on column public.org_settings.online_payments_enabled is
  'Lacag-bixinta online (WaafiPay) — waa dansan tahay ilaa maamuluhu shido';

-- -------------------------------------------------------- intents ------
create table if not exists public.payment_intents (
  id                    uuid primary key default gen_random_uuid(),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now(),
  reference_id          text not null unique check (reference_id ~ '^[A-Za-z0-9._-]{8,50}$'),
  campaign_id           uuid not null references public.campaigns (id) on delete restrict,
  amount                numeric(14,2) not null check (amount >= 1 and amount <= 2000),
  currency              text not null default 'USD' check (currency = 'USD'),
  fund                  public.fund_type not null default 'Guud' check (fund in ('Guud', 'Zakada', 'Sadaqo')),
  donor_name            text not null check (char_length(btrim(donor_name)) between 2 and 160),
  is_anonymous          boolean not null default false,
  payer_phone           text not null check (payer_phone ~ '^252[0-9]{9}$'),
  wallet                public.contribution_method not null,
  status                text not null default 'pending'
                          check (status in ('pending', 'approved', 'declined', 'failed', 'reversed', 'expired')),
  waafi_transaction_id  text unique,
  waafi_code            text,
  waafi_message         text check (waafi_message is null or char_length(waafi_message) <= 500),
  merchant_charges      numeric(14,2),
  contribution_id       uuid references public.contributions (id) on delete set null,
  client_hash           text
);

comment on table public.payment_intents is
  'Isku-day kasta oo lacag-bixin online ah — waxaa la qoraa ka hor intaan WaafiPay la la xiriirin';
comment on column public.payment_intents.client_hash is
  'Hash of the caller IP, used only for rate limiting; the IP itself is not stored';

create index if not exists payment_intents_phone_idx  on public.payment_intents (payer_phone, created_at desc);
create index if not exists payment_intents_client_idx on public.payment_intents (client_hash, created_at desc);
create index if not exists payment_intents_status_idx on public.payment_intents (status, created_at desc);

alter table public.payment_intents enable row level security;

drop policy if exists "staff may read payment intents" on public.payment_intents;
create policy "staff may read payment intents"
  on public.payment_intents for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
-- No insert/update/delete policy: only the Edge Functions write.

drop trigger if exists payment_intents_set_updated_at on public.payment_intents;
create trigger payment_intents_set_updated_at
  before update on public.payment_intents
  for each row execute function public.set_updated_at();

-- ----------------------------------------- crediting cannot happen twice --
alter table public.contributions
  add column if not exists source text not null default 'gacan'
    check (source in ('gacan', 'waafipay')),
  add column if not exists payment_intent_id uuid unique
    references public.payment_intents (id) on delete restrict;

comment on column public.contributions.source is
  'gacan = xisaabiye ayaa geliyay · waafipay = lacag-bixin online oo nidaamku xaqiijiyay';

-- A treasurer may correct a gateway-recorded contribution's fund or note,
-- but must never be able to change what the gateway actually took.
create or replace function public.guard_gateway_contribution()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.source = 'waafipay' and (select auth.uid()) is not null then
    if new.amount is distinct from old.amount
       or new.currency is distinct from old.currency
       or new.reference is distinct from old.reference
       or new.source is distinct from old.source
       or new.payment_intent_id is distinct from old.payment_intent_id
       or new.status is distinct from old.status then
      raise exception 'Lacag-bixinta WaafiPay qiimaheeda, tixraaceeda iyo xaaladdeeda lama bedeli karo'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists contributions_guard_gateway on public.contributions;
create trigger contributions_guard_gateway
  before update on public.contributions
  for each row execute function public.guard_gateway_contribution();

-- Money the gateway took cannot be made to disappear: a reversal marks the
-- row 'la joojiyay' (done by the webhook), it is never deleted by a person.
create or replace function public.guard_gateway_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.source = 'waafipay' and (select auth.uid()) is not null then
    raise exception 'Lacag-bixinta WaafiPay lama tirtiri karo; haddii la celiyay, waxay noqonaysaa "la joojiyay"'
      using errcode = '42501';
  end if;
  return old;
end;
$$;

drop trigger if exists contributions_guard_gateway_delete on public.contributions;
create trigger contributions_guard_gateway_delete
  before delete on public.contributions
  for each row execute function public.guard_gateway_delete();

-- ------------------------------------------------ webhook de-duplication --
create table if not exists public.webhook_events (
  event_id     text primary key,
  received_at  timestamptz not null default now(),
  event        text not null,
  status       text,
  reference_id text,
  payload      jsonb not null
);

create index if not exists webhook_events_ref_idx on public.webhook_events (reference_id);

alter table public.webhook_events enable row level security;

drop policy if exists "staff may read webhook events" on public.webhook_events;
create policy "staff may read webhook events"
  on public.webhook_events for select to authenticated
  using (public.has_role('maamule', 'xisaabiye'));

-- ---------------------------------------------- server-only secrets -----
-- The webhook signing secret is issued by WaafiPay at registration, which
-- the portal triggers. Edge Functions cannot write their own secrets, so it
-- is kept here: RLS on, and NO policy of any kind — the anon and
-- authenticated keys can neither read nor write it. Only the service role
-- inside the Edge Functions can.
create table if not exists public.integration_secrets (
  name        text primary key,
  value       text not null,
  updated_at  timestamptz not null default now()
);

alter table public.integration_secrets enable row level security;
revoke all on public.integration_secrets from anon, authenticated;

-- ------------------------------------------------------ audit attribution --
create or replace function public.write_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who      uuid := (select auth.uid());
  who_name text;
  upd      boolean := (tg_op = 'UPDATE');
  verb     text;
  what     text;
  line     text;
  r        record;
begin
  -- PL/pgSQL does not promise short-circuit AND, so NEW is only ever read
  -- inside an explicit 'if upd' block: on a DELETE it is null.
  if tg_op = 'DELETE' then r := old; verb := 'tirtiray';
  elsif tg_op = 'INSERT' then r := new; verb := 'abuuray';
  else r := new; verb := 'wax ka bedelay';
  end if;

  if tg_table_name = 'campaigns' then
    what := 'olole';
    line := r.title;
    if upd then
      if new.status is distinct from old.status then
        verb := case new.status when 'xiran' then 'xiray' when 'furan' then 'furay' else verb end;
      elsif new.ends_on is distinct from old.ends_on then
        verb := 'kordhiyay muddada';
        line := r.title || ' → ' || coalesce(new.ends_on::text, 'xad la''aan');
      end if;
    end if;

  elsif tg_table_name = 'contributions' then
    what := 'tabaruc';
    line := r.donor_name || ' · ' || r.amount::text || ' ' || r.currency || ' · ' || r.fund::text;

  elsif tg_table_name = 'expenses' then
    what := 'kharash';
    line := r.title || ' · ' || r.amount::text || ' ' || r.currency;
    if upd then
      if new.status is distinct from old.status then
        verb := case new.status
                  when 'la ansixiyay' then 'ansixiyay'
                  when 'la diiday'    then 'diiday'
                  when 'la gudbiyay'  then 'u gudbiyay ansixin'
                  else verb end;
      end if;
    end if;

  elsif tg_table_name = 'beneficiaries' then
    -- No name in the log line: the log is read more widely than the record.
    what := 'ka faa''iidayste';
    line := coalesce(r.village, '—') || case when r.household_size is not null
              then ' · qoys ' || r.household_size::text else '' end;

  elsif tg_table_name = 'profiles' then
    if not upd then return null; end if;          -- sign-ups are not log events
    if new.role is not distinct from old.role
       and new.is_active is not distinct from old.is_active then
      return null;                                -- only role and access changes
    end if;
    what := 'isticmaale';
    if new.is_active is distinct from old.is_active then
      verb := case when new.is_active then 'dib u furay' else 'joojiyay' end;
    else
      verb := 'bedelay doorka';
    end if;
    line := r.full_name || ' → ' || new.role::text;

  elsif tg_table_name = 'wells' then
    what := 'ceel';
    line := r.name;
    if upd then
      if new.is_approved and not old.is_approved then verb := 'ansixiyay'; end if;
    end if;
  end if;

  select full_name into who_name from public.profiles where id = who;

  -- A payment the gateway confirmed was recorded by no person: say so.
  -- (Nested, because r has no "source" column for the other tables.)
  if tg_table_name = 'contributions' then
    if r.source = 'waafipay' and who is null then
      who_name := 'WaafiPay';
    end if;
  end if;

  insert into public.audit_log (actor, actor_name, action, entity, record_id, summary)
  values (who, coalesce(who_name, case when who is null then 'Dadweyne / nidaamka' else 'Isticmaale' end),
          verb, what, r.id, line);
  return null;
end;
$$;
