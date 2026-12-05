-- Limo Chat 2.14: additive tables for persistent contacts, encrypted messages and Limo World.
-- Existing tables and user data are not altered or dropped.
create table if not exists public.limo_contacts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 100),
  username text check (username is null or username ~ '^[a-z0-9_.]{3,24}$'),
  phone text check (phone is null or char_length(phone) <= 40),
  notes text check (notes is null or char_length(notes) <= 1500),
  linked_user_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_contacts_owner_updated_idx on public.limo_contacts(owner_id,updated_at desc);
alter table public.limo_contacts enable row level security;
drop policy if exists limo_contacts_select_own on public.limo_contacts;
drop policy if exists limo_contacts_insert_own on public.limo_contacts;
drop policy if exists limo_contacts_update_own on public.limo_contacts;
drop policy if exists limo_contacts_delete_own on public.limo_contacts;
create policy limo_contacts_select_own on public.limo_contacts for select to authenticated using(owner_id=(select auth.uid()));
create policy limo_contacts_insert_own on public.limo_contacts for insert to authenticated with check(owner_id=(select auth.uid()));
create policy limo_contacts_update_own on public.limo_contacts for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy limo_contacts_delete_own on public.limo_contacts for delete to authenticated using(owner_id=(select auth.uid()));
grant select,insert,update,delete on public.limo_contacts to authenticated;

create table if not exists public.limo_secure_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_key text not null check (char_length(conversation_key) between 73 and 73),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  ciphertext text not null check (char_length(ciphertext) between 1 and 120000),
  iv text not null check (char_length(iv)=16),
  created_at timestamptz not null default now(),
  constraint limo_secure_messages_participants_check check (sender_id <> recipient_id),
  constraint limo_secure_messages_conversation_check check (
    conversation_key = least(sender_id::text,recipient_id::text) || ':' || greatest(sender_id::text,recipient_id::text)
  )
);
create index if not exists limo_secure_messages_conversation_created_idx on public.limo_secure_messages(conversation_key,created_at);
alter table public.limo_secure_messages enable row level security;
drop policy if exists limo_secure_messages_select_participant on public.limo_secure_messages;
drop policy if exists limo_secure_messages_insert_sender on public.limo_secure_messages;
drop policy if exists limo_secure_messages_delete_sender on public.limo_secure_messages;
create policy limo_secure_messages_select_participant on public.limo_secure_messages for select to authenticated
using ((select auth.uid())=sender_id or (select auth.uid())=recipient_id);
create policy limo_secure_messages_insert_sender on public.limo_secure_messages for insert to authenticated
with check (
  (select auth.uid())=sender_id and sender_id<>recipient_id
  and conversation_key=least(sender_id::text,recipient_id::text)||':'||greatest(sender_id::text,recipient_id::text)
);
create policy limo_secure_messages_delete_sender on public.limo_secure_messages for delete to authenticated
using ((select auth.uid())=sender_id);
grant select,insert,delete on public.limo_secure_messages to authenticated;

create table if not exists public.limo_world_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_world_posts_created_idx on public.limo_world_posts(created_at desc);
alter table public.limo_world_posts enable row level security;
drop policy if exists limo_world_posts_read_authenticated on public.limo_world_posts;
drop policy if exists limo_world_posts_insert_self on public.limo_world_posts;
drop policy if exists limo_world_posts_update_self on public.limo_world_posts;
drop policy if exists limo_world_posts_delete_self on public.limo_world_posts;
create policy limo_world_posts_read_authenticated on public.limo_world_posts for select to authenticated using(true);
create policy limo_world_posts_insert_self on public.limo_world_posts for insert to authenticated with check(author_id=(select auth.uid()));
create policy limo_world_posts_update_self on public.limo_world_posts for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
create policy limo_world_posts_delete_self on public.limo_world_posts for delete to authenticated using(author_id=(select auth.uid()));
grant select,insert,update,delete on public.limo_world_posts to authenticated;

