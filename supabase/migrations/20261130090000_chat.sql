/* ===========================================================================
   Fiqi Group — Wada-hadal (chat).

   Two kinds of conversation:
     dadweyne  a member of the public writing to the organisation from the
               app, without an account. The conversation is tied to a random
               key kept on their phone; only its SHA-256 is stored here, so a
               database read can never be used to impersonate them.
     koox      the staff team room (one row, created here).

   The public never touches these tables: chat_start / chat_send / chat_read
   are SECURITY DEFINER functions that check the key and throttle. Staff read
   and write the tables directly under RLS (and two-step verification for
   administrators and treasurers, as everywhere). Staff get live updates
   through Supabase Realtime; the public side polls.
   =========================================================================== */

create table if not exists public.chat_threads (
  id               uuid primary key default gen_random_uuid(),
  created_at       timestamptz not null default now(),
  kind             text not null default 'dadweyne' check (kind in ('dadweyne', 'koox')),
  name             text check (name is null or char_length(btrim(name)) between 2 and 120),
  phone            text check (phone is null or char_length(btrim(phone)) between 5 and 32),
  token_hash       text unique,
  status           text not null default 'furan' check (status in ('furan', 'xiran')),
  last_message_at  timestamptz not null default now(),
  last_preview     text,
  last_from        text check (last_from is null or last_from in ('dadweyne', 'shaqaale')),
  unread_staff     int not null default 0,
  unread_public    int not null default 0,
  assigned_to      uuid references public.profiles (id) on delete set null
);
comment on table public.chat_threads is 'Wada-hadallada: dadweynaha iyo ururka, iyo qolka kooxda';
create index if not exists chat_threads_last_idx on public.chat_threads (kind, last_message_at desc);
create index if not exists chat_threads_assigned_idx on public.chat_threads (assigned_to);

create table if not exists public.chat_messages (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  thread_id   uuid not null references public.chat_threads (id) on delete cascade,
  sender      text not null check (sender in ('dadweyne', 'shaqaale')),
  author      uuid references public.profiles (id) on delete set null,
  body        text not null check (char_length(btrim(body)) between 1 and 2000)
);
create index if not exists chat_messages_thread_idx on public.chat_messages (thread_id, id);
create index if not exists chat_messages_author_idx on public.chat_messages (author);

-- The one team room.
insert into public.chat_threads (kind, name, last_preview)
select 'koox', 'Kooxda Fiqi Group', 'Qolka shaqaalaha'
where not exists (select 1 from public.chat_threads where kind = 'koox');

/* ------------------------------------------------------------------ RLS */
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_threads from anon;
revoke all on public.chat_messages from anon;

