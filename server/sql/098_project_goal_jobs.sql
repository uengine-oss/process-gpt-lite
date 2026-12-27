-- 「목표 정하기」의 일거리 — 자료를 읽고 초안을 쓰는 모델 호출은 요청을 붙들지 않고 뒤에서 한다
-- (change openspec/changes/goals-draft-from-history, server/lib/projectGoalJobs.js — 086 의 쪽 읽기 일거리와 같은 방식).
--   pro_project_goal_jobs   한 행 = 일 하나: 회사 · 프로젝트 · 부탁한 주인 · 종류(start 첫 초안 · draft 확인한 것을 단계로 정리) · 상태
--                           (queued → running → done | failed) · 언어 · 받은 것(input — draft 에 사람이 확인한 것) · 지금 하는 일(progress) ·
--                           결과(result) · 실패 까닭(error) · 맡은 서버와 임대. 임대가 끝난 running 은 다른 서버가 한 번 더 집는다.
--                           프로젝트마다 살아 있는 것은 하나. 결과는 목표를 정하면 지우고, 그러지 않아도 하루 뒤 지운다.
--                           목표가 아니다: 사람이 「이대로 정하기」를 누르기 전에는 pro_project_goals 에 아무것도 쓰지 않는다.
-- 서버만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 새 서버보다 먼저 적용한다.
create table if not exists pro_project_goal_jobs (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  project_id   uuid not null references pro_threads (id) on delete cascade,
  user_id      uuid not null,
  kind         text not null,
  status       text not null default 'queued',
  lang         text not null default 'ko',
  input        jsonb not null default '{}'::jsonb,
  progress     jsonb not null default '{}'::jsonb,
  result       jsonb,
  error        text,
  worker       text,
  lease_until  timestamptz,
  attempts     integer not null default 0,
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  finished_at  timestamptz,
  constraint pro_project_goal_jobs_kind check (kind in ('start', 'draft')),
  constraint pro_project_goal_jobs_status check (status in ('queued', 'running', 'done', 'failed'))
);
create unique index if not exists pro_project_goal_jobs_live on pro_project_goal_jobs (project_id) where status in ('queued', 'running');
create index if not exists pro_project_goal_jobs_open on pro_project_goal_jobs (created_at) where status in ('queued', 'running');
create index if not exists pro_project_goal_jobs_project on pro_project_goal_jobs (project_id, created_at desc);
create index if not exists pro_project_goal_jobs_done on pro_project_goal_jobs (finished_at) where status in ('done', 'failed');

alter table pro_project_goal_jobs enable row level security;
revoke all on pro_project_goal_jobs from anon;
revoke all on pro_project_goal_jobs from authenticated;
