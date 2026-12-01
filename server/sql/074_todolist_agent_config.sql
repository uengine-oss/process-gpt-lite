-- 할 일(todolist)의 agent_config 열 — 프로세스 지도의 단계는 이 열에 「내 PC」 에이전트(local) · 대신 일한 사람(to_person) · 작업 폴더(folder)를
-- 적는다(lib/ontology/mapengine.js createItem, run.js, lib/localAgents, lib/folders/work.js, lib/mailWork.js).
-- 이 열은 ProcessGPT 의 마이그레이션(docker-infra/volumes/db/migration-cliagents.sql — cliagents 의 실행 설정)이 만든다. 그 마이그레이션을
-- 돌리지 않은 데이터베이스에서는 프로세스 지도에서 건을 시작할 때마다 단계가 만들어지지 못하고 「처리하지 못했어요」로 끝났다(2026-12-01
-- 운영: 42703 column "agent_config" of relation "todolist" does not exist — Lite #177 의 관리자 첫 줄로 확인). 그래서 Lite 도 같은 문장을
-- 들고 있는다. 같은 열 · 같은 형태(nullable jsonb)라 그 마이그레이션을 이미 돌린 곳에는 아무것도 바꾸지 않는다. 여러 번 돌려도 된다.
alter table if exists public.todolist
    add column if not exists agent_config jsonb null;
