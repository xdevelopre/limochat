drop policy if exists chats_update_members on public.chats;
drop policy if exists chats_member_update on public.chats;

create policy chats_manager_update on public.chats
for update to authenticated
using (
  public.limo_is_admin()
  or exists (
    select 1 from public.chat_members actor
    where actor.chat_id=chats.id
      and actor.user_id=(select auth.uid())
      and (
        actor.role='owner'
        or (actor.role='admin' and coalesce((actor.permissions->>'change_info')::boolean,false))
      )
  )
)
with check (
  public.limo_is_admin()
  or exists (
    select 1 from public.chat_members actor
    where actor.chat_id=chats.id
      and actor.user_id=(select auth.uid())
      and (
        actor.role='owner'
        or (actor.role='admin' and coalesce((actor.permissions->>'change_info')::boolean,false))
      )
  )
);

create or replace function public.limo_sync_chat_preview_from_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_preview text;
begin
  v_preview := left(
    coalesce(
      nullif(btrim(coalesce(new.text,'')),''),
      case
        when coalesce(new.attachment_type,'')='audio' then '🎤 پیام صوتی'
        when coalesce(new.attachment_type,'')='video' then '🎬 ویدئو'
        when new.image_path is not null then '📷 تصویر'
        when coalesce(new.attachment_type,'')='file' or new.attachment_path is not null
          then '📎 ' || coalesce(nullif(new.attachment_name,''),'فایل')
        else 'پیام جدید'
      end
    ),
    120
  );
  update public.chats
  set last_message=v_preview,updated_at=now()
  where id=new.chat_id;
  return new;
end;
$$;

drop trigger if exists limo_sync_chat_preview_from_message on public.messages;
create trigger limo_sync_chat_preview_from_message
after insert on public.messages
for each row execute function public.limo_sync_chat_preview_from_message();