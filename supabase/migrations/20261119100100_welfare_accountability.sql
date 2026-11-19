-- Fiqi Xirsi — maaraynta samafalka iyo xisaabtanka
-- (community welfare management and accountability)
--
-- The chain this schema exists to make auditable:
--
--   ololaha (campaign)
--     <- wax-ku-biirin (contributions: who gave, how, when)
--     -> kharash (expenses: what it bought, approved by whom)
--        -> ka faa'iidaystayaal (beneficiaries, private)
--
-- Visibility, decided deliberately:
--   PUBLIC  campaigns, their totals, and approved expenses — so anyone can
--           verify what was raised and where it went.
--   PRIVATE who contributed and how much, and every beneficiary identity —
--           these need a login, because naming beneficiaries exposes
--           vulnerable people and naming donors exposes their wealth.
--
-- Money is numeric(14,2): never floating point.

-- ------------------------------------------------------------ categories --
create type public.campaign_category as enum (
  'Biyo',              -- water: wells, berkads, trucking
  'Caafimaad',         -- health and medical emergencies
  'Waxbarasho',        -- education, school fees, scholarships
  'Masaajid',          -- mosque construction and upkeep
  'Agoon iyo Carmal',  -- orphans and widows
  'Abaar',             -- drought and emergency relief
  'Nabad',             -- peacebuilding and conflict resolution
  'Aas iyo Duco',      -- funerals
  'Dhisme',            -- construction and infrastructure
  'Kale'               -- other
);

create type public.campaign_status as enum ('qabyo', 'furan', 'xiran');
-- qabyo = draft, furan = open, xiran = closed

create type public.contribution_method as enum (
  'EVC Plus', 'Zaad', 'Sahal', 'eDahab',
  'Dahabshiil', 'Taaj', 'Amal',
  'Bangi',   -- bank transfer
  'Lacag caddaan',  -- cash
  'Kale'
);

create type public.contribution_status as enum ('ballanqaad', 'la helay', 'la joojiyay');
-- ballanqaad = pledged, la helay = received, la joojiyay = cancelled

create type public.expense_status as enum ('qabyo', 'la gudbiyay', 'la ansixiyay', 'la diiday');
-- draft, submitted, approved, rejected

-- -------------------------------------------------------------- campaigns --
create table if not exists public.campaigns (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null check (char_length(btrim(title)) between 3 and 200),
  summary      text check (summary is null or char_length(summary) <= 500),
  description  text check (description is null or char_length(description) <= 8000),

  category     public.campaign_category not null default 'Kale',
  status       public.campaign_status   not null default 'qabyo',

  goal_amount  numeric(14,2) check (goal_amount is null or goal_amount > 0),
  currency     text not null default 'USD' check (currency in ('USD', 'SOS')),

  starts_on    date,
  ends_on      date,
  location     text check (location is null or char_length(location) <= 200),
  cover_image  text,

  -- A campaign is invisible to the public until this is set.
  is_published boolean not null default false,

  created_by   uuid references public.profiles (id) on delete set null,

  constraint campaigns_dates_ordered check (ends_on is null or starts_on is null or ends_on >= starts_on)
);

comment on table public.campaigns is 'Ololeyaasha lacag-ururinta iyo mashaariicda';

create index if not exists campaigns_published_idx on public.campaigns (is_published, status);
create index if not exists campaigns_category_idx  on public.campaigns (category);

-- ----------------------------------------------------------- contributions --
create table if not exists public.contributions (
  id             uuid primary key default gen_random_uuid(),
  created_at     timestamptz not null default now(),

  campaign_id    uuid not null references public.campaigns (id) on delete cascade,

  -- A contributor need not have an account: most give over mobile money and
  -- are recorded by the treasurer. profile_id links the row to a portal user
  -- when there is one, so that member can see their own history.
  profile_id     uuid references public.profiles (id) on delete set null,
  donor_name     text not null check (char_length(btrim(donor_name)) between 2 and 160),
  donor_phone    text check (donor_phone is null or char_length(btrim(donor_phone)) between 5 and 32),
  is_anonymous   boolean not null default false,

  amount         numeric(14,2) not null check (amount > 0),
  currency       text not null default 'USD' check (currency in ('USD', 'SOS')),

  method         public.contribution_method not null default 'EVC Plus',
  reference      text check (reference is null or char_length(reference) <= 120),
  received_on    date not null default current_date,
  status         public.contribution_status not null default 'la helay',
  note           text check (note is null or char_length(note) <= 2000),

  recorded_by    uuid references public.profiles (id) on delete set null
);

