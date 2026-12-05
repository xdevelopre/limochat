-- Targeted indexes for high-traffic call/chat and newly added private-pin/moderation relationships.
begin;
create index if not exists calls_chat_id_idx on public.calls(chat_id);
create index if not exists call_ice_candidates_sender_id_idx on public.call_ice_candidates(sender_id);
create index if not exists chats_created_by_idx on public.chats(created_by);
create index if not exists limo_admin_report_notes_updated_by_idx on public.limo_admin_report_notes(updated_by);
create index if not exists limo_message_pins_chat_id_idx on public.limo_message_pins(chat_id);
create index if not exists limo_message_pins_message_id_idx on public.limo_message_pins(message_id);
insert into public.limo_schema_migrations(version,notes)
values ('2.19.10.1','Add targeted indexes for call/chat membership, private message pins and admin moderation-note foreign keys.')
on conflict(version) do update set notes=excluded.notes;
commit;
