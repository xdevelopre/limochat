create or replace function public.limo_guard_media_message()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $function$
declare
  v_row jsonb := to_jsonb(new);
  v_old jsonb;
  v_sender uuid;
  v_is_premium boolean := false;
  v_image_path text;
  v_attachment_path text;
  v_attachment_type text;
  v_attachment_name text;
  v_image_size bigint := 0;
  v_attachment_size bigint := 0;
  v_media_changed boolean := true;
  v_max_image bigint := 1048576;
  v_max_attachment bigint := 1048576;
  v_extension text;
begin
  v_sender := nullif(v_row->>'sender_id','')::uuid;
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode='42501';
  end if;
  if v_sender is distinct from auth.uid() and not public.limo_is_admin() then
    raise exception 'MESSAGE_SENDER_MISMATCH' using errcode='42501';
  end if;
  if exists(select 1 from public.profiles p where p.id=v_sender and coalesce(p.is_suspended,false))
     and not public.limo_is_admin() then
    raise exception 'ACCOUNT_SUSPENDED' using errcode='42501';
  end if;

  v_image_path := nullif(v_row->>'image_path','');
  v_attachment_path := nullif(v_row->>'attachment_path','');
  v_attachment_type := nullif(v_row->>'attachment_type','');
  v_attachment_name := nullif(v_row->>'attachment_name','');
  v_image_size := coalesce(nullif(v_row->>'image_size','')::bigint,0);
  v_attachment_size := coalesce(nullif(v_row->>'attachment_size','')::bigint,0);

  if tg_op='UPDATE' then
    v_old:=to_jsonb(old);
    v_media_changed :=
      v_image_path is distinct from nullif(v_old->>'image_path','')
      or v_attachment_path is distinct from nullif(v_old->>'attachment_path','')
      or v_attachment_type is distinct from nullif(v_old->>'attachment_type','')
      or v_image_size is distinct from coalesce(nullif(v_old->>'image_size','')::bigint,0)
      or v_attachment_size is distinct from coalesce(nullif(v_old->>'attachment_size','')::bigint,0);
  end if;

  if v_image_path is not null or v_attachment_path is not null then
    select (
      coalesce(p.is_premium,false)
      and (p.premium_expires_at is null or p.premium_expires_at>now())
      and not coalesce(p.is_suspended,false)
    ) into v_is_premium from public.profiles p where p.id=v_sender;
    v_is_premium:=coalesce(v_is_premium,false) or public.limo_is_admin();
  end if;

  v_max_image:=case when v_is_premium then 5242880 else 1048576 end;
  v_max_attachment:=case when v_is_premium then 41943040 else 1048576 end;

  if v_media_changed then
    if v_image_path is not null and v_image_size>v_max_image then
      raise exception 'IMAGE_LIMIT_EXCEEDED' using errcode='22023';
    end if;
    if v_attachment_path is not null then
      if coalesce(v_attachment_type,'') not in ('image','audio','video','file') then
        raise exception 'INVALID_ATTACHMENT_TYPE' using errcode='22023';
      end if;
      if v_attachment_type='image' then
        if v_attachment_size>v_max_image then
          raise exception 'IMAGE_LIMIT_EXCEEDED' using errcode='22023';
        end if;
      elsif v_attachment_size>v_max_attachment then
        raise exception 'ATTACHMENT_LIMIT_EXCEEDED' using errcode='22023';
      end if;
      if v_attachment_type='file' then
        v_extension:=lower(regexp_replace(coalesce(v_attachment_name,''),'^.*[.]','',''));
        if v_extension not in ('pdf','zip','rar') then
          raise exception 'UNSUPPORTED_FILE_EXTENSION' using errcode='22023';
        end if;
      end if;
    elsif v_attachment_type is not null then
      raise exception 'ATTACHMENT_PATH_REQUIRED' using errcode='22023';
    end if;
  end if;

  -- NULL expires_at remains permanent; a timestamp retains the client-selected expiry.
  return new;
end;
$function$;