comment on table public.contributions is 'Wax-ku-biirinta xubnaha iyo deeq-bixiyaasha';
comment on column public.contributions.reference is
  'Tixraaca lacag-dhiibashada, tusaale lambarka SMS-ka EVC Plus';

create index if not exists contributions_campaign_idx on public.contributions (campaign_id);
create index if not exists contributions_profile_idx  on public.contributions (profile_id);
create index if not exists contributions_date_idx     on public.contributions (received_on desc);

-- ---------------------------------------------------------------- expenses --
create table if not exists public.expenses (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),

  campaign_id      uuid not null references public.campaigns (id) on delete cascade,

  title            text not null check (char_length(btrim(title)) between 3 and 200),
  description      text check (description is null or char_length(description) <= 4000),
  amount           numeric(14,2) not null check (amount > 0),
  currency         text not null default 'USD' check (currency in ('USD', 'SOS')),

  payee            text check (payee is null or char_length(payee) <= 200),
  spent_on         date not null default current_date,
  receipt_url      text,

  status           public.expense_status not null default 'qabyo',
  recorded_by      uuid references public.profiles (id) on delete set null,
  approved_by      uuid references public.profiles (id) on delete set null,
  approved_at      timestamptz,
  decision_note    text check (decision_note is null or char_length(decision_note) <= 1000),

  -- An approved expense must say who approved it and when.
  constraint expenses_approval_complete check (
    status <> 'la ansixiyay' or (approved_by is not null and approved_at is not null)
  )
);

comment on table public.expenses is 'Kharashyada laga bixiyay ololayaasha';

create index if not exists expenses_campaign_idx on public.expenses (campaign_id);
create index if not exists expenses_status_idx   on public.expenses (status);

-- The person who records an expense may not be the person who approves it.
create or replace function public.guard_expense_approval()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'la ansixiyay' then
    new.approved_by := coalesce(new.approved_by, (select auth.uid()));
    new.approved_at := coalesce(new.approved_at, now());

    if new.approved_by is not distinct from new.recorded_by then
      raise exception 'Qofka kharashka diiwaan geliyay ma ansixin karo isagu'
        using errcode = '42501';
    end if;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists expenses_guard_approval on public.expenses;
create trigger expenses_guard_approval
  before insert or update on public.expenses
  for each row execute function public.guard_expense_approval();

-- ----------------------------------------------------------- beneficiaries --
-- Never public. Naming who received help can expose vulnerable households.
create table if not exists public.beneficiaries (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),

  campaign_id     uuid not null references public.campaigns (id) on delete cascade,
  expense_id      uuid references public.expenses (id) on delete set null,

  full_name       text not null check (char_length(btrim(full_name)) between 2 and 160),
  phone           text check (phone is null or char_length(btrim(phone)) between 5 and 32),
  household_size  integer check (household_size is null or (household_size > 0 and household_size <= 100)),
  village         text check (village is null or char_length(village) <= 160),
  district        text check (district is null or char_length(district) <= 160),
  support_given   text check (support_given is null or char_length(support_given) <= 1000),
  note            text check (note is null or char_length(note) <= 2000),

  recorded_by     uuid references public.profiles (id) on delete set null
);

comment on table public.beneficiaries is
  'Dadka la caawiyay — xog gaar ah, weligeed lama muujiyo dadweynaha';

create index if not exists beneficiaries_campaign_idx on public.beneficiaries (campaign_id);

-- ------------------------------------------------------------ updated_at --
drop trigger if exists campaigns_set_updated_at on public.campaigns;
create trigger campaigns_set_updated_at
  before update on public.campaigns
  for each row execute function public.set_updated_at();

-- ------------------------------------------------------------------- RLS --
alter table public.campaigns     enable row level security;
alter table public.contributions enable row level security;
alter table public.expenses      enable row level security;
alter table public.beneficiaries enable row level security;

