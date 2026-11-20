-- Fiqi Xirsi — campaign updates, proof of completed work, pledge due dates
--
-- Benchmarked against GoFundMe / LaunchGood "updates" (donors who see
-- progress give again) and Open Collective's public ledger. Two kinds of
-- post:
--   war       a progress update ("the drilling rig arrived")
--   dhammays  proof the work is DONE — photos, date, place. Like an expense,
--             it needs a SECOND person to confirm it before the public sees
--             it, and the public sees both names.

-- ------------------------------------------------------- pledge due dates --
alter table public.contributions
  add column if not exists due_on date;

comment on column public.contributions.due_on is
  'Ballanqaad: maalinta la filayo in la bixiyo (ikhtiyaari)';

-- --------------------------------------------------------- updates -------
create table if not exists public.campaign_updates (
  id            uuid primary key default gen_random_uuid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  campaign_id   uuid not null references public.campaigns (id) on delete cascade,
  kind          text not null default 'war' check (kind in ('war', 'dhammays')),
  title         text not null check (char_length(btrim(title)) between 3 and 140),
  body          text check (body is null or char_length(body) <= 4000),
  photos        text[] not null default '{}' check (cardinality(photos) <= 6),
  happened_on   date not null default current_date,
  location      text check (location is null or char_length(location) <= 160),
  is_published  boolean not null default false,
  created_by    uuid references public.profiles (id) on delete set null,
  confirmed_by  uuid references public.profiles (id) on delete set null,
  confirmed_at  timestamptz
);

comment on table public.campaign_updates is
  'Wararka ololaha iyo caddaynta shaqada la dhammeeyay';

create index if not exists campaign_updates_campaign_idx on public.campaign_updates (campaign_id, happened_on desc);
create index if not exists campaign_updates_public_idx on public.campaign_updates (is_published, kind);

drop trigger if exists campaign_updates_set_updated_at on public.campaign_updates;
create trigger campaign_updates_set_updated_at
  before update on public.campaign_updates
  for each row execute function public.set_updated_at();

-- Who wrote it and who confirmed it are set by the database, not the form.
create or replace function public.guard_campaign_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if tg_op = 'INSERT' then
    new.created_by := coalesce(me, new.created_by);
    new.confirmed_by := null;
    new.confirmed_at := null;
  else
    new.created_by := old.created_by;

    -- Changing the content of a confirmed post voids the confirmation.
    if old.confirmed_by is not null and (
         new.title is distinct from old.title or new.body is distinct from old.body
      or new.photos is distinct from old.photos or new.happened_on is distinct from old.happened_on
      or new.location is distinct from old.location or new.kind is distinct from old.kind
      or new.campaign_id is distinct from old.campaign_id) then
      new.confirmed_by := null;
      new.confirmed_at := null;
      -- an unconfirmed proof goes back to draft until someone re-confirms it
      if new.kind = 'dhammays' then new.is_published := false; end if;
    end if;

    if new.confirmed_by is distinct from old.confirmed_by and new.confirmed_by is not null then
      if me is null or new.confirmed_by <> me then
        raise exception 'Xaqiijinta waxaa sameyn kara qofka xaqiijinaya oo keliya' using errcode = '42501';
      end if;
      if me = old.created_by then
        raise exception 'Qofka qoray ma xaqiijin karo — xubin kale ayaa xaqiijinaysa' using errcode = '42501';
      end if;
      if not public.has_role('maamule', 'guddi') then
        raise exception 'Guddiga ama maamulaha ayaa xaqiijin kara' using errcode = '42501';
      end if;
      new.confirmed_at := now();
    end if;
  end if;

  if new.kind = 'dhammays' and new.is_published and new.confirmed_by is null then
    raise exception 'Caddaynta shaqada la dhammeeyay waa in xubin kale xaqiijiso ka hor intaan la daabicin'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists campaign_updates_guard on public.campaign_updates;
create trigger campaign_updates_guard
  before insert or update on public.campaign_updates
  for each row execute function public.guard_campaign_update();

alter table public.campaign_updates enable row level security;

drop policy if exists "staff may read updates" on public.campaign_updates;
create policy "staff may read updates"
  on public.campaign_updates for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "staff may write updates" on public.campaign_updates;
create policy "staff may write updates"
  on public.campaign_updates for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "staff may edit or confirm updates" on public.campaign_updates;
create policy "staff may edit or confirm updates"
  on public.campaign_updates for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'))
  with check (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "maamule may delete updates" on public.campaign_updates;
create policy "maamule may delete updates"
  on public.campaign_updates for delete to authenticated
  using (public.has_role('maamule'));

-- ------------------------------------------------------------ public view --
drop view if exists public.campaign_updates_public;
create view public.campaign_updates_public as
select
  u.id,
  u.campaign_id,
  ca.slug          as campaign_slug,
  ca.title         as campaign_title,
  u.kind,
  u.title,
  u.body,
  u.photos,
  u.happened_on,
  u.location,
  au.full_name     as author_name,
  cf.full_name     as confirmed_by_name,
  u.confirmed_at,
  u.created_at
from public.campaign_updates u
join public.campaigns ca on ca.id = u.campaign_id
left join public.profiles au on au.id = u.created_by
left join public.profiles cf on cf.id = u.confirmed_by
where u.is_published and ca.is_published;

comment on view public.campaign_updates_public is
  'Wararka la daabacay iyo caddaymaha — iyo cidda qortay iyo cidda xaqiijisay';

grant select on public.campaign_updates_public to anon, authenticated;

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

drop trigger if exists campaign_updates_audit on public.campaign_updates;
create trigger campaign_updates_audit
  after insert or update or delete on public.campaign_updates
  for each row execute function public.write_audit();