drop policy if exists "staff read threads" on public.chat_threads;
create policy "staff read threads" on public.chat_threads for select to authenticated using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff update threads" on public.chat_threads;
create policy "staff update threads" on public.chat_threads for update to authenticated
  using (public.has_role('maamule', 'xisaabiye', 'guddi')) with check (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff read messages" on public.chat_messages;
create policy "staff read messages" on public.chat_messages for select to authenticated using (public.has_role('maamule', 'xisaabiye', 'guddi'));
drop policy if exists "staff write messages" on public.chat_messages;
create policy "staff write messages" on public.chat_messages for insert to authenticated
  with check (public.has_role('maamule', 'xisaabiye', 'guddi') and sender = 'shaqaale' and author = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['chat_threads', 'chat_messages'] loop
    execute format('drop policy if exists "2fa insert %1$s" on public.%1$I', t);
    execute format('drop policy if exists "2fa update %1$s" on public.%1$I', t);
    execute format('create policy "2fa insert %1$s" on public.%1$I as restrictive for insert to authenticated with check (public.mfa_ok())', t);
    execute format('create policy "2fa update %1$s" on public.%1$I as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;

/* ------------------------------------------- keep the thread summary up to date */
create or replace function public.chat_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.chat_threads set
    last_message_at = new.created_at,
    last_preview = left(new.body, 140),
    last_from = new.sender,
    unread_staff = case when new.sender = 'dadweyne' then unread_staff + 1 else 0 end,
    unread_public = case when new.sender = 'shaqaale' and kind = 'dadweyne' then unread_public + 1 else unread_public end,
    status = 'furan'
  where id = new.thread_id;
  return null;
end; $$;
drop trigger if exists chat_messages_after on public.chat_messages;
create trigger chat_messages_after after insert on public.chat_messages for each row execute function public.chat_on_message();
revoke all on function public.chat_on_message() from public, anon, authenticated;

/* --------------------------------------------------- public functions */
create or replace function public.chat_start(p_name text, p_phone text, p_body text)
returns json language plpgsql security definer set search_path = '' as $$
declare
  tok text := encode(extensions.gen_random_bytes(24), 'hex');
  tid uuid;
  digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  n int;
begin
  if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Geli magacaaga.' using errcode = '22023'; end if;
  if char_length(digits) not between 7 and 15 then raise exception 'Lambarka taleefanku sax ma aha.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 2 then raise exception 'Qor fariintaada.' using errcode = '22023'; end if;
  select count(*) into n from public.chat_threads where kind = 'dadweyne' and created_at > now() - interval '10 minutes';
  if n >= 30 then raise exception 'Wada-hadallo badan ayaa hadda furmay. Isku day dhowr daqiiqo kadib.' using errcode = '54000'; end if;
  select count(*) into n from public.chat_threads
   where kind = 'dadweyne' and right(regexp_replace(phone, '\D', '', 'g'), 9) = right(digits, 9) and created_at > now() - interval '1 hour';
  if n >= 3 then raise exception 'Taleefankan wada-hadallo badan ayuu saacaddan furay.' using errcode = '54000'; end if;

  insert into public.chat_threads (kind, name, phone, token_hash)
  values ('dadweyne', btrim(p_name), btrim(p_phone), encode(extensions.digest(tok, 'sha256'), 'hex'))
  returning id into tid;
  insert into public.chat_messages (thread_id, sender, body) values (tid, 'dadweyne', btrim(p_body));
  perform public.email_enqueue('wadahadal_cusub', 'chat_threads', tid::text, null);
  return json_build_object('thread_id', tid, 'token', tok);
end; $$;

create or replace function public.chat_send(p_token text, p_body text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare tid uuid; mid bigint; n int;
begin
  select id into tid from public.chat_threads where kind = 'dadweyne' and token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if tid is null then raise exception 'Wada-hadalkan lama helin.' using errcode = '22023'; end if;
  if char_length(btrim(coalesce(p_body, ''))) < 1 then raise exception 'Qor fariintaada.' using errcode = '22023'; end if;
  select count(*) into n from public.chat_messages where thread_id = tid and sender = 'dadweyne' and created_at > now() - interval '10 minutes';
  if n >= 20 then raise exception 'Fariimo badan ayaad dirtay. Sug in yar.' using errcode = '54000'; end if;
  insert into public.chat_messages (thread_id, sender, body) values (tid, 'dadweyne', left(btrim(p_body), 2000)) returning id into mid;
  return mid;
end; $$;

create or replace function public.chat_read(p_token text, p_after bigint default 0)
returns table (id bigint, created_at timestamptz, sender text, body text, author_name text, thread_status text)
language plpgsql security definer set search_path = '' as $$
declare tid uuid; st text;
begin
  select t.id, t.status into tid, st from public.chat_threads t
   where t.kind = 'dadweyne' and t.token_hash = encode(extensions.digest(coalesce(p_token, ''), 'sha256'), 'hex');
  if tid is null then return; end if;
  update public.chat_threads set unread_public = 0 where chat_threads.id = tid and unread_public > 0;
  return query
    select m.id, m.created_at, m.sender, m.body,
           case when m.sender = 'shaqaale' then split_part(coalesce(p.full_name, 'Fiqi Group'), ' ', 1) end,
           st
    from public.chat_messages m left join public.profiles p on p.id = m.author
    where m.thread_id = tid and m.id > coalesce(p_after, 0)
    order by m.id
    limit 300;
end; $$;

revoke all on function public.chat_start(text, text, text) from public;
revoke all on function public.chat_send(text, text) from public;
revoke all on function public.chat_read(text, bigint) from public;
grant execute on function public.chat_start(text, text, text) to anon, authenticated;
grant execute on function public.chat_send(text, text) to anon, authenticated;
grant execute on function public.chat_read(text, bigint) to anon, authenticated;

/* ------------------------------------------------ live updates for staff */
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_messages') then
      alter publication supabase_realtime add table public.chat_messages;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_threads') then
      alter publication supabase_realtime add table public.chat_threads;
    end if;
  end if;
end $$;

/* ------------------------------------------------- email: a new chat */
alter table public.email_outbox drop constraint if exists email_outbox_event_check;
alter table public.email_outbox add constraint email_outbox_event_check check (event in (
  'codsi_cusub', 'codsi_la_helay', 'codsi_xaalad', 'fariin_cusub', 'kharash_sugaya', 'ansixin_sugta',
  'tijaabo', 'casuumaad', 'furaha', 'mutadawac_cusub', 'raac_xaqiiji', 'olole_war', 'wadahadal_cusub'));
