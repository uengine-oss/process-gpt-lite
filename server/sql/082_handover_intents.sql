-- 넘겨받은 일의 「이렇게 할까요?」 카드(2026-12-10 — 스펙 openspec/changes/handover-intent-next-steps specs/handover-intent, 설계 design.md,
-- server/lib/handoverIntent.js).
--   1:1 대화방(메모와 함께 받은 공유)과 공유 폴더 변형의 인계 방에서, 카드는 팀 어시스트 제안 행(pro_room_suggestions)에 work 'Handover' 로
--   저장된다. 받는 사람 · 상태 · 먼저 누른 한 번 · 받는 사람 계정의 실행은 그 행의 것을 그대로 쓰고, 해석(넘긴 곳 · 준 사람 · 알아들은 것 ·
--   단계 · 확신 · 물어볼 것 · 물어봤는지 · 고쳤는지 · 원장 id)만 이 열에 둔다. 준 사람의 글 원문은 넣지 않는다.
--   이 열이 없으면 서버는 공유 · 인계 카드를 띄우지 않고, 팀 어시스트가 예전처럼 공유 메모를 읽는다(5분 뒤 다시 본다).
--   프로젝트 하위 방의 카드는 방 메시지(pro_messages kind 'intent')라 이 SQL 이 필요 없다.
-- 서버(BFF)만 쓴다(행의 RLS · 권한은 SQL 014 그대로). 여러 번 돌려도 된다.

alter table pro_room_suggestions add column if not exists intent jsonb;
