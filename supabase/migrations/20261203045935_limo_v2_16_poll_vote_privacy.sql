-- Tighten poll vote privacy and expose aggregate-only results.
drop policy if exists limo_decision_votes_read_authenticated on public.limo_decision_votes;
create policy limo_decision_votes_read_self on public.limo_decision_votes
  for select to authenticated using (user_id = (select auth.uid()));

create or replace function public.limo_get_decision_poll_results(p_poll_ids uuid[])
returns table (
  poll_id uuid,
  option_index integer,
  vote_count bigint,
  voted_by_me boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select v.poll_id, v.option_index, count(*)::bigint,
         bool_or(v.user_id = (select auth.uid()))
  from public.limo_decision_votes v
  join public.limo_decision_polls p on p.id = v.poll_id
  where v.poll_id = any(coalesce(p_poll_ids, array[]::uuid[]))
    and (select auth.uid()) is not null
    and cardinality(coalesce(p_poll_ids,array[]::uuid[])) <= 40
  group by v.poll_id, v.option_index
$$;
revoke all on function public.limo_get_decision_poll_results(uuid[]) from public, anon;
grant execute on function public.limo_get_decision_poll_results(uuid[]) to authenticated;
