-- Fiqi Xirsi — diiwaanka furan iyo nolosha ololaha
-- (public contributor ledger, and campaign lifecycle)
--
-- This changes a deliberate earlier decision, on instruction: contributor
-- names and amounts are now PUBLIC by default, the way a community
-- fundraising page works. A contributor who ticks "qarsoodi" appears as
-- anonymous to the public while the treasurer still sees the real name, so
-- the ledger stays complete and auditable.
--
-- What stays private, without exception:
--   * phone numbers, notes and payment references on a contribution
--   * every beneficiary record
--   * anything on an unpublished campaign
--
-- The table itself is NOT opened up. A view exposes only the safe columns,
-- so there is no way to reach a phone number or a reference through it.

-- ------------------------------------------------------------ lifecycle --
alter table public.campaigns
  add column if not exists closed_at    timestamptz,
  add column if not exists closed_note  text check (closed_note is null or char_length(closed_note) <= 1000),
  add column if not exists cover_url    text,
  add column if not exists organiser    text check (organiser is null or char_length(organiser) <= 160);

comment on column public.campaigns.closed_at is
  'Goorta ololaha la xiray. Null = weli furan.';
comment on column public.campaigns.closed_note is
  'Sababta loo xiray, ama natiijada — waxaa arka dadweynaha.';

-- Closing and reopening a campaign keeps its own timestamp honest.
create or replace function public.guard_campaign_lifecycle()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'xiran' and (old.status is distinct from 'xiran') then
    new.closed_at := coalesce(new.closed_at, now());
  elsif new.status <> 'xiran' then
    new.closed_at := null;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists campaigns_guard_lifecycle on public.campaigns;
create trigger campaigns_guard_lifecycle
  before update on public.campaigns
  for each row execute function public.guard_campaign_lifecycle();

-- ------------------------------------------------- public contributor list --
drop view if exists public.contributions_public;
create view public.contributions_public as
select
  c.id,
  c.campaign_id,
  ca.slug                                                as campaign_slug,
  case when c.is_anonymous then 'Qof qarsoodi ah'
       else c.donor_name end                             as display_name,
  c.is_anonymous,
  c.amount,
  c.currency,
  c.fund,
  c.received_on,
  c.created_at
from public.contributions c
join public.campaigns ca on ca.id = c.campaign_id
where ca.is_published
  and c.status = 'la helay';

comment on view public.contributions_public is
  'Liiska bixiyayaasha ee dadweynaha — magac iyo qiime oo keliya. Taleefan, tixraac iyo qoraal lagama arko.';

grant select on public.contributions_public to anon, authenticated;

-- ------------------------------------------------- public expense ledger --
-- Approved expenses were already readable; this view adds the approver's
-- name, which is the point of the whole control.
drop view if exists public.expenses_public;
create view public.expenses_public as
select
  e.id,
  e.campaign_id,
  ca.slug                      as campaign_slug,
  e.title,
  e.description,
  e.amount,
  e.currency,
  e.fund,
  e.zakat_category,
  e.payee,
  e.spent_on,
  e.receipt_url,
  e.approved_at,
  ap.full_name                 as approved_by_name,
  rc.full_name                 as recorded_by_name
from public.expenses e
join public.campaigns ca on ca.id = e.campaign_id
left join public.profiles ap on ap.id = e.approved_by
left join public.profiles rc on rc.id = e.recorded_by
where ca.is_published
  and e.status = 'la ansixiyay';

comment on view public.expenses_public is
  'Kharashyada la ansixiyay — iyo cidda ansixisay, si loo arko in labo qof ay ka shaqeeyeen.';

grant select on public.expenses_public to anon, authenticated;

-- ---------------------------------------------- totals, now with timing --
drop view if exists public.campaign_totals;
create view public.campaign_totals as
select
  c.id                                                            as campaign_id,
  c.slug,
  c.title,
  c.summary,
  c.description,
  c.category,
  c.status,
  c.currency,
  c.goal_amount,
  c.starts_on,
  c.ends_on,
  c.closed_at,
  c.closed_note,
  c.location,
  c.cover_url,
  c.organiser,
  c.created_at,
  coalesce(r.total_raised, 0)::numeric(14,2)                      as total_raised,
  coalesce(r.pledged, 0)::numeric(14,2)                           as total_pledged,
  coalesce(r.contributor_count, 0)                                as contributor_count,
  r.last_gift_at,
  coalesce(s.total_spent, 0)::numeric(14,2)                       as total_spent,
  coalesce(s.expense_count, 0)                                    as expense_count,
  coalesce(r.total_raised, 0)::numeric(14,2)
    - coalesce(s.total_spent, 0)::numeric(14,2)                   as balance,
  case
    when c.goal_amount is null or c.goal_amount = 0 then null
    else least(100, round(coalesce(r.total_raised, 0) / c.goal_amount * 100, 1))
  end                                                             as percent_funded,
  case
    when c.ends_on is null then null
    else greatest(0, c.ends_on - current_date)
  end                                                             as days_left
from public.campaigns c
left join lateral (
  select
    sum(amount)  filter (where status = 'la helay')   as total_raised,
    sum(amount)  filter (where status = 'ballanqaad') as pledged,
    count(*)     filter (where status = 'la helay')   as contributor_count,
    max(created_at) filter (where status = 'la helay') as last_gift_at
  from public.contributions
  where campaign_id = c.id
) r on true
left join lateral (
  select sum(amount) as total_spent, count(*) as expense_count
  from public.expenses
  where campaign_id = c.id and status = 'la ansixiyay'
) s on true
where c.is_published;

grant select on public.campaign_totals to anon, authenticated;
