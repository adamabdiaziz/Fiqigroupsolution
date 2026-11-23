/* ===========================================================================
   Fiqi Group — WhatsApp-style groups and private messages.

   Conversation kinds (chat_threads.kind):
     dadweyne  public, no account  ↔ team            (unchanged)
     koox      the staff room                         (unchanged)
     xubin     a member's private help line ↔ team    (unchanged)
     bulsho    a group, created by administrators; members join open
               groups themselves, new accounts join the default group
     gaar      a private conversation between two people, opened from a
               group (only between people who share a group, or with staff)

   Who reads what (chat_can_read):
     bulsho  its members, and staff (they moderate every group)
     gaar    the two people only — staff cannot read private messages;
             a report carries a copy of the reported message instead
     xubin   the member and staff;  dadweyne, koox  staff

   Calls (chat_calls) now run on LiveKit rooms ("wac-<call id>"): the token
   comes from the wac-token Edge Function. One-to-one calls (gaar, xubin)
   ring; a group call starts in progress and shows "Ku biir" in the group.
   =========================================================================== */

/* ------------------------------------------------------------- threads */
alter table public.chat_threads drop constraint if exists chat_threads_kind_check;
alter table public.chat_threads add constraint chat_threads_kind_check check (kind in ('dadweyne', 'koox', 'xubin', 'bulsho', 'gaar'));
alter table public.chat_threads add column if not exists description text check (description is null or char_length(description) <= 500);
alter table public.chat_threads add column if not exists is_open boolean not null default false;
alter table public.chat_threads add column if not exists is_default boolean not null default false;
alter table public.chat_threads add column if not exists admins_only boolean not null default false;
alter table public.chat_threads add column if not exists created_by uuid references public.profiles (id) on delete set null;
alter table public.chat_threads add column if not exists dm_key text unique;
create index if not exists chat_threads_created_by_idx on public.chat_threads (created_by);

/* ------------------------------------------------------------ messages */
alter table public.chat_messages add column if not exists author_name text;
alter table public.chat_messages add column if not exists deleted_at timestamptz;
alter table public.chat_messages drop constraint if exists chat_messages_kind_check;
alter table public.chat_messages add constraint chat_messages_kind_check check (kind in ('qoraal', 'wac', 'nidaam'));

