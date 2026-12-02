-- Limo Chat 2.09: make profile bootstrap safe against username collisions.
create or replace function public.limo_handle_new_user()
returns trigger language plpgsql security definer set search_path='' as $$
declare candidate text;
begin
  candidate:=lower(coalesce(nullif(new.raw_user_meta_data->>'username',''),split_part(coalesce(new.email,'user@limochat.app'),'@',1)));
  candidate:=regexp_replace(candidate,'[^a-z0-9_.]','','g');
  candidate:=left(candidate,24);
  if char_length(candidate)<3 then candidate:='user_'||left(replace(new.id::text,'-',''),12); end if;
  if exists(select 1 from public.profiles p where p.username=candidate and p.id<>new.id) then
    candidate:=left(candidate,11)||'_'||left(replace(new.id::text,'-',''),12);
  end if;
  insert into public.profiles(id,username,display_name)
  values(new.id,candidate,left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),nullif(new.raw_user_meta_data->>'full_name',''),candidate),40))
  on conflict(id) do nothing;
  return new;
end;
$$;

create or replace function public.ensure_limo_profile()
returns public.profiles language plpgsql security definer set search_path=public,auth as $$
declare p public.profiles; u auth.users; v_username text;
begin
  select * into u from auth.users where id=auth.uid();
  if u.id is null then raise exception 'Not authenticated'; end if;
  select * into p from public.profiles where id=u.id;
  if p.id is null then
    v_username:=lower(coalesce(nullif(u.raw_user_meta_data->>'username',''),split_part(coalesce(u.email,'user@limochat.app'),'@',1)));
    v_username:=regexp_replace(v_username,'[^a-z0-9_.]','','g');v_username:=left(v_username,24);
    if length(v_username)<3 then v_username:='user_'||substr(replace(u.id::text,'-',''),1,12);end if;
    if exists(select 1 from public.profiles x where x.username=v_username and x.id<>u.id) then
      v_username:=left(v_username,11)||'_'||substr(replace(u.id::text,'-',''),1,12);
    end if;
    insert into public.profiles(id,username,display_name)
    values(u.id,v_username,left(coalesce(nullif(u.raw_user_meta_data->>'display_name',''),nullif(u.raw_user_meta_data->>'full_name',''),v_username),40))
    on conflict(id) do nothing;
    select * into p from public.profiles where id=u.id;
  end if;
  return p;
end;
$$;
insert into public.limo_schema_migrations(version,notes)
values ('2.09','Harden auth profile creation and recovery against duplicate usernames')
on conflict(version) do nothing;
