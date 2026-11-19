-- Fiqi Xirsi — Casuumadda Caaqillada (invitations sent to elders)
-- Backs the "U dir casuumad WhatsApp" button in the Caaqilada section.
--
-- Rows hold personal contact details, so this table is INSERT-only for the
-- public: there is no SELECT policy, which means the anon key can write an
-- invitation record but can never read anyone's name or phone number back.
-- Read the log in the Supabase dashboard, or with the service_role key.

create extension if not exists pgcrypto;

create table if not exists public.invitations (
  id           uuid        primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),

  elder_name   text        not null check (char_length(btrim(elder_name)) between 2 and 160),
  phone        text        check (phone is null or char_length(btrim(phone)) between 5 and 32),

  event_title  text        not null check (char_length(btrim(event_title)) between 2 and 200),
  event_date   date,
  event_time   text        check (event_time is null or char_length(event_time) <= 20),
  location     text        check (location is null or char_length(location) <= 200),
  note         text        check (note is null or char_length(note) <= 2000),

  channel      text        not null default 'whatsapp'
                           check (channel in ('whatsapp', 'sms', 'wicitaan', 'kale')),
  sent_by      text        check (sent_by is null or char_length(sent_by) <= 120)
);

comment on table  public.invitations is
  'Diiwaanka casuumadaha loo diray caaqilada — INSERT-only for the anon key';
comment on column public.invitations.channel is
  'Habka loo diray: whatsapp | sms | wicitaan | kale';

create index if not exists invitations_created_at_idx on public.invitations (created_at desc);
create index if not exists invitations_event_date_idx on public.invitations (event_date);

alter table public.invitations enable row level security;

drop policy if exists "anyone may log an invitation" on public.invitations;
create policy "anyone may log an invitation"
  on public.invitations
  for insert
  to anon, authenticated
  with check (true);
