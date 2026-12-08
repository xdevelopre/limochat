-- Limo Chat 2.22.7: editable App Center ads and explicit display orientation.
-- Additive only. Existing ads remain intact and default to landscape.

alter table public.limo_app_ads
  add column if not exists orientation text not null default 'landscape';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.limo_app_ads'::regclass
      and conname = 'limo_app_ads_orientation_check'
  ) then
    alter table public.limo_app_ads
      add constraint limo_app_ads_orientation_check
      check (orientation in ('landscape','portrait'));
  end if;
end;
$$;

insert into public.limo_schema_migrations(version, notes)
values (
  '2.22.7',
  'Add landscape/portrait orientation to scheduled App Center ads; existing rows default to landscape.'
)
on conflict (version) do nothing;