/* ------------------------------------------------------------- members */
create table if not exists public.chat_members (
  thread_id     uuid not null references public.chat_threads (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  role          text not null default 'xubin' check (role in ('xubin', 'maamule')),
  joined_at     timestamptz not null default now(),
  last_read_at  timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index if not exists chat_members_user_idx on public.chat_members (user_id);

create table if not exists public.chat_blocks (
  blocker     uuid not null references public.profiles (id) on delete cascade,
  blocked     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists chat_blocks_blocked_idx on public.chat_blocks (blocked);

create table if not exists public.chat_reports (
  id             bigint generated always as identity primary key,
  created_at     timestamptz not null default now(),
  reporter       uuid references public.profiles (id) on delete set null,
  thread_id      uuid references public.chat_threads (id) on delete set null,
  message_id     bigint references public.chat_messages (id) on delete set null,
  reported_user  uuid references public.profiles (id) on delete set null,
  reason         text check (reason is null or char_length(reason) <= 500),
  body_snapshot  text,
  thread_kind    text,
  status         text not null default 'cusub' check (status in ('cusub', 'la eegay')),
  handled_by     uuid references public.profiles (id) on delete set null,
  handled_at     timestamptz
);
create index if not exists chat_reports_status_idx on public.chat_reports (status, created_at desc);
create index if not exists chat_reports_reporter_idx on public.chat_reports (reporter);
create index if not exists chat_reports_thread_idx on public.chat_reports (thread_id);
create index if not exists chat_reports_message_idx on public.chat_reports (message_id);
create index if not exists chat_reports_user_idx on public.chat_reports (reported_user);
create index if not exists chat_reports_handled_idx on public.chat_reports (handled_by);

/* ------------------------------------------------------------- helpers */
create or replace function public.chat_is_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.has_role('maamule', 'xisaabiye', 'guddi');
$$;

create or replace function public.chat_is_member(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_members m where m.thread_id = p_thread and m.user_id = (select auth.uid()));
$$;

create or replace function public.chat_can_read(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case t.kind
      when 'bulsho' then public.chat_is_staff() or public.chat_is_member(t.id)
      when 'gaar' then public.chat_is_member(t.id)
      when 'xubin' then public.chat_is_staff() or t.member_id = (select auth.uid())
      else public.chat_is_staff()
    end
    from public.chat_threads t where t.id = p_thread), false);
$$;

create or replace function public.chat_is_admin(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.chat_is_staff()
      or exists (select 1 from public.chat_members m where m.thread_id = p_thread and m.user_id = (select auth.uid()) and m.role = 'maamule');
$$;

/** May the signed-in user write in this conversation right now? */
create or replace function public.chat_can_post(p_thread uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare t record; me uuid := (select auth.uid()); other uuid;
begin
  select * into t from public.chat_threads where id = p_thread;
  if t is null or not public.chat_can_read(p_thread) then return false; end if;
  if not exists (select 1 from public.profiles where id = me and is_active) then return false; end if;
  if t.kind = 'bulsho' then
    return not t.admins_only or public.chat_is_admin(p_thread);
  elsif t.kind = 'gaar' then
    select user_id into other from public.chat_members where thread_id = p_thread and user_id <> me limit 1;
    return other is not null and not exists (
      select 1 from public.chat_blocks b where (b.blocker = other and b.blocked = me) or (b.blocker = me and b.blocked = other));
  end if;
  return true;
end; $$;

/** The member's own help line (kept from the previous migration). */
create or replace function public.chat_is_owner(p_thread uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chat_threads t where t.id = p_thread and t.kind = 'xubin' and t.member_id = (select auth.uid()));
$$;

do $$ declare f text; begin
  foreach f in array array['chat_is_staff()', 'chat_is_member(uuid)', 'chat_can_read(uuid)', 'chat_is_admin(uuid)', 'chat_can_post(uuid)', 'chat_is_owner(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

/* ----------------------------------------------------------------- RLS */
alter table public.chat_members enable row level security;
alter table public.chat_blocks enable row level security;
alter table public.chat_reports enable row level security;
revoke all on public.chat_members from anon;
revoke all on public.chat_blocks from anon;
revoke all on public.chat_reports from anon;

-- Threads: one read rule for every kind; open groups are visible to browse.
drop policy if exists "staff read threads" on public.chat_threads;
drop policy if exists "member reads own thread" on public.chat_threads;
drop policy if exists "read threads" on public.chat_threads;
create policy "read threads" on public.chat_threads for select to authenticated
  using (public.chat_can_read(id) or (kind = 'bulsho' and is_open));
drop policy if exists "staff update threads" on public.chat_threads;
create policy "staff update threads" on public.chat_threads for update to authenticated
  using (public.chat_is_staff() and kind <> 'gaar') with check (public.chat_is_staff() and kind <> 'gaar');

-- Messages.
drop policy if exists "staff read messages" on public.chat_messages;
drop policy if exists "member reads own messages" on public.chat_messages;
drop policy if exists "read messages" on public.chat_messages;
create policy "read messages" on public.chat_messages for select to authenticated using (public.chat_can_read(thread_id));
drop policy if exists "staff write messages" on public.chat_messages;
drop policy if exists "member writes own messages" on public.chat_messages;
drop policy if exists "post messages" on public.chat_messages;
create policy "post messages" on public.chat_messages for insert to authenticated
  with check (public.chat_can_post(thread_id) and author = (select auth.uid()) and kind = 'qoraal'
              and sender = case when public.chat_is_staff() then 'shaqaale' else 'xubin' end);
drop policy if exists "delete messages" on public.chat_messages;
create policy "delete messages" on public.chat_messages for update to authenticated
  using (author = (select auth.uid()) or (public.chat_is_admin(thread_id) and public.chat_can_read(thread_id)))
  with check (author = (select auth.uid()) or (public.chat_is_admin(thread_id) and public.chat_can_read(thread_id)));

-- Members: see who is in a conversation you can read; join open groups;
-- admins add and remove; anyone may leave a group.
drop policy if exists "read members" on public.chat_members;
create policy "read members" on public.chat_members for select to authenticated using (public.chat_can_read(thread_id));
drop policy if exists "join or add members" on public.chat_members;
create policy "join or add members" on public.chat_members for insert to authenticated
  with check (
    exists (select 1 from public.chat_threads t where t.id = thread_id and t.kind = 'bulsho')
    and ((user_id = (select auth.uid()) and role = 'xubin' and exists (select 1 from public.chat_threads t where t.id = thread_id and t.is_open))
         or public.chat_is_admin(thread_id)));
drop policy if exists "update members" on public.chat_members;
create policy "update members" on public.chat_members for update to authenticated
  using (user_id = (select auth.uid()) or public.chat_is_admin(thread_id))
  with check (user_id = (select auth.uid()) or public.chat_is_admin(thread_id));
drop policy if exists "leave or remove members" on public.chat_members;
create policy "leave or remove members" on public.chat_members for delete to authenticated
  using ((user_id = (select auth.uid()) and exists (select 1 from public.chat_threads t where t.id = thread_id and t.kind = 'bulsho'))
         or (public.chat_is_admin(thread_id) and exists (select 1 from public.chat_threads t where t.id = thread_id and t.kind = 'bulsho')));

-- Blocks: your own list only.
drop policy if exists "own blocks" on public.chat_blocks;
create policy "own blocks" on public.chat_blocks for all to authenticated
  using (blocker = (select auth.uid())) with check (blocker = (select auth.uid()));

-- Reports: staff read and handle them; people file them through chat_report().
drop policy if exists "staff read reports" on public.chat_reports;
create policy "staff read reports" on public.chat_reports for select to authenticated using (public.chat_is_staff());
drop policy if exists "staff handle reports" on public.chat_reports;
create policy "staff handle reports" on public.chat_reports for update to authenticated
  using (public.chat_is_staff()) with check (public.chat_is_staff());

do $$
declare t text;
begin
  foreach t in array array['chat_members', 'chat_reports'] loop
    execute format('drop policy if exists "2fa insert %1$s" on public.%1$I', t);
    execute format('drop policy if exists "2fa update %1$s" on public.%1$I', t);
    execute format('create policy "2fa insert %1$s" on public.%1$I as restrictive for insert to authenticated with check (public.mfa_ok())', t);
    execute format('create policy "2fa update %1$s" on public.%1$I as restrictive for update to authenticated using (public.mfa_ok()) with check (public.mfa_ok())', t);
  end loop;
end $$;

/* ------------------------------------------------------------ triggers */
-- Members: blocked accounts can't write, and each person has a gentle limit
-- (counted per person, so a busy group never blocks everyone).
create or replace function public.chat_member_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if new.sender <> 'xubin' or new.kind <> 'qoraal' then return new; end if;
  if not exists (select 1 from public.profiles where id = new.author and is_active) then
    raise exception 'Akoonkaaga waa la joojiyay.' using errcode = '42501';
  end if;
  select count(*) into n from public.chat_messages
   where thread_id = new.thread_id and author = new.author and created_at > now() - interval '10 minutes';
  if n >= 40 then raise exception 'Fariimo badan ayaad dirtay. Sug in yar.' using errcode = '54000'; end if;
  new.body := left(btrim(new.body), 2000);
  return new;
end; $$;

-- Who wrote it (names live on profiles, which members can't read for others).
create or replace function public.chat_message_name()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.author is not null and new.author_name is null then
    select full_name into new.author_name from public.profiles where id = new.author;
  end if;
  return new;
end; $$;
drop trigger if exists chat_messages_name on public.chat_messages;
create trigger chat_messages_name before insert on public.chat_messages for each row execute function public.chat_message_name();
revoke all on function public.chat_message_name() from public, anon, authenticated;

-- Messages are never edited; "deleting" blanks the text and keeps the row.
create or replace function public.chat_message_update_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.thread_id <> old.thread_id or new.sender <> old.sender or new.author is distinct from old.author or new.created_at <> old.created_at or new.kind <> old.kind then
    raise exception 'Fariinta lama bedeli karo.' using errcode = '42501';
  end if;
  if new.deleted_at is not null then
    new.body := 'Fariintan waa la tirtiray';
  elsif new.body <> old.body then
    raise exception 'Fariinta lama bedeli karo.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists chat_messages_update_guard on public.chat_messages;
create trigger chat_messages_update_guard before update on public.chat_messages for each row execute function public.chat_message_update_guard();
revoke all on function public.chat_message_update_guard() from public, anon, authenticated;

-- Members can change only their own read marker; roles are for admins.
create or replace function public.chat_member_update_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.thread_id <> old.thread_id or new.user_id <> old.user_id or new.joined_at <> old.joined_at then
    raise exception 'Lama bedeli karo.' using errcode = '42501';
  end if;
  if new.role <> old.role and (select auth.uid()) is not null and not public.chat_is_admin(new.thread_id) then
    raise exception 'Maamulaha kooxda oo keliya ayaa bedeli kara doorka.' using errcode = '42501';
  end if;
  return new;
end; $$;
drop trigger if exists chat_members_update_guard on public.chat_members;
create trigger chat_members_update_guard before update on public.chat_members for each row execute function public.chat_member_update_guard();
revoke all on function public.chat_member_update_guard() from public, anon, authenticated;

-- Thread summary, unread counters (help/public threads) and the email nudge.
create or replace function public.chat_on_message()
returns trigger language plpgsql security definer set search_path = '' as $$
declare th record; preview text;
begin
  select kind, unread_staff into th from public.chat_threads where id = new.thread_id;
  preview := case when th.kind = 'bulsho' and new.kind = 'qoraal' and new.author_name is not null
                  then split_part(new.author_name, ' ', 1) || ': ' || new.body else new.body end;
  update public.chat_threads set
    last_message_at = new.created_at,
    last_preview = left(preview, 140),
    last_from = new.sender,
    unread_staff = case when kind in ('dadweyne', 'xubin') and new.sender in ('dadweyne', 'xubin') and new.kind = 'qoraal' then unread_staff + 1
                        when kind in ('dadweyne', 'xubin') and new.sender = 'shaqaale' then 0 else unread_staff end,
    unread_public = case when new.sender = 'shaqaale' and kind = 'dadweyne' then unread_public + 1 else unread_public end,
    unread_member = case when new.sender = 'shaqaale' and kind = 'xubin' and new.kind = 'qoraal' then unread_member + 1 when kind = 'xubin' and new.sender = 'xubin' then 0 else unread_member end,
    member_read_at = case when kind = 'xubin' and new.sender = 'xubin' then new.created_at else member_read_at end,
    staff_read_at = case when kind = 'xubin' and new.sender = 'shaqaale' then new.created_at else staff_read_at end,
    status = 'furan'
  where id = new.thread_id;
  -- The writer has read everything up to their own message.
  if new.author is not null then
    update public.chat_members set last_read_at = new.created_at where thread_id = new.thread_id and user_id = new.author;
  end if;
  if th.kind = 'xubin' and new.sender = 'xubin' and new.kind = 'qoraal' and coalesce(th.unread_staff, 0) = 0 then
    perform public.email_enqueue('wadahadal_cusub', 'chat_threads', new.thread_id::text, null);
  end if;
  return null;
end; $$;

-- New accounts join the default group(s).
create or replace function public.chat_join_defaults()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.chat_members (thread_id, user_id)
  select t.id, new.id from public.chat_threads t where t.kind = 'bulsho' and t.is_default
  on conflict do nothing;
  return new;
end; $$;
drop trigger if exists profiles_join_chat_defaults on public.profiles;
create trigger profiles_join_chat_defaults after insert on public.profiles for each row execute function public.chat_join_defaults();
revoke all on function public.chat_join_defaults() from public, anon, authenticated;

/* ----------------------------------------------------------- functions */
/** Every conversation of the signed-in user, newest first, with unread counts. */
create or replace function public.chat_my_list()
returns table (id uuid, kind text, name text, description text, last_message_at timestamptz, last_preview text, last_from text,
               unread int, other_id uuid, other_name text, members int, is_open boolean, admins_only boolean, my_role text, joined boolean)
language sql stable security definer set search_path = '' as $$
  with me as (select (select auth.uid()) as uid, public.chat_is_staff() as staff)
  select t.id, t.kind, t.name, t.description, t.last_message_at, t.last_preview, t.last_from,
    case
      when t.kind = 'xubin' then t.unread_member
      when m.user_id is not null then (select count(*)::int from public.chat_messages x
        where x.thread_id = t.id and x.created_at > m.last_read_at and x.author is distinct from me.uid and x.deleted_at is null and x.kind <> 'nidaam')
      else 0 end,
    o.user_id, op.full_name,
    (select count(*)::int from public.chat_members c where c.thread_id = t.id),
    t.is_open, t.admins_only, m.role, m.user_id is not null
  from public.chat_threads t
  cross join me
  left join public.chat_members m on m.thread_id = t.id and m.user_id = me.uid
  left join lateral (select c.user_id from public.chat_members c where t.kind = 'gaar' and c.thread_id = t.id and c.user_id <> me.uid limit 1) o on true
  left join public.profiles op on op.id = o.user_id
  where (t.kind in ('bulsho', 'gaar') and m.user_id is not null)
     or (t.kind = 'bulsho' and me.staff)
     or (t.kind = 'xubin' and t.member_id = me.uid)
  order by t.last_message_at desc;
$$;

/** Open groups the user can join. */
create or replace function public.chat_open_groups()
returns table (id uuid, name text, description text, members int, joined boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.name, t.description,
    (select count(*)::int from public.chat_members c where c.thread_id = t.id),
    exists (select 1 from public.chat_members c where c.thread_id = t.id and c.user_id = (select auth.uid()))
  from public.chat_threads t where t.kind = 'bulsho' and (t.is_open or public.chat_is_staff())
  order by t.is_default desc, t.name;
$$;

/** The people in a conversation you can read (names are otherwise private). */
create or replace function public.chat_people(p_thread uuid)
returns table (user_id uuid, full_name text, role text, is_staff boolean, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.user_id, p.full_name, c.role, p.role in ('maamule', 'xisaabiye', 'guddi'), c.joined_at
  from public.chat_members c join public.profiles p on p.id = c.user_id
  where public.chat_can_read(p_thread) and c.thread_id = p_thread and p.is_active
  order by (c.role = 'maamule') desc, p.full_name;
$$;

/** Open (or reopen) a private conversation with someone you share a group with. */
create or replace function public.chat_open_dm(p_other uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); k text; tid uuid;
begin
  if me is null then raise exception 'Fadlan soo gal.' using errcode = '42501'; end if;
  if p_other is null or p_other = me then raise exception 'Qof kale dooro.' using errcode = '22023'; end if;
  if not exists (select 1 from public.profiles where id = p_other and is_active) then raise exception 'Qofkan lama helin.' using errcode = '22023'; end if;
  if exists (select 1 from public.chat_blocks b where (b.blocker = p_other and b.blocked = me) or (b.blocker = me and b.blocked = p_other)) then
    raise exception 'Fariin looma diri karo qofkan.' using errcode = '42501';
  end if;
  if not (public.chat_is_staff()
          or exists (select 1 from public.profiles where id = p_other and role in ('maamule', 'xisaabiye', 'guddi'))
          or exists (select 1 from public.chat_members a join public.chat_members b on a.thread_id = b.thread_id
                     join public.chat_threads t on t.id = a.thread_id and t.kind = 'bulsho'
                     where a.user_id = me and b.user_id = p_other)) then
    raise exception 'Fariin gaar ah waxaad u diri kartaa dadka aad koox wadaagtaan oo keliya.' using errcode = '42501';
  end if;
  k := least(me::text, p_other::text) || ':' || greatest(me::text, p_other::text);
  select id into tid from public.chat_threads where dm_key = k;
  if tid is null then
    insert into public.chat_threads (kind, dm_key, last_preview) values ('gaar', k, 'Wada-hadal cusub') returning id into tid;
    insert into public.chat_members (thread_id, user_id) values (tid, me), (tid, p_other);
  end if;
  return tid;
end; $$;

/** Create a group (staff only). */
create or replace function public.chat_create_group(p_name text, p_description text, p_is_open boolean, p_admins_only boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare tid uuid; me uuid := (select auth.uid());
begin
  if not public.chat_is_staff() then raise exception 'Shaqaalaha oo keliya ayaa samayn kara koox.' using errcode = '42501'; end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'Geli magaca kooxda.' using errcode = '22023'; end if;
  insert into public.chat_threads (kind, name, description, is_open, admins_only, created_by, last_preview)
  values ('bulsho', btrim(p_name), nullif(btrim(coalesce(p_description, '')), ''), coalesce(p_is_open, true), coalesce(p_admins_only, false), me, 'Kooxda waa la sameeyay')
  returning id into tid;
  insert into public.chat_members (thread_id, user_id, role) values (tid, me, 'maamule');
  return tid;
end; $$;

/** Mark a conversation read for the signed-in user (any kind). */
create or replace function public.chat_seen(p_thread uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.chat_is_owner(p_thread) then
    update public.chat_threads set member_read_at = now(), unread_member = 0 where id = p_thread;
  elsif public.chat_is_staff() and exists (select 1 from public.chat_threads where id = p_thread and kind in ('dadweyne', 'xubin', 'koox')) then
    update public.chat_threads set staff_read_at = now(), unread_staff = 0 where id = p_thread;
  end if;
  update public.chat_members set last_read_at = now() where thread_id = p_thread and user_id = (select auth.uid());
end; $$;

/** Block or unblock someone (stops their private messages and calls). */
create or replace function public.chat_block(p_user uuid, p_on boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid());
begin
  if me is null or p_user is null or p_user = me then raise exception 'Qof kale dooro.' using errcode = '22023'; end if;
  if p_on then insert into public.chat_blocks (blocker, blocked) values (me, p_user) on conflict do nothing;
  else delete from public.chat_blocks where blocker = me and blocked = p_user; end if;
end; $$;

/** Report a message (a copy of it goes to staff — they can't read private chats). */
create or replace function public.chat_report(p_message bigint, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare m record; k text;
begin
  select * into m from public.chat_messages where id = p_message;
  if m is null or not public.chat_can_read(m.thread_id) then raise exception 'Fariinta lama helin.' using errcode = '22023'; end if;
  select kind into k from public.chat_threads where id = m.thread_id;
  insert into public.chat_reports (reporter, thread_id, message_id, reported_user, reason, body_snapshot, thread_kind)
  values ((select auth.uid()), m.thread_id, m.id, m.author, left(nullif(btrim(coalesce(p_reason, '')), ''), 500), m.body, k);
end; $$;

/** Staff: remove a reported message, even from a private conversation they can't read. */
create or replace function public.chat_moderate_delete(p_report bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if not public.chat_is_staff() or not public.mfa_ok() then raise exception 'Shaqaalaha oo keliya.' using errcode = '42501'; end if;
  select * into r from public.chat_reports where id = p_report;
  if r is null then raise exception 'Warbixinta lama helin.' using errcode = '22023'; end if;
  update public.chat_messages set deleted_at = now() where id = r.message_id and deleted_at is null;
  update public.chat_reports set status = 'la eegay', handled_by = (select auth.uid()), handled_at = now() where id = p_report;
end; $$;

do $$ declare f text; begin
  foreach f in array array['chat_my_list()', 'chat_open_groups()', 'chat_people(uuid)', 'chat_open_dm(uuid)', 'chat_create_group(text, text, boolean, boolean)',
                           'chat_seen(uuid)', 'chat_block(uuid, boolean)', 'chat_report(bigint, text)', 'chat_moderate_delete(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

/* ---------------------------------------------------------------- calls */
-- LiveKit carries the media; these columns are no longer used.
alter table public.chat_calls drop column if exists offer;
alter table public.chat_calls drop column if exists answer;
drop table if exists public.chat_call_ice;
alter table public.chat_calls add column if not exists thread_kind text;
alter table public.chat_calls add column if not exists is_group boolean not null default false;
alter table public.chat_calls drop constraint if exists chat_calls_from_side_check;
alter table public.chat_calls add constraint chat_calls_from_side_check check (from_side in ('xubin', 'shaqaale'));

/** Can the signed-in user take part in calls in this conversation, and as which side? */
create or replace function public.call_side(p_thread uuid)
returns text language sql stable security definer set search_path = '' as $$
  select case when not public.chat_can_read(p_thread) then null
              when not exists (select 1 from public.chat_threads where id = p_thread and kind in ('xubin', 'gaar', 'bulsho')) then null
              when public.chat_is_staff() then 'shaqaale' else 'xubin' end;
$$;
grant execute on function public.call_side(uuid) to authenticated;

drop policy if exists "call parties start" on public.chat_calls;
create policy "call parties start" on public.chat_calls for insert to authenticated
  with check (public.call_side(thread_id) = from_side and started_by = (select auth.uid()) and status in ('garaacaya', 'socda') and public.chat_can_post(thread_id));

create or replace function public.chat_call_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  select kind into new.thread_kind from public.chat_threads where id = new.thread_id;
  new.is_group := new.thread_kind = 'bulsho';
  if new.is_group then
    if exists (select 1 from public.chat_calls where thread_id = new.thread_id and status = 'socda' and created_at > now() - interval '6 hours') then
      raise exception 'Wicitaan ayaa hore uga socda kooxdan — ku biir.' using errcode = '23505';
    end if;
    new.status := 'socda';
    new.answered_at := now();
  else
    -- One-to-one calls always start ringing; only the other side can answer.
    new.status := 'garaacaya';
    new.answered_at := null;
    new.answered_by := null;
  end if;
  new.ended_at := null;
  return new;
end; $$;
drop trigger if exists chat_calls_before_insert on public.chat_calls;
create trigger chat_calls_before_insert before insert on public.chat_calls for each row execute function public.chat_call_before_insert();
revoke all on function public.chat_call_before_insert() from public, anon, authenticated;

create or replace function public.chat_call_after_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_group then
    insert into public.chat_messages (thread_id, sender, author, kind, body)
    values (new.thread_id, new.from_side, new.started_by, 'nidaam',
            coalesce(split_part((select full_name from public.profiles where id = new.started_by), ' ', 1), 'Qof') ||
            case when new.media = 'muuqaal' then ' wuxuu bilaabay wicitaan muuqaal' else ' wuxuu bilaabay wicitaan cod' end);
  end if;
  return null;
end; $$;
drop trigger if exists chat_calls_after_insert on public.chat_calls;
create trigger chat_calls_after_insert after insert on public.chat_calls for each row execute function public.chat_call_after_insert();
revoke all on function public.chat_call_after_insert() from public, anon, authenticated;

/* A call's identity never changes; the callee answers; a line lands in the chat when it ends. */
create or replace function public.chat_call_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare secs int; line text;
begin
  if new.thread_id <> old.thread_id or new.started_by <> old.started_by or new.from_side <> old.from_side or new.media <> old.media
     or new.created_at <> old.created_at or new.is_group <> old.is_group then
    raise exception 'Wicitaanka lama bedeli karo.' using errcode = '42501';
  end if;
  if old.status in ('dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay') then
    raise exception 'Wicitaankan wuu dhammaaday.' using errcode = '22023';
  end if;
  if new.status = 'socda' and old.status = 'garaacaya' then
    if (select auth.uid()) = old.started_by then raise exception 'Dhinaca kale ayaa ka jawaaba.' using errcode = '42501'; end if;
    new.answered_at := now();
    new.answered_by := coalesce(new.answered_by, (select auth.uid()));
  end if;
  if new.status in ('dhammaaday', 'la diiday', 'laga waayay', 'la joojiyay') then
    new.ended_at := now();
    secs := case when new.answered_at is not null then extract(epoch from (now() - new.answered_at))::int end;
    line := case
      when new.status = 'dhammaaday' and secs is not null then
        (case when new.is_group then 'Wicitaan kooxeed' when new.media = 'muuqaal' then 'Wicitaan muuqaal' else 'Wicitaan cod' end)
        || ' · ' || (secs / 60) || ':' || lpad((secs % 60)::text, 2, '0')
      when new.status = 'la diiday' then 'Wicitaan la diiday'
      else 'Wicitaan aan laga jawaabin' end;
    insert into public.chat_messages (thread_id, sender, author, kind, body)
    values (new.thread_id, new.from_side, new.started_by, 'wac', line);
  end if;
  return new;
end; $$;

/* ---------------------------------------------------- the default group */
insert into public.chat_threads (kind, name, description, is_open, is_default, last_preview)
select 'bulsho', 'Bulshada Fiqi Group', 'Kooxda guud ee xubnaha iyo shaqaalaha Fiqi Group. Is-ixtiraam, warar iyo is-caawin.', true, true, 'Ku soo dhawoow kooxda!'
where not exists (select 1 from public.chat_threads where kind = 'bulsho' and is_default);

insert into public.chat_members (thread_id, user_id, role)
select t.id, p.id, case when p.role = 'maamule' then 'maamule' else 'xubin' end
from public.chat_threads t cross join public.profiles p
where t.kind = 'bulsho' and t.is_default and p.is_active
on conflict do nothing;

/* Live updates. */
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'chat_members') then
    alter publication supabase_realtime add table public.chat_members;
  end if;
end $$;
