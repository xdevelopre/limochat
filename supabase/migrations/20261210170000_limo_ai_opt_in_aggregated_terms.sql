create table if not exists public.limo_ai_improvement_terms (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  tags text[] not null,
  created_at timestamptz not null default now(),
  constraint limo_ai_improvement_terms_tag_count check (cardinality(tags) between 1 and 3),
  constraint limo_ai_improvement_terms_allowed_tags check (tags <@ array[
    'theme','accent','language','direction','typography','voice','authentication',
    'privacy','notifications','messaging','groups','community','miniapps','premium','bug','other'
  ]::text[])
);
create index if not exists limo_ai_improvement_terms_created_at_idx on public.limo_ai_improvement_terms (created_at desc);
alter table public.limo_ai_improvement_terms enable row level security;
revoke all privileges on table public.limo_ai_improvement_terms from public, anon, authenticated;
grant insert, delete on table public.limo_ai_improvement_terms to authenticated;
drop policy if exists limo_ai_improvement_terms_insert_own on public.limo_ai_improvement_terms;
create policy limo_ai_improvement_terms_insert_own on public.limo_ai_improvement_terms for insert to authenticated
with check (user_id = (select auth.uid()) and cardinality(tags) between 1 and 3 and tags <@ array[
  'theme','accent','language','direction','typography','voice','authentication','privacy',
  'notifications','messaging','groups','community','miniapps','premium','bug','other'
]::text[]);
drop policy if exists limo_ai_improvement_terms_delete_own on public.limo_ai_improvement_terms;
create policy limo_ai_improvement_terms_delete_own on public.limo_ai_improvement_terms for delete to authenticated
using (user_id = (select auth.uid()));
comment on table public.limo_ai_improvement_terms is 'Opt-in only. Stores up to three allowlisted feature tags per Limo AI prompt; never stores message text or chat content.';
