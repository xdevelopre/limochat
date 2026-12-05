-- Limo Chat 2.15.3: revoke anonymous Data API grants from authenticated-only tables.
-- RLS policies on these tables are explicitly scoped to authenticated users.
-- This migration changes privileges only; it does not alter or delete any data.
begin;
revoke all on table
  public.chat_read_states,
  public.limo_admin_action_logs,
  public.limo_admins,
  public.limo_device_keys,
  public.limo_group_invites,
  public.limo_mini_apps,
  public.limo_poll_options,
  public.limo_poll_votes,
  public.limo_polls,
  public.limo_public_rooms,
  public.limo_room_members,
  public.limo_room_messages,
  public.limo_scheduled_messages,
  public.limo_space_members,
  public.limo_space_notes,
  public.limo_space_tasks,
  public.limo_spaces,
  public.push_subscriptions
from anon;

insert into public.limo_schema_migrations(version, notes)
values ('2.15.3', 'Login UI initialization hardening and revoke direct anon grants from authenticated-only tables')
on conflict (version) do update set notes = excluded.notes;
commit;