create table if not exists public.limo_world_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.limo_world_posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1200),
  created_at timestamptz not null default now()
);
create index if not exists limo_world_comments_post_created_idx on public.limo_world_comments(post_id,created_at);
alter table public.limo_world_comments enable row level security;
drop policy if exists limo_world_comments_read_authenticated on public.limo_world_comments;
drop policy if exists limo_world_comments_insert_self on public.limo_world_comments;
drop policy if exists limo_world_comments_update_self on public.limo_world_comments;
drop policy if exists limo_world_comments_delete_self on public.limo_world_comments;
create policy limo_world_comments_read_authenticated on public.limo_world_comments for select to authenticated using(true);
create policy limo_world_comments_insert_self on public.limo_world_comments for insert to authenticated with check(author_id=(select auth.uid()));
create policy limo_world_comments_update_self on public.limo_world_comments for update to authenticated using(author_id=(select auth.uid())) with check(author_id=(select auth.uid()));
create policy limo_world_comments_delete_self on public.limo_world_comments for delete to authenticated using(author_id=(select auth.uid()));
grant select,insert,update,delete on public.limo_world_comments to authenticated;

create table if not exists public.limo_world_likes (
  post_id uuid not null references public.limo_world_posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(post_id,user_id)
);
alter table public.limo_world_likes enable row level security;
drop policy if exists limo_world_likes_read_authenticated on public.limo_world_likes;
drop policy if exists limo_world_likes_insert_self on public.limo_world_likes;
drop policy if exists limo_world_likes_delete_self on public.limo_world_likes;
create policy limo_world_likes_read_authenticated on public.limo_world_likes for select to authenticated using(true);
create policy limo_world_likes_insert_self on public.limo_world_likes for insert to authenticated with check(user_id=(select auth.uid()));
create policy limo_world_likes_delete_self on public.limo_world_likes for delete to authenticated using(user_id=(select auth.uid()));
grant select,insert,delete on public.limo_world_likes to authenticated;

create table if not exists public.limo_world_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id),
  constraint limo_world_follows_not_self check(follower_id<>followed_id)
);
alter table public.limo_world_follows enable row level security;
drop policy if exists limo_world_follows_read_authenticated on public.limo_world_follows;
drop policy if exists limo_world_follows_insert_self on public.limo_world_follows;
drop policy if exists limo_world_follows_delete_self on public.limo_world_follows;
create policy limo_world_follows_read_authenticated on public.limo_world_follows for select to authenticated using(true);
create policy limo_world_follows_insert_self on public.limo_world_follows for insert to authenticated with check(follower_id=(select auth.uid()) and follower_id<>followed_id);
create policy limo_world_follows_delete_self on public.limo_world_follows for delete to authenticated using(follower_id=(select auth.uid()));
grant select,insert,delete on public.limo_world_follows to authenticated;

create table if not exists public.limo_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 2 and 120),
  organization text not null default '' check(char_length(organization)<=120),
  location text not null default '' check(char_length(location)<=100),
  employment_type text not null default 'full-time' check(employment_type in ('full-time','part-time','remote','internship')),
  description text not null default '' check(char_length(description)<=3000),
  apply_contact text not null default '' check(char_length(apply_contact)<=200),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists limo_jobs_active_created_idx on public.limo_jobs(is_active,created_at desc);
alter table public.limo_jobs enable row level security;
drop policy if exists limo_jobs_read_authenticated on public.limo_jobs;
drop policy if exists limo_jobs_insert_self on public.limo_jobs;
drop policy if exists limo_jobs_update_self on public.limo_jobs;
drop policy if exists limo_jobs_delete_self on public.limo_jobs;
create policy limo_jobs_read_authenticated on public.limo_jobs for select to authenticated using(true);
create policy limo_jobs_insert_self on public.limo_jobs for insert to authenticated with check(owner_id=(select auth.uid()));
create policy limo_jobs_update_self on public.limo_jobs for update to authenticated using(owner_id=(select auth.uid())) with check(owner_id=(select auth.uid()));
create policy limo_jobs_delete_self on public.limo_jobs for delete to authenticated using(owner_id=(select auth.uid()));
grant select,insert,update,delete on public.limo_jobs to authenticated;

insert into public.limo_schema_migrations(version,notes)
values ('2.14','Add account-private contacts, participant-only encrypted-message storage and Limo World social/job tables; all new tables have RLS and authenticated Data API grants.')
on conflict(version) do nothing;
