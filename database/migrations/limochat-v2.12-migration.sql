-- Historical migration 2.12: already applied to the connected Limo Chat project.
-- Grants only the updated_at column for authenticated self-profile updates.
-- Existing row-level security remains the ownership boundary.
begin;
grant update (updated_at) on table public.profiles to authenticated;
insert into public.limo_schema_migrations(version, notes)
values ('2.12', 'Grant authenticated users the updated_at column permission required for self profile edits; existing RLS still restricts row ownership.')
on conflict (version) do nothing;
commit;
