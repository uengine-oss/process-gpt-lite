-- 프로젝트의 메타정보를 테이블로 (change openspec/changes/project-goals-alignment — 설계 data-model.md, 서버 server/lib/projectStore.js).
--
-- pro_threads 는 모든 방의 공통을 가진 상위 타입이고 pro_projects 는 프로젝트 방만의 속성을 가진 하위 타입이다(같은 id). 복합 외래 키 (id, kind) 와
-- check 가 둘을 묶는다: 프로젝트가 아닌 방에는 행이 붙지 못하고, 프로젝트 방의 종류는 휴지통(project_trash) 말고는 바뀌지 못한다.
--   정의(방법이 정해 둔 것)   pro_methods → pro_alpha_defs → pro_alpha_state_defs → pro_checkpoint_defs   (기본판의 tenant_id 는 '*')
--   실제(이 프로젝트의 값)    pro_projects → 줄 · 단계 · 체크 · 판정 · 근거 · 마일스톤 · 목표 · 지표 · 이해관계자 · 쓴 스킬 · 원칙 · 도구 · 바뀐 기록
-- 줄의 지금 단계는 어디에도 적어 두지 않는다(뷰 pro_project_alpha_now 가 판정에서 센다).
-- 자식 행의 tenant_id 는 부모와 같아야 한다 — 쓰기 함수가 지키고 verify/096_project_goals.sql 이 센다.
-- 서버(BFF)만 읽고 쓴다: RLS 를 켜고 정책은 두지 않으며 anon · authenticated 의 권한을 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 새 서버보다 먼저 적용한다. 기존 프로젝트의 행은 이 파일이 만들지 않는다(server/scripts/project-backfill.mjs).

-- ---------- 상위 타입과 하위 타입 ----------
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.pro_threads'::regclass and conname = 'pro_threads_id_kind') then
    alter table pro_threads add constraint pro_threads_id_kind unique (id, kind);
  end if;
end $$;

create table if not exists pro_projects (
  id                     uuid primary key,                      -- pro_threads.id 와 같은 값
  kind                   text not null default 'project',
  tenant_id              text not null,
  purpose                text,
  purpose_pinned         boolean not null default false,        -- 사람이 정함 — 모델이 손대지 않는다
  read_up_to             uuid,                                  -- 원칙을 고치는 모델이 읽은 마지막 메시지
  milestones_read_up_to  uuid,                                  -- 마일스톤 쪽의 같은 것
  goals_read_up_to       uuid,                                  -- 목표 쪽의 같은 것
  -- 그 모듈의 값이 테이블에 있다(채웠거나 — 찾은 것이 없어도 — 옛 note 행에서 옮겼다). 비어 있으면 아직이고, 옛 note 행이 있으면 그것이 지금 값이다
  principles_ready_at    timestamptz,
  milestones_ready_at    timestamptz,
  goals_ready_at         timestamptz,
  goals_fill_until       timestamptz,                           -- 어느 서버가 목표 초안을 찾는 중(그때까지). 프로젝트마다 한 번에 하나
  created_at             timestamptz not null default now(),
  constraint pro_projects_kind check (kind in ('project', 'project_trash')),
  constraint pro_projects_thread foreign key (id, kind) references pro_threads (id, kind) on update cascade on delete cascade
);
create index if not exists pro_projects_tenant on pro_projects (tenant_id);

-- 회사를 정하지 못한 기존 프로젝트(3.0). 회사가 없는 것이 이 행의 뜻이라 tenant_id 가 없다. 정해지면 지운다
create table if not exists pro_project_backfill_issues (
  project_id   uuid primary key references pro_threads (id) on delete cascade,
  reason       text not null,
  candidates   text[] not null default '{}',
  found_at     timestamptz not null default now(),
  constraint pro_project_backfill_issues_reason check (reason in ('owner_many_no_trace', 'owner_none_no_trace', 'traces_differ', 'traces_elsewhere'))
);