-- Campaigns: the public sees published ones; staff see everything.
drop policy if exists "anyone may read published campaigns" on public.campaigns;
create policy "anyone may read published campaigns"
  on public.campaigns for select
  to anon, authenticated
  using (is_published or public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "staff may create campaigns" on public.campaigns;
create policy "staff may create campaigns"
  on public.campaigns for insert
  to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "staff may edit campaigns" on public.campaigns;
create policy "staff may edit campaigns"
  on public.campaigns for update
  to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete campaigns" on public.campaigns;
create policy "maamule may delete campaigns"
  on public.campaigns for delete
  to authenticated
  using (public.has_role('maamule'));

-- Contributions: never public. A member sees their own; staff see all.
drop policy if exists "staff and owners may read contributions" on public.contributions;
create policy "staff and owners may read contributions"
  on public.contributions for select
  to authenticated
  using (
    public.has_role('maamule', 'xisaabiye', 'guddi')
    or profile_id = (select auth.uid())
  );

drop policy if exists "treasurer may record contributions" on public.contributions;
create policy "treasurer may record contributions"
  on public.contributions for insert
  to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "treasurer may correct contributions" on public.contributions;
create policy "treasurer may correct contributions"
  on public.contributions for update
  to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete contributions" on public.contributions;
create policy "maamule may delete contributions"
  on public.contributions for delete
  to authenticated
  using (public.has_role('maamule'));

-- Expenses: approved ones are public — this is the accountability story.
drop policy if exists "anyone may read approved expenses" on public.expenses;
create policy "anyone may read approved expenses"
  on public.expenses for select
  to anon, authenticated
  using (
    (status = 'la ansixiyay' and exists (
      select 1 from public.campaigns c
      where c.id = expenses.campaign_id and c.is_published
    ))
    or public.has_role('maamule', 'xisaabiye', 'guddi')
  );

drop policy if exists "treasurer may record expenses" on public.expenses;
create policy "treasurer may record expenses"
  on public.expenses for insert
  to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

-- The committee approves; the treasurer edits what is not yet approved.
drop policy if exists "committee approves and treasurer edits expenses" on public.expenses;
create policy "committee approves and treasurer edits expenses"
  on public.expenses for update
  to authenticated
  using (
    public.has_role('maamule', 'guddi')
    or (public.has_role('xisaabiye') and status in ('qabyo', 'la diiday'))
  )
  with check (
    public.has_role('maamule', 'guddi')
    or (public.has_role('xisaabiye') and status in ('qabyo', 'la gudbiyay', 'la diiday'))
  );

drop policy if exists "maamule may delete expenses" on public.expenses;
create policy "maamule may delete expenses"
  on public.expenses for delete
  to authenticated
  using (public.has_role('maamule'));

-- Beneficiaries: staff only, never anon, never ordinary members.
drop policy if exists "staff may read beneficiaries" on public.beneficiaries;
create policy "staff may read beneficiaries"
  on public.beneficiaries for select
  to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "staff may record beneficiaries" on public.beneficiaries;
create policy "staff may record beneficiaries"
  on public.beneficiaries for insert
  to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "staff may edit beneficiaries" on public.beneficiaries;
create policy "staff may edit beneficiaries"
  on public.beneficiaries for update
  to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete beneficiaries" on public.beneficiaries;
create policy "maamule may delete beneficiaries"
  on public.beneficiaries for delete
  to authenticated
  using (public.has_role('maamule'));

-- ------------------------------------------------- public totals, no PII --
-- Aggregates only: amounts and counts, never a donor name. This view is owned
-- by postgres and so reads past the RLS on contributions on purpose — that is
-- exactly what lets the public see a verified total without seeing who gave.
create or replace view public.campaign_totals as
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
  coalesce(r.contributor_count, 0)                                as contributor_count,
  coalesce(s.total_spent, 0)::numeric(14,2)                       as total_spent,
  coalesce(r.total_raised, 0)::numeric(14,2)
    - coalesce(s.total_spent, 0)::numeric(14,2)                   as balance
from public.campaigns c
left join lateral (
  select sum(amount) as total_raised, count(*) as contributor_count
  from public.contributions
  where campaign_id = c.id and status = 'la helay'
) r on true
left join lateral (
  select sum(amount) as total_spent
  from public.expenses
  where campaign_id = c.id and status = 'la ansixiyay'
) s on true
where c.is_published;

comment on view public.campaign_totals is
  'Wadarta guud ee ololaha — lacagta la ururiyay iyo tii la bixiyay, magacyo la''aan';

grant select on public.campaign_totals to anon, authenticated;
