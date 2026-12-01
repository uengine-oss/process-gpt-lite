-- 작업 기록(포스트모템용, 2026-12-01 사용자 휴대폰 화면 「너무 오래걸려.. 브라우저 파드 용량 문제인가 브라우저 반응이 없는데... 어떤 상황인지
-- 체크해봐. 시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」 — 스펙 openspec/specs/run-journal, server/lib/runJournal.js).
-- 그때까지 브라우저 작업 · 에이전트 턴의 경과는 서버 표준 출력과 메모리에만 있었다(파드가 다시 뜨면 사라지고, 운영에서는 읽을 수 없다).
--   pro_run_journal  한 행 = 한 일. source: browser(브라우저 작업 — 시작 · 동작마다 걸린 시간 · 멈춤 · 묻기와 답 · PC 연결 · 끝) ·
--                    agent(에이전트 턴 — 시작 · 넘긴 로그인 토큰의 남은 시간 · 도구 호출과 결과 · 끝) · mcp(에이전트가 부른 Lite 도구 ·
--                    401) · pc(사람 PC 의 데스크톱 앱이 알린 것) · route(경로의 뜻밖의 오류 — 오류 코드와 첫 줄). kind: 그 일의 이름, data: 짧은 값들(주소는 로그인 토큰 · 서명을 가린 것,
--                    입력한 값 · 비밀번호 · 페이지 글은 넣지 않는다). task_id: 브라우저 작업(카드) id, conv: 에이전트 대화 id.
--                    보관 기간이 지난 행은 서버가 하루에 한 번 지운다(PRO_RUN_JOURNAL_DAYS, 기본 14일).
-- 서버(BFF)만 읽고 쓴다(기록의 주인만 GET /api/journal 로 읽는다). RLS 는 켜고 정책은 두지 않는다. anon 은 아무것도 못 본다.
-- 더하기만 한다. 여러 번 돌려도 된다.

create table if not exists pro_run_journal (
  id         bigserial primary key,
  tenant_id  text not null,
  user_id    text not null,
  thread_id  text,
  task_id    text,
  conv       text,
  source     text not null,
  kind       text not null,
  data       jsonb not null default '{}'::jsonb,
  at         timestamptz not null default now()
);
create index if not exists pro_run_journal_user on pro_run_journal (tenant_id, user_id, at desc);
create index if not exists pro_run_journal_task on pro_run_journal (tenant_id, task_id, at) where task_id is not null;
create index if not exists pro_run_journal_thread on pro_run_journal (tenant_id, thread_id, at) where thread_id is not null;
create index if not exists pro_run_journal_at on pro_run_journal (at);
-- (?thread= also reads the gateway's rows of the conversations the thread's turns went to)
create index if not exists pro_run_journal_conv on pro_run_journal (tenant_id, user_id, conv) where conv is not null;
-- source: browser · agent · mcp · pc · route(경로가 「처리하지 못했어요」로 답한 뜻밖의 오류 — lib/routeErrors.js). 이름 붙은 제약으로 두어
-- 다시 돌리면 지금 목록으로 바뀐다(먼저 돌린 곳에도).
alter table pro_run_journal drop constraint if exists pro_run_journal_source_check;
alter table pro_run_journal add constraint pro_run_journal_source_check check (source in ('browser', 'agent', 'mcp', 'pc', 'route'));
alter table pro_run_journal enable row level security;
revoke all on pro_run_journal from anon;