-- ---------- 정의 ----------
create table if not exists pro_methods (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,                                    -- 기본판은 '*'
  key         text not null,
  kind        text not null,
  title       text not null,
  version     int  not null,                                    -- 고치면 새 판(행)
  skill_name  text,
  source      text not null,
  seed        text,                                             -- 심은 표의 해시(server/lib/projectMethods.js) — 같은 표를 두 번 심지 않는다
  created_at  timestamptz not null default now(),
  constraint pro_methods_kind check (kind in ('kernel', 'practice')),
  constraint pro_methods_source check (source in ('bundled', 'company')),
  constraint pro_methods_version unique (tenant_id, key, version)
);

create table if not exists pro_alpha_defs (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  method_id   uuid not null references pro_methods (id) on delete cascade,
  key         text not null,
  area        text not null,
  parent_id   uuid references pro_alpha_defs (id) on delete set null,
  title_ko    text not null,
  title_en    text not null,
  ord         int  not null,
  constraint pro_alpha_defs_area check (area in ('customer', 'solution', 'endeavor')),
  constraint pro_alpha_defs_key unique (method_id, key)
);
create index if not exists pro_alpha_defs_parent on pro_alpha_defs (parent_id);

create table if not exists pro_alpha_state_defs (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  alpha_def_id  uuid not null references pro_alpha_defs (id) on delete cascade,
  ord           int  not null,
  name_ko       text not null,
  name_en       text not null,
  constraint pro_alpha_state_defs_from_one check (ord >= 1),
  constraint pro_alpha_state_defs_ord unique (alpha_def_id, ord)
);

create table if not exists pro_checkpoint_defs (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  state_def_id  uuid not null references pro_alpha_state_defs (id) on delete cascade,
  ord           int  not null,
  text_ko       text not null,
  text_en       text not null,
  constraint pro_checkpoint_defs_ord unique (state_def_id, ord)
);

-- ---------- 근거 — 원문을 복사하지 않고 가리킨다. 메시지가 지워지면 인용까지 함께 지워진다 ----------
create table if not exists pro_project_evidence (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  project_id    uuid not null references pro_projects (id) on delete cascade,
  source_kind   text not null,
  message_id    uuid references pro_messages (id) on delete cascade,
  mail_owner    uuid,
  mail_id       text,
  file_ref      text,
  proc_inst_id  text,                                           -- Classic 의 테이블이라 외래 키가 없다
  quote         text,
  at            timestamptz not null default now(),
  constraint pro_project_evidence_kind check (source_kind in ('message', 'mail', 'file', 'instance')),
  constraint pro_project_evidence_source check (
    (message_id is not null) = (source_kind = 'message')
    and (mail_owner is not null) = (source_kind = 'mail') and (mail_id is not null) = (source_kind = 'mail')
    and (file_ref is not null) = (source_kind = 'file')
    and (proc_inst_id is not null) = (source_kind = 'instance'))
);
create index if not exists pro_project_evidence_project on pro_project_evidence (project_id);
create index if not exists pro_project_evidence_message on pro_project_evidence (message_id) where message_id is not null;

-- ---------- 줄 · 단계 · 체크 ----------
create table if not exists pro_project_alphas (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  project_id       uuid not null references pro_projects (id) on delete cascade,
  alpha_def_id     uuid references pro_alpha_defs (id),         -- 비면 이 프로젝트가 따로 더한 줄
  parent_id        uuid references pro_project_alphas (id) on delete set null,
  area             text not null,
  title            text not null,
  about            text,
  ord              int  not null,
  created_by_kind  text not null,
  created_by       uuid,
  created_at       timestamptz not null default now(),
  constraint pro_project_alphas_area check (area in ('customer', 'solution', 'endeavor')),
  constraint pro_project_alphas_by check (created_by_kind in ('assistant', 'person')),
  constraint pro_project_alphas_def unique (project_id, alpha_def_id)
);
create index if not exists pro_project_alphas_parent on pro_project_alphas (parent_id);
create index if not exists pro_project_alphas_alpha_def on pro_project_alphas (alpha_def_id);

