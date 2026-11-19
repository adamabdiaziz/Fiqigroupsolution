-- Fiqi Xirsi — Diiwaanka Ceelasha (the well registry)
-- Public visitors can read APPROVED wells and submit new ones for review.
-- A submitted row starts with is_approved = false and stays invisible to the
-- public API until a moderator flips the flag in the Supabase dashboard.

create extension if not exists pgcrypto;

create table if not exists public.wells (
  id                uuid        primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  name              text        not null check (char_length(btrim(name)) between 2 and 160),
  well_type         text        not null default 'Ceel gacmeed'
                                check (well_type in (
                                  'Ceel gacmeed',   -- hand-dug well
                                  'Ceel tuuban',    -- borehole
                                  'Berked',         -- cistern / berkad
                                  'War',            -- surface pond
                                  'Ceel biyo-mareen',
                                  'Nooc kale'
                                )),

  region            text,       -- gobolka
  district          text,       -- degmada
  village           text,       -- tuulada
  latitude          double precision check (latitude  between  -90 and  90),
  longitude         double precision check (longitude between -180 and 180),

  depth_m           numeric(7,2) check (depth_m >= 0 and depth_m <= 5000),
  status            text        not null default 'Shaqaynaya'
                                check (status in (
                                  'Shaqaynaya',        -- functional
                                  'Dayactir u baahan', -- needs repair
                                  'Burbursan',         -- broken
                                  'La qalajiyay',      -- dried up
                                  'Lama yaqaan'        -- unknown
                                )),
  water_quality     text        check (water_quality is null or water_quality in (
                                  'Macaan', 'Cusbo leh', 'Wasakhaysan', 'Lama tijaabin'
                                )),
  households_served integer     check (households_served >= 0 and households_served <= 1000000),
  year_built        smallint    check (year_built between 1800 and 2100),
  notes             text        check (notes is null or char_length(notes) <= 4000),

  is_approved       boolean     not null default false
);

comment on table  public.wells is 'Diiwaanka ceelasha — public well registry';
comment on column public.wells.is_approved is
  'false = submission awaiting moderation; the public API only returns true rows';

create index if not exists wells_approved_idx on public.wells (is_approved) where is_approved;
create index if not exists wells_region_idx   on public.wells (region);
create index if not exists wells_district_idx on public.wells (district);
create index if not exists wells_status_idx   on public.wells (status);
create index if not exists wells_name_trgm_idx on public.wells using gin (to_tsvector('simple', name));

-- keep updated_at honest
create or replace function public.set_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists wells_set_updated_at on public.wells;
create trigger wells_set_updated_at
  before update on public.wells
  for each row execute function public.set_updated_at();

alter table public.wells enable row level security;

drop policy if exists "anyone may read approved wells" on public.wells;
create policy "anyone may read approved wells"
  on public.wells
  for select
  to anon, authenticated
  using (is_approved = true);

drop policy if exists "anyone may submit a well for review" on public.wells;
create policy "anyone may submit a well for review"
  on public.wells
  for insert
  to anon, authenticated
  with check (is_approved = false);
