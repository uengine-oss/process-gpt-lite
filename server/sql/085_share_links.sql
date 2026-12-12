-- 파일 하나를 보는 바깥 링크 — 파일 메뉴의 「다른 앱으로 보내기」(2026-12-11 휴대폰 녹화 「팀원에게 공유도 있지만 이거를 그냥 카톡이나 이런 걸로
-- 공유할 수도 있잖아」 · 「로그인을 해야만 이 컨텐츠를 볼 수 있지」 — change openspec/changes/file-share-external-link, 스펙 file-share-link,
-- server/lib/shareLinks.js · routes/shareLinks.js).
--   pro_share_links       링크 하나 = 보낸 사람 × 파일 카드(pro_messages). 살아 있는 링크는 (회사, 보낸 사람, 카드)마다 하나(부분 고유 색인).
--                         만든 때 · 끝나는 때(30일) · 끈 때. 링크 값(주소의 /s/<값>)은 저장하지 않는다 — 서버가 id 와 서버만 가진 키로 만든다.
--                         카드가 지워지면 함께 지워진다. 끝나거나 꺼진 지 90일 지난 행은 서버가 지운다(열어 본 기록도 함께).
--   pro_share_link_views  링크 × 연 사람 한 행: 처음 · 마지막으로 연 때, 연 횟수, 열 때의 이름 · 주소(다른 회사 사람이어도 보낸 사람이 알아보게).
--                         보낸 사람 자신이 연 것은 넣지 않는다.
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 모두 거둔다. 더하기만 하고, 여러 번 돌려도 된다.
--   pro_profile.birth_year  링크 화면에서 받은 태어난 해(만 14세 이상일 때만). 처음 안내의 birth · onboarded_at 이 있으면 묻지 않는다.
-- 이 테이블이 없으면 「다른 앱으로 보내기」는 「지금은 링크를 만들 수 없어요」(503)로 거절된다.

create table if not exists pro_share_links (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  owner_id    uuid not null,
  message_id  uuid not null references pro_messages(id) on delete cascade,
  name        text not null default '',
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null,
  revoked_at  timestamptz
);
-- 살아 있는 링크는 보낸 사람 × 카드마다 하나(두 화면 · 두 서버가 동시에 만들어도)
create unique index if not exists pro_share_links_live on pro_share_links (tenant_id, owner_id, message_id) where revoked_at is null;
-- 보낸 사람의 한도(1분 · 살아 있는 수)
create index if not exists pro_share_links_owner on pro_share_links (tenant_id, owner_id, created_at desc);
-- 오래 끝난 링크 지우기
create index if not exists pro_share_links_ended on pro_share_links (tenant_id, (coalesce(revoked_at, expires_at)));

create table if not exists pro_share_link_views (
  link_id          uuid not null references pro_share_links(id) on delete cascade,
  viewer_id        uuid not null,
  viewer_name      text not null default '',
  viewer_email     text,
  first_opened_at  timestamptz not null default now(),
  last_opened_at   timestamptz not null default now(),
  opens            integer not null default 1,
  primary key (link_id, viewer_id)
);

-- 링크로 처음 보는 사람의 나이 확인(2026-12-11 사용자 결정): 그 파일을 보기 전에 태어난 해만 받는다(만 14세 이상 — 처음 안내와 같은 규칙).
-- 처음 안내(생년월일 · 이름)는 앱 화면을 열 때 그대로 묻는다 — 그래서 birth 가 아니라 따로 둔다. 미만이면 아무것도 남기지 않는다.
alter table pro_profile add column if not exists birth_year integer;

alter table pro_share_links enable row level security;
alter table pro_share_link_views enable row level security;
revoke all on pro_share_links from anon;
revoke all on pro_share_links from authenticated;
revoke all on pro_share_link_views from anon;
revoke all on pro_share_link_views from authenticated;