create table if not exists pro_project_alpha_states (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         text not null,
  project_alpha_id  uuid not null references pro_project_alphas (id) on delete cascade,
  state_def_id      uuid references pro_alpha_state_defs (id),
  ord               int  not null,
  name              text not null,
  constraint pro_project_alpha_states_from_one check (ord >= 1),
  constraint pro_project_alpha_states_ord unique (project_alpha_id, ord)
);
create index if not exists pro_project_alpha_states_def on pro_project_alpha_states (state_def_id);

create table if not exists pro_project_checkpoints (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               text not null,
  project_alpha_state_id  uuid not null references pro_project_alpha_states (id) on delete cascade,
  checkpoint_def_id       uuid references pro_checkpoint_defs (id),
  ord                     int  not null,
  text                    text not null,
  written_by_kind         text not null,
  created_at              timestamptz not null default now(),   -- 판정이 아직 없는 체크가 언제부터 기다렸는지(「멈춤」의 날짜 계산)
  retired_at              timestamptz,                          -- 뺀 체크. 지우지 않는다(기록이 가리킨다)
  constraint pro_project_checkpoints_by check (written_by_kind in ('assistant', 'person'))
);
create index if not exists pro_project_checkpoints_state on pro_project_checkpoints (project_alpha_state_id, ord);
create index if not exists pro_project_checkpoints_def on pro_project_checkpoints (checkpoint_def_id);

-- 판정 기록 — 더하기만 한다. proposed · reopen_proposed 를 넣을 때 근거가 있어야 하는 것은 쓰기 함수가 본다(근거가 지워지면 비기 때문에 check 로 걸 수 없다)
create table if not exists pro_project_check_events (
  id             uuid primary key default gen_random_uuid(),
  tenant_id      text not null,
  checkpoint_id  uuid not null references pro_project_checkpoints (id) on delete cascade,
  kind           text not null,
  by_kind        text not null,
  by_user        uuid,
  evidence_id    uuid references pro_project_evidence (id) on delete set null,
  confidence     numeric(3,2),
  at             timestamptz not null default clock_timestamp(), -- 한 트랜잭션 안의 차례도 남게
  constraint pro_project_check_events_kind check (kind in ('proposed', 'confirmed', 'rejected', 'checked', 'unchecked', 'reopen_proposed')),
  constraint pro_project_check_events_by check (by_kind in ('assistant', 'person'))
);
create index if not exists pro_project_check_events_latest on pro_project_check_events (checkpoint_id, at desc, id desc);
create index if not exists pro_project_check_events_evidence on pro_project_check_events (evidence_id) where evidence_id is not null;

-- ---------- 마일스톤 ----------
create table if not exists pro_project_milestones (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  project_id       uuid not null references pro_projects (id) on delete cascade,
  legacy_key       text,                                        -- 옮겨 온 항목의 옛 id(8자) — 이미 만든 알림이 이것으로 이어져 있다
  title            text not null,
  starts_on        date not null,
  ends_on          date,
  kind             text not null,
  done_at          timestamptz,
  pinned           boolean not null default false,
  created_by_kind  text not null,
  created_by       uuid,
  created_at       timestamptz not null default now(),
  evidence_id      uuid references pro_project_evidence (id) on delete set null,
  confidence       numeric(3,2),
  removed_at       timestamptz,                                 -- 뺀 것(되돌릴 수 있게)
  constraint pro_project_milestones_kind check (kind in ('due', 'event')),
  constraint pro_project_milestones_by check (created_by_kind in ('assistant', 'person')),
  constraint pro_project_milestones_ends check (ends_on > starts_on)
);
create unique index if not exists pro_project_milestones_same on pro_project_milestones (project_id, starts_on, lower(title)) where removed_at is null;
create unique index if not exists pro_project_milestones_legacy on pro_project_milestones (project_id, legacy_key) where legacy_key is not null;
create index if not exists pro_project_milestones_evidence on pro_project_milestones (evidence_id) where evidence_id is not null;

