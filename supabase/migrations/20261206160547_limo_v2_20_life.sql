-- Limo Life 2.20.0: owner-scoped interests and opt-in public/private moments.
begin;
create table if not exists public.limo_life_moments (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 body text not null check(char_length(btrim(body)) between 1 and 500),
 mood text not null default 'neutral' check(mood in ('happy','focused','grateful','calm','excited','neutral')),
 audience text not null default 'private' check(audience in ('private','public')),
 created_at timestamptz not null default now()
);
create index if not exists limo_life_moments_created_idx on public.limo_life_moments(created_at desc);
create index if not exists limo_life_moments_owner_created_idx on public.limo_life_moments(user_id,created_at desc);
alter table public.limo_life_moments enable row level security;
drop policy if exists limo_life_moments_read on public.limo_life_moments;
drop policy if exists limo_life_moments_insert_own on public.limo_life_moments;
drop policy if exists limo_life_moments_update_own on public.limo_life_moments;
drop policy if exists limo_life_moments_delete_own on public.limo_life_moments;
create policy limo_life_moments_read on public.limo_life_moments for select to authenticated using(user_id=(select auth.uid()) or audience='public');
create policy limo_life_moments_insert_own on public.limo_life_moments for insert to authenticated with check(user_id=(select auth.uid()) and created_at<=now()+interval '1 minute');
create policy limo_life_moments_update_own on public.limo_life_moments for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy limo_life_moments_delete_own on public.limo_life_moments for delete to authenticated using(user_id=(select auth.uid()));
revoke all on public.limo_life_moments from anon,public;
grant select,insert,update,delete on public.limo_life_moments to authenticated;

create table if not exists public.limo_life_interests (
 user_id uuid not null references auth.users(id) on delete cascade,
 interest text not null check(char_length(btrim(interest)) between 1 and 40),
 created_at timestamptz not null default now(),
 primary key(user_id,interest)
);
create index if not exists limo_life_interests_owner_created_idx on public.limo_life_interests(user_id,created_at asc);
alter table public.limo_life_interests enable row level security;
drop policy if exists limo_life_interests_read_own on public.limo_life_interests;
drop policy if exists limo_life_interests_insert_own on public.limo_life_interests;
drop policy if exists limo_life_interests_delete_own on public.limo_life_interests;
create policy limo_life_interests_read_own on public.limo_life_interests for select to authenticated using(user_id=(select auth.uid()));
create policy limo_life_interests_insert_own on public.limo_life_interests for insert to authenticated with check(user_id=(select auth.uid()) and created_at<=now()+interval '1 minute');
create policy limo_life_interests_delete_own on public.limo_life_interests for delete to authenticated using(user_id=(select auth.uid()));
revoke all on public.limo_life_interests from anon,public;
grant select,insert,delete on public.limo_life_interests to authenticated;
commit;
