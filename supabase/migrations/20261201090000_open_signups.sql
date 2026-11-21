/* ===========================================================================
   Fiqi Group — open sign-ups.

   Anyone may now create an account with email + password (confirmed by
   email). What that account can do is unchanged:
     - handle_new_user() always creates role 'xubin', never from user input;
     - guard_profile_privileges() stops anyone but a maamule changing a role;
     - a member reads only their own contributions and membership.

   Opening sign-ups means a stranger can hold a signed-in session, so the
   one rule that assumed "every signed-in user was invited" is tightened:
   profiles (names, phones, roles) are readable by their owner and by staff,
   not by every signed-in account.

   Auth emails (confirm sign-up, reset password, change email…) are sent by
   the "auth-email" Edge Function through Resend, in Somali and in the Fiqi
   Group design. Supabase Auth signs each request with the secret generated
   here; the function verifies it before sending anything.
   =========================================================================== */

-- 1. profiles: own row, or staff
drop policy if exists "profiles are readable by signed-in users" on public.profiles;
do $$
declare p record;
begin
  for p in select policyname from pg_policies
           where schemaname = 'public' and tablename = 'profiles' and cmd = 'SELECT' and permissive = 'PERMISSIVE' and qual = 'true'
  loop
    execute format('drop policy %I on public.profiles', p.policyname);
  end loop;
end $$;
drop policy if exists "own profile or staff" on public.profiles;
create policy "own profile or staff" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.has_role('maamule', 'xisaabiye', 'guddi'));

-- 2. new accounts: tidy the name and phone from the sign-up form so an odd
--    value can never make account creation fail
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  nm text := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120);
  ph text := left(btrim(coalesce(new.raw_user_meta_data ->> 'phone', '')), 32);
begin
  if char_length(nm) < 2 then nm := left(split_part(coalesce(new.email, 'xubin'), '@', 1), 120); end if;
  if char_length(nm) < 2 then nm := 'Xubin'; end if;
  if char_length(regexp_replace(ph, '\D', '', 'g')) < 7 then ph := null; end if;

  insert into public.profiles (id, full_name, phone, role)
  values (new.id, nm, ph, 'xubin')  -- the role is never taken from user input
  on conflict (id) do nothing;

  -- Bookkeeping only: mark an invite as taken up. Grants nothing.
  update public.user_invites set used_at = now()
   where email = lower(btrim(coalesce(new.email, ''))) and used_at is null;
  return new;
end; $$;

-- 3. the signing secret Supabase Auth uses for the send-email hook
insert into public.integration_secrets (name, value)
values ('auth_email_hook', 'v1,whsec_' || encode(extensions.gen_random_bytes(32), 'base64'))
on conflict (name) do nothing;

-- 4. auth emails appear in the email log too (addresses masked, no links stored)
alter table public.email_outbox drop constraint if exists email_outbox_event_check;
alter table public.email_outbox add constraint email_outbox_event_check check (event in (
  'codsi_cusub', 'codsi_la_helay', 'codsi_xaalad', 'fariin_cusub', 'kharash_sugaya', 'ansixin_sugta',
  'tijaabo', 'casuumaad', 'furaha', 'mutadawac_cusub', 'raac_xaqiiji', 'olole_war', 'wadahadal_cusub', 'akoon'));
