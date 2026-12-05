-- LimoChat 2.19.5: admin verified badges and exact-text moderation.
-- Additive and administrator-only. No user messages or account records are removed by this migration.
begin;

create or replace function public.limo_admin_set_official_badge(
  p_target_user uuid,
  p_enabled boolean,
  p_badge_label text default 'تأییدشده'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_label text;
begin
  if v_admin is null or not exists (
    select 1 from public.limo_admins a where a.user_id = v_admin
  ) then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  if p_target_user is null then
    raise exception 'TARGET_USER_REQUIRED';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_target_user) then
    raise exception 'TARGET_PROFILE_NOT_FOUND';
  end if;

  if p_enabled then
    v_label := left(btrim(coalesce(p_badge_label, 'تأییدشده')), 40);
    if v_label = '' then raise exception 'BADGE_LABEL_REQUIRED'; end if;

    insert into public.limo_official_accounts(user_id, badge_label, verified_at)
    values (p_target_user, v_label, now())
    on conflict (user_id) do update
      set badge_label = excluded.badge_label,
          verified_at = now();

    insert into public.limo_admin_action_logs
      (admin_user_id, target_user_id, action, details)
    values
      (v_admin, p_target_user, 'grant_official_badge',
       jsonb_build_object('badge_label', v_label));
  else
    delete from public.limo_official_accounts where user_id = p_target_user;

    insert into public.limo_admin_action_logs
      (admin_user_id, target_user_id, action, details)
    values
      (v_admin, p_target_user, 'revoke_official_badge',
       jsonb_build_object('removed', found));
  end if;

  return jsonb_build_object('success', true, 'enabled', p_enabled,
    'badge_label', case when p_enabled then v_label else null end);
end;
$$;

revoke all on function public.limo_admin_set_official_badge(uuid, boolean, text) from public, anon;
grant execute on function public.limo_admin_set_official_badge(uuid, boolean, text) to authenticated;

create or replace function public.limo_admin_delete_message_by_text(p_exact_text text)
returns table(private_deleted bigint, global_deleted bigint, room_deleted bigint)
language plpgsql
security definer
set search_path = pg_catalog, public, auth
as $$
declare
  v_admin uuid := auth.uid();
begin
  if v_admin is null or not exists (
    select 1 from public.limo_admins a where a.user_id = v_admin
  ) then
    raise exception 'ADMIN_ONLY' using errcode = '42501';
  end if;

  if p_exact_text is null or btrim(p_exact_text) = '' then
    raise exception 'EXACT_TEXT_REQUIRED';
  end if;
  if char_length(p_exact_text) > 10000 then
    raise exception 'EXACT_TEXT_TOO_LONG';
  end if;

  delete from public.messages m where m.text = p_exact_text;
  get diagnostics private_deleted = row_count;

  delete from public.global_messages m where m.text = p_exact_text;
  get diagnostics global_deleted = row_count;

  delete from public.limo_room_messages m where m.text = p_exact_text;
  get diagnostics room_deleted = row_count;

  insert into public.limo_admin_action_logs
    (admin_user_id, target_user_id, action, details)
  values
    (v_admin, v_admin, 'delete_messages_by_exact_text',
     jsonb_build_object(
       'private_deleted', private_deleted,
       'global_deleted', global_deleted,
       'room_deleted', room_deleted
     ));

  return next;
end;
$$;

revoke all on function public.limo_admin_delete_message_by_text(text) from public, anon;
grant execute on function public.limo_admin_delete_message_by_text(text) to authenticated;

insert into public.limo_schema_migrations(version, notes)
values ('2.19.5', 'Admin-managed official verification badges and exact-text message moderation RPCs.')
on conflict (version) do nothing;

commit;
