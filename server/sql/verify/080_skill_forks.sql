-- 080_skill_forks 적용 확인(읽기만) — 빠졌으면 raise exception
do $$ begin
  if to_regclass('public.pro_skill_fork_runs') is null
     or to_regclass('public.pro_folder_variations_skill_fork') is null
     or to_regclass('public.pro_skill_fork_runs_variation') is null
  then raise exception '080_skill_forks not applied'; end if;
end $$;
