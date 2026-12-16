-- 「프로젝트로 시작」 카드는 같은 것마다 열린 카드 하나 — 서버가 여러 대여도(change openspec/changes/arch-offer-dedupe-db · 아키텍처 점검 V-43 ·
-- 규칙 C4 「정확성에 필요한 상태는 공유 저장소에」, 스펙 chat-to-project, server/lib/chatProject.js offer).
-- 고른 파일 묶음 · 받은 메일 · 대화(「새 프로젝트로」)로 만드는 확인 카드(pro_messages kind 'project_offer')는 한 방에 열린 것(offered · making)이
-- 하나뿐이어야 한다. 예전에는 서버 메모리(filesOffering · mailOffering · moveOffering)가 「지금 쓰는 중」을 막아 서버가 둘이면 카드가 두 장
-- 생길 수 있었다. 이제 아래 부분 고유 색인 셋이 막고, 서버는 카드를 insert … on conflict do nothing 한 문장으로 넣는다(먼저 들어간 것이 카드).
--   pro_messages_offer_files_open  (방, 파일 묶음 열쇠 source.filesKey)        via 'files'
--   pro_messages_offer_mail_open   (방, 메일 카드 source.mail.actionId)         via 'mail'
--   pro_messages_offer_move_open   (방, 옮길 대화 move.conversationId)          move 가 있는 카드
-- 열쇠와 조건은 서버가 열린 카드를 찾는 질의(openOfferForFiles · openOfferForMail · openMoveOffer)와 같다. 닫힌 카드(made · declined)는 색인 밖이라
-- 몇 장이든 남는다(만든 뒤 다시 누르면 새 카드 — 지금과 같음).
--
-- 이미 겹친 열린 카드: 색인을 만들기 전에 같은 방 · 같은 열쇠의 열린 카드 가운데 하나만 남긴다. 남기는 것은 「만들기」가 돌고 있는 것(making), 없으면
-- 가장 새것(서버가 열린 카드로 돌려주던 것 — order by created_at desc). 나머지는 지우지 않고 닫는다(state 'declined' · closed 'duplicate' — 대화의
-- 기록은 그대로, 카드는 「닫은 카드」로 보임). 겹친 것이 없으면 아무것도 바꾸지 않으므로 여러 번 돌려도 된다.
-- 색인은 concurrently 없이 만든다(SQL 편집기는 한 묶음으로 돌림). 조건이 좁아 색인은 작지만, 만드는 동안 pro_messages 쓰기는 잠깐 기다린다.

update pro_messages m set content = m.content || jsonb_build_object('state', 'declined', 'making_id', null, 'closed', 'duplicate')
  from (select id, row_number() over (partition by thread_id, content->'source'->>'filesKey'
                                      order by (content->>'state' = 'making') desc, created_at desc, id desc) as n
          from pro_messages
         where kind = 'project_offer' and content->>'via' = 'files' and content->>'state' in ('offered', 'making')
           and content->'source'->>'filesKey' is not null) d
 where d.id = m.id and d.n > 1;

update pro_messages m set content = m.content || jsonb_build_object('state', 'declined', 'making_id', null, 'closed', 'duplicate')
  from (select id, row_number() over (partition by thread_id, content->'source'->'mail'->>'actionId'
                                      order by (content->>'state' = 'making') desc, created_at desc, id desc) as n
          from pro_messages
         where kind = 'project_offer' and content->>'via' = 'mail' and content->>'state' in ('offered', 'making')
           and content->'source'->'mail'->>'actionId' is not null) d
 where d.id = m.id and d.n > 1;

update pro_messages m set content = m.content || jsonb_build_object('state', 'declined', 'making_id', null, 'closed', 'duplicate')
  from (select id, row_number() over (partition by thread_id, content->'move'->>'conversationId'
                                      order by (content->>'state' = 'making') desc, created_at desc, id desc) as n
          from pro_messages
         where kind = 'project_offer' and content ? 'move' and content->>'state' in ('offered', 'making')
           and content->'move'->>'conversationId' is not null) d
 where d.id = m.id and d.n > 1;

create unique index if not exists pro_messages_offer_files_open on pro_messages (thread_id, (content->'source'->>'filesKey'))
  where kind = 'project_offer' and content->>'via' = 'files' and content->>'state' in ('offered', 'making');
create unique index if not exists pro_messages_offer_mail_open on pro_messages (thread_id, (content->'source'->'mail'->>'actionId'))
  where kind = 'project_offer' and content->>'via' = 'mail' and content->>'state' in ('offered', 'making');
create unique index if not exists pro_messages_offer_move_open on pro_messages (thread_id, (content->'move'->>'conversationId'))
  where kind = 'project_offer' and content ? 'move' and content->>'state' in ('offered', 'making');
