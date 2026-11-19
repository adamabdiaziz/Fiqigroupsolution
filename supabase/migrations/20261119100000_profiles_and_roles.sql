-- Fiqi Xirsi — isticmaalayaasha iyo doorarkooda (users and their roles)
--
-- Every signed-in person has exactly one row in public.profiles, created
-- automatically when they sign up. The role on that row is what every other
-- policy in this schema checks, so authorisation lives in the database and
-- cannot be bypassed by calling the API directly.
--
-- Roles
--   maamule    — administrator: full control, manages users
--   xisaabiye  — treasurer: records contributions and expenses
--   guddi      — committee: approves or rejects expenses, cannot record them
--   xubin      — member: sees their own contributions and published reports
--
-- Recording and approving are deliberately separate roles, so that moving
-- money always involves at least two people.

create type public.user_role as enum ('maamule', 'xisaabiye', 'guddi', 'xubin');

create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  created_at  timestamptz      not null default now(),
  updated_at  timestamptz      not null default now(),
  full_name   text             not null check (char_length(btrim(full_name)) between 2 and 120),
  phone       text             check (phone is null or char_length(btrim(phone)) between 5 and 32),
  role        public.user_role not null default 'xubin',
  is_active   boolean          not null default true
);

comment on table public.profiles is 'Isticmaalayaasha portalka iyo doorarkooda';
comment on column public.profiles.role is 'maamule | xisaabiye | guddi | xubin';

create index if not exists profiles_role_idx on public.profiles (role) where is_active;

-- ---------------------------------------------------------------- helpers --
-- SECURITY DEFINER so a policy can read the caller's role without that read
-- itself being filtered by the policies on profiles (which would recurse).

create or replace function public.my_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = (select auth.uid())
    and p.is_active
$$;

create or replace function public.has_role(variadic roles public.user_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.my_role() = any(roles), false)
$$;

comment on function public.my_role is 'Doorka isticmaalaha hadda soo galay';
comment on function public.has_role is 'Ma leeyahay isticmaaluhu mid ka mid ah doorarkan?';

-- A new sign-up gets a profile automatically, as the lowest role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, phone)
  values (
    new.id,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      split_part(coalesce(new.email, 'xubin'), '@', 1)
    ),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nobody may promote themselves: through the API, only a maamule can change a
-- role or reactivate an account.
--
-- The auth.uid() IS NOT NULL guard matters: when there is no JWT the caller is
-- not a portal user at all but the database owner — the SQL editor, a
-- migration, or the service_role key. Those paths are already privileged, and
-- one of them has to be able to appoint the very first maamule, since by
-- definition no maamule exists yet to do it.
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and (select auth.uid()) is not null
     and not public.has_role('maamule') then
    raise exception 'Doorka iyo xaaladda waxaa bedeli kara maamulaha oo keliya'
      using errcode = '42501';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_guard_privileges on public.profiles;
create trigger profiles_guard_privileges
  before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- ------------------------------------------------------------------- RLS --
alter table public.profiles enable row level security;

-- Signed-in users can see each other: expense approvals and contribution
-- records name people, so those names have to resolve.
drop policy if exists "signed-in users may read profiles" on public.profiles;
create policy "signed-in users may read profiles"
  on public.profiles for select
  to authenticated
  using (true);

drop policy if exists "a user may edit their own profile" on public.profiles;
create policy "a user may edit their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

drop policy if exists "maamule may edit any profile" on public.profiles;
create policy "maamule may edit any profile"
  on public.profiles for update
  to authenticated
  using (public.has_role('maamule'))
  with check (public.has_role('maamule'));

drop policy if exists "maamule may remove a profile" on public.profiles;
create policy "maamule may remove a profile"
  on public.profiles for delete
  to authenticated
  using (public.has_role('maamule'));
