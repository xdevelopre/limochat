-- Limo Premium plan pricing, configurable by authenticated administrators.
begin;

create table if not exists public.limo_premium_pricing (
  id boolean primary key default true check (id = true),
  monthly_price_toman bigint not null default 199000 check (monthly_price_toman between 0 and 1000000000),
  quarterly_price_toman bigint not null default 490000 check (quarterly_price_toman between 0 and 1000000000),
  yearly_price_toman bigint not null default 1190000 check (yearly_price_toman between 0 and 1000000000),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.limo_premium_pricing (
  id, monthly_price_toman, quarterly_price_toman, yearly_price_toman
) values (true, 199000, 490000, 1190000)
on conflict (id) do nothing;

alter table public.limo_premium_pricing enable row level security;
drop policy if exists limo_premium_pricing_read_authenticated on public.limo_premium_pricing;
create policy limo_premium_pricing_read_authenticated
  on public.limo_premium_pricing for select to authenticated using (true);

revoke all on public.limo_premium_pricing from anon, authenticated;
grant select on public.limo_premium_pricing to authenticated;
grant all on public.limo_premium_pricing to service_role;

create or replace function public.limo_admin_update_premium_pricing(
  p_monthly_price_toman bigint,
  p_quarterly_price_toman bigint,
  p_yearly_price_toman bigint
)
returns public.limo_premium_pricing
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin uuid := auth.uid();
  v_row public.limo_premium_pricing;
begin
  if v_admin is null or not exists (
    select 1 from public.limo_admins a where a.user_id = v_admin
  ) then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;

  if p_monthly_price_toman is null or p_quarterly_price_toman is null or p_yearly_price_toman is null
     or p_monthly_price_toman not between 0 and 1000000000
     or p_quarterly_price_toman not between 0 and 1000000000
     or p_yearly_price_toman not between 0 and 1000000000 then
    raise exception 'INVALID_PREMIUM_PRICE' using errcode = '22023';
  end if;

  insert into public.limo_premium_pricing (
    id, monthly_price_toman, quarterly_price_toman, yearly_price_toman, updated_at, updated_by
  ) values (
    true, p_monthly_price_toman, p_quarterly_price_toman, p_yearly_price_toman, now(), v_admin
  )
  on conflict (id) do update set
    monthly_price_toman = excluded.monthly_price_toman,
    quarterly_price_toman = excluded.quarterly_price_toman,
    yearly_price_toman = excluded.yearly_price_toman,
    updated_at = now(),
    updated_by = v_admin
  returning * into v_row;

  return v_row;
end;
$$;

revoke all on function public.limo_admin_update_premium_pricing(bigint,bigint,bigint) from public, anon;
grant execute on function public.limo_admin_update_premium_pricing(bigint,bigint,bigint) to authenticated;

commit;