create table if not exists pro_project_milestone_targets (
  tenant_id               text not null,
  milestone_id            uuid not null references pro_project_milestones (id) on delete cascade,
  project_alpha_id        uuid not null references pro_project_alphas (id) on delete cascade,
  project_alpha_state_id  uuid not null references pro_project_alpha_states (id) on delete cascade,
  primary key (milestone_id, project_alpha_id)
);
create index if not exists pro_project_milestone_targets_alpha on pro_project_milestone_targets (project_alpha_id);
create index if not exists pro_project_milestone_targets_state on pro_project_milestone_targets (project_alpha_state_id);

-- ---------- 목표 · 지표 · 측정값 ----------
create table if not exists pro_project_goals (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         text not null,
  project_id        uuid not null references pro_projects (id) on delete cascade,
  title             text not null,
  project_alpha_id  uuid references pro_project_alphas (id) on delete set null,
  milestone_id      uuid references pro_project_milestones (id) on delete set null,
  state             text not null,
  ord               int  not null,
  created_by_kind   text not null,
  created_by        uuid,
  evidence_id       uuid references pro_project_evidence (id) on delete set null,
  created_at        timestamptz not null default now(),
  closed_at         timestamptz,
  constraint pro_project_goals_state check (state in ('draft', 'active', 'achieved', 'partial', 'missed', 'dropped')),
  constraint pro_project_goals_by check (created_by_kind in ('assistant', 'person', 'interview'))
);
create index if not exists pro_project_goals_project on pro_project_goals (project_id, ord);
create index if not exists pro_project_goals_alpha on pro_project_goals (project_alpha_id);
create index if not exists pro_project_goals_milestone on pro_project_goals (milestone_id);
create index if not exists pro_project_goals_evidence on pro_project_goals (evidence_id) where evidence_id is not null;

create table if not exists pro_project_kpis (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     text not null,
  goal_id       uuid not null references pro_project_goals (id) on delete cascade,
  name          text not null,
  unit          text,
  direction     text not null,
  base_value    numeric,
  base_on       date,
  target_value  numeric,                                        -- 재는 것은 정했는데 목표값은 아직일 수 있다
  target_on     date,
  removed_at    timestamptz,                                    -- 뺀 지표. 지우지 않는다(되돌리면 이 행과 측정값이 그대로 돌아온다)
  constraint pro_project_kpis_direction check (direction in ('up', 'down'))
);
-- 목표 하나에 살아 있는 지표는 하나
create unique index if not exists pro_project_kpis_goal on pro_project_kpis (goal_id) where removed_at is null;
create index if not exists pro_project_kpis_of_goal on pro_project_kpis (goal_id);

-- 더하기만 한다. of_id: 이 행이 답하는 앞의 행 — 제안을 확인(confirmed) · 거절(rejected)하거나, 새 제안(proposed)이 앞의 제안을 갈음하거나, 확인된
-- 값을 비움(rejected). 지금 값은 가장 새 confirmed(비웠으면 없음), 기다리는 제안은 뒤의 어느 행도 가리키지 않는 proposed 다

create table if not exists pro_project_kpi_measures (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  kpi_id       uuid not null references pro_project_kpis (id) on delete cascade,
  value        numeric not null,
  measured_on  date not null,
  state        text not null,
  by_kind      text not null,
  by_user      uuid,
  evidence_id  uuid references pro_project_evidence (id) on delete set null,
  of_id        uuid references pro_project_kpi_measures (id),
  at           timestamptz not null default clock_timestamp(),
  constraint pro_project_kpi_measures_state check (state in ('proposed', 'confirmed', 'rejected')),
  constraint pro_project_kpi_measures_by check (by_kind in ('assistant', 'person'))
);
create index if not exists pro_project_kpi_measures_latest on pro_project_kpi_measures (kpi_id, at desc, id desc);
create index if not exists pro_project_kpi_measures_evidence on pro_project_kpi_measures (evidence_id) where evidence_id is not null;
-- 한 행에는 한 번만 답한다
create unique index if not exists pro_project_kpi_measures_of on pro_project_kpi_measures (of_id) where of_id is not null;

