-- 자리 비움 대신 답(2026-12-10 — 스펙 openspec/changes/away-auto-reply specs/away-auto-reply, 설계 design.md, server/lib/awayReply/).
--   pro_away_modes    사람마다 한 행: 켜짐 · 회차(켤 때마다 새 uuid) · 기간 · 허락 프로젝트 · 허락/금지 주제(사람이 쓴 자연어) · 메모 ·
--                     카드를 보낸 회차(noticed_session — 회차마다 홈 카드 하나: 이 값을 바꾸는 갱신이 성공한 쪽만 카드를 쓴다).
--   pro_away_replies  대신 답을 처리한 메시지마다 한 행. (tenant_id, chat_uuid) 유일 — 서버 여러 대 · 두 길(보내기 요청 · 방 이벤트)이
--                     같은 메시지를 보아도 행을 넣은 쪽만 일한다. 질문 · 방에 쓴 글 · 판정(결정 · 확신 · 근거) · 쓴 조각의 출처 id ·
--                     넘김 까닭 · 결정 원장 id · 정정. 주인만 읽는다(서버가 확인). 만든 지 90일 지난 행은 서버가 지운다.
-- 이 테이블이 없으면 서버는 기능을 끈 채로 돈다(설정 화면 「곧 쓸 수 있어요」, 대신 답 없음) — 1분 뒤 다시 본다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 여러 번 돌려도 된다.

create table if not exists pro_away_modes (
  tenant_id        text not null,
  user_id          uuid not null,
  is_on            boolean not null default false,
  session          uuid,
  starts_at        timestamptz,
  ends_at          timestamptz,
  projects         jsonb not null default '[]'::jsonb,
  allow_topics     text not null default '',
  never_topics     text not null default '',
  note             text not null default '',
  noticed_session  uuid,
  updated_at       timestamptz not null default now(),
  primary key (tenant_id, user_id)
);

create table if not exists pro_away_replies (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        text not null,
  owner_id         uuid not null,
  session          uuid not null,
  room_id          text not null,
  chat_uuid        text not null,
  asker_id         uuid not null,
  question         text not null default '',
  state            text not null default 'pending',
  posted           boolean not null default false,
  reply            text,
  reply_uuid       text,
  judge            jsonb,
  used             jsonb not null default '[]'::jsonb,
  why              text,
  policy_decision  uuid,
  ms               integer,
  created_at       timestamptz not null default now(),
  done_at          timestamptz,
  corrected_at     timestamptz,
  correction_uuid  text
);
alter table pro_away_replies drop constraint if exists pro_away_replies_state_check;
alter table pro_away_replies add constraint pro_away_replies_state_check
  check (state in ('pending', 'answered', 'partial', 'handoff', 'none', 'blocked', 'failed'));
-- 한 메시지에 한 번
create unique index if not exists pro_away_replies_message on pro_away_replies (tenant_id, chat_uuid);
-- 주인의 회차 목록 · 카드 · 상한(주인)
create index if not exists pro_away_replies_owner on pro_away_replies (tenant_id, owner_id, session, created_at desc);
-- 넘김 조용한 시간 · 상한(묻는 사람)
create index if not exists pro_away_replies_asker on pro_away_replies (tenant_id, asker_id, created_at desc);
-- 상한(회사)
create index if not exists pro_away_replies_tenant on pro_away_replies (tenant_id, created_at desc);

alter table pro_away_modes enable row level security;
alter table pro_away_replies enable row level security;
revoke all on pro_away_modes from anon;
revoke all on pro_away_modes from authenticated;
revoke all on pro_away_replies from anon;
revoke all on pro_away_replies from authenticated;
