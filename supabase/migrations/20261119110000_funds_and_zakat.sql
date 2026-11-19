-- Fiqi Xirsi — sanduuqyada iyo kala-soocidda zakada
-- (restricted funds, and keeping zakat separate)
--
-- Why this exists: zakat is not the organisation's money to spend freely. It
-- may only go to the eight categories named in Quran 9:60, and it must not be
-- mixed with general donations or used for running costs. Mixing the two is
-- the single most likely way for a community fund to lose religious
-- legitimacy and the community's trust.
--
-- So the separation is enforced by the database, not by a UI warning:
--   * every contribution and every expense carries a fund type
--   * a zakat expense must name which of the eight categories it serves
--   * an expense can never be approved if it would overdraw its own fund
--
-- The eight categories are listed in the standard transliteration. Scholars
-- differ on how some of them apply (for example whether building a mosque is
-- fi sabilillah). This schema deliberately does not encode a ruling: it
-- records the category the organisation's own scholar decided on.

create type public.fund_type as enum (
  'Guud',    -- general donations, free to spend on the stated purpose
  'Zakada',  -- zakat, restricted to the eight categories
  'Sadaqo',  -- sadaqah, voluntary charity
  'Gaar'     -- earmarked/restricted to a specific stated purpose
);

create type public.zakat_category as enum (
  'Fuqaraa',               -- the poor
  'Masaakiin',             -- the needy
  'Caamiliin',             -- those who administer zakat
  'Muallafatu quluubuhum', -- those whose hearts are to be reconciled
  'Riqaab',                -- freeing captives
  'Gaarimiin',             -- those in debt
  'Fii sabiilillaah',      -- in the cause of God
  'Ibnu sabiil'            -- the stranded traveller
);

comment on type public.fund_type is
  'Nooca sanduuqa: Guud | Zakada | Sadaqo | Gaar';
comment on type public.zakat_category is
  'Siddeedda qaybood ee zakada — Quraan 9:60';

-- --------------------------------------------------------------- columns --
alter table public.contributions
  add column if not exists fund public.fund_type not null default 'Guud';

alter table public.expenses
  add column if not exists fund public.fund_type not null default 'Guud',
  add column if not exists zakat_category public.zakat_category;

comment on column public.contributions.fund is 'Sanduuqa lacagtu ka timid';
comment on column public.expenses.zakat_category is
  'Waa qasab marka sanduuqu yahay Zakada';

create index if not exists contributions_fund_idx on public.contributions (campaign_id, fund);
create index if not exists expenses_fund_idx      on public.expenses (campaign_id, fund);

-- A zakat expense must name its category; a non-zakat expense must not.
alter table public.expenses
  drop constraint if exists expenses_zakat_category_required;
alter table public.expenses
  add constraint expenses_zakat_category_required check (
    (fund = 'Zakada' and zakat_category is not null)
    or (fund <> 'Zakada' and zakat_category is null)
  );

-- ------------------------------------------------- the no-overdraw rule --
-- An approved expense may never exceed what that fund actually holds for that
-- campaign. This is what stops zakat money paying for a non-zakat cost: the
-- zakat fund simply has no balance to draw on for it.
create or replace function public.guard_fund_balance()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  available numeric(14,2);
  committed numeric(14,2);
begin
  if new.status <> 'la ansixiyay' then
    return new;
  end if;

  select coalesce(sum(amount), 0) into available
  from public.contributions
  where campaign_id = new.campaign_id
    and fund = new.fund
    and status = 'la helay';

  select coalesce(sum(amount), 0) into committed
  from public.expenses
  where campaign_id = new.campaign_id
    and fund = new.fund
    and status = 'la ansixiyay'
    and id <> new.id;

  if committed + new.amount > available then
    raise exception
      'Sanduuqa % kuma filna: wuxuu hayaa %, waxaa horey loo bixiyay %, kharashkanna waa %',
      new.fund, available, committed, new.amount
      using errcode = '23514';
  end if;

  return new;
end;
$$;

comment on function public.guard_fund_balance is
  'Kharash lama ansixin karo haddii sanduuqu uusan haysan lacagta';

drop trigger if exists expenses_guard_fund_balance on public.expenses;
create trigger expenses_guard_fund_balance
  before insert or update on public.expenses
  for each row execute function public.guard_fund_balance();

-- ------------------------------------------- public totals, now per fund --
-- Dropped rather than replaced: the column list changes, and CREATE OR
-- REPLACE VIEW cannot rename or reorder columns.
drop view if exists public.campaign_totals;
create view public.campaign_totals as
select
  c.id                                                            as campaign_id,
  c.slug,
  c.title,
  c.category,
  c.status,
  c.currency,
  c.goal_amount,
  c.starts_on,
  c.ends_on,
  c.location,
  c.summary,
  c.cover_image,
  coalesce(r.total_raised, 0)::numeric(14,2)                      as total_raised,
  coalesce(r.pledged, 0)::numeric(14,2)                           as total_pledged,
  coalesce(r.contributor_count, 0)                                as contributor_count,
  coalesce(s.total_spent, 0)::numeric(14,2)                       as total_spent,
  coalesce(r.total_raised, 0)::numeric(14,2)
    - coalesce(s.total_spent, 0)::numeric(14,2)                   as balance
from public.campaigns c
left join lateral (
  select
    sum(amount) filter (where status = 'la helay')    as total_raised,
    sum(amount) filter (where status = 'ballanqaad')  as pledged,
    count(*)    filter (where status = 'la helay')    as contributor_count
  from public.contributions
  where campaign_id = c.id
) r on true
left join lateral (
  select sum(amount) as total_spent
  from public.expenses
  where campaign_id = c.id and status = 'la ansixiyay'
) s on true
where c.is_published;

grant select on public.campaign_totals to anon, authenticated;

-- Per-fund balances, so a report never shows only one combined number.
drop view if exists public.fund_totals;
create view public.fund_totals as
select
  c.id                                           as campaign_id,
  c.slug,
  f.fund,
  coalesce(r.raised, 0)::numeric(14,2)           as raised,
  coalesce(s.spent, 0)::numeric(14,2)            as spent,
  (coalesce(r.raised, 0) - coalesce(s.spent, 0))::numeric(14,2) as balance
from public.campaigns c
cross join unnest(enum_range(null::public.fund_type)) as f(fund)
left join lateral (
  select sum(amount) as raised
  from public.contributions
  where campaign_id = c.id and fund = f.fund and status = 'la helay'
) r on true
left join lateral (
  select sum(amount) as spent
  from public.expenses
  where campaign_id = c.id and fund = f.fund and status = 'la ansixiyay'
) s on true
where c.is_published
  and (coalesce(r.raised, 0) <> 0 or coalesce(s.spent, 0) <> 0);

comment on view public.fund_totals is
  'Haraaga sanduuq kasta — si zakada aan loogu darin lacagta guud';

grant select on public.fund_totals to anon, authenticated;
