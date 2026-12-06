-- 프로젝트 방에서 포크하기(2026-12-06 — 스펙 openspec/changes/project-fork-thread specs/project-room, 설계 design.md, server/lib/projectForks.js).
--   pro_project_forks  한 행 = 프로젝트(pro_threads kind='project') 하나에서 한 사람이 「포크하기」로 만든 작업본 하나.
--                      작업본은 프로젝트 폴더의 변형(pro_folder_variations, source.fork = 이 행의 id)이고, 하위 방은 그 프로젝트의 주제
--                      (context_threads, kind 'fork', conversation_id = conv)다. 셋이 한 쌍이다.
--                      status: working(작업 중) → requested(병합 요청) → merging(병합 중) → merged(병합됨), 옆길 conflicted(충돌) ·
--                      discarded(버림). 상태는 조건부 갱신 한 문장으로만 바꾼다 — 동시에 온 요청은 하나만 통과한다.
--                      from_message_id: 포크한 지점(그 메시지까지의 본 방 대화를 하위 방의 첫 턴에 자료로 준다). null = 방 메뉴에서 포크.
--                      client_key: 화면이 「만들기」 한 번에 붙이는 키 — 두 번 눌러도 한 쌍.
--                      requested_commit: 병합 요청 때의 작업본 커밋 — 병합은 이 커밋이 그대로일 때만 한다.
--                      integration_id: 병합에 쓴 일괄 반영 기록(pro_folder_integrations) — 서버가 병합 중에 멈추면 이 기록으로 이어 가거나 그만둔다.
--                      tenant_id: 만든 회사(요청의 테넌트). 서버는 읽고 쓸 때마다 이 회사의 행만 본다.
-- 이 테이블이 없으면 서버는 포크 없이 예전처럼 돈다(「포크하기」 · 「작업본」 막대가 안 보이고, 포크 요청은 503 not_ready) — 1분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 여러 번 돌려도 된다.

create table if not exists pro_project_forks (
  id                uuid primary key default gen_random_uuid(),
  tenant_id         text not null,
  thread_id         uuid not null references pro_threads(id) on delete cascade,
  conv              text not null,
  variation_id      uuid,
  user_id           uuid not null,
  from_message_id   uuid,
  title             text not null default '',
  client_key        text,
  status            text not null default 'working',
  requested_commit  text,
  requested_at      timestamptz,
  request_note      text,
  request_message_id uuid,
  merged_by         uuid,
  merged_at         timestamptz,
  integration_id    uuid,
  returned_note     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
alter table pro_project_forks drop constraint if exists pro_project_forks_status_check;
alter table pro_project_forks add constraint pro_project_forks_status_check
  check (status in ('working', 'requested', 'merging', 'merged', 'conflicted', 'discarded'));
-- 한 프로젝트의 작업본(목록 · 상한)
create index if not exists pro_project_forks_thread on pro_project_forks (thread_id, status);
-- 한 사람의 열린 작업본(사람당 상한)
create index if not exists pro_project_forks_person on pro_project_forks (tenant_id, thread_id, user_id, status);
-- 작업본(변형) 하나에 포크 하나, 하위 방(주제) 하나에 포크 하나
create unique index if not exists pro_project_forks_variation on pro_project_forks (variation_id) where variation_id is not null;
create unique index if not exists pro_project_forks_conv on pro_project_forks (tenant_id, thread_id, conv);
-- 「만들기」 두 번 = 한 쌍
create unique index if not exists pro_project_forks_client_key on pro_project_forks (thread_id, user_id, client_key) where client_key is not null;
alter table pro_project_forks enable row level security;
revoke all on pro_project_forks from anon;
revoke all on pro_project_forks from authenticated;
