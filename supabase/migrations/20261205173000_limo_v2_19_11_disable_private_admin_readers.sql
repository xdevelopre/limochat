-- Disable the legacy admin-only private-chat readers after removing the private inspection UI.
-- Existing audit history is preserved; no chat or message data is deleted.
revoke execute on function public.limo_admin_get_user_chats(uuid, text) from authenticated;
revoke execute on function public.limo_admin_get_chat_messages(uuid, uuid, text, timestamptz, uuid, integer) from authenticated;