-- 판정과 측정값은 고치거나 지우지 못한다. 외래 키가 하는 두 가지만 지나간다: 부모(체크 · 지표)가 지워져 함께 지워지는 것(프로젝트를 아주 지울 때),
-- 근거가 지워져 evidence_id 가 비는 것. 어느 쪽이든 그때는 가리키던 행이 이미 없다
create or replace function public.pro_project_append_only() returns trigger language plpgsql set search_path = public as $$
declare gone boolean;
begin
  if tg_op = 'DELETE' then
    if tg_table_name = 'pro_project_check_events' then gone := not exists (select 1 from pro_project_checkpoints where id = old.checkpoint_id);
    else gone := not exists (select 1 from pro_project_kpis where id = old.kpi_id); end if;
    if gone then return old; end if;
  elsif new.evidence_id is null and old.evidence_id is not null and to_jsonb(new) - 'evidence_id' = to_jsonb(old) - 'evidence_id'
    and not exists (select 1 from pro_project_evidence where id = old.evidence_id) then
    return new;
  end if;
  raise exception '%: rows are only added (%)', tg_table_name, lower(tg_op) using errcode = '23514';
end $$;
revoke all on function public.pro_project_append_only() from public, anon, authenticated;
drop trigger if exists pro_project_check_events_append_only on pro_project_check_events;
create trigger pro_project_check_events_append_only before update or delete on pro_project_check_events
  for each row execute function public.pro_project_append_only();
drop trigger if exists pro_project_kpi_measures_append_only on pro_project_kpi_measures;
create trigger pro_project_kpi_measures_append_only before update or delete on pro_project_kpi_measures
  for each row execute function public.pro_project_append_only();

-- ---------- 이해관계자 · 쓴 스킬 ----------
create table if not exists pro_project_stakeholders (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         text not null,
  project_id        uuid not null references pro_projects (id) on delete cascade,
  role              text not null,
  name              text,                                       -- 사람이 적었을 때만
  user_id           uuid,
  is_key            boolean not null default false,
  wants             text,
  project_alpha_id  uuid references pro_project_alphas (id) on delete set null,
  removed_at        timestamptz                                 -- 뺀 사람. 지우지 않는다(되돌리면 이 행이 돌아온다)
);
create index if not exists pro_project_stakeholders_project on pro_project_stakeholders (project_id);
create index if not exists pro_project_stakeholders_alpha on pro_project_stakeholders (project_alpha_id);

create table if not exists pro_project_practices (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         text not null,
  project_id        uuid not null references pro_projects (id) on delete cascade,
  project_alpha_id  uuid references pro_project_alphas (id) on delete set null,
  skill_name        text not null,
  origin            text not null,
  source_url        text,
  source_commit     text,
  license           text,
  adopted_by        uuid,
  adopted_at        timestamptz not null default now(),
  constraint pro_project_practices_origin check (origin in ('company', 'outside'))
);
create index if not exists pro_project_practices_project on pro_project_practices (project_id);
create index if not exists pro_project_practices_alpha on pro_project_practices (project_alpha_id);

-- ---------- 프로젝트 원칙 ----------
create table if not exists pro_project_principles (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  project_id       uuid not null references pro_projects (id) on delete cascade,
  kind             text not null,
  text             text not null,
  ord              int  not null,
  pinned           boolean not null default false,
  site             text,                                        -- site · how · task 는 habit 일 때
  how              text,
  task             text,
  why              text,                                        -- why · applies_when · modified_at: 「왜」 · 「언제」 · 「고친 때」 (server/lib/habitWhy.js)
  applies_when     text,
  modified_at      timestamptz,
  by_kind          text not null,
  by_user          uuid,
  from_message_id  uuid references pro_messages (id) on delete set null,
  created_at       timestamptz not null default now(),
  removed_at       timestamptz,                                 -- 뺀 것. 지우지 않는다(되돌리기 · 「다시 넣지 않음」)
  removed_by_kind  text,
  constraint pro_project_principles_kind check (kind in ('deliverable', 'constraint', 'decision', 'habit')),
  constraint pro_project_principles_how check (how in ('approved', 'shown')),
  constraint pro_project_principles_by check (by_kind in ('assistant', 'person')),
  constraint pro_project_principles_removed_by check (removed_by_kind in ('assistant', 'person'))
);
create index if not exists pro_project_principles_project on pro_project_principles (project_id, kind, ord);
create index if not exists pro_project_principles_message on pro_project_principles (from_message_id) where from_message_id is not null;

