-- 지우기 승인 기억(사람 × 회사 × 사이트 × 지우기): 에이전트가 시작한 브라우저 작업의 승인 카드에서 「다음부터 묻지 않기」를 둔 채 승인한 지우기를
-- 그 사람의 채팅 · 프로젝트 작업에서 다시 묻지 않는다(lib/browserAllows.js, spec agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」,
-- 2026-12-10 D-1210-01). 항목: [{tenant, host, cls, line, at, by, task}] — 회사 · 사이트마다 가장 새로운 여섯 줄. 설정 › 계정 › 「지우기 승인 기억」에서 거둔다.
-- 예약의 기억은 이 열이 아니라 예약 행의 동의(state.login.allow)에 있다. 이 열이 없으면 같은 작업 안에서만 기억하고 목록은 비어 있다.
-- Idempotent: safe to run again.

alter table pro_profile add column if not exists browser_allows jsonb;
