-- 프로젝트 산출물을 폴더로 보고, 하위 폴더를 통째로 팀원에게 맡기기(2026-12-07 — 스펙 openspec/changes/project-folder-view-handover
-- specs/project-room, 설계 design.md, server/lib/projectHandovers.js). 078(pro_project_forks) 뒤에 돈다.
--   pro_project_handovers        한 행 = 프로젝트 하나에서 한 사람(맡긴 사람)이 프로젝트 폴더의 하위 폴더 하나(path)를 프로젝트의 다른 사람
--                                (받은 사람)에게 맡긴 일 하나. status: offered(맡김) → accepted(받음) · declined(거절) · cancelled(거둠).
--                                받으면 그 폴더를 맡은 작업본(pro_project_forks, scope = path — 프로젝트 전체를 읽고 그 폴더만 담는다)이 생기고 fork_id 로 잇는다 — 그 뒤의
--                                진행 · 돌려줌(병합 요청) · 반영(병합) · 되돌림(버림)은 작업본의 상태로 읽는다.
--                                parent_id: 맡은 사람이 자기 폴더 안의 하위 폴더를 다시 나눠 맡겼을 때, 나눠 준 맡기기.
--                                client_key: 화면이 「맡기기」 한 번에 붙이는 키 — 두 번 눌러도 하나.
--                                note: 맡긴 사람의 한 줄 부탁(프로젝트 안에서만 보인다 — 사건 기록에는 넣지 않는다).
--   pro_project_handover_events  맡기기의 사건 기록(덧붙이기만 한다): 누가(actor_id) · 누구에게서(from_id) · 누구에게(to_id) · 어느 폴더(path) ·
--                                언제(at) · 무엇(kind). kind: handed(맡김) · accepted(받음) · declined(거절) · cancelled(거둠) · started(진행 —
--                                작업본에 처음 담김) · requested(돌려줌 — 병합 요청) · withdrawn(요청 거둠) · returned(돌려보냄) ·
--                                conflicted(충돌) · merged(반영) · discarded(버림). 프로세스 마이닝(change project-process-preview)이 읽는다.
--                                한 맡기기의 사건 = handover_id 하나, 프로젝트의 사건 = thread_id 하나.
--   pro_project_forks.scope      작업본이 맡은 폴더(프로젝트 폴더 안의 경로, 앞뒤 / 없음). null = 프로젝트 전체(지금까지의 포크).
--   pro_project_forks.handover_id  그 작업본을 낳은 맡기기.
-- 이 테이블이 없으면 서버는 맡기기 없이 예전처럼 돈다(폴더 보기는 그대로, 「이 폴더 맡기기」가 안 보이고 맡기기 요청은 503 not_ready).
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 여러 번 돌려도 된다.

alter table pro_project_forks add column if not exists scope text;
alter table pro_project_forks add column if not exists handover_id uuid;

create table if not exists pro_project_handovers (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  thread_id    uuid not null references pro_threads(id) on delete cascade,
  path         text not null,
  from_user    uuid not null,
  to_user      uuid not null,
  note         text,
  status       text not null default 'offered',
  fork_id      uuid,
  parent_id    uuid,
  client_key   text,
  message_id   uuid,
  answered_at  timestamptz,
  answer_note  text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
alter table pro_project_handovers drop constraint if exists pro_project_handovers_status_check;
alter table pro_project_handovers add constraint pro_project_handovers_status_check
  check (status in ('offered', 'accepted', 'declined', 'cancelled'));
create index if not exists pro_project_handovers_thread on pro_project_handovers (tenant_id, thread_id, status);
create index if not exists pro_project_handovers_to on pro_project_handovers (tenant_id, to_user, status);
create unique index if not exists pro_project_handovers_fork on pro_project_handovers (fork_id) where fork_id is not null;
-- 「맡기기」 두 번 = 하나
create unique index if not exists pro_project_handovers_client_key on pro_project_handovers (thread_id, from_user, client_key) where client_key is not null;
alter table pro_project_handovers enable row level security;
revoke all on pro_project_handovers from anon;
revoke all on pro_project_handovers from authenticated;

create table if not exists pro_project_handover_events (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  thread_id    uuid not null references pro_threads(id) on delete cascade,
  handover_id  uuid not null,
  fork_id      uuid,
  kind         text not null,
  actor_id     uuid,
  from_id      uuid,
  to_id        uuid,
  path         text not null,
  at           timestamptz not null default now(),
  data         jsonb not null default '{}'::jsonb
);
alter table pro_project_handover_events drop constraint if exists pro_project_handover_events_kind_check;
alter table pro_project_handover_events add constraint pro_project_handover_events_kind_check
  check (kind in ('handed', 'accepted', 'declined', 'cancelled', 'started', 'requested', 'withdrawn', 'returned', 'conflicted', 'merged', 'discarded'));
create index if not exists pro_project_handover_events_thread on pro_project_handover_events (tenant_id, thread_id, at);
create index if not exists pro_project_handover_events_handover on pro_project_handover_events (handover_id, at);
-- 「진행」은 맡기기 하나에 한 번
create unique index if not exists pro_project_handover_events_started on pro_project_handover_events (handover_id) where kind = 'started';
alter table pro_project_handover_events enable row level security;
revoke all on pro_project_handover_events from anon;
revoke all on pro_project_handover_events from authenticated;