create table if not exists pro_project_tools (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  project_id  uuid not null references pro_projects (id) on delete cascade,
  name        text not null,
  kind        text,                                             -- 목록은 server/lib/projectNote.js KINDS
  ref         text,
  how         text,
  why         text,                                             -- 원칙의 습관과 같은 세 칸
  applies_when text,
  modified_at timestamptz,
  pinned      boolean not null default false,
  ord         int not null default 0,
  removed_at  timestamptz
);
create index if not exists pro_project_tools_project on pro_project_tools (project_id, ord);

-- ---------- 바뀐 기록 — 되돌리기의 단위. JSON 은 detail 하나다(원본이 아니라 기록) ----------
create table if not exists pro_project_changes (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  project_id       uuid not null references pro_projects (id) on delete cascade,
  subject          text not null,
  kind             text not null,                               -- set · edit · propose · confirm · revert … (모듈이 정한다)
  by_kind          text not null,
  by_user          uuid,
  summary          text not null,
  from_message_id  uuid references pro_messages (id) on delete set null,
  reverts_id       uuid references pro_project_changes (id) on delete set null,
  detail           jsonb,
  legacy_row_id    uuid,                                        -- 옮겨 온 기록이면 옛 note 행의 id(옛 칩이 글을 찾는다)
  at               timestamptz not null default clock_timestamp(),
  constraint pro_project_changes_subject check (subject in ('goals', 'milestones', 'alphas', 'stakeholders', 'principles')),
  constraint pro_project_changes_by check (by_kind in ('assistant', 'person'))
);
create index if not exists pro_project_changes_latest on pro_project_changes (project_id, subject, at desc, id desc);
create unique index if not exists pro_project_changes_legacy on pro_project_changes (project_id, subject, legacy_row_id) where legacy_row_id is not null;
-- 한 기록은 한 번만 되돌린다(두 서버가 함께 눌러도)
create unique index if not exists pro_project_changes_reverts on pro_project_changes (reverts_id) where reverts_id is not null;
create index if not exists pro_project_changes_message on pro_project_changes (from_message_id) where from_message_id is not null;

-- ---------- 호출 상한 — 사람별 · 회사별로 센다. 하루 지난 행은 쓸 때 지운다 ----------
create table if not exists pro_project_call_log (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  text not null,
  user_id    uuid not null,
  kind       text not null,
  at         timestamptz not null default now(),
  constraint pro_project_call_log_kind check (kind in ('outside', 'interview', 'draft', 'skills'))
);
create index if not exists pro_project_call_log_count on pro_project_call_log (tenant_id, kind, at);

-- ---------- 계산해서 보는 것 ----------
-- 줄마다 지금 단계: 아래에서부터 이어서, 살아 있는 체크가 하나 이상이고 모두 된 단계의 수(level). 체크가 됐는지는 사람이 정한 가장 새 판정
-- (confirmed · checked · unchecked)이 말한다 — AI 의 제안(proposed · reopen_proposed)과 그 제안을 물리친 것(rejected)은 단계를 바꾸지 않는다.
create or replace view pro_project_alpha_now as
select a.tenant_id, a.project_id, a.id as project_alpha_id, n.level, n.levels, s.id as state_id, s.name as state_name
from pro_project_alphas a
cross join lateral (
  select count(*) filter (where run.ok)::int as level, count(*)::int as levels
  from (
    select bool_and(st.done) over (order by st.ord) as ok
    from (
      select ps.ord, coalesce((
        select bool_and(coalesce(ev.kind in ('confirmed', 'checked'), false))
        from pro_project_checkpoints c
        left join lateral (select e.kind from pro_project_check_events e
          where e.checkpoint_id = c.id and e.kind in ('confirmed', 'checked', 'unchecked') order by e.at desc, e.id desc limit 1) ev on true
        where c.project_alpha_state_id = ps.id and c.retired_at is null), false) as done
      from pro_project_alpha_states ps where ps.project_alpha_id = a.id
    ) st
  ) run
) n
left join lateral (
  select x.id, x.name from pro_project_alpha_states x where x.project_alpha_id = a.id and n.level > 0 order by x.ord offset greatest(n.level - 1, 0) limit 1
) s on true;
revoke all on pro_project_alpha_now from public, anon, authenticated;

