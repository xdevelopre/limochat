-- SECURITY DEFINER trigger functions use an empty search_path.
alter function private.limo_require_bale_phone_verification() set search_path = '';
alter function private.limo_record_verified_phone_number() set search_path = '';
