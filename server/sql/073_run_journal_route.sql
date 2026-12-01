-- 작업 기록(072)의 출처에 route 를 더한다 — 프로세스 지도 경로가 뜻밖의 오류로 「처리하지 못했어요」라고 답한 일(server/lib/routeErrors.js,
-- 2026-12-01 운영: 보안사업부 시연 건 시작이 까닭 없이 실패). 072 를 이미 돌린 곳(파일 이름으로 한 번만 돌린다 — install/db/migrate.sh ·
-- prod-sql.sh)에도 닿게 따로 둔다. 072 의 열 제약은 이름이 저절로 pro_run_journal_source_check 다 — 지우고 새 목록으로 다시 만든다.
-- 여러 번 돌려도 된다. 072 를 아직 안 돌린 곳에서는 아무것도 하지 않는다(072 가 새 목록으로 만든다). 새 제약은 먼저 not valid 로
-- 걸고(테이블을 훑지 않아 잠금이 짧다) 따로 확인한다(확인은 쓰기를 막지 않는다).
alter table if exists pro_run_journal drop constraint if exists pro_run_journal_source_check;
alter table if exists pro_run_journal add constraint pro_run_journal_source_check check (source in ('browser', 'agent', 'mcp', 'pc', 'route')) not valid;
alter table if exists pro_run_journal validate constraint pro_run_journal_source_check;
