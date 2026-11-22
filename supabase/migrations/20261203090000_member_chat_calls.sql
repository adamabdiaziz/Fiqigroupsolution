/* ===========================================================================
   Fiqi Group — member chat and calls (WhatsApp-style, members ↔ team).

   Every signed-up member gets one private conversation with the Fiqi team
   (kind 'xubin'). Any staff member can answer. Members never see each
   other: they can read and write only their own thread.

   Read receipts: member_read_at / staff_read_at on the thread. A message is
   "read" when the other side's read time is after it (one tick = sent,
   two ticks = read).

   Calls (voice or video, WebRTC): a row in chat_calls carries the offer and
   answer; ICE candidates go in chat_call_ice. Both sides watch them with
   Supabase Realtime. Only the member who owns the thread and staff can see
   or touch a call. When a call ends, a call line is written into the chat.
   TURN credentials come from the wac-ice Edge Function (Cloudflare).
   =========================================================================== */

/* ------------------------------------------------------------- threads */
alter table public.chat_threads drop constraint if exists chat_threads_kind_check;
alter table public.chat_threads add constraint chat_threads_kind_check check (kind in ('dadweyne', 'koox', 'xubin'));
alter table public.chat_threads drop constraint if exists chat_threads_last_from_check;
alter table public.chat_threads add constraint chat_threads_last_from_check check (last_from is null or last_from in ('dadweyne', 'shaqaale', 'xubin'));
alter table public.chat_threads add column if not exists member_id uuid references public.profiles (id) on delete cascade;
alter table public.chat_threads add column if not exists member_read_at timestamptz;
alter table public.chat_threads add column if not exists staff_read_at timestamptz;
alter table public.chat_threads add column if not exists unread_member int not null default 0;
create unique index if not exists chat_threads_member_uidx on public.chat_threads (member_id) where kind = 'xubin';

/* ------------------------------------------------------------ messages */
alter table public.chat_messages drop constraint if exists chat_messages_sender_check;
alter table public.chat_messages add constraint chat_messages_sender_check check (sender in ('dadweyne', 'shaqaale', 'xubin'));
alter table public.chat_messages add column if not exists kind text not null default 'qoraal';
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('qoraal', 'wac'));

/** Is the signed-in user the member who owns this thread? */
create or replace function public.chat_is_owner(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_threads t where t.id = p_thread and t.kind = 'xubin' and t.member_id = (select auth.uid()));
$$;
grant execute on function public.chat_is_owner(uuid) to authenticated;

drop policy if exists "member reads own thread" on public.chat_threads;
create policy "member reads own thread" on public.chat_threads for select to authenticated
  using (kind = 'xubin' and member_id = (select auth.uid()));
drop policy if exists "member reads own messages" on public.chat_messages;
create policy "member reads own messages" on public.chat_messages for select to authenticated
  using (public.chat_is_owner(thread_id));
drop policy if exists "member writes own messages" on public.chat_messages;
create policy "member writes own messages" on public.chat_messages for insert to authenticated
  with check (public.chat_is_owner(thread_id) and sender = 'xubin' and kind = 'qoraal' and author = (select auth.uid()));

/* Members: a gentle limit, and blocked accounts can't write. */
create or replace function public.chat_member_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.sender <> 'xubin' then return new; end if;
  if not exists (select 1 from public.profiles where id = new.author and is_active) then
    raise exception 'Akoonkaaga waa la joojiyay.' using errcode = '42501';
  end if;
  select count(*) into n from public.chat_messages where thread_id = new.thread_id and sender = 'xubin' and created_at > now() - interval '10 minutes';
  if n >= 40 then raise exception 'Fariimo badan ayaad dirtay. Sug in yar.' using errcode = '54000'; end if;
  new.body := left(btrim(new.body), 2000);
  return new;
end; $$;
drop trigger if exists chat_messages_member_guard on public.chat_messages;
create trigger chat_messages_member_guard before insert on public.chat_messages for each row execute function public.chat_member_guard();
revoke all on function public.chat_member_guard() from public, anon, authenticated;

