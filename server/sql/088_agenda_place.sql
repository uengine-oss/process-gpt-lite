-- 길 안내(2026-12-17 — 스펙 openspec/changes/android-context-app-links specs/context-app-links, 설계 design.md, server/lib/agenda/place.js).
--   pro_agenda_items.place_nav  약속마다 한 칸(jsonb): 장소 글이 「찾아 갈 곳 · 가는 곳 없음 · 어디인지 모름」 가운데 무엇인지 판정 모델이 매긴
--                               결과(judged — 판단한 장소 글 · 결과 · 확률 · 모델), 판단을 맡은 서버의 표시(judging), 받지 못한 판단의 다시
--                               묻기(retry), 사람마다 「이 곳으로 안내」 · 「안내할 곳 없어요」 답(people — 답한 때의 장소 글과 함께).
-- 서버는 이 칸의 키 하나씩만 고쳐 쓴다(판단이 답을, 답이 판단을 지우지 않음). 약속을 지우면 함께 지워진다.
-- 이 열이 없으면 서버는 「길 안내」를 늘 묻는 단추로만 두고(판단 · 답 저장 없음) 경고를 한 번 남긴다 — 10분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다(067 의 pro_agenda_items 권한 그대로). 여러 번 돌려도 된다.

alter table pro_agenda_items add column if not exists place_nav jsonb not null default '{}'::jsonb;
