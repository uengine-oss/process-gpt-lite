-- 085_share_links 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_share_links') is null
     or to_regclass('public.pro_share_link_views') is null
     or to_regclass('public.pro_share_links_live') is null
     or to_regclass('public.pro_share_links_owner') is null
     or to_regclass('public.pro_share_links_ended') is null
     or not exists (select 1 from information_schema.columns
                    where table_schema = 'public' and table_name = 'pro_profile' and column_name = 'birth_year')
     or not exists (select 1 from pg_class where oid = 'public.pro_share_links'::regclass and relrowsecurity)
     or not exists (select 1 from pg_class where oid = 'public.pro_share_link_views'::regclass and relrowsecurity)
  then raise exception '085_share_links not applied'; end if;
end $$;
