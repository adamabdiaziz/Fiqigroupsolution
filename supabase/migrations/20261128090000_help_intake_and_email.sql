/* ===========================================================================
   Fiqi Group — help-request intake v2, and the email system.

   1. Help requests
      - When someone asks on behalf of another person, both are recorded:
        full_name/phone is the person to call back, subject_name is the
        person in need, relation says how they are connected.
      - contact_pref: how the requester wants to be reached (call/WhatsApp/SMS).
      - email (optional): the requester gets a confirmation and is told when
        the committee decides.
      - phone_key: last 9 digits, so "061 234 5678", "+252 61 2345678" and
        "61 234 5678" are recognised as the same number.
      - Throttling is per phone (3 an hour) with a wide site-wide ceiling, so
        a flood in one district does not lock everyone else out.
      - A double tap or a retry on a bad connection returns the same
        reference instead of filing the request twice.

   2. Email
      - email_outbox: every message the system means to send, its result and
        any error. Readable by the administrator only. Addresses are masked.
      - Triggers queue a row and poke the "ogeysiis" Edge Function through
        pg_net. Sending happens there, from SMTP credentials kept in the
        function's secrets, never in the database or the repo.
      - The function proves the poke came from this database with a random
        key held in integration_secrets (no policy: unreadable by the API).
      - org_settings.notify turns each kind of email on or off.
   =========================================================================== */