/* The thread summary, unread counts and read receipts. */
create or replace function public.chat_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare was_unread int;
begin
  select unread_staff into was_unread from public.chat_threads where id = new.thread_id;
  update public.chat_threads set
    last_message_at = new.created_at,
    last_preview = left(new.body, 140),
    last_from = new.sender,
    unread_staff = case when new.sender in ('dadweyne', 'xubin') and new.kind = 'qoraal' then unread_staff + 1 when new.sender = 'shaqaale' then 0 else unread_staff end,
    unread_public = case when new.sender = 'shaqaale' and kind = 'dadweyne' then unread_public + 1 else unread_public end,
    unread_member = case when new.sender = 'shaqaale' and kind = 'xubin' and new.kind = 'qoraal' then unread_member + 1 when new.sender = 'xubin' then 0 else unread_member end,
    member_read_at = case when new.sender = 'xubin' then new.created_at else member_read_at end,
    staff_read_at = case when new.sender = 'shaqaale' then new.created_at else staff_read_at end,
    status = 'furan'
  where id = new.thread_id;
  -- A member starts writing after a quiet spell: tell the team by email.
  if new.sender = 'xubin' and new.kind = 'qoraal' and coalesce(was_unread, 0) = 0 then
    perform public.email_enqueue('wadahadal_cusub', 'chat_threads', new.thread_id::text, null);
  end if;
  return null;
end; $$;

/** The signed-in member's conversation with the team (created on first use). */
create or replace function public.chat_my_thread()
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); tid uuid; p record;
begin
  if me is null then raise exception 'Fadlan soo gal.' using errcode = '42501'; end if;
  select id into tid from public.chat_threads where kind = 'xubin' and member_id = me;
  if tid is not null then return tid; end if;
  select full_name, phone, is_active into p from public.profiles where id = me;
  if p is null or not p.is_active then raise exception 'Akoonkaaga lama helin.' using errcode = '42501'; end if;
  insert into public.chat_threads (kind, member_id, name, phone, last_preview)
  values ('xubin', me, p.full_name, p.phone, 'Wada-hadal cusub') returning id into tid;
  return tid;
end; $$;
revoke all on function public.chat_my_thread() from public, anon;
grant execute on function public.chat_my_thread() to authenticated;