-- 089 의 뷰를 같은 열 그대로 새 테이블 위에. source 의 milestone 은 옮겨 온 항목이면 옛 8자 id(이미 만든 알림이 끊기지 않게), 새 항목이면 행의 id 다.
-- 아직 옮기지 않은 프로젝트(pro_projects 행이 없거나 milestones_ready_at 이 빔)는 옛 note 행에서 읽는다 — 적용과 이관 사이에, 그리고 회사를 정하지
-- 못한 프로젝트에서도 알림이 취소되지 않는다. 프로젝트마다 둘 중 하나만 읽는다.
create or replace view pro_current_milestones as
select owner.tenant_id, t.id as project_id, i.source,
  array(select tm.user_id from pro_team_members tm
         where tm.tenant_id=owner.tenant_id and (tm.user_id=t.user_id or exists (
           select 1 from pro_project_members pm where pm.tenant_id=tm.tenant_id and pm.thread_id=t.id
             and pm.user_id=tm.user_id and pm.state='accepted')) order by tm.user_id) as people
from pro_threads t join pro_team_members owner on owner.user_id=t.user_id
join users u on u.id=t.user_id and u.tenant_id=owner.tenant_id
left join pro_projects p on p.id=t.id
cross join lateral (
  select jsonb_build_object('project',t.id,'milestone',coalesce(m.legacy_key,m.id::text),'type',m.kind,'date',to_char(m.starts_on,'YYYY-MM-DD'),
                            'end',to_char(m.ends_on,'YYYY-MM-DD'),'title',m.title) as source
  from pro_project_milestones m
  where p.milestones_ready_at is not null and m.project_id=p.id and m.tenant_id=p.tenant_id
    and m.removed_at is null and m.done_at is null and m.title <> ''
  union all
  select jsonb_build_object('project',t.id,'milestone',o->>'id','type',o->>'kind','date',o->>'date','end',o->>'end','title',o->>'title')
  from (select content->'projectMilestones'->'items' as items from pro_messages
        where thread_id=t.id and kind='note' and jsonb_typeof(content->'projectMilestones')='object'
        order by created_at desc,id desc limit 1) n
  cross join lateral jsonb_array_elements(case when jsonb_typeof(n.items)='array' then n.items else '[]' end) o
  where p.milestones_ready_at is null
    and o->>'id' ~ '^[0-9a-f]{8}$' and o->>'title' <> '' and o->>'date' ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    and o->>'done' is distinct from 'true'
) i
where t.kind='project' and coalesce(t.status,'') not in ('done','completed','cancelled')
  and (p.id is null or p.tenant_id=owner.tenant_id);
revoke all on pro_current_milestones from public, anon, authenticated;

-- ---------- 서버만 ----------
do $$
declare t text;
begin
  foreach t in array array['pro_projects', 'pro_project_backfill_issues', 'pro_methods', 'pro_alpha_defs', 'pro_alpha_state_defs', 'pro_checkpoint_defs',
    'pro_project_evidence', 'pro_project_alphas', 'pro_project_alpha_states', 'pro_project_checkpoints', 'pro_project_check_events', 'pro_project_milestones',
    'pro_project_milestone_targets', 'pro_project_goals', 'pro_project_kpis', 'pro_project_kpi_measures', 'pro_project_stakeholders', 'pro_project_practices',
    'pro_project_principles', 'pro_project_tools', 'pro_project_changes', 'pro_project_call_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
