-- 그림으로 된 PDF 의 쪽 읽기 일거리 — 앱 서버는 일거리를 넣고 기다리며, 작업 파드가 집어 가 쪽을 그리고 회사 모델이 쪽마다 글로 옮긴다
-- (change openspec/changes/agent-ocr-transcribe, 사용자 결정 2026-12-12 「작업 파드로 — 상태는 공유 저장소, 무거운 일은 KEDA 작업 파드 + 웜 풀, 임대」,
-- server/lib/pdfPageJobs.js · server/workers/pdfPages.js).
--   pro_pdf_page_jobs   한 행 = 읽기 하나: 회사 · 사람 · 같은 읽기를 가리는 열쇠(사람 · 파일 내용 · 쪽 범위의 해시) · 상태
--                       (queued → running → done | failed) · 전체 쪽 수 · 고른 쪽 · 까닭(모델에게 주는 한 줄) · 언어 ·
--                       PDF 사본의 비공개 저장소 열쇠(jobs/pdf-pages/<회사>/<id>.pdf — 끝나면 지움) · 집어 간 작업 파드 · 임대 끝 ·
--                       시도 수 · 결과(쪽 글 · 읽은 쪽 · 못 읽은 쪽 · 나머지) · 실패 까닭.
--                       작업 파드는 for update skip locked 로 집고(임대 90초, 일하는 동안 30초마다 늘림), 임대가 끝난 running 은 한 번 더
--                       집는다. 끝난 행은 PRO_PDF_PAGES_KEEP_MINUTES(30) 뒤 지운다 — 그 사이 같은 읽기는 결과를 다시 쓴다.
-- 서버(BFF · 작업 파드)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
-- 이 테이블이 없으면 그림 PDF 는 예전처럼 「글을 찾지 못했어요」로 답한다(쪽 읽기 없음).

create table if not exists pro_pdf_page_jobs (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  user_id      uuid not null,
  job_key      text not null,
  status       text not null default 'queued' check (status in ('queued', 'running', 'done', 'failed')),
  total        integer not null,
  pages        text not null default '',
  why          text not null default '',
  lang         text not null default 'ko',
  object_key   text,
  worker       text,
  lease_until  timestamptz,
  attempts     integer not null default 0,
  result       jsonb,
  error        text,
  created_at   timestamptz not null default now(),
  started_at   timestamptz,
  finished_at  timestamptz
);
-- 같은 읽기(사람 · 내용 · 쪽)는 살아 있는 것 하나(두 화면 · 두 서버가 동시에 넣어도)
create unique index if not exists pro_pdf_page_jobs_live on pro_pdf_page_jobs (tenant_id, job_key) where status in ('queued', 'running');
-- 작업 파드가 집을 차례 · KEDA 가 세는 것(queued · running)
create index if not exists pro_pdf_page_jobs_open on pro_pdf_page_jobs (status, created_at) where status in ('queued', 'running');
-- 사람별 · 회사별 상한과 끝난 행 지우기
create index if not exists pro_pdf_page_jobs_who on pro_pdf_page_jobs (tenant_id, user_id, status);
create index if not exists pro_pdf_page_jobs_done on pro_pdf_page_jobs (finished_at) where status in ('done', 'failed');

alter table pro_pdf_page_jobs enable row level security;
revoke all on pro_pdf_page_jobs from anon;
revoke all on pro_pdf_page_jobs from authenticated;
