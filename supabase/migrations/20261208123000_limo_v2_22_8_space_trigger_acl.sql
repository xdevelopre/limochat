-- Limo Chat 2.22.8: prevent direct RPC access to an internal trigger function.
-- The function remains attached to its trigger; existing Space messages are untouched.

revoke all on function public.limo_space_messages_set_sender_name()
  from public, anon, authenticated;

insert into public.limo_schema_migrations(version, notes)
values (
  '2.22.8',
  'Restrict direct API execution of the Space sender-name trigger function.'
)
on conflict (version) do nothing;
