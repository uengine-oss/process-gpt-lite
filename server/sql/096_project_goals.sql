-- 프로젝트 목표 (change project-goals-alignment, server/lib/projectGoals.js). 새 테이블은 없다 — 목표는 방의 메시지 행(kind note,
-- content.projectGoals)이고, 가장 새 행이 지금 것이다. 그 행을 빨리 찾는 부분 인덱스 하나뿐이다(마일스톤의 pro_latest_milestones 와 같은 모양).
-- 더하기만 하고 여러 번 돌려도 된다. 이 인덱스가 없어도 기능은 그대로 돈다(느릴 수 있을 뿐).
create index if not exists pro_latest_goals on pro_messages(thread_id, created_at desc, id desc)
  where kind='note' and jsonb_typeof(content->'projectGoals')='object';
