/* ===========================================================================
   Fiqi Group — engagement release.

   1. Giving in someone's name — "xus" (in memory, sadaqah jariyah for
      someone who has died) or "sharaf" (in honour of someone living).
      Stored on the gift, shown on the receipt and in the supporters list.
   2. Impact labels — per campaign, what a given amount does
      ("$25 = cunto qoys hal toddobaad"), shown on the donation amounts.
   3. Volunteers — public sign-up (skills, availability, area), reviewed by
      staff in the portal. Public cannot read the table.
   4. Followers — "La soco": people who want email when a campaign posts
      progress. Double opt-in (nothing is sent until they confirm), and
      every email carries a personal stop link.
   5. Case notes — an append-only log of calls and visits on a help request.
   =========================================================================== */

/* ---------------------------------------------------- 1. dedications --- */
alter table public.contributions
  add column if not exists dedication_kind text check (dedication_kind is null or dedication_kind in ('xus', 'sharaf')),
  add column if not exists dedication_name text check (dedication_name is null or char_length(btrim(dedication_name)) between 2 and 120);
alter table public.contributions drop constraint if exists contributions_dedication_pair;
alter table public.contributions add constraint contributions_dedication_pair
  check ((dedication_kind is null) = (dedication_name is null));

alter table public.payment_intents
  add column if not exists dedication_kind text check (dedication_kind is null or dedication_kind in ('xus', 'sharaf')),
  add column if not exists dedication_name text check (dedication_name is null or char_length(btrim(dedication_name)) between 2 and 120);

create or replace view public.contributions_public as
  select c.id, c.campaign_id, ca.slug as campaign_slug,
         case when c.is_anonymous then 'Qof qarsoodi ah'::text else c.donor_name end as display_name,
         c.is_anonymous, c.amount, c.currency, c.fund, c.received_on, c.created_at,
         c.dedication_kind, c.dedication_name
  from public.contributions c
  join public.campaigns ca on ca.id = c.campaign_id
  where ca.is_published and c.status = 'la helay'::public.contribution_status;

drop function if exists public.receipt(uuid);
create function public.receipt(p_token uuid)
returns table (receipt_no text, donor_name text, is_anonymous boolean, amount numeric, currency text, fund text, method text,
               reference_tail text, received_on date, campaign_title text, campaign_slug text, campaign_public boolean,
               org_name text, org_phone text, org_address text, recorded_by text, dedication_kind text, dedication_name text)
language sql stable security definer set search_path = '' as $$
  select
    'R-' || to_char(c.received_on, 'YYYY') || '-' || lpad(c.receipt_no::text, 4, '0'),
    -- Receipt links get forwarded, so an anonymous gift stays anonymous here too.
    case when c.is_anonymous then null else c.donor_name end,
    c.is_anonymous, c.amount, c.currency, c.fund::text, c.method::text,
    case when c.reference is null then null else right(c.reference, 4) end,
    c.received_on, ca.title, ca.slug, ca.is_published, s.org_name, s.phone, s.address, p.full_name,
    c.dedication_kind, c.dedication_name
  from public.contributions c
  join public.campaigns ca on ca.id = c.campaign_id
  left join public.org_settings s on s.id = 1
  left join public.profiles p on p.id = c.recorded_by
  where c.receipt_token = p_token and c.status = 'la helay'
$$;
revoke all on function public.receipt(uuid) from public;
grant execute on function public.receipt(uuid) to anon, authenticated;

/* -------------------------------------------------- 2. impact labels --- */
alter table public.campaigns
  add column if not exists impact jsonb check (impact is null or (jsonb_typeof(impact) = 'array' and jsonb_array_length(impact) <= 6));
comment on column public.campaigns.impact is 'Qiimaha iyo waxa uu qabto: [{"amount":25,"label":"Cunto qoys hal toddobaad"}]';

