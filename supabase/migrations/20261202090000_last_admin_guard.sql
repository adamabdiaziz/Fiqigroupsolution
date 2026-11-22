/* ===========================================================================
   Fiqi Group — the organisation can never lock itself out.

   With open sign-ups and more people managing accounts, one rule is held by
   the database itself, whoever asks (portal, app, function, or SQL as an
   authenticated user): there must always be at least one active
   administrator. Demoting, deactivating or deleting the last one is refused.
   =========================================================================== */
create or replace function public.guard_last_admin()
returns trigger language plpgsql security definer set search_path = '' as $$
declare others int;
begin
  if old.role = 'maamule' and old.is_active
     and (tg_op = 'DELETE' or new.role <> 'maamule' or not new.is_active) then
    select count(*) into others from public.profiles where role = 'maamule' and is_active and id <> old.id;
    if others = 0 then
      raise exception 'Kani waa maamulaha keliya ee firfircoon. Marka hore maamule kale samee.' using errcode = '42501';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end; $$;

drop trigger if exists profiles_guard_last_admin on public.profiles;
create trigger profiles_guard_last_admin before update of role, is_active or delete on public.profiles
  for each row execute function public.guard_last_admin();
revoke all on function public.guard_last_admin() from public, anon, authenticated;

/* The user directory shows who has two-step sign-in. Only the account
   function (service role) can ask; nothing reaches the browser directly. */
create or replace function public.admin_mfa_counts()
returns table (user_id uuid, verified int)
language sql stable security definer set search_path = '' as $$
  select f.user_id, count(*)::int from auth.mfa_factors f where f.status = 'verified' group by f.user_id;
$$;
revoke all on function public.admin_mfa_counts() from public, anon, authenticated;
grant execute on function public.admin_mfa_counts() to service_role;
