-- 첨부 영상 읽기 일거리 — 앱 서버는 일거리를 넣고 기다리며, 작업 파드가 집어 가 말을 받아쓰고 장면을 골라 회사 모델에게 묻는다
-- (change openspec/changes/video-attachment-upload, server/lib/videoReadJobs.js · server/workers/pdfPages.js — 그림 PDF 쪽 읽기(086)와 같은 방식).
--   pro_video_read_jobs   한 행 = 읽기 하나: 회사 · 사람 · 영상(올린 id · 저장소 열쇠 · 이름) · 언어 · 상태(queued → running → done | failed) ·
--                         지금 하는 일 한 줄(stage — 화면의 진행 줄) · 집어 간 작업자 · 임대 끝 · 시도 수 · 결과 · 실패 까닭(사람에게 보일 말).
--                         영상 자체는 비공개 저장소에 있고 여기에는 두지 않는다. 끝난 행은 30분 뒤 지운다.
-- 서버(BFF · 작업 파드)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 이 테이블이 없으면 앱 서버가 직접 읽는다(한 사람 하나 · 서버 하나에 둘까지).

create table if not exists pro_video_read_jobs (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  user_id      uuid not null,
  job_key      text not null,
  status       text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  source       jsonb not null,
  lang         text not null default 'ko',
  stage        text,
  worker       text,
  lease_until  timestamptz,
  attempts     integer not null default 0,
  result       jsonb,
  error        jsonb,
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  finished_at  timestamptz
);
-- 같은 영상은 살아 있는 일거리 하나(두 화면 · 두 서버가 동시에 넣어도)
create unique index if not exists pro_video_read_jobs_live on pro_video_read_jobs (tenant_id, job_key) where status in ('queued', 'running');
-- 집을 차례 · KEDA 가 세는 것(queued · running)
create index if not exists pro_video_read_jobs_open on pro_video_read_jobs (status, created_at) where status in ('queued', 'running');
create index if not exists pro_video_read_jobs_who on pro_video_read_jobs (tenant_id, user_id, status);
create index if not exists pro_video_read_jobs_done on pro_video_read_jobs (finished_at) where status in ('done', 'failed');

alter table pro_video_read_jobs enable row level security;
revoke all on pro_video_read_jobs from anon;
revoke all on pro_video_read_jobs from authenticated;
