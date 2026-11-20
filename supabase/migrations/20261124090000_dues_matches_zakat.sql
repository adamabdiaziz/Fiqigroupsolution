-- Fiqi Xirsi — member dues, matching gifts, zakat eligibility
--
--   members          the welfare association's member register and each
--                    member's monthly dues; a dues payment is an ordinary
--                    contribution tagged with member_id + period (month),
--                    so it flows through receipts, funds and the audit log
--                    like any other money. One month cannot be paid twice.
--   campaign_matches a sponsor promises to match gifts 1:1 up to a cap
--                    (LaunchGood's strongest engagement lever). The public
--                    sees how much matching is left, computed live.
--   zakat_eligible   staff mark a campaign as accepting zakat; the public
--                    zakat calculator lists only those.

-- ------------------------------------------------------- zakat eligible --
alter table public.campaigns
  add column if not exists zakat_eligible boolean not null default false;

comment on column public.campaigns.zakat_eligible is
  'Ololahan zakada wuu qaataa (siddeedda qaybood) — waxaa go''aamiya guddiga';

alter table public.org_settings
  add column if not exists nisab_usd numeric(14,2) check (nisab_usd is null or nisab_usd > 0),
  add column if not exists nisab_updated_on date,
  add column if not exists dues_campaign_id uuid references public.campaigns (id) on delete set null;

comment on column public.org_settings.nisab_usd is
  'Nisaabka zakada ee USD (85g dahab), uu geliyo maamuluhu; xisaabiyaha dadweynaha ayaa isticmaala';

-- ------------------------------------------------------------- members --
create table if not exists public.members (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  full_name       text not null check (char_length(btrim(full_name)) between 2 and 160),
  phone           text check (phone is null or char_length(btrim(phone)) between 5 and 32),
  monthly_amount  numeric(14,2) not null check (monthly_amount > 0 and monthly_amount <= 100000),
  currency        text not null default 'USD' check (currency in ('USD', 'SOS')),
  joined_on       date not null default date_trunc('month', current_date)::date
                    check (extract(day from joined_on) = 1),
  is_active       boolean not null default true,
  profile_id      uuid unique references public.profiles (id) on delete set null,
  note            text check (note is null or char_length(note) <= 1000),
  created_by      uuid references public.profiles (id) on delete set null
);

comment on table public.members is 'Diiwaanka xubnaha iyo xubinnimada bishii';

create index if not exists members_active_idx on public.members (is_active, full_name);

drop trigger if exists members_set_updated_at on public.members;
create trigger members_set_updated_at
  before update on public.members
  for each row execute function public.set_updated_at();

alter table public.members enable row level security;

drop policy if exists "staff or the member may read" on public.members;
create policy "staff or the member may read"
  on public.members for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi') or profile_id = (select auth.uid()));

drop policy if exists "treasury may add members" on public.members;
create policy "treasury may add members"
  on public.members for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "treasury may edit members" on public.members;
create policy "treasury may edit members"
  on public.members for update to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete members" on public.members;
create policy "maamule may delete members"
  on public.members for delete to authenticated
  using (public.has_role('maamule'));

-- Dues are contributions tagged with the member and the month they pay for.
alter table public.contributions
  add column if not exists member_id uuid references public.members (id) on delete restrict,
  add column if not exists period date;

do $$ begin
  alter table public.contributions add constraint contributions_period_is_month
    check (period is null or extract(day from period) = 1);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.contributions add constraint contributions_period_needs_member
    check ((period is null) or (member_id is not null));
exception when duplicate_object then null; end $$;

-- The same month cannot be counted as paid twice.
create unique index if not exists contributions_member_period_uidx
  on public.contributions (member_id, period)
  where member_id is not null and period is not null and status = 'la helay';

create index if not exists contributions_member_idx on public.contributions (member_id, period desc);

-- -------------------------------------------------------- matching gifts --
create table if not exists public.campaign_matches (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  campaign_id   uuid not null references public.campaigns (id) on delete cascade,
  sponsor_name  text not null check (char_length(btrim(sponsor_name)) between 2 and 160),
  sponsor_phone text check (sponsor_phone is null or char_length(btrim(sponsor_phone)) between 5 and 32),
  is_anonymous  boolean not null default false,
  cap           numeric(14,2) not null check (cap > 0),
  starts_on     date not null default current_date,
  ends_on       date,
  is_active     boolean not null default true,
  note          text check (note is null or char_length(note) <= 1000),
  created_by    uuid references public.profiles (id) on delete set null,
  constraint campaign_matches_dates check (ends_on is null or ends_on >= starts_on)
);

comment on table public.campaign_matches is 'Isku-dhig: deeq-bixiye ballan qaaday inuu labanlaabo tabarucyada ilaa xad';

-- one live match per campaign at a time
create unique index if not exists campaign_matches_one_active
  on public.campaign_matches (campaign_id) where is_active;

drop trigger if exists campaign_matches_set_updated_at on public.campaign_matches;
create trigger campaign_matches_set_updated_at
  before update on public.campaign_matches
  for each row execute function public.set_updated_at();

alter table public.campaign_matches enable row level security;

drop policy if exists "staff may read matches" on public.campaign_matches;
create policy "staff may read matches"
  on public.campaign_matches for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "treasury may write matches" on public.campaign_matches;
create policy "treasury may write matches"
  on public.campaign_matches for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "treasury may edit matches" on public.campaign_matches;
create policy "treasury may edit matches"
  on public.campaign_matches for update to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete matches" on public.campaign_matches;
create policy "maamule may delete matches"
  on public.campaign_matches for delete to authenticated
  using (public.has_role('maamule'));

-- The sponsor's own payment that fulfils the match is tagged, so it is not
-- itself counted as a gift to be matched.
alter table public.contributions
  add column if not exists match_id uuid references public.campaign_matches (id) on delete set null;

-- How much of a match has been used: received gifts in the campaign's
-- currency, inside the match window, excluding the sponsor's fulfilment.
create or replace function public.match_used(p_match uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select least(m.cap, coalesce(sum(c.amount), 0))
  from public.campaign_matches m
  join public.campaigns ca on ca.id = m.campaign_id
  left join public.contributions c
    on c.campaign_id = m.campaign_id
   and c.status = 'la helay'
   and c.currency = ca.currency
   and c.match_id is null
   and c.received_on >= m.starts_on
   and (m.ends_on is null or c.received_on <= m.ends_on)
  where m.id = p_match
  group by m.cap;
$$;

revoke all on function public.match_used(uuid) from public;
grant execute on function public.match_used(uuid) to authenticated;

drop view if exists public.campaign_matches_public;
create view public.campaign_matches_public as
select
  m.id,
  m.campaign_id,
  ca.slug                                         as campaign_slug,
  case when m.is_anonymous then 'Deeq-bixiye aan magaciisa la sheegin'
       else m.sponsor_name end                    as sponsor,
  m.cap,
  ca.currency,
  m.starts_on,
  m.ends_on,
  public.match_used(m.id)                         as used,
  m.cap - public.match_used(m.id)                 as remaining
from public.campaign_matches m
join public.campaigns ca on ca.id = m.campaign_id
where m.is_active
  and ca.is_published
  and (m.ends_on is null or m.ends_on >= current_date);

comment on view public.campaign_matches_public is
  'Isku-dhigga socda: cidda (ama qarsoodi), xadka, inta la isticmaalay iyo inta hadhay';

grant select on public.campaign_matches_public to anon, authenticated;

-- ------------------------------------------------------------ audit -------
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
  foreach t in array array['members', 'campaign_matches'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.write_audit()', t || '_audit', t);
  end loop;
end $$;
