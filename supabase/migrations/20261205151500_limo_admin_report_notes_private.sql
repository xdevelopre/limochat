-- Move internal report-review notes out of the reporter-readable reports table.
create table if not exists public.limo_admin_report_notes (
  report_id uuid primary key references public.reports(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 1000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.limo_admin_report_notes enable row level security;
revoke all privileges on table public.limo_admin_report_notes from public, anon, authenticated;
grant select, insert, update on table public.limo_admin_report_notes to authenticated;

drop policy if exists limo_admin_report_notes_select_admin on public.limo_admin_report_notes;
create policy limo_admin_report_notes_select_admin on public.limo_admin_report_notes for select to authenticated using ((select public.limo_is_admin()));
drop policy if exists limo_admin_report_notes_insert_admin on public.limo_admin_report_notes;
create policy limo_admin_report_notes_insert_admin on public.limo_admin_report_notes for insert to authenticated with check ((select public.limo_is_admin()) and updated_by = (select auth.uid()));
drop policy if exists limo_admin_report_notes_update_admin on public.limo_admin_report_notes;
create policy limo_admin_report_notes_update_admin on public.limo_admin_report_notes for update to authenticated using ((select public.limo_is_admin())) with check ((select public.limo_is_admin()) and updated_by = (select auth.uid()));

insert into public.limo_admin_report_notes(report_id, note, updated_by, updated_at)
select id, admin_note, null, now() from public.reports where coalesce(admin_note, '') <> ''
on conflict (report_id) do update set note = excluded.note, updated_at = now();

create or replace function public.limo_admin_update_report(target_report uuid,new_status text,note text default '')
returns void language plpgsql security definer set search_path = pg_catalog, public, auth as $function$
declare v_admin uuid := auth.uid();
begin
  if v_admin is null or not public.limo_is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if target_report is null then raise exception 'REPORT_ID_REQUIRED'; end if;
  if new_status not in ('new','reviewed','closed') then raise exception 'INVALID_REPORT_STATUS'; end if;
  update public.reports set status=new_status where id=target_report;
  if not found then raise exception 'REPORT_NOT_FOUND'; end if;
  insert into public.limo_admin_report_notes(report_id,note,updated_by,updated_at) values (target_report,left(coalesce(note,''),1000),v_admin,now())
  on conflict (report_id) do update set note=excluded.note,updated_by=excluded.updated_by,updated_at=now();
end;
$function$;
revoke all on function public.limo_admin_update_report(uuid,text,text) from public, anon;
grant execute on function public.limo_admin_update_report(uuid,text,text) to authenticated;

alter table public.reports drop column if exists admin_note;
