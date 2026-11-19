-- Fiqi Xirsi — rasiidyada iyo adkeynta casuumadda
-- (receipts, and hardening the invite flow)

-- ===================================================== invite hardening ==
-- The previous version gave a new account the role stored against its email
-- in user_invites. With no outbound email configured, email ownership is not
-- proven at sign-up, so anyone who knew an invited address could register it
-- first and inherit the role — a treasurer role, for example.
--
-- From now on a new account is ALWAYS created as 'xubin'. Roles are granted
-- only by an administrator, through the portal (which calls the
-- maamul-isticmaale Edge Function, running with the service key on the
-- server). Nothing a person types at sign-up — email or metadata — can
-- influence their role. user_invites is kept as a record of who invited whom.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'xubin'), '@', 1)
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    'xubin'  -- never derived from user-supplied data
  )
  on conflict (id) do nothing;

  -- Bookkeeping only: mark the invite as taken up. Grants nothing.
  update public.user_invites
     set used_at = now()
   where email = lower(btrim(coalesce(new.email, ''))) and used_at is null;

  return new;
end;
$$;

alter table public.user_invites
  add column if not exists link_sent_at timestamptz;

comment on table public.user_invites is
  'Diiwaanka casuumadaha — cidda la casuumay iyo doorka loo qorsheeyay. Doorka waxaa bixiya maamulaha oo keliya.';

-- ============================================================ receipts ==
-- Every received contribution gets a sequential receipt number and an
-- unguessable token. The token is what goes in the link sent to the donor,
-- so a receipt can be opened by whoever has the link and by nobody who is
-- merely guessing — the number alone is not enough.

create sequence if not exists public.receipt_seq;

alter table public.contributions
  add column if not exists receipt_no    bigint unique,
  add column if not exists receipt_token uuid not null default gen_random_uuid();

create unique index if not exists contributions_receipt_token_idx on public.contributions (receipt_token);

create or replace function public.assign_receipt_no()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'la helay' and new.receipt_no is null then
    new.receipt_no := nextval('public.receipt_seq');
  end if;
  return new;
end;
$$;

drop trigger if exists contributions_receipt_no on public.contributions;
create trigger contributions_receipt_no
  before insert or update on public.contributions
  for each row execute function public.assign_receipt_no();

-- Backfill anything already received.
update public.contributions set receipt_no = nextval('public.receipt_seq')
 where status = 'la helay' and receipt_no is null;

/**
 * The public receipt. Returns only what belongs on a receipt: never the
 * donor's phone, and only the last four characters of the payment
 * reference — enough for the donor to match it to their SMS.
 */
create or replace function public.receipt(p_token uuid)
returns table (
  receipt_no     text,
  donor_name     text,
  is_anonymous   boolean,
  amount         numeric,
  currency       text,
  fund           text,
  method         text,
  reference_tail text,
  received_on    date,
  campaign_title text,
  campaign_slug  text,
  campaign_public boolean,
  org_name       text,
  org_phone      text,
  org_address    text,
  recorded_by    text
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    'R-' || to_char(c.received_on, 'YYYY') || '-' || lpad(c.receipt_no::text, 4, '0'),
    -- Receipt links get forwarded, so an anonymous gift stays anonymous here too.
    case when c.is_anonymous then null else c.donor_name end,
    c.is_anonymous,
    c.amount,
    c.currency,
    c.fund::text,
    c.method::text,
    case when c.reference is null then null
         else right(c.reference, 4) end,
    c.received_on,
    ca.title,
    ca.slug,
    ca.is_published,
    s.org_name,
    s.phone,
    s.address,
    p.full_name
  from public.contributions c
  join public.campaigns ca on ca.id = c.campaign_id
  left join public.org_settings s on s.id = 1
  left join public.profiles p on p.id = c.recorded_by
  where c.receipt_token = p_token
    and c.status = 'la helay'
$$;

revoke all on function public.receipt(uuid) from public;
grant execute on function public.receipt(uuid) to anon, authenticated;
