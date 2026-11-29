-- 건이 시작될 때의 레인 설정(069 pro_lane_agents)을 그 건에 고정한다(lib/ontology/lanes.js freezeLanes) — 레인 설정을 바꾸면 새 건부터
-- 걸리고, 진행 중인 건은 고정한 것을 그대로 쓴다. 비어 있으면(이 열이 생기기 전에 시작한 건) 레인 설정 없이 지금처럼 돈다.
--   lanes = {at, processFolders:[{folderId, label}], roles:{<역할>: {mode, agents, waitMinutes, folders, from}}}
-- 기존 테이블에 열 하나만 더한다. 여러 번 돌려도 된다.

alter table pro_po_cases add column if not exists lanes jsonb;
