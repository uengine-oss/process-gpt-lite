-- 레인(역할)마다 에이전트 우선순위 · 템플릿 폴더(lib/ontology/lanes.js, 계약 lib/ontology/contracts.md — 녹화 rec-1815 2026-11-29 「스윔레인에
-- 대해서 해당 에이전트가 곧바로 사용되는 걸로 … 템플릿 폴더를 설정할 수도 있고 … 우선순위를 정할 수 있고」). 프로세스 지도의 BPMN 보기 ·
-- 단계 패널 · 「운영 › 역할」의 레인 시트에서 관리자가 정한다.
-- 이력 테이블(047 pro_edge_conditions 처럼): 저장할 때마다 한 행 — (tenant, proc_key, role)마다 가장 늦은 행이 지금 설정이다. 지우기는 빈 설정
-- 한 행(cleared). proc_key '*' = 회사 기본(모든 프로세스에서 그 역할), role '*' = 프로세스 전체(템플릿 폴더만 쓴다).
-- 건은 시작할 때 그때의 설정을 고정한다(070 pro_po_cases.lanes) — 바꾸면 새 건부터.
--   agents  — 우선순위 순서의 목록: local:claude-code · local:codex · local:openhands(담당자 컴퓨터의 CLI) · onto(업무 에이전트) ·
--             deepagents · cliagents(서버 에이전트 — 맨 앞에는 둘 수 없다, 2순위부터)
--   mode    — person(사람) · draft(AI 초안 먼저) · complete(AI 끝까지)
--   wait_minutes — 앞 순위를 못 쓸 때: 비면 다음 순위로 바로, n 이면 n 분 기다린 뒤 다음 순위
--   folders — [{folderId, label}] 템플릿 폴더(건 작업 폴더에 읽기 전용 참조로 붙고, 데스크톱 CLI 에는 읽기만 하는 git 주소로 간다)
-- 새 테이블 하나와 pro_local_jobs 의 열 하나 — 기존 공용 테이블은 고치지 않는다. 여러 번 돌려도 된다. RLS 는 켜고 정책은 두지 않는다(서버만 읽고 쓴다).

create table if not exists pro_lane_agents (
  id           bigserial primary key,
  tenant_id    text not null,
  proc_key     text not null,                                      -- 프로세스 key, '*' = 회사 기본
  role         text not null,                                      -- 역할 이름, '*' = 프로세스 전체
  mode         text check (mode in ('person', 'draft', 'complete')),
  agents       jsonb not null default '[]'::jsonb,
  wait_minutes integer check (wait_minutes is null or wait_minutes > 0),
  folders      jsonb not null default '[]'::jsonb,
  cleared      boolean not null default false,                     -- 이 행으로 설정을 비움
  reason       text,
  by_user      text,
  at           timestamptz not null default now()
);
create index if not exists pro_lane_agents_lane on pro_lane_agents (tenant_id, proc_key, role, at desc);
alter table pro_lane_agents enable row level security;

-- 데스크톱 작업이 받은 템플릿 폴더 [{folderId, label}] — 그 작업의 토큰은 이 폴더들만 읽을 수 있다(lib/localAgents/devices.js gitAccess, 쓰기 없음)
alter table pro_local_jobs add column if not exists sent_templates jsonb not null default '[]'::jsonb;
