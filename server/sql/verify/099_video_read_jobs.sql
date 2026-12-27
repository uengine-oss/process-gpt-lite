-- 틀리면 멈추고, 맞으면 아무 행도 내지 않는다
do $$
begin
  if to_regclass('public.pro_video_read_jobs') is null then raise exception 'pro_video_read_jobs is missing'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.pro_video_read_jobs'::regclass) then raise exception 'RLS is off'; end if;
  if to_regclass('public.pro_video_read_jobs_live') is null or to_regclass('public.pro_video_read_jobs_open') is null then raise exception 'an index is missing'; end if;
  if has_table_privilege('anon', 'public.pro_video_read_jobs', 'select') or has_table_privilege('authenticated', 'public.pro_video_read_jobs', 'select') then raise exception 'the page''s roles can read it'; end if;
end $$;
