-- Fiqi Xirsi — fariimaha foomka xiriirka (contact form submissions)
-- Anon visitors may INSERT only. No SELECT policy exists, so submissions are
-- never readable through the public API; read them in the Supabase dashboard
-- or with the service_role key from a trusted backend.

create extension if not exists pgcrypto;

create table if not exists public.contact_messages (
  id          uuid        primary key default gen_random_uuid(),
  created_at  timestamptz not null default now(),
  full_name   text        not null check (char_length(btrim(full_name)) between 2 and 120),
  contact     text        not null check (char_length(btrim(contact))   between 3 and 160),
  reason      text        not null default 'Wax kale'
                          check (reason in (
                            'Deeq bixin',
                            'Mutadawac noqosho',
                            'Iskaashi hay''adeed',
                            'Caawimaad / khilaaf xal',
                            'Wax kale'
                          )),
  message     text        not null check (char_length(btrim(message)) between 1 and 4000),
  status      text        not null default 'new'
                          check (status in ('new', 'read', 'replied', 'spam'))
);

comment on table public.contact_messages is
  'Fariimaha laga helay foomka "Nala soo xiriir" ee index.html';

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);
create index if not exists contact_messages_status_idx
  on public.contact_messages (status) where status = 'new';

alter table public.contact_messages enable row level security;

drop policy if exists "anon may submit a contact message" on public.contact_messages;
create policy "anon may submit a contact message"
  on public.contact_messages
  for insert
  to anon, authenticated
  with check (status = 'new');
