-- Broadcast only poll identifiers on vote changes; never expose voter identity or ballot choice.
create or replace function public.limo_broadcast_decision_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send(
    jsonb_build_object('poll_id', new.poll_id),
    'poll_vote',
    'limo:decision',
    false
  );
  return new;
end;
$$;
revoke all on function public.limo_broadcast_decision_vote() from public, anon, authenticated;
drop trigger if exists limo_broadcast_decision_vote_after_insert on public.limo_decision_votes;
create trigger limo_broadcast_decision_vote_after_insert
after insert on public.limo_decision_votes
for each row execute function public.limo_broadcast_decision_vote();
