-- Fiqi Xirsi — hawlaha portalka (portal operations)
--
-- Closes four gaps where data reached the database but no one could act on
-- it, and adds what running the portal day to day needs:
--
--   1. inbox     — contact messages and elder invitations were insert-only:
--                  not even the administrator could read them.
--   2. wells     — submissions could be sent but nothing could approve them.
--   3. settings  — the organisation's public details (phone, payment numbers)
--                  were hard-coded into pages; now one row an admin edits.
--   4. invites   — an admin can pre-approve an email with a role, and the
--                  role is applied automatically when that person signs up.
--   5. audit log — every change to money, campaigns, beneficiaries and roles
--                  is recorded by the database itself. The log has no insert,
--                  update or delete policy at all, so nobody — admins
--                  included — can edit or erase history through the API.

-- ============================================================== 1. inbox ==

drop policy if exists "staff may read contact messages" on public.contact_messages;
create policy "staff may read contact messages"
  on public.contact_messages for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "staff may update contact message status" on public.contact_messages;
create policy "staff may update contact message status"
  on public.contact_messages for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'))
  with check (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "maamule may delete contact messages" on public.contact_messages;
create policy "maamule may delete contact messages"
  on public.contact_messages for delete to authenticated
  using (public.has_role('maamule'));

drop policy if exists "staff may read invitations" on public.invitations;
create policy "staff may read invitations"
  on public.invitations for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "maamule may delete invitations" on public.invitations;
create policy "maamule may delete invitations"
  on public.invitations for delete to authenticated
  using (public.has_role('maamule'));

-- ============================================================== 2. wells ==

drop policy if exists "staff may read all wells" on public.wells;
create policy "staff may read all wells"
  on public.wells for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));

drop policy if exists "staff may add wells directly" on public.wells;
create policy "staff may add wells directly"
  on public.wells for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "staff may moderate wells" on public.wells;
create policy "staff may moderate wells"
  on public.wells for update to authenticated
  using (public.has_role('maamule', 'xisaabiye'))
  with check (public.has_role('maamule', 'xisaabiye'));

drop policy if exists "maamule may delete wells" on public.wells;
create policy "maamule may delete wells"
  on public.wells for delete to authenticated
  using (public.has_role('maamule'));

-- =========================================================== 3. settings ==

create table if not exists public.org_settings (
  id              smallint primary key default 1 check (id = 1),
  org_name        text not null default 'Fiqi Xirsi',
  tagline         text,
  phone           text,
  whatsapp        text,
  email           text,
  address         text,
  evc_number      text,
  zaad_number     text,
  sahal_number    text,
  edahab_number   text,
  hawala_details  text,
  bank_details    text,
  payment_note    text,
  facebook_url    text,
  x_url           text,
  updated_at      timestamptz not null default now(),
  updated_by      uuid references public.profiles (id) on delete set null
);

comment on table public.org_settings is
  'Xogta guud ee ururka ee dadweynaha la tuso — hal saf oo keliya';

-- Seeded only with what the site already published. Payment numbers are left
-- empty on purpose: a wrong mobile-money number on a donation page sends
-- people's money to a stranger, so they must be entered by someone who knows.
insert into public.org_settings (id, org_name, tagline, phone, whatsapp, address)
values (1, 'Fiqi Xirsi', 'Garasho Dhaqan iyo Guri Nabaddeed',
        '+252 90 779 6952', '+252 90 779 6952', 'Buurtinle, Gobolka Nugaal, Soomaaliya')
on conflict (id) do nothing;

alter table public.org_settings enable row level security;

drop policy if exists "anyone may read organisation settings" on public.org_settings;
create policy "anyone may read organisation settings"
  on public.org_settings for select to anon, authenticated
  using (true);

drop policy if exists "maamule may edit organisation settings" on public.org_settings;
create policy "maamule may edit organisation settings"
  on public.org_settings for update to authenticated
  using (public.has_role('maamule'))
  with check (public.has_role('maamule'));

-- ============================================================ 4. invites ==

create table if not exists public.user_invites (
  email       text primary key check (email = lower(btrim(email)) and email like '%_@_%'),
  role        public.user_role not null default 'xubin',
  full_name   text check (full_name is null or char_length(btrim(full_name)) between 2 and 120),
  invited_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  used_at     timestamptz
);

comment on table public.user_invites is
  'Iimaylo horay loo oggolaaday — doorka waxaa la siiyaa marka qofku is diiwaan geliyo';

alter table public.user_invites enable row level security;

drop policy if exists "maamule manages invites" on public.user_invites;
create policy "maamule manages invites"
  on public.user_invites for all to authenticated
  using (public.has_role('maamule'))
  with check (public.has_role('maamule'));

-- Sign-up now honours an invite: role (and name, if given) come from it.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  inv public.user_invites%rowtype;
begin
  select * into inv from public.user_invites
  where email = lower(btrim(coalesce(new.email, ''))) and used_at is null;

  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      inv.full_name,
      split_part(coalesce(new.email, 'xubin'), '@', 1)
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), ''),
    coalesce(inv.role, 'xubin')
  )
  on conflict (id) do nothing;

  if inv.email is not null then
    update public.user_invites set used_at = now() where email = inv.email;
  end if;
  return new;
end;
$$;

-- ========================================================== 5. audit log ==

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  at          timestamptz not null default now(),
  actor       uuid,
  actor_name  text,
  action      text not null,
  entity      text not null,
  record_id   uuid,
  summary     text
);

comment on table public.audit_log is
  'Taariikhda isbeddel kasta — waxaa qora kaydka xogta, cidna ma bedeli karto';

create index if not exists audit_log_at_idx on public.audit_log (at desc);
create index if not exists audit_log_record_idx on public.audit_log (record_id);

alter table public.audit_log enable row level security;

drop policy if exists "staff may read the audit log" on public.audit_log;
create policy "staff may read the audit log"
  on public.audit_log for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
-- Deliberately no insert / update / delete policy: only the trigger writes.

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

  insert into public.audit_log (actor, actor_name, action, entity, record_id, summary)
  values (who, coalesce(who_name, case when who is null then 'Dadweyne / nidaamka' else 'Isticmaale' end),
          verb, what, r.id, line);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['campaigns','contributions','expenses','beneficiaries','profiles','wells'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I
         for each row execute function public.write_audit()', t || '_audit', t);
  end loop;
end $$;