/** Mark the thread read, from whichever side the caller is on. */
create or replace function public.chat_seen(p_thread uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.chat_is_owner(p_thread) then
    update public.chat_threads set member_read_at = now(), unread_member = 0 where id = p_thread;
  elsif public.has_role('maamule', 'xisaabiye', 'guddi') then
    update public.chat_threads set staff_read_at = now(), unread_staff = 0 where id = p_thread;
  end if;
end; $$;
revoke all on function public.chat_seen(uuid) from public, anon;
grant execute on function public.chat_seen(uuid) to authenticated;

/* --------------------------------------------------------------- calls */
create table if not exists public.chat_calls (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  thread_id    uuid not null references public.chat_threads (id) on delete cascade,
  started_by   uuid not null references public.profiles (id) on delete cascade,
  from_side    text not null check (from_side in ('xubin', 'shaqaale')),
  media        text not null default 'cod' check (media in ('cod', 'muuqaal')),
  status       text not null default 'garaacaya' check (status in ('garaacaya', 'socda', 'dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay')),
  answered_by  uuid references public.profiles (id) on delete set null,
  offer        jsonb,
  answer       jsonb,
  answered_at  timestamptz,
  ended_at     timestamptz
);
comment on table public.chat_calls is 'Wicitaannada (cod/muuqaal) ee xubnaha iyo kooxda';
create index if not exists chat_calls_thread_idx on public.chat_calls (thread_id, created_at desc);
create index if not exists chat_calls_ringing_idx on public.chat_calls (status, created_at) where status = 'garaacaya';
create index if not exists chat_calls_started_idx on public.chat_calls (started_by);
create index if not exists chat_calls_answered_idx on public.chat_calls (answered_by);

create table if not exists public.chat_call_ice (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  call_id     uuid not null references public.chat_calls (id) on delete cascade,
  from_side   text not null check (from_side in ('xubin', 'shaqaale')),
  candidate   jsonb not null
);
create index if not exists chat_call_ice_call_idx on public.chat_call_ice (call_id, id);

/** Which side of a member thread the signed-in user is on: 'xubin', 'shaqaale' or null. */
create or replace function public.call_side(p_thread uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case
    when public.chat_is_owner(p_thread) then 'xubin'
    when public.has_role('maamule', 'xisaabiye', 'guddi')
      and exists (select 1 from public.chat_threads where id = p_thread and kind = 'xubin') then 'shaqaale'
  end;
$$;
grant execute on function public.call_side(uuid) to authenticated;

alter table public.chat_calls enable row level security;
alter table public.chat_call_ice enable row level security;
revoke all on public.chat_calls from anon;
revoke all on public.chat_call_ice from anon;

drop policy if exists "call parties read" on public.chat_calls;
create policy "call parties read" on public.chat_calls for select to authenticated using (public.call_side(thread_id) is not null);
drop policy if exists "call parties start" on public.chat_calls;
create policy "call parties start" on public.chat_calls for insert to authenticated
  with check (public.call_side(thread_id) = from_side and started_by = (select auth.uid()) and status = 'garaacaya');
drop policy if exists "call parties update" on public.chat_calls;
create policy "call parties update" on public.chat_calls for update to authenticated
  using (public.call_side(thread_id) is not null) with check (public.call_side(thread_id) is not null);

drop policy if exists "call parties read ice" on public.chat_call_ice;
create policy "call parties read ice" on public.chat_call_ice for select to authenticated
  using (exists (select 1 from public.chat_calls c where c.id = call_id and public.call_side(c.thread_id) is not null));
drop policy if exists "call parties send ice" on public.chat_call_ice;
create policy "call parties send ice" on public.chat_call_ice for insert to authenticated
  with check (exists (select 1 from public.chat_calls c where c.id = call_id and public.call_side(c.thread_id) = from_side));

/* A call's identity never changes after it starts; the answer comes from the other side; a call line lands in the chat when it ends. */
create or replace function public.chat_call_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare secs int; line text; side text;
begin
  if new.thread_id <> old.thread_id or new.started_by <> old.started_by or new.from_side <> old.from_side or new.media <> old.media or new.created_at <> old.created_at then
    raise exception 'Wicitaanka lama bedeli karo.' using errcode = '42501';
  end if;
  side := public.call_side(new.thread_id);
  if new.answer is distinct from old.answer and side is not null and side = old.from_side then
    raise exception 'Jawaabta waxaa bixiya dhinaca kale.' using errcode = '42501';
  end if;
  if old.status in ('dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay') then
    raise exception 'Wicitaankan wuu dhammaaday.' using errcode = '22023';
  end if;
  if new.status = 'socda' and old.status = 'garaacaya' then
    new.answered_at := now();
    if new.answered_by is null then new.answered_by := (select auth.uid()); end if;
  end if;
  if new.status in ('dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay') then
    new.ended_at := now();
    secs := case when new.answered_at is not null then extract(epoch from (now() - new.answered_at))::int end;
    line := case
      when new.status = 'dhammaaday' and secs is not null then
        (case when new.media = 'muuqaal' then 'Wicitaan muuqaal' else 'Wicitaan cod' end) || ' · ' || (secs / 60) || ':' || lpad((secs % 60)::text, 2, '0')
      when new.status = 'la diiday' then 'Wicitaan la diiday'
      else 'Wicitaan aan laga jawaabin' end;
    insert into public.chat_messages (thread_id, sender, author, kind, body)
    values (new.thread_id, new.from_side, new.started_by, 'wac', line);
  end if;
  return new;
end; $$;
drop trigger if exists chat_calls_guard on public.chat_calls;
create trigger chat_calls_guard before update on public.chat_calls for each row execute function public.chat_call_guard();
revoke all on function public.chat_call_guard() from public, anon, authenticated;

/* Administrators and treasurers write only with two-step verification, as everywhere. */
do $$
declare t text;
begin
  foreach t in array array['chat_calls', 'chat_call_ice'] loop
    execute format('drop policy if exists "2fa insert %1$s" on public.%1$I', t);
    execute format('create policy "2fa insert %1$s" on public.%1$I as restrictive for insert to authenticated with check (public.mfa_ok())', t);
  end loop;
  execute 'drop policy if exists "2fa update chat_calls" on public.chat_calls';
  execute 'create policy "2fa update chat_calls" on public.chat_calls as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())';
end $$;

/* Live updates. */
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_calls') then
      alter publication supabase_realtime add table public.chat_calls;
    end if;
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_call_ice') then
      alter publication supabase_realtime add table public.chat_call_ice;
    end if;
  end if;
end $$;
