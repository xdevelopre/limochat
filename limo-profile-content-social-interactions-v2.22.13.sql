-- Limo Chat 2.22.13 — profile post likes, comments and story views
-- Applied to the connected Supabase project on 2026-12-09.
-- Safe additive migration: existing profile content and media are preserved.

create table if not exists public.limo_profile_content_interactions (
  id uuid primary key default gen_random_uuid(),
  content_id uuid not null references public.limo_profile_content(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  interaction_type text not null check (interaction_type in ('like','comment','view')),
  body text,
  created_at timestamptz not null default now(),
  constraint limo_profile_content_interaction_body_check check (
    (interaction_type = 'comment' and body is not null and char_length(btrim(body)) between 1 and 1000)
    or (interaction_type in ('like','view') and body is null)
  )
);

create unique index if not exists limo_profile_content_interactions_unique_like
  on public.limo_profile_content_interactions(content_id,user_id)
  where interaction_type='like';
create unique index if not exists limo_profile_content_interactions_unique_view
  on public.limo_profile_content_interactions(content_id,user_id)
  where interaction_type='view';
create index if not exists limo_profile_content_interactions_feed_idx
  on public.limo_profile_content_interactions(content_id,created_at desc);
create index if not exists limo_profile_content_interactions_user_idx
  on public.limo_profile_content_interactions(user_id,created_at desc);

alter table public.limo_profile_content_interactions enable row level security;

drop policy if exists limo_profile_content_interactions_read on public.limo_profile_content_interactions;
create policy limo_profile_content_interactions_read
on public.limo_profile_content_interactions
for select to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.limo_profile_content c
    where c.id = content_id and c.user_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.limo_profile_content c
    join public.profiles p on p.id = c.user_id
    where c.id = content_id
      and c.visibility = 'public'
      and p.public_profile is true
      and p.is_suspended is false
      and (c.content_type = 'post' or c.expires_at > now())
  )
);

drop policy if exists limo_profile_content_interactions_insert on public.limo_profile_content_interactions;
create policy limo_profile_content_interactions_insert
on public.limo_profile_content_interactions
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and (
    (interaction_type = 'view' and body is null)
    or (interaction_type = 'like' and body is null)
    or (interaction_type = 'comment' and body is not null and char_length(btrim(body)) between 1 and 1000)
  )
  and exists (
    select 1
    from public.limo_profile_content c
    join public.profiles p on p.id = c.user_id
    where c.id = content_id
      and c.user_id <> (select auth.uid())
      and c.visibility = 'public'
      and p.public_profile is true
      and p.is_suspended is false
      and (
        (interaction_type = 'view' and c.content_type = 'story' and c.expires_at > now())
        or (interaction_type in ('like','comment') and c.content_type = 'post')
      )
  )
);

drop policy if exists limo_profile_content_interactions_delete on public.limo_profile_content_interactions;
create policy limo_profile_content_interactions_delete
on public.limo_profile_content_interactions
for delete to authenticated
using (
  user_id = (select auth.uid())
  or (
    interaction_type = 'comment'
    and exists (
      select 1 from public.limo_profile_content c
      where c.id = content_id and c.user_id = (select auth.uid())
    )
  )
);

revoke all on table public.limo_profile_content_interactions from anon, public;
grant select,insert,delete on public.limo_profile_content_interactions to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname='supabase_realtime'
         and schemaname='public'
         and tablename='limo_profile_content_interactions'
     ) then
    alter publication supabase_realtime add table public.limo_profile_content_interactions;
  end if;
end $$;
