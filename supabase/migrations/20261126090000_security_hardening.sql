-- Fiqi Group — security hardening (from the Supabase security advisor review)
--
-- 1. Trigger functions are callable only by the database, not over the API.
--    Supabase grants EXECUTE on new functions to anon and authenticated by
--    default; a trigger function called directly just errors, but nothing
--    should be exposed that has no reason to be. Triggers keep firing:
--    EXECUTE is checked when a trigger is created, not each time it fires.
-- 2. The public forms (contact, wells, elder invitations) get a flood guard:
--    beyond a ceiling of anonymous submissions in ten minutes, new ones are
--    refused until the window passes. Staff are never throttled.
-- 3. Indexes on every foreign key the advisor flagged.

-- ------------------------------------------------------------- 1. grants --
do $$
declare f text;
begin
  foreach f in array array[
    'assign_receipt_no()', 'guard_campaign_lifecycle()', 'guard_campaign_update()',
    'guard_expense_approval()', 'guard_fund_balance()', 'guard_gateway_contribution()',
    'guard_gateway_delete()', 'guard_profile_privileges()', 'handle_new_user()',
    'set_updated_at()', 'write_audit()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- match_used() is read through the campaign_matches_public view (which runs
-- as its owner); nobody needs to call it directly.
revoke execute on function public.match_used(uuid) from public, anon, authenticated;

-- has_role(), my_role() and receipt() stay callable: RLS policies evaluated
-- for anonymous readers use the first two, and receipts are public by token.

-- ------------------------------------------------------- 2. flood guard --
create or replace function public.throttle_public_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  ceiling  int      := tg_argv[0]::int;
  win      interval := tg_argv[1]::interval;
  n        int;
begin
  if (select auth.uid()) is not null then
    return new;                         -- signed-in staff are never throttled
  end if;
  execute format('select count(*) from public.%I where created_at > now() - $1', tg_table_name)
    into n using win;
  if n >= ceiling then
    raise exception 'Codsiyo badan ayaa hadda yimid. Fadlan isku day dhowr daqiiqo kadib.'
      using errcode = '54000';
  end if;
  return new;
end;
$$;

revoke execute on function public.throttle_public_insert() from public, anon, authenticated;

drop trigger if exists contact_messages_throttle on public.contact_messages;
create trigger contact_messages_throttle
  before insert on public.contact_messages
  for each row execute function public.throttle_public_insert('20', '10 minutes');

drop trigger if exists wells_throttle on public.wells;
create trigger wells_throttle
  before insert on public.wells
  for each row execute function public.throttle_public_insert('15', '10 minutes');

drop trigger if exists invitations_throttle on public.invitations;
create trigger invitations_throttle
  before insert on public.invitations
  for each row execute function public.throttle_public_insert('30', '10 minutes');

create index if not exists contact_messages_created_idx on public.contact_messages (created_at desc);
create index if not exists wells_created_idx            on public.wells (created_at desc);
create index if not exists invitations_created_idx      on public.invitations (created_at desc);

-- ------------------------------------------------ 3. foreign key indexes --
create index if not exists beneficiaries_expense_idx        on public.beneficiaries (expense_id);
create index if not exists beneficiaries_recorded_by_idx    on public.beneficiaries (recorded_by);
create index if not exists campaign_matches_created_by_idx  on public.campaign_matches (created_by);
create index if not exists campaign_updates_confirmed_idx   on public.campaign_updates (confirmed_by);
create index if not exists campaign_updates_created_by_idx  on public.campaign_updates (created_by);
create index if not exists campaigns_created_by_idx         on public.campaigns (created_by);
create index if not exists contributions_match_idx          on public.contributions (match_id);
create index if not exists contributions_recorded_by_idx    on public.contributions (recorded_by);
create index if not exists expenses_approved_by_idx         on public.expenses (approved_by);
create index if not exists expenses_recorded_by_idx         on public.expenses (recorded_by);
create index if not exists members_created_by_idx           on public.members (created_by);
create index if not exists org_settings_dues_campaign_idx   on public.org_settings (dues_campaign_id);
create index if not exists org_settings_updated_by_idx      on public.org_settings (updated_by);
create index if not exists payment_intents_campaign_idx     on public.payment_intents (campaign_id);
create index if not exists payment_intents_contribution_idx on public.payment_intents (contribution_id);
create index if not exists user_invites_invited_by_idx      on public.user_invites (invited_by);
