-- Fiqi Group — help requests, money accounts, period close, required 2FA,
-- personal fundraisers and words of support.
--
-- Public submissions (help requests, fundraiser pages, words of support) go
-- through SECURITY DEFINER functions that validate, throttle and insert. The
-- tables themselves have NO public insert policy, so the public can never
-- set a status, an approver or an amount.

/* ===================================================== 1. help requests == */
create table if not exists public.help_requests (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  ref_code        text not null unique,
  full_name       text not null check (char_length(btrim(full_name)) between 2 and 160),
  phone           text not null check (char_length(btrim(phone)) between 5 and 32),
  village         text check (village is null or char_length(village) <= 160),
  district        text check (district is null or char_length(district) <= 160),
  category        text not null check (category in ('Caafimaad', 'Aas', 'Cunto', 'Biyo', 'Hoy', 'Waxbarasho', 'Mag / Diya', 'Khilaaf', 'Kale')),
  urgency         text not null default 'caadi' check (urgency in ('caadi', 'degdeg')),
  household_size  int check (household_size is null or household_size between 1 and 100),
  description     text not null check (char_length(btrim(description)) between 10 and 3000),
  for_someone_else boolean not null default false,
  status          text not null default 'cusub'
                    check (status in ('cusub', 'la eegayaa', 'la ansixiyay', 'la diiday', 'la caawiyay', 'la xiray')),
  assigned_to     uuid references public.profiles (id) on delete set null,
  decision_note   text check (decision_note is null or char_length(decision_note) <= 2000),
  support_given   text check (support_given is null or char_length(support_given) <= 1000),
  support_amount  numeric(14,2) check (support_amount is null or support_amount >= 0),
  campaign_id     uuid references public.campaigns (id) on delete set null,
  beneficiary_id  uuid references public.beneficiaries (id) on delete set null,
  decided_by      uuid references public.profiles (id) on delete set null,
  decided_at      timestamptz,
  follow_up_on    date
);
comment on table public.help_requests is 'Codsiyada caawimaadda ee bulshada — xog qarsoodi ah';
create index if not exists help_requests_status_idx on public.help_requests (status, created_at desc);
create index if not exists help_requests_assigned_idx on public.help_requests (assigned_to);
create index if not exists help_requests_campaign_idx on public.help_requests (campaign_id);
create index if not exists help_requests_beneficiary_idx on public.help_requests (beneficiary_id);
create index if not exists help_requests_decided_idx on public.help_requests (decided_by);

drop trigger if exists help_requests_set_updated_at on public.help_requests;
create trigger help_requests_set_updated_at before update on public.help_requests
  for each row execute function public.set_updated_at();

-- Approving or refusing is the committee's call; who and when are recorded by the database.
create or replace function public.guard_help_decision()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status in ('la ansixiyay', 'la diiday') then
    if (select auth.uid()) is not null and not public.has_role('maamule', 'guddi') then
      raise exception 'Guddiga ama maamulaha ayaa go''aamin kara codsiga' using errcode = '42501';
    end if;
    new.decided_by := (select auth.uid());
    new.decided_at := now();
  end if;
  new.ref_code := old.ref_code;          -- the requester's reference never changes
  return new;
end; $$;
revoke execute on function public.guard_help_decision() from public, anon, authenticated;
drop trigger if exists help_requests_guard on public.help_requests;
create trigger help_requests_guard before update on public.help_requests
  for each row execute function public.guard_help_decision();

alter table public.help_requests enable row level security;
drop policy if exists "staff read help requests" on public.help_requests;
create policy "staff read help requests" on public.help_requests for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff update help requests" on public.help_requests;
create policy "staff update help requests" on public.help_requests for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi')) with check (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule deletes help requests" on public.help_requests;
create policy "maamule deletes help requests" on public.help_requests for delete to authenticated
  using (public.has_role('maamule'));