create or replace view public.campaign_totals as
  select c.id as campaign_id, c.slug, c.title, c.summary, c.description, c.category, c.status, c.currency, c.goal_amount,
    c.starts_on, c.ends_on, c.closed_at, c.closed_note, c.location, c.cover_url, c.organiser, c.created_at,
    coalesce(r.total_raised, 0)::numeric(14,2) as total_raised,
    coalesce(r.pledged, 0)::numeric(14,2) as total_pledged,
    coalesce(r.contributor_count, 0::bigint) as contributor_count,
    r.last_gift_at,
    coalesce(s.total_spent, 0)::numeric(14,2) as total_spent,
    coalesce(s.expense_count, 0::bigint) as expense_count,
    coalesce(r.total_raised, 0)::numeric(14,2) - coalesce(s.total_spent, 0)::numeric(14,2) as balance,
    case when c.goal_amount is null or c.goal_amount = 0 then null::numeric
         else least(100::numeric, round(coalesce(r.total_raised, 0) / c.goal_amount * 100, 1)) end as percent_funded,
    case when c.ends_on is null then null::integer else greatest(0, c.ends_on - current_date) end as days_left,
    c.impact
  from public.campaigns c
  left join lateral (
    select sum(x.amount) filter (where x.status = 'la helay'::public.contribution_status) as total_raised,
           sum(x.amount) filter (where x.status = 'ballanqaad'::public.contribution_status) as pledged,
           count(*) filter (where x.status = 'la helay'::public.contribution_status) as contributor_count,
           max(x.created_at) filter (where x.status = 'la helay'::public.contribution_status) as last_gift_at
    from public.contributions x where x.campaign_id = c.id) r on true
  left join lateral (
    select sum(e.amount) as total_spent, count(*) as expense_count
    from public.expenses e where e.campaign_id = c.id and e.status = 'la ansixiyay'::public.expense_status) s on true
  where c.is_published;