/* ---------------------------------------------------------- 1. intake --- */
alter table public.help_requests
  add column if not exists subject_name text check (subject_name is null or char_length(btrim(subject_name)) between 2 and 160),
  add column if not exists relation     text check (relation is null or char_length(relation) <= 60),
  add column if not exists contact_pref text not null default 'wac' check (contact_pref in ('wac', 'whatsapp', 'sms')),
  add column if not exists email        text check (email is null or (char_length(email) <= 254 and email ~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  add column if not exists phone_key    text generated always as (right(regexp_replace(phone, '\D', '', 'g'), 9)) stored;

comment on column public.help_requests.full_name    is 'Qofka codsaday (kan la wacayo)';
comment on column public.help_requests.subject_name is 'Qofka caawimaadda u baahan, haddii uu ka duwan yahay codsadaha';
create index if not exists help_requests_phone_key_idx on public.help_requests (phone_key, created_at desc);

drop function if exists public.submit_help_request(text, text, text, text, text, text, int, text, boolean, boolean);
create or replace function public.submit_help_request(
  p_full_name text, p_phone text, p_village text, p_district text, p_category text,
  p_urgency text, p_household_size int, p_description text, p_for_someone_else boolean, p_consent boolean,
  p_subject_name text default null, p_relation text default null, p_contact_pref text default 'wac', p_email text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  ref    text;
  n      int;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  pkey   text := right(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), 9);
  other  boolean := coalesce(p_for_someone_else, false);
  mail   text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if not coalesce(p_consent, false) then
    raise exception 'Oggolaanshaha waa qasab.' using errcode = '22023';
  end if;
  if char_length(digits) not between 7 and 15 then
    raise exception 'Lambarka taleefanku sax ma aha.' using errcode = '22023';
  end if;
  if other and char_length(btrim(coalesce(p_subject_name, ''))) < 2 then
    raise exception 'Geli magaca qofka caawimaadda u baahan.' using errcode = '22023';
  end if;
  if mail is not null and mail !~* '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Iimaylku sax ma aha.' using errcode = '22023';
  end if;

  -- The same request again (double tap, retry after a dropped connection).
  select h.ref_code into ref from public.help_requests h
   where h.phone_key = pkey and h.category = p_category
     and btrim(h.description) = btrim(coalesce(p_description, ''))
     and h.created_at > now() - interval '30 minutes'
   order by h.created_at desc limit 1;
  if ref is not null then return ref; end if;

  select count(*) into n from public.help_requests h where h.phone_key = pkey and h.created_at > now() - interval '1 hour';
  if n >= 3 then
    raise exception 'Taleefankan saacaddan waxaa looga diray codsiyo badan. Haddii ay degdeg tahay, nala soo xiriir.' using errcode = '54000';
  end if;
  select count(*) into n from public.help_requests h where h.created_at > now() - interval '10 minutes';
  if n >= 60 then
    raise exception 'Codsiyo badan ayaa hadda yimid. Fadlan isku day dhowr daqiiqo kadib.' using errcode = '54000';
  end if;

  loop
    ref := 'CC-' || upper(substr(md5(gen_random_uuid()::text), 1, 6));
    exit when not exists (select 1 from public.help_requests where ref_code = ref);
  end loop;

  insert into public.help_requests (ref_code, full_name, phone, village, district, category, urgency, household_size,
                                    description, for_someone_else, subject_name, relation, contact_pref, email)
  values (ref, btrim(p_full_name), btrim(p_phone), nullif(btrim(p_village), ''), nullif(btrim(p_district), ''),
          p_category, coalesce(nullif(p_urgency, ''), 'caadi'), p_household_size, btrim(p_description), other,
          case when other then btrim(p_subject_name) end,
          case when other then nullif(btrim(coalesce(p_relation, '')), '') end,
          coalesce(nullif(p_contact_pref, ''), 'wac'), mail);
  return ref;
end; $$;

revoke all on function public.submit_help_request(text, text, text, text, text, text, int, text, boolean, boolean, text, text, text, text) from public;
grant execute on function public.submit_help_request(text, text, text, text, text, text, int, text, boolean, boolean, text, text, text, text) to anon, authenticated;

/* ----------------------------------------------------------- 2. email --- */
create extension if not exists pg_net;

alter table public.org_settings
  add column if not exists notify jsonb not null
    default '{"codsi": true, "codsade": true, "fariin": true, "kharash": true, "ansixin": true}'::jsonb,
  add column if not exists notify_extra text check (notify_extra is null or char_length(notify_extra) <= 500);
comment on column public.org_settings.notify is 'Email-yada la dirayo: codsi (shaqaalaha), codsade (qofka codsaday), fariin, kharash, ansixin';
comment on column public.org_settings.notify_extra is 'Iimaylo dheeri ah oo helaya ogeysiisyada shaqaalaha (comma)';

create table if not exists public.email_outbox (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  event       text not null check (event in ('codsi_cusub', 'codsi_la_helay', 'codsi_xaalad', 'fariin_cusub',
                                             'kharash_sugaya', 'ansixin_sugta', 'tijaabo', 'casuumaad', 'furaha')),
  ref_table   text,
  ref_id      text,
  detail      text,
  status      text not null default 'sugaya' check (status in ('sugaya', 'la diray', 'khalad', 'la dhaafay')),
  attempts    int not null default 0,
  subject     text,
  sent_to     text,
  error       text,
  sent_at     timestamptz
);
comment on table public.email_outbox is 'Email kasta oo nidaamku diray ama isku dayay — natiijada iyo khaladka';
create index if not exists email_outbox_status_idx on public.email_outbox (status, created_at);
create index if not exists email_outbox_created_idx on public.email_outbox (created_at desc);

alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;
grant select on public.email_outbox to authenticated;
drop policy if exists "maamule reads email log" on public.email_outbox;
create policy "maamule reads email log" on public.email_outbox for select to authenticated
  using (public.has_role('maamule'));

-- Where the function lives and the key it expects. Generated here, once.
insert into public.integration_secrets (name, value)
values ('ogeysiis_url', 'https://bqcvittywmifvpbhztnw.supabase.co/functions/v1/ogeysiis')
on conflict (name) do nothing;
insert into public.integration_secrets (name, value)
values ('ogeysiis_key', md5(gen_random_uuid()::text || clock_timestamp()::text) || md5(gen_random_uuid()::text))
on conflict (name) do nothing;

create or replace function public.email_enqueue(p_event text, p_table text, p_id text, p_detail text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  flag  text := case
                  when p_event = 'codsi_cusub' then 'codsi'
                  when p_event in ('codsi_la_helay', 'codsi_xaalad') then 'codsade'
                  when p_event = 'fariin_cusub' then 'fariin'
                  when p_event = 'kharash_sugaya' then 'kharash'
                  when p_event = 'ansixin_sugta' then 'ansixin'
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
  -- pg_net sends after this transaction commits; a failure here must never
  -- stop the request, message or expense from being saved.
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

create or replace function public.email_on_help_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.email_enqueue('codsi_cusub', 'help_requests', new.id::text, new.urgency);
    if new.email is not null then
      perform public.email_enqueue('codsi_la_helay', 'help_requests', new.id::text, new.status);
    end if;
  elsif new.status is distinct from old.status and new.email is not null
        and new.status in ('la eegayaa', 'la ansixiyay', 'la diiday', 'la caawiyay') then
    perform public.email_enqueue('codsi_xaalad', 'help_requests', new.id::text, new.status);
  end if;
  return null;
end; $$;
drop trigger if exists help_requests_email on public.help_requests;
create trigger help_requests_email after insert or update of status on public.help_requests
  for each row execute function public.email_on_help_request();

create or replace function public.email_on_contact()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.email_enqueue('fariin_cusub', 'contact_messages', new.id::text, new.reason);
  return null;
end; $$;
drop trigger if exists contact_messages_email on public.contact_messages;
create trigger contact_messages_email after insert on public.contact_messages
  for each row execute function public.email_on_contact();

create or replace function public.email_on_expense()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'la gudbiyay' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    perform public.email_enqueue('kharash_sugaya', 'expenses', new.id::text, null);
  end if;
  return null;
end; $$;
drop trigger if exists expenses_email on public.expenses;
create trigger expenses_email after insert or update of status on public.expenses
  for each row execute function public.email_on_expense();

create or replace function public.email_on_moderation()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'sugaya' then
    perform public.email_enqueue('ansixin_sugta', tg_table_name, new.id::text, null);
  end if;
  return null;
end; $$;
drop trigger if exists fundraisers_email on public.fundraisers;
create trigger fundraisers_email after insert on public.fundraisers
  for each row execute function public.email_on_moderation();
drop trigger if exists support_messages_email on public.support_messages;
create trigger support_messages_email after insert on public.support_messages
  for each row execute function public.email_on_moderation();

revoke all on function public.email_on_help_request() from public, anon, authenticated;
revoke all on function public.email_on_contact()      from public, anon, authenticated;
revoke all on function public.email_on_expense()      from public, anon, authenticated;
revoke all on function public.email_on_moderation()   from public, anon, authenticated;
