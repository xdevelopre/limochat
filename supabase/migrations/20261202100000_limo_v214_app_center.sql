-- Limo Chat 2.14.1: local apps, marketplace listings and live event posters.
-- This migration is additive. Payments and live video are intentionally not included.
create table if not exists public.limo_market_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 2500),
  price_label text not null default '' check (char_length(price_label) <= 60),
  category text not null default '' check (char_length(category) <= 60),
  contact text not null check (char_length(btrim(contact)) between 1 and 180),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_market_items_active_created_idx on public.limo_market_items(is_active,created_at desc);
alter table public.limo_market_items enable row level security;
drop policy if exists limo_market_items_read_active on public.limo_market_items;
drop policy if exists limo_market_items_insert_self on public.limo_market_items;
drop policy if exists limo_market_items_update_self on public.limo_market_items;
drop policy if exists limo_market_items_delete_self on public.limo_market_items;
create policy limo_market_items_read_active on public.limo_market_items for select to authenticated using(is_active=true or owner_id=(select auth.uid()));
create policy limo_market_items_insert_self on public.limo_market_items for insert to authenticated with check(owner_id=(select auth.uid()));
create policy limo_market_items_update_self on public.limo_market_items for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy limo_market_items_delete_self on public.limo_market_items for delete to authenticated using(owner_id=(select auth.uid()));

create table if not exists public.limo_live_posters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 120),
  description text not null default '' check (char_length(description) <= 1800),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 100),
  poster_url text check (poster_url is null or (char_length(poster_url) <= 2048 and poster_url ~ '^https://')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_live_posters_active_starts_idx on public.limo_live_posters(is_active,starts_at asc);
alter table public.limo_live_posters enable row level security;
drop policy if exists limo_live_posters_read_active on public.limo_live_posters;
drop policy if exists limo_live_posters_insert_self on public.limo_live_posters;
drop policy if exists limo_live_posters_update_self on public.limo_live_posters;
drop policy if exists limo_live_posters_delete_self on public.limo_live_posters;
create policy limo_live_posters_read_active on public.limo_live_posters for select to authenticated using(is_active=true or owner_id=(select auth.uid()));
create policy limo_live_posters_insert_self on public.limo_live_posters for insert to authenticated with check(owner_id=(select auth.uid()));
create policy limo_live_posters_update_self on public.limo_live_posters for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy limo_live_posters_delete_self on public.limo_live_posters for delete to authenticated using(owner_id=(select auth.uid()));

-- Enforce least privilege on the two newly exposed public-schema tables.
revoke all privileges on table public.limo_market_items, public.limo_live_posters from anon, authenticated, public;
grant select,insert,update,delete on public.limo_market_items to authenticated;
grant select,insert,update,delete on public.limo_live_posters to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.14.1','Add RLS-protected Limo Market listings and Live Poster event announcements.')
on conflict(version) do nothing;