-- Public: submit, and check status with the reference + last 4 digits of the phone.
create or replace function public.submit_help_request(
  p_full_name text, p_phone text, p_village text, p_district text, p_category text,
  p_urgency text, p_household_size int, p_description text, p_for_someone_else boolean, p_consent boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare ref text; n int;
begin
  if not coalesce(p_consent, false) then
    raise exception 'Oggolaanshaha waa qasab' using errcode = '22023';
  end if;
  select count(*) into n from public.help_requests where created_at > now() - interval '10 minutes';
  if n >= 10 then
    raise exception 'Codsiyo badan ayaa hadda yimid. Fadlan isku day dhowr daqiiqo kadib.' using errcode = '54000';
  end if;
  loop
    ref := 'CC-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.help_requests where ref_code = ref);
  end loop;
  insert into public.help_requests (ref_code, full_name, phone, village, district, category, urgency,
                                    household_size, description, for_someone_else)
  values (ref, btrim(p_full_name), btrim(p_phone), nullif(btrim(p_village), ''), nullif(btrim(p_district), ''),
          p_category, coalesce(p_urgency, 'caadi'), p_household_size, btrim(p_description), coalesce(p_for_someone_else, false));
  return ref;
end; $$;

create or replace function public.help_status(p_ref text, p_phone_last4 text)
returns table (status text, category text, created_at timestamptz, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select h.status, h.category, h.created_at, h.updated_at
  from public.help_requests h
  where h.ref_code = upper(btrim(p_ref))
    and right(regexp_replace(h.phone, '\D', '', 'g'), 4) = regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')
    and char_length(regexp_replace(coalesce(p_phone_last4, ''), '\D', '', 'g')) = 4;
$$;

revoke all on function public.submit_help_request(text, text, text, text, text, text, int, text, boolean, boolean) from public;
grant execute on function public.submit_help_request(text, text, text, text, text, text, int, text, boolean, boolean) to anon, authenticated;
revoke all on function public.help_status(text, text) from public;
grant execute on function public.help_status(text, text) to anon, authenticated;

/* ===================================================== 2. money accounts == */
create table if not exists public.money_accounts (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  name            text not null check (char_length(btrim(name)) between 2 and 80),
  kind            text not null default 'mobile' check (kind in ('mobile', 'bank', 'cash', 'hawala', 'kale')),
  holder          text check (holder is null or char_length(holder) <= 120),
  identifier      text check (identifier is null or char_length(identifier) <= 60),
  currency        text not null default 'USD' check (currency in ('USD', 'SOS')),
  opening_balance numeric(14,2) not null default 0,
  opening_on      date not null default current_date,
  is_active       boolean not null default true,
  note            text check (note is null or char_length(note) <= 500),
  created_by      uuid references public.profiles (id) on delete set null
);
comment on table public.money_accounts is 'Meesha lacagtu jirto: EVC, Zaad, bangi, lacag caddaan (cidda haysa)';
create index if not exists money_accounts_created_by_idx on public.money_accounts (created_by);
drop trigger if exists money_accounts_set_updated_at on public.money_accounts;
create trigger money_accounts_set_updated_at before update on public.money_accounts
  for each row execute function public.set_updated_at();

alter table public.contributions add column if not exists account_id uuid references public.money_accounts (id) on delete restrict;
alter table public.expenses      add column if not exists account_id uuid references public.money_accounts (id) on delete restrict;
create index if not exists contributions_account_idx on public.contributions (account_id);
create index if not exists expenses_account_idx      on public.expenses (account_id);

create table if not exists public.account_transfers (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  from_account    uuid not null references public.money_accounts (id) on delete restrict,
  to_account      uuid not null references public.money_accounts (id) on delete restrict,
  amount          numeric(14,2) not null check (amount > 0),
  fee             numeric(14,2) not null default 0 check (fee >= 0),
  transferred_on  date not null default current_date,
  reference       text check (reference is null or char_length(reference) <= 120),
  note            text check (note is null or char_length(note) <= 500),
  recorded_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  constraint account_transfers_two_accounts check (from_account <> to_account)
);
comment on table public.account_transfers is 'Lacag laga wareejiyay akoon loona wareejiyay akoon kale (iyo kharashka wareejinta)';
create index if not exists account_transfers_from_idx on public.account_transfers (from_account, transferred_on);
create index if not exists account_transfers_to_idx   on public.account_transfers (to_account, transferred_on);
create index if not exists account_transfers_by_idx   on public.account_transfers (recorded_by);

-- What an account should hold on a given day, from the ledger alone.
create or replace function public.account_expected(p_account uuid, p_as_of date)
returns numeric language sql stable security definer set search_path = '' as $$
  select a.opening_balance
    + coalesce((select sum(c.amount) from public.contributions c
                where c.account_id = a.id and c.status = 'la helay' and c.received_on between a.opening_on and p_as_of), 0)
    - coalesce((select sum(e.amount) from public.expenses e
                where e.account_id = a.id and e.status = 'la ansixiyay' and e.spent_on between a.opening_on and p_as_of), 0)
    + coalesce((select sum(t.amount) from public.account_transfers t
                where t.to_account = a.id and t.transferred_on between a.opening_on and p_as_of), 0)
    - coalesce((select sum(t.amount + t.fee) from public.account_transfers t
                where t.from_account = a.id and t.transferred_on between a.opening_on and p_as_of), 0)
  from public.money_accounts a where a.id = p_account;
$$;
revoke all on function public.account_expected(uuid, date) from public, anon;
grant execute on function public.account_expected(uuid, date) to authenticated;

create table if not exists public.account_checks (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  account_id       uuid not null references public.money_accounts (id) on delete cascade,
  checked_on       date not null default current_date,
  actual_balance   numeric(14,2) not null,
  expected_balance numeric(14,2) not null default 0,
  note             text check (note is null or char_length(note) <= 500),
  checked_by       uuid references public.profiles (id) on delete set null default auth.uid()
);
comment on table public.account_checks is 'Isbarbardhigga xisaabta: inta diiwaanku sheegayo iyo inta dhab ahaan taal';
create index if not exists account_checks_account_idx on public.account_checks (account_id, checked_on desc);
create index if not exists account_checks_by_idx on public.account_checks (checked_by);

-- The expected figure is computed by the database at the moment of the check, never typed in.
create or replace function public.set_check_expected()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.expected_balance := coalesce(public.account_expected(new.account_id, new.checked_on), 0);
  new.checked_by := coalesce((select auth.uid()), new.checked_by);
  return new;
end; $$;
revoke execute on function public.set_check_expected() from public, anon, authenticated;
drop trigger if exists account_checks_expected on public.account_checks;
create trigger account_checks_expected before insert on public.account_checks
  for each row execute function public.set_check_expected();

-- Money into or out of an account must be in the account's currency.
create or replace function public.guard_account_currency()
returns trigger language plpgsql security definer set search_path = '' as $$
declare cur text;
begin
  if new.account_id is not null then
    select currency into cur from public.money_accounts where id = new.account_id;
    if cur is distinct from new.currency then
      raise exception 'Akoonkan wuxuu qaataa % oo keliya', cur using errcode = '23514';
    end if;
  end if;
  return new;
end; $$;
revoke execute on function public.guard_account_currency() from public, anon, authenticated;
drop trigger if exists contributions_account_currency on public.contributions;
create trigger contributions_account_currency before insert or update of account_id, currency on public.contributions
  for each row execute function public.guard_account_currency();
drop trigger if exists expenses_account_currency on public.expenses;
create trigger expenses_account_currency before insert or update of account_id, currency on public.expenses
  for each row execute function public.guard_account_currency();

alter table public.money_accounts    enable row level security;
alter table public.account_transfers enable row level security;
alter table public.account_checks    enable row level security;

do $$
declare t text;
begin
  foreach t in array array['money_accounts', 'account_transfers', 'account_checks'] loop
    execute format('drop policy if exists "staff read %1$s" on public.%1$I', t);
    execute format('create policy "staff read %1$s" on public.%1$I for select to authenticated using (public.has_role(''maamule'', ''xisaabiye'', ''guddi''))', t);
    execute format('drop policy if exists "treasury writes %1$s" on public.%1$I', t);
    execute format('create policy "treasury writes %1$s" on public.%1$I for insert to authenticated with check (public.has_role(''maamule'', ''xisaabiye''))', t);
  end loop;
end $$;
drop policy if exists "treasury edits accounts" on public.money_accounts;
create policy "treasury edits accounts" on public.money_accounts for update to authenticated
  using (public.has_role('maamule', 'xisaabiye')) with check (public.has_role('maamule', 'xisaabiye'));
drop policy if exists "maamule deletes transfers" on public.account_transfers;
create policy "maamule deletes transfers" on public.account_transfers for delete to authenticated
  using (public.has_role('maamule'));
-- account_checks: no update, no delete — a reconciliation is a fact on a date.

/* ====================================================== 3. period close == */
create table if not exists public.closed_periods (
  id         uuid primary key default gen_random_uuid(),
  month      date not null unique check (extract(day from month) = 1),
  closed_at  timestamptz not null default now(),
  closed_by  uuid references public.profiles (id) on delete set null default auth.uid(),
  note       text check (note is null or char_length(note) <= 500)
);
comment on table public.closed_periods is 'Bilaha la xiray: tabaruc iyo kharash looma geli karo lagamana bedeli karo';
create index if not exists closed_periods_by_idx on public.closed_periods (closed_by);
alter table public.closed_periods enable row level security;
drop policy if exists "staff read closed periods" on public.closed_periods;
create policy "staff read closed periods" on public.closed_periods for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule closes periods" on public.closed_periods;
create policy "maamule closes periods" on public.closed_periods for insert to authenticated
  with check (public.has_role('maamule'));
drop policy if exists "maamule reopens periods" on public.closed_periods;
create policy "maamule reopens periods" on public.closed_periods for delete to authenticated
  using (public.has_role('maamule'));

-- People cannot write into a closed month. The payment gateway (service
-- role) is exempt: a reversal of an old payment must still be recorded.
create or replace function public.guard_closed_period()
returns trigger language plpgsql security definer set search_path = '' as $$
declare d_new date; d_old date;
begin
  if (select auth.uid()) is null then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if tg_table_name = 'contributions' then
    if tg_op <> 'DELETE' then d_new := new.received_on; end if;
    if tg_op <> 'INSERT' then d_old := old.received_on; end if;
  elsif tg_table_name = 'expenses' then
    if tg_op <> 'DELETE' then d_new := new.spent_on; end if;
    if tg_op <> 'INSERT' then d_old := old.spent_on; end if;
  else
    if tg_op <> 'DELETE' then d_new := new.transferred_on; end if;
    if tg_op <> 'INSERT' then d_old := old.transferred_on; end if;
  end if;
  if exists (select 1 from public.closed_periods p
             where p.month = date_trunc('month', d_new)::date or p.month = date_trunc('month', d_old)::date) then
    raise exception 'Bishan waa la xiray. Maamulaha ayaa dib u furi kara haddii loo baahdo.' using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end; $$;
revoke execute on function public.guard_closed_period() from public, anon, authenticated;
drop trigger if exists contributions_closed_period on public.contributions;
create trigger contributions_closed_period before insert or update or delete on public.contributions
  for each row execute function public.guard_closed_period();
drop trigger if exists expenses_closed_period on public.expenses;
create trigger expenses_closed_period before insert or update or delete on public.expenses
  for each row execute function public.guard_closed_period();
drop trigger if exists account_transfers_closed_period on public.account_transfers;
create trigger account_transfers_closed_period before insert or update or delete on public.account_transfers
  for each row execute function public.guard_closed_period();

/* ================================================ 4. personal fundraisers == */
create table if not exists public.fundraisers (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  campaign_id   uuid not null references public.campaigns (id) on delete cascade,
  slug          text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  display_name  text not null check (char_length(btrim(display_name)) between 2 and 80),
  title         text not null check (char_length(btrim(title)) between 3 and 120),
  story         text check (story is null or char_length(story) <= 1500),
  goal          numeric(14,2) check (goal is null or goal > 0),
  owner_phone   text not null check (char_length(btrim(owner_phone)) between 5 and 32),
  status        text not null default 'sugaya' check (status in ('sugaya', 'la ansixiyay', 'la diiday', 'la xiray')),
  approved_by   uuid references public.profiles (id) on delete set null,
  approved_at   timestamptz,
  unique (campaign_id, slug)
);
comment on table public.fundraisers is 'Bogag shakhsi ah: qof u ururinaya olole shabakaddiisa — waa la ansixiyaa ka hor intaan la muujin';
create index if not exists fundraisers_status_idx on public.fundraisers (status, created_at desc);
create index if not exists fundraisers_approved_by_idx on public.fundraisers (approved_by);
drop trigger if exists fundraisers_set_updated_at on public.fundraisers;
create trigger fundraisers_set_updated_at before update on public.fundraisers
  for each row execute function public.set_updated_at();

alter table public.contributions   add column if not exists fundraiser_id uuid references public.fundraisers (id) on delete set null;
alter table public.payment_intents add column if not exists fundraiser_id uuid references public.fundraisers (id) on delete set null;
create index if not exists contributions_fundraiser_idx   on public.contributions (fundraiser_id);
create index if not exists payment_intents_fundraiser_idx on public.payment_intents (fundraiser_id);

create or replace function public.guard_fundraiser_approval()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status and new.status = 'la ansixiyay' then
    new.approved_by := (select auth.uid());
    new.approved_at := now();
  end if;
  return new;
end; $$;
revoke execute on function public.guard_fundraiser_approval() from public, anon, authenticated;
drop trigger if exists fundraisers_guard on public.fundraisers;
create trigger fundraisers_guard before update on public.fundraisers
  for each row execute function public.guard_fundraiser_approval();

alter table public.fundraisers enable row level security;
drop policy if exists "staff read fundraisers" on public.fundraisers;
create policy "staff read fundraisers" on public.fundraisers for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff moderate fundraisers" on public.fundraisers;
create policy "staff moderate fundraisers" on public.fundraisers for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi')) with check (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule deletes fundraisers" on public.fundraisers;
create policy "maamule deletes fundraisers" on public.fundraisers for delete to authenticated
  using (public.has_role('maamule'));

create or replace function public.submit_fundraiser(
  p_campaign_slug text, p_display_name text, p_title text, p_story text, p_goal numeric, p_phone text)
returns text language plpgsql security definer set search_path = '' as $$
declare cid uuid; base text; s text; i int := 1; n int;
begin
  select id into cid from public.campaigns where slug = p_campaign_slug and is_published and status = 'furan';
  if cid is null then raise exception 'Ololahan lama helin ama waa xiran yahay' using errcode = '22023'; end if;
  select count(*) into n from public.fundraisers where created_at > now() - interval '10 minutes';
  if n >= 10 then raise exception 'Codsiyo badan ayaa hadda yimid. Fadlan isku day dhowr daqiiqo kadib.' using errcode = '54000'; end if;
  base := trim(both '-' from regexp_replace(lower(coalesce(p_display_name, '')), '[^a-z0-9]+', '-', 'g'));
  if char_length(base) < 3 then base := 'bixiye'; end if;
  base := left(base, 32);
  s := base;
  while exists (select 1 from public.fundraisers where campaign_id = cid and slug = s) loop
    i := i + 1; s := base || '-' || i;
  end loop;
  insert into public.fundraisers (campaign_id, slug, display_name, title, story, goal, owner_phone)
  values (cid, s, btrim(p_display_name), btrim(p_title), nullif(btrim(p_story), ''), p_goal, btrim(p_phone));
  return s;
end; $$;
revoke all on function public.submit_fundraiser(text, text, text, text, numeric, text) from public;
grant execute on function public.submit_fundraiser(text, text, text, text, numeric, text) to anon, authenticated;

drop view if exists public.fundraisers_public;
create view public.fundraisers_public as
select f.id, f.campaign_id, ca.slug as campaign_slug, f.slug, f.display_name, f.title, f.story, f.goal,
       coalesce(sum(c.amount) filter (where c.status = 'la helay'), 0) as raised,
       count(c.id) filter (where c.status = 'la helay') as givers,
       f.approved_at
from public.fundraisers f
join public.campaigns ca on ca.id = f.campaign_id
left join public.contributions c on c.fundraiser_id = f.id
where f.status = 'la ansixiyay' and ca.is_published
group by f.id, ca.slug;
comment on view public.fundraisers_public is 'Bogagga shakhsiga ah ee la ansixiyay iyo inta ay ururiyeen — taleefan lama muujiyo';
grant select on public.fundraisers_public to anon, authenticated;

/* ================================================== 5. words of support == */
create table if not exists public.support_messages (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  campaign_id   uuid not null references public.campaigns (id) on delete cascade,
  fundraiser_id uuid references public.fundraisers (id) on delete set null,
  name          text not null check (char_length(btrim(name)) between 2 and 80),
  message       text not null check (char_length(btrim(message)) between 2 and 500),
  is_anonymous  boolean not null default false,
  status        text not null default 'sugaya' check (status in ('sugaya', 'la ansixiyay', 'la diiday')),
  moderated_by  uuid references public.profiles (id) on delete set null,
  moderated_at  timestamptz
);
comment on table public.support_messages is 'Erayada taageerada — waa la eegaa ka hor intaan la muujin';
create index if not exists support_messages_campaign_idx on public.support_messages (campaign_id, status, created_at desc);
create index if not exists support_messages_fundraiser_idx on public.support_messages (fundraiser_id);
create index if not exists support_messages_moderated_idx on public.support_messages (moderated_by);

create or replace function public.stamp_moderation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    new.moderated_by := (select auth.uid());
    new.moderated_at := now();
  end if;
  return new;
end; $$;
revoke execute on function public.stamp_moderation() from public, anon, authenticated;
drop trigger if exists support_messages_moderation on public.support_messages;
create trigger support_messages_moderation before update on public.support_messages
  for each row execute function public.stamp_moderation();

alter table public.support_messages enable row level security;
drop policy if exists "staff read support" on public.support_messages;
create policy "staff read support" on public.support_messages for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff moderate support" on public.support_messages;
create policy "staff moderate support" on public.support_messages for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi')) with check (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule deletes support" on public.support_messages;
create policy "maamule deletes support" on public.support_messages for delete to authenticated
  using (public.has_role('maamule'));

create or replace function public.submit_support(p_campaign_slug text, p_fundraiser_slug text, p_name text, p_message text, p_anonymous boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare cid uuid; fid uuid; n int;
begin
  select id into cid from public.campaigns where slug = p_campaign_slug and is_published;
  if cid is null then raise exception 'Ololahan lama helin' using errcode = '22023'; end if;
  if p_fundraiser_slug is not null and p_fundraiser_slug <> '' then
    select id into fid from public.fundraisers where campaign_id = cid and slug = p_fundraiser_slug and status = 'la ansixiyay';
  end if;
  select count(*) into n from public.support_messages where created_at > now() - interval '10 minutes';
  if n >= 30 then raise exception 'Fariimo badan ayaa hadda yimid. Fadlan isku day dhowr daqiiqo kadib.' using errcode = '54000'; end if;
  insert into public.support_messages (campaign_id, fundraiser_id, name, message, is_anonymous)
  values (cid, fid, btrim(p_name), btrim(p_message), coalesce(p_anonymous, false));
end; $$;
revoke all on function public.submit_support(text, text, text, text, boolean) from public;
grant execute on function public.submit_support(text, text, text, text, boolean) to anon, authenticated;

drop view if exists public.support_public;
create view public.support_public as
select s.id, s.campaign_id, ca.slug as campaign_slug, s.fundraiser_id,
       case when s.is_anonymous then 'Qof qarsoodi ah' else s.name end as name,
       s.message, s.created_at
from public.support_messages s
join public.campaigns ca on ca.id = s.campaign_id
where s.status = 'la ansixiyay' and ca.is_published;
comment on view public.support_public is 'Erayada taageerada ee la ansixiyay';
grant select on public.support_public to anon, authenticated;

/* ===================================== 6. required 2FA for money roles == */
-- Administrators and treasurers must be signed in with their second factor
-- (aal2) to change anything that touches money or people. Reading is not
-- affected, so they can still reach Dejinta to set 2FA up.
create or replace function public.mfa_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select not public.has_role('maamule', 'xisaabiye')
      or coalesce((select auth.jwt() ->> 'aal'), 'aal1') = 'aal2';
$$;
grant execute on function public.mfa_ok() to authenticated;

do $$
declare t text; op text;
begin
  foreach t in array array['campaigns', 'contributions', 'expenses', 'beneficiaries', 'members', 'campaign_matches',
                           'campaign_updates', 'money_accounts', 'account_transfers', 'account_checks', 'closed_periods',
                           'help_requests', 'fundraisers', 'support_messages', 'org_settings'] loop
    foreach op in array array['insert', 'update', 'delete'] loop
      execute format('drop policy if exists "2fa %2$s %1$s" on public.%1$I', t, op);
      if op = 'insert' then
        execute format('create policy "2fa %2$s %1$s" on public.%1$I as restrictive for insert to authenticated with check (public.mfa_ok())', t, op);
      elsif op = 'update' then
        execute format('create policy "2fa %2$s %1$s" on public.%1$I as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t, op);
      else
        execute format('create policy "2fa %2$s %1$s" on public.%1$I as restrictive for delete to authenticated using (public.mfa_ok())', t, op);
      end if;
    end loop;
  end loop;
end $$;

/* ============================================================ 7. audit == */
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

  elsif tg_table_name = 'campaign_updates' then
    -- Nested ifs again: r has no "kind" for the other tables.
    what := 'war';
    if r.kind = 'dhammays' then what := 'caddayn'; end if;
    line := r.title;
    if upd then
      if new.confirmed_by is not null and old.confirmed_by is null then
        verb := 'xaqiijiyay';
      elsif new.is_published and not old.is_published then
        verb := 'daabacay';
      end if;
    end if;

  elsif tg_table_name = 'members' then
    what := 'xubin';
    line := r.full_name || ' · ' || r.monthly_amount::text || ' ' || r.currency || '/bil';
    if upd then
      if new.is_active is distinct from old.is_active then
        verb := case when new.is_active then 'dib u furay' else 'joojiyay' end;
      end if;
    end if;

  elsif tg_table_name = 'campaign_matches' then
    what := 'isku-dhig';
    line := r.sponsor_name || ' · ilaa ' || r.cap::text;
    if upd then
      if new.is_active is distinct from old.is_active then
        verb := case when new.is_active then 'furay' else 'xiray' end;
      end if;
    end if;

  elsif tg_table_name = 'help_requests' then
    -- No name or phone in the log line: the log is read more widely than the case.
    what := 'codsi caawimaad';
    line := r.ref_code || ' · ' || r.category || ' · ' || coalesce(r.village, '—');
    if upd then
      if new.status is distinct from old.status then
        verb := case new.status when 'la ansixiyay' then 'ansixiyay' when 'la diiday' then 'diiday'
                  when 'la caawiyay' then 'caawiyay' when 'la xiray' then 'xiray' when 'la eegayaa' then 'bilaabay eegidda' else verb end;
      end if;
    end if;

  elsif tg_table_name = 'money_accounts' then
    what := 'akoon lacageed';
    line := r.name || ' · ' || r.currency;

  elsif tg_table_name = 'account_transfers' then
    what := 'wareejin';
    line := r.amount::text || case when r.fee > 0 then ' (+' || r.fee::text || ' kharash)' else '' end;

  elsif tg_table_name = 'account_checks' then
    what := 'hubin xisaabeed';
    line := 'dhab ' || r.actual_balance::text || ' · diiwaan ' || r.expected_balance::text
            || ' · farqi ' || (r.actual_balance - r.expected_balance)::text;

  elsif tg_table_name = 'closed_periods' then
    what := 'bil';
    verb := case when tg_op = 'DELETE' then 'dib u furay' else 'xiray' end;
    line := to_char(r.month, 'YYYY-MM');

  elsif tg_table_name = 'fundraisers' then
    what := 'bog shakhsi';
    line := r.display_name || ' · ' || r.title;
    if upd then
      if new.status is distinct from old.status then
        verb := case new.status when 'la ansixiyay' then 'ansixiyay' when 'la diiday' then 'diiday' when 'la xiray' then 'xiray' else verb end;
      end if;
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

do $$
declare t text;
begin
  foreach t in array array['help_requests', 'money_accounts', 'account_transfers', 'account_checks', 'closed_periods', 'fundraisers'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.write_audit()', t || '_audit', t);
  end loop;
end $$;
