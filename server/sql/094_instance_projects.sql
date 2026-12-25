-- 프로세스 건(인스턴스) ↔ 프로젝트 (change openspec/changes/process-board-first-workitem-view, server/lib/boards/projects.js).
--   pro_instance_projects   한 행 = 프로세스 건 하나가 매달린 Lite 프로젝트(pro_threads kind='project') 하나. 건은 프로젝트가 아니고 프로젝트는
--                           건의 묶음이다(2026-11-18 결정 「프로세스 인스턴스는 프로젝트가 아니다」) — 건 하나는 프로젝트 하나에만 매달린다.
--                           how: 'started' = 그 프로젝트 안에서 시작함(대화의 프로세스 카드 · 프로젝트로 거른 보드의 「＋ 신청」), 'manual' = 업무
--                           화면에서 사람이 묶음. 프로세스 엔진의 bpm_proc_inst.project_id(Classic 의 프로젝트)와는 다른 것이라 그 열은 건드리지 않는다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 이 테이블이 없으면 보드 · 업무 화면은 프로젝트 없이 그대로 보이고(거르기 · 묶기만 「준비 중」), 아무것도 실패하지 않는다.

create table if not exists pro_instance_projects (
  tenant_id     text not null,
  proc_inst_id  text not null,
  thread_id     uuid not null references pro_threads(id) on delete cascade,
  linked_by     uuid,
  how           text not null default 'manual',
  linked_at     timestamptz not null default now(),
  primary key (tenant_id, proc_inst_id)
);
alter table pro_instance_projects drop constraint if exists pro_instance_projects_how;
alter table pro_instance_projects add constraint pro_instance_projects_how check (how in ('started', 'manual'));
create index if not exists pro_instance_projects_thread on pro_instance_projects (tenant_id, thread_id);

alter table pro_instance_projects enable row level security;
revoke all on pro_instance_projects from anon;
revoke all on pro_instance_projects from authenticated;
