-- 096_project_goals 적용 확인(읽기만) — 빠졌거나, 권한이 남았거나, 자식 행의 회사가 부모와 다르면 raise exception.
-- 끝의 표: 행이 없는 프로젝트 방의 수. 적용 직후에는 0 이 아니다 — server/scripts/project-backfill.mjs 를 돌린 뒤에는 unlisted 가 0 이어야 한다.
do $$
declare
  t text; r text; n bigint; p text[];
  tables text[] := array['pro_projects', 'pro_project_backfill_issues', 'pro_methods', 'pro_alpha_defs', 'pro_alpha_state_defs', 'pro_checkpoint_defs',
    'pro_project_evidence', 'pro_project_alphas', 'pro_project_alpha_states', 'pro_project_checkpoints', 'pro_project_check_events', 'pro_project_milestones',
    'pro_project_milestone_targets', 'pro_project_goals', 'pro_project_kpis', 'pro_project_kpi_measures', 'pro_project_stakeholders', 'pro_project_practices',
    'pro_project_principles', 'pro_project_tools', 'pro_project_changes', 'pro_project_call_log'];
begin
  foreach t in array tables loop
    if to_regclass('public.' || t) is null then raise exception '096_project_goals not applied: % is missing', t; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then raise exception '096_project_goals: RLS is off on %', t; end if;
    if exists (select 1 from pg_policy where polrelid = to_regclass('public.' || t)) then raise exception '096_project_goals: unexpected policy on %', t; end if;
  end loop;
  foreach t in array tables || array['pro_project_alpha_now', 'pro_current_milestones'] loop
    if to_regclass('public.' || t) is null then raise exception '096_project_goals not applied: % is missing', t; end if;
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then raise exception '096_project_goals: % may reach %', r, t; end if;
    end loop;
  end loop;
  -- 상위 타입 · 하위 타입
  if not exists (select 1 from pg_constraint where conrelid = 'public.pro_threads'::regclass and conname = 'pro_threads_id_kind' and contype = 'u')
    or not exists (select 1 from pg_constraint where conrelid = 'public.pro_projects'::regclass and conname = 'pro_projects_kind' and contype = 'c' and convalidated)
    or not exists (select 1 from pg_constraint where conrelid = 'public.pro_projects'::regclass and conname = 'pro_projects_thread' and contype = 'f' and convalidated
                   and confrelid = 'public.pro_threads'::regclass and confupdtype = 'c' and confdeltype = 'c' and array_length(conkey, 1) = 2)
    or not exists (select 1 from pg_constraint where conrelid = 'public.pro_project_evidence'::regclass and contype = 'f' and confrelid = 'public.pro_messages'::regclass and confdeltype = 'c')
    or not exists (select 1 from pg_constraint where conrelid = 'public.pro_project_check_events'::regclass and contype = 'f' and confrelid = 'public.pro_project_evidence'::regclass and confdeltype = 'n')
  then raise exception '096_project_goals: constraints incomplete'; end if;
  -- 뺀 것은 적어 두고, 판정과 측정값은 더하기만 한다
  foreach t in array array['pro_project_kpis:removed_at', 'pro_project_stakeholders:removed_at', 'pro_project_kpi_measures:of_id'] loop
    if not exists (select 1 from pg_attribute where attrelid = to_regclass('public.' || split_part(t, ':', 1)) and attname = split_part(t, ':', 2) and not attisdropped)
    then raise exception '096_project_goals not applied: column % is missing', t; end if;
  end loop;
  foreach t in array array['pro_project_check_events', 'pro_project_kpi_measures'] loop
    if not exists (select 1 from pg_trigger where tgrelid = to_regclass('public.' || t) and tgname = t || '_append_only' and tgenabled in ('O', 'A') and tgfoid = to_regproc('public.pro_project_append_only'))
    then raise exception '096_project_goals: % may be changed (no append-only trigger)', t; end if;
  end loop;
  -- 뷰의 열은 089 때와 같다
  if (select array_agg(column_name || ':' || udt_name order by ordinal_position) from information_schema.columns where table_schema = 'public' and table_name = 'pro_current_milestones')::text[]
     is distinct from array['tenant_id:text', 'project_id:uuid', 'source:jsonb', 'people:_uuid']
    or pg_get_viewdef('public.pro_current_milestones'::regclass) not like '%pro_project_milestones%'
  then raise exception '096_project_goals: pro_current_milestones is not the new one'; end if;
  -- 자식 · 외래 키 · 부모: 회사가 다른 행
  foreach p slice 1 in array array[
    ['pro_project_evidence', 'project_id', 'pro_projects'], ['pro_project_alphas', 'project_id', 'pro_projects'], ['pro_project_milestones', 'project_id', 'pro_projects'],
    ['pro_project_goals', 'project_id', 'pro_projects'], ['pro_project_stakeholders', 'project_id', 'pro_projects'], ['pro_project_practices', 'project_id', 'pro_projects'],
    ['pro_project_principles', 'project_id', 'pro_projects'], ['pro_project_tools', 'project_id', 'pro_projects'], ['pro_project_changes', 'project_id', 'pro_projects'],
    ['pro_project_alpha_states', 'project_alpha_id', 'pro_project_alphas'], ['pro_project_checkpoints', 'project_alpha_state_id', 'pro_project_alpha_states'],
    ['pro_project_check_events', 'checkpoint_id', 'pro_project_checkpoints'], ['pro_project_milestone_targets', 'milestone_id', 'pro_project_milestones'],
    ['pro_project_kpis', 'goal_id', 'pro_project_goals'], ['pro_project_kpi_measures', 'kpi_id', 'pro_project_kpis'],
    ['pro_alpha_defs', 'method_id', 'pro_methods'], ['pro_alpha_state_defs', 'alpha_def_id', 'pro_alpha_defs'], ['pro_checkpoint_defs', 'state_def_id', 'pro_alpha_state_defs']] loop
    execute format('select count(*) from public.%I c join public.%I p on p.id = c.%I where p.tenant_id <> c.tenant_id', p[1], p[3], p[2]) into n;
    if n > 0 then raise exception '096_project_goals: % rows of % belong to another company than their %', n, p[1], p[3]; end if;
  end loop;
end $$;
select count(*)::int as project_rooms, count(*) filter (where p.id is null)::int as without_row,
  count(*) filter (where p.id is null and i.project_id is null)::int as unlisted, count(*) filter (where p.id is null and i.project_id is not null)::int as undecided
from pro_threads t left join pro_projects p on p.id = t.id left join pro_project_backfill_issues i on i.project_id = t.id
where t.kind in ('project', 'project_trash');
