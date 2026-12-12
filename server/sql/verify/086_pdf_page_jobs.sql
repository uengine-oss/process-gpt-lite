-- 086_pdf_page_jobs 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_pdf_page_jobs') is null
     or to_regclass('public.pro_pdf_page_jobs_live') is null
     or to_regclass('public.pro_pdf_page_jobs_open') is null
     or to_regclass('public.pro_pdf_page_jobs_who') is null
     or to_regclass('public.pro_pdf_page_jobs_done') is null
     or not exists (select 1 from pg_class where oid = 'public.pro_pdf_page_jobs'::regclass and relrowsecurity)
  then raise exception '086_pdf_page_jobs not applied'; end if;
end $$;