/* ------------------------------------------------------ 3. volunteers --- */
create table if not exists public.volunteers (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  full_name    text not null check (char_length(btrim(full_name)) between 2 and 120),
  phone        text not null check (char_length(btrim(phone)) between 5 and 32),
  phone_key    text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 9)) stored,
  email        text check (email is null or (char_length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  area         text check (area is null or char_length(area) <= 160),
  skills       text[] not null default '{}' check (cardinality(skills) <= 12),
  availability text[] not null default '{}' check (cardinality(availability) <= 6),
  note         text check (note is null or char_length(note) <= 1000),
  status       text not null default 'cusub' check (status in ('cusub', 'la la xiriiray', 'firfircoon', 'joogsaday')),
  staff_note   text check (staff_note is null or char_length(staff_note) <= 1000),
  handled_by   uuid references public.profiles (id) on delete set null
);
comment on table public.volunteers is 'Mutadawiciinta — dadka isu diiwaan geliyay inay caawiyaan';
create index if not exists volunteers_status_idx on public.volunteers (status, created_at desc);
create index if not exists volunteers_phone_idx on public.volunteers (phone_key);
create index if not exists volunteers_handled_idx on public.volunteers (handled_by);
drop trigger if exists volunteers_set_updated_at on public.volunteers;
create trigger volunteers_set_updated_at before update on public.volunteers for each row execute function public.set_updated_at();

alter table public.volunteers enable row level security;
revoke all on public.volunteers from anon;
drop policy if exists "staff read volunteers" on public.volunteers;
create policy "staff read volunteers" on public.volunteers for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff update volunteers" on public.volunteers;
create policy "staff update volunteers" on public.volunteers for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi')) with check (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule deletes volunteers" on public.volunteers;
create policy "maamule deletes volunteers" on public.volunteers for delete to authenticated using (public.has_role('maamule'));

create or replace function public.submit_volunteer(
  p_full_name text, p_phone text, p_email text, p_area text, p_skills text[], p_availability text[], p_note text, p_consent boolean)
returns text language plpgsql security definer set search_path = '' as $$
declare
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  pkey   text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
  mail   text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  n int;
  vid uuid;
begin
  if not coalesce(p_consent, false) then raise exception 'Oggolaanshaha waa qasab.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_full_name, ''))) < 2 then raise exception 'Geli magacaaga.' using errcode = '22023'; end if;
  if char_length(digits) not between 7 and 15 then raise exception 'Lambarka taleefanku sax ma aha.' using errcode = '22023'; end if;
  if mail is not null and mail !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Iimaylku sax ma aha.' using errcode = '22023';
  end if;
  if coalesce(cardinality(p_skills), 0) = 0 then raise exception 'Dooro ugu yaraan hal xirfad.' using errcode = '22023'; end if;

  -- Signing up twice updates the first sign-up instead of making a second.
  select id into vid from public.volunteers where phone_key = pkey and status <> 'joogsaday' order by created_at desc limit 1;
  if vid is not null then
    update public.volunteers set full_name = btrim(p_full_name), email = coalesce(mail, email), area = nullif(btrim(coalesce(p_area, '')), ''),
      skills = p_skills[1:12], availability = (coalesce(p_availability, '{}'::text[]))[1:6], note = nullif(btrim(coalesce(p_note, '')), '')
    where id = vid;
    return 'la cusboonaysiiyay';
  end if;

  select count(*) into n from public.volunteers where created_at > now() - interval '10 minutes';
  if n >= 30 then raise exception 'Isdiiwaan gelin badan ayaa hadda timid. Isku day dhowr daqiiqo kadib.' using errcode = '54000'; end if;

  insert into public.volunteers (full_name, phone, email, area, skills, availability, note)
  values (btrim(p_full_name), btrim(p_phone), mail, nullif(btrim(coalesce(p_area, '')), ''), p_skills[1:12],
          (coalesce(p_availability, '{}'::text[]))[1:6], nullif(btrim(coalesce(p_note, '')), ''));
  return 'la diiwaan geliyay';
end; $$;
revoke all on function public.submit_volunteer(text, text, text, text, text[], text[], text, boolean) from public;
grant execute on function public.submit_volunteer(text, text, text, text, text[], text[], text, boolean) to anon, authenticated;

/* ------------------------------------------------------- 4. followers --- */
create table if not exists public.followers (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  email        text not null check (char_length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
  campaign_id  uuid references public.campaigns (id) on delete cascade,
  token        uuid not null default gen_random_uuid() unique,
  confirmed_at timestamptz,
  stopped_at   timestamptz,
  last_sent_at timestamptz
);
comment on table public.followers is 'Dadka raacaya olole (ama dhammaan) — email kaliya kadib xaqiijin';
create unique index if not exists followers_one_per_scope on public.followers (email, coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid));
create index if not exists followers_campaign_idx on public.followers (campaign_id) where confirmed_at is not null and stopped_at is null;

alter table public.followers enable row level security;
revoke all on public.followers from anon;
drop policy if exists "staff read followers" on public.followers;
create policy "staff read followers" on public.followers for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "maamule deletes followers" on public.followers;
create policy "maamule deletes followers" on public.followers for delete to authenticated using (public.has_role('maamule'));

create or replace function public.follow(p_email text, p_campaign_slug text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  mail text := lower(btrim(coalesce(p_email, '')));
  cid  uuid;
  f    public.followers;
  n    int;
begin
  if mail !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(mail) > 254 then
    raise exception 'Iimaylku sax ma aha.' using errcode = '22023';
  end if;
  if nullif(p_campaign_slug, '') is not null then
    select id into cid from public.campaigns where slug = p_campaign_slug and is_published;
    if cid is null then raise exception 'Ololahan lama helin.' using errcode = '22023'; end if;
  end if;
  select count(*) into n from public.followers where created_at > now() - interval '10 minutes';
  if n >= 40 then raise exception 'Codsiyo badan ayaa hadda yimid. Isku day dhowr daqiiqo kadib.' using errcode = '54000'; end if;

  select * into f from public.followers
   where email = mail and coalesce(campaign_id, '00000000-0000-0000-0000-000000000000'::uuid) = coalesce(cid, '00000000-0000-0000-0000-000000000000'::uuid);
  if found and f.confirmed_at is not null and f.stopped_at is null then return 'horay'; end if;
  -- One confirmation email per address and scope per hour, so the form cannot be used to flood someone.
  if found and f.created_at > now() - interval '1 hour' and f.confirmed_at is null then return 'la diray'; end if;

  if found then
    update public.followers set stopped_at = null, confirmed_at = null, created_at = now(), token = gen_random_uuid() where id = f.id returning * into f;
  else
    insert into public.followers (email, campaign_id) values (mail, cid) returning * into f;
  end if;
  perform public.email_enqueue('raac_xaqiiji', 'followers', f.id::text, null);
  return 'la diray';
end; $$;

create or replace function public.follow_confirm(p_token uuid)
returns table (campaign_title text, campaign_slug text) language plpgsql security definer set search_path = '' as $$
begin
  update public.followers set confirmed_at = coalesce(confirmed_at, now()), stopped_at = null where token = p_token;
  if not found then return; end if;
  return query select ca.title, ca.slug from public.followers f left join public.campaigns ca on ca.id = f.campaign_id where f.token = p_token;
end; $$;

create or replace function public.follow_stop(p_token uuid)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  update public.followers set stopped_at = now() where token = p_token and stopped_at is null;
  return found or exists (select 1 from public.followers where token = p_token);
end; $$;

revoke all on function public.follow(text, text) from public;
revoke all on function public.follow_confirm(uuid) from public;
revoke all on function public.follow_stop(uuid) from public;
grant execute on function public.follow(text, text) to anon, authenticated;
grant execute on function public.follow_confirm(uuid) to anon, authenticated;
grant execute on function public.follow_stop(uuid) to anon, authenticated;

/* ------------------------------------------------------ 5. case notes --- */
create table if not exists public.help_request_notes (
  id          uuid primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  request_id  uuid not null references public.help_requests (id) on delete cascade,
  author      uuid default auth.uid() references public.profiles (id) on delete set null,
  kind        text not null default 'qoraal' check (kind in ('qoraal', 'wac', 'booqasho', 'dukumenti')),
  body        text not null check (char_length(btrim(body)) between 2 and 2000)
);
comment on table public.help_request_notes is 'Qoraallada codsiga — wicitaan, booqasho, dukumenti. Lama bedeli karo.';
create index if not exists help_request_notes_req_idx on public.help_request_notes (request_id, created_at);
create index if not exists help_request_notes_author_idx on public.help_request_notes (author);

alter table public.help_request_notes enable row level security;
revoke all on public.help_request_notes from anon;
drop policy if exists "staff read case notes" on public.help_request_notes;
create policy "staff read case notes" on public.help_request_notes for select to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff add case notes" on public.help_request_notes;
create policy "staff add case notes" on public.help_request_notes for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye', 'guddi') and author = (select auth.uid()));

-- Two-step verification for administrators and treasurers, as on every other table.
do $$
declare t text;
begin
  foreach t in array array['volunteers', 'help_request_notes', 'followers'] loop
    execute format('drop policy if exists "2fa insert %1$s" on public.%1$I', t);
    execute format('drop policy if exists "2fa update %1$s" on public.%1$I', t);
    execute format('drop policy if exists "2fa delete %1$s" on public.%1$I', t);
    execute format('create policy "2fa insert %1$s" on public.%1$I as restrictive for insert to authenticated with check (public.mfa_ok())', t);
    execute format('create policy "2fa update %1$s" on public.%1$I as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
    execute format('create policy "2fa delete %1$s" on public.%1$I as restrictive for delete to authenticated using (public.mfa_ok())', t);
  end loop;
end $$;

/* ------------------------------------------------ 6. the new emails --- */
alter table public.email_outbox drop constraint if exists email_outbox_event_check;
alter table public.email_outbox add constraint email_outbox_event_check check (event in (
  'codsi_cusub', 'codsi_la_helay', 'codsi_xaalad', 'fariin_cusub', 'kharash_sugaya', 'ansixin_sugta',
  'tijaabo', 'casuumaad', 'furaha', 'mutadawac_cusub', 'raac_xaqiiji', 'olole_war'));

create or replace function public.email_enqueue(p_event text, p_table text, p_id text, p_detail text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  flag  text := case
                  when p_event = 'codsi_cusub' then 'codsi'
                  when p_event in ('codsi_la_helay', 'codsi_xaalad') then 'codsade'
                  when p_event = 'fariin_cusub' then 'fariin'
                  when p_event = 'kharash_sugaya' then 'kharash'
                  when p_event = 'ansixin_sugta' then 'ansixin'
                  when p_event = 'mutadawac_cusub' then 'mutadawac'
                  when p_event = 'olole_war' then 'raacayaal'
                end;
  flags jsonb;
  oid   bigint;
  url   text;
  key   text;
begin
  select s.notify into flags from public.org_settings s where s.id = 1;
  if flag is not null and coalesce((flags ->> flag)::boolean, true) = false then return; end if;

  insert into public.email_outbox (event, ref_table, ref_id, detail) values (p_event, p_table, p_id, p_detail)
  returning id into oid;

  select value into url from public.integration_secrets where name = 'ogeysiis_url';
  select value into key from public.integration_secrets where name = 'ogeysiis_key';
  if url is null or key is null then return; end if;
  begin
    perform net.http_post(
      url := url,
      body := jsonb_build_object('outbox', oid),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-ogeysiis-key', key),
      timeout_milliseconds := 10000);
  exception when others then null;
  end;
end; $$;
revoke all on function public.email_enqueue(text, text, text, text) from public, anon, authenticated;

create or replace function public.email_on_volunteer()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.email_enqueue('mutadawac_cusub', 'volunteers', new.id::text, null);
  return null;
end; $$;
drop trigger if exists volunteers_email on public.volunteers;
create trigger volunteers_email after insert on public.volunteers for each row execute function public.email_on_volunteer();

-- A progress update reaches its followers once, when it first becomes public.
create or replace function public.email_on_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_published and (tg_op = 'INSERT' or not old.is_published)
     and exists (select 1 from public.campaigns c where c.id = new.campaign_id and c.is_published) then
    perform public.email_enqueue('olole_war', 'campaign_updates', new.id::text, null);
  end if;
  return null;
end; $$;
drop trigger if exists campaign_updates_email on public.campaign_updates;
create trigger campaign_updates_email after insert or update of is_published on public.campaign_updates
  for each row execute function public.email_on_update();

revoke all on function public.email_on_volunteer() from public, anon, authenticated;
revoke all on function public.email_on_update()    from public, anon, authenticated;
