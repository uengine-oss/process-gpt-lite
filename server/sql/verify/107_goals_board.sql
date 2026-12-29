-- 107_goals_board 적용 확인(읽기만) — 빠졌거나 권한이 남았거나 회사 · 프로젝트가 어긋난 행이 있으면 raise exception, 맞으면 결과 행 없이 끝난다.
do $$
declare t text; r text; n bigint; p text[];
begin
  foreach t in array array['pro_project_initiatives', 'pro_project_initiative_states', 'pro_project_planners', 'pro_project_read_chunks'] loop
    if to_regclass('public.' || t) is null then raise exception '107_goals_board not applied: % is missing', t; end if;
    if not (select relrowsecurity from pg_class where oid = to_regclass('public.' || t)) then raise exception '107_goals_board: RLS is off on %', t; end if;
    if exists (select 1 from pg_policy where polrelid = to_regclass('public.' || t)) then raise exception '107_goals_board: unexpected policy on %', t; end if;
    foreach r in array array['anon', 'authenticated'] loop
      if has_table_privilege(r, 'public.' || t, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') then raise exception '107_goals_board: % may reach %', r, t; end if;
    end loop;
  end loop;
  foreach t in array array['pro_project_evidence:name', 'pro_project_evidence:place', 'pro_project_alphas:title_by_person', 'pro_project_alpha_states:about', 'pro_project_checkpoints:initiative_id',
    'pro_project_checkpoints:assignee_user', 'pro_project_checkpoints:assignee_text', 'pro_project_checkpoints:starts_on', 'pro_project_checkpoints:due_on', 'pro_project_checkpoints:evidence_id'] loop
    if not exists (select 1 from pg_attribute where attrelid = to_regclass('public.' || split_part(t, ':', 1)) and attname = split_part(t, ':', 2) and not attisdropped)
    then raise exception '107_goals_board not applied: column % is missing', t; end if;
  end loop;
  foreach p slice 1 in array array[['pro_project_initiatives', 'project_id', 'pro_projects'], ['pro_project_planners', 'project_id', 'pro_projects'], ['pro_project_read_chunks', 'project_id', 'pro_projects'],
    ['pro_project_initiative_states', 'initiative_id', 'pro_project_initiatives'], ['pro_project_checkpoints', 'initiative_id', 'pro_project_initiatives']] loop
    execute format('select count(*) from public.%I c join public.%I p on p.id = c.%I where p.tenant_id <> c.tenant_id', p[1], p[3], p[2]) into n;
    if n > 0 then raise exception '107_goals_board: % rows of % belong to another company than their %', n, p[1], p[3]; end if;
  end loop;
  -- 체크 포인트의 과제는 같은 프로젝트의 것이다
  select count(*) into n from pro_project_checkpoints c join pro_project_initiatives i on i.id = c.initiative_id join pro_project_alpha_states s on s.id = c.project_alpha_state_id
    join pro_project_alphas a on a.id = s.project_alpha_id where a.project_id <> i.project_id;
  if n > 0 then raise exception '107_goals_board: % checkpoints point at another project''s initiative', n; end if;
end $$;
