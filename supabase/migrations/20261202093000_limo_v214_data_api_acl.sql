-- Limo Chat 2.14 data API least-privilege hardening.
-- Supabase default privileges had granted broader table ACLs than needed.
-- RLS stays enabled; anon receives no table privileges.
revoke all privileges on table
  public.limo_contacts,
  public.limo_secure_messages,
  public.limo_world_posts,
  public.limo_world_comments,
  public.limo_world_likes,
  public.limo_world_follows,
  public.limo_jobs
from anon, authenticated, public;

grant select, insert, update, delete on public.limo_contacts to authenticated;
grant select, insert, delete on public.limo_secure_messages to authenticated;
grant select, insert, update, delete on public.limo_world_posts to authenticated;
grant select, insert, update, delete on public.limo_world_comments to authenticated;
grant select, insert, delete on public.limo_world_likes to authenticated;
grant select, insert, delete on public.limo_world_follows to authenticated;
grant select, insert, update, delete on public.limo_jobs to authenticated;
