-- Limo Chat admin panel integrity fixes
alter table public.reports add column if not exists admin_note text not null default '';

create or replace function public.limo_admin_update_report(target_report uuid,new_status text,note text default '')
returns void language plpgsql security definer set search_path = pg_catalog, public, auth as $function$
begin
  if auth.uid() is null or not public.limo_is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if target_report is null then raise exception 'REPORT_ID_REQUIRED'; end if;
  if new_status not in ('new','reviewed','closed') then raise exception 'INVALID_REPORT_STATUS'; end if;
  update public.reports set status=new_status,admin_note=left(coalesce(note,''),1000) where id=target_report;
  if not found then raise exception 'REPORT_NOT_FOUND'; end if;
end;
$function$;
revoke all on function public.limo_admin_update_report(uuid,text,text) from public, anon;
grant execute on function public.limo_admin_update_report(uuid,text,text) to authenticated;

create or replace function public.limo_admin_preview_message_by_text(p_exact_text text)
returns table(private_matches bigint,global_matches bigint,room_matches bigint)
language plpgsql security definer set search_path = pg_catalog, public, auth as $function$
begin
  if auth.uid() is null or not public.limo_is_admin() then raise exception 'ADMIN_ONLY' using errcode = '42501'; end if;
  if p_exact_text is null or btrim(p_exact_text)='' then raise exception 'EXACT_TEXT_REQUIRED'; end if;
  if char_length(p_exact_text)>10000 then raise exception 'EXACT_TEXT_TOO_LONG'; end if;
  select count(*) into private_matches from public.messages where text=p_exact_text;
  select count(*) into global_matches from public.global_messages where text=p_exact_text;
  select count(*) into room_matches from public.limo_room_messages where text=p_exact_text;
  return next;
end;
$function$;
revoke all on function public.limo_admin_preview_message_by_text(text) from public, anon;
grant execute on function public.limo_admin_preview_message_by_text(text) to authenticated;
