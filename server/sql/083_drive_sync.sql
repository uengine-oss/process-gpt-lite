-- 프로젝트 산출물 구글 드라이브 동기화 · 아카이브(2026-12-10 — 스펙 openspec/changes/artifacts-drive-sync specs/project-drive-sync, 설계 design.md,
-- server/lib/driveSync.js).
--   pro_drive_syncs       한 행 = 동기화를 켠 프로젝트 하나(켠 사람 · 그 사람의 Google 계정 · 드라이브 폴더 · 상태 · 마지막으로 맞춘 커밋 ·
--                         임대 · 아카이브). 행 자체가 일꾼의 줄이다(집기는 for update skip locked + 임대).
--   pro_drive_sync_files  한 행 = 드라이브에 둔 파일(또는 폴더) 하나 — 경로 · 드라이브 id · Lite 가 올린 블롭 지문 · 크기 · MD5.
-- 토큰은 어디에도 두지 않는다(켠 사람의 보관함에서 쓸 때마다 꺼낸다). 프로젝트가 영구 삭제되면 행도 함께 지워진다(cascade). 드라이브 폴더는
-- 그대로 둔다.
-- 이 테이블이 없으면 서버는 동기화를 끄고 다른 기능은 그대로 돈다(주소는 503 drive_sync_unavailable).
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 여러 번 돌려도 된다.
-- (처음엔 082 로 만들었다가 handover-intent 의 082 와 겹쳐 083 으로 옮겼다 — 개발 DB 에 082 로 이미 돌렸어도 같은 테이블이라 다시 돌려도 된다)
-- 상태 어휘(state · kind · origin)는 server/lib/driveSync.js 의 상수와 같다 — server/test/driveSync.test.js 가 대조한다.

create table if not exists pro_drive_syncs (
  thread_id            uuid primary key references pro_threads(id) on delete cascade,
  tenant_id            text not null,
  by_user              uuid not null,
  google_email         text,
  google_hd            text,
  drive_folder_id      text,
  drive_folder_name    text,
  state                text not null default 'on',
  stop_code            text,
  stop_message         text,
  stopped_at           timestamptz,
  synced_commit        text,
  synced_at            timestamptz,
  checked_at           timestamptz,
  due_at               timestamptz,
  requested_at         timestamptz,
  lease_owner          text,
  lease_until          timestamptz,
  progress             jsonb not null default '{}'::jsonb,
  archive_ok           boolean not null default false,
  notice_at            timestamptz,
  postponed_at         timestamptz,
  archive_try          jsonb,
  archived_at          timestamptz,
  archived_commit      text,
  purge_at             timestamptz,
  purge_paused_at      timestamptz,
  purged_at            timestamptz,
  purge_try            jsonb,
  restored_at          timestamptz,
  restore_requested_at timestamptz,
  restore_again        jsonb,
  archive_requested_at timestamptz,
  daily_at             timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
alter table pro_drive_syncs drop constraint if exists pro_drive_syncs_state_check;
alter table pro_drive_syncs add constraint pro_drive_syncs_state_check check (state in ('on', 'stopped', 'archived'));
-- 일꾼이 회사마다 할 차례인 행을 고른다
create index if not exists pro_drive_syncs_due on pro_drive_syncs (tenant_id, state, due_at);

-- (columns added after the first draft — an install that ran an earlier copy of this file gets them here)
alter table pro_drive_syncs add column if not exists restore_again jsonb;
alter table pro_drive_syncs add column if not exists archive_requested_at timestamptz;
alter table pro_drive_syncs add column if not exists daily_at timestamptz;

create table if not exists pro_drive_sync_files (
  thread_id      uuid not null references pro_drive_syncs(thread_id) on delete cascade,
  path           text not null,
  kind           text not null default 'file',
  drive_id       text,
  blob           text,
  size           bigint,
  md5            text,
  drive_modified text,
  origin         text not null default 'lite',
  state          text not null default 'ok',
  reason         text,
  synced_at      timestamptz,
  primary key (thread_id, path)
);
alter table pro_drive_sync_files drop constraint if exists pro_drive_sync_files_kind_check;
alter table pro_drive_sync_files add constraint pro_drive_sync_files_kind_check check (kind in ('file', 'dir'));
alter table pro_drive_sync_files drop constraint if exists pro_drive_sync_files_origin_check;
alter table pro_drive_sync_files add constraint pro_drive_sync_files_origin_check check (origin in ('lite', 'drive'));
alter table pro_drive_sync_files drop constraint if exists pro_drive_sync_files_state_check;
alter table pro_drive_sync_files add constraint pro_drive_sync_files_state_check check (state in ('ok', 'drive_changed', 'too_big', 'failed'));

alter table pro_drive_syncs enable row level security;
alter table pro_drive_sync_files enable row level security;
revoke all on pro_drive_syncs from anon;
revoke all on pro_drive_syncs from authenticated;
revoke all on pro_drive_sync_files from anon;
revoke all on pro_drive_sync_files from authenticated;
