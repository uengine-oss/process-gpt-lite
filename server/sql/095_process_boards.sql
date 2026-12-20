-- 프로세스 보드(프로세스별 칸반 · 신청 · 카드 대화 — change process-kanban-sales-example, 설계 openspec/changes/process-kanban-sales-example/design.md,
-- 서버 server/lib/boards/*, 화면 src/views/BoardView.vue). 2026-12-20 PO: 「해당 프로세스별로 들어가서 칸반을 보고, 신청을 하고, 대화를 주고 받고」.
--   pro_boards         한 행 = Lite 프로세스 하나에 붙은 보드(예: 회사 프로세스 지도의 「영업 관리」). process_kind · process_key 가 어느 프로세스의
--                      보드인지 말한다 — map: 회사 프로세스 지도의 프로세스 키(lib/ontology), def: 등록된 프로세스 정의 id(proc_def.id — 읽기만).
--                      프로세스 하나에 열린 보드는 하나. 단계(열) · 신청 양식 · 역할 · 설정은 JSON 으로(뜻 · 검증은 서버 lib/boards/rules.js).
--                      next_no: 다음 카드 번호(한 문장으로 올려 받는다 — 여러 서버에서도 겹치지 않음). template: 채운 템플릿(sales 등).
--   pro_board_members  보드 참여자: 한 사람이 역할 여럿을 가질 수 있다(행마다 역할 하나).
--   pro_board_cards    카드 = 건 하나. stage: 단계 키, owner_id: 담당, requester_id: 신청한 사람, fields: 신청 값과 단계 칸.
--   pro_board_events   카드의 대화 · 기록(덧붙이기만 — 질문 · 승인 요청의 state 만 바뀐다). reply_to: 답 · 결정이 가리키는 질문 · 승인 요청.
--                      한 카드에 열린 승인 요청은 하나(부분 고유 색인).
-- 사건 종류 · 상태 · 행위자의 어휘는 lib/boards/rules.js 의 상수가 원본이다(이 파일의 CHECK 와 같은지 server/test/boards-rules.test.js 가 본다).
-- 서버(BFF)만 읽고 쓴다. RLS 는 켜고 정책은 두지 않으며 anon · authenticated 의 권한은 거둔다. 새 테이블만 만든다. 여러 번 돌려도 된다.

create table if not exists pro_boards (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   text not null,
  process_kind text not null check (process_kind in ('map', 'def')),
  process_key  text not null,
  name        text not null,
  description text not null default '',
  prefix      text not null default '',
  stages      jsonb not null default '[]'::jsonb,
  form        jsonb not null default '[]'::jsonb,
  roles       jsonb not null default '[]'::jsonb,
  settings    jsonb not null default '{}'::jsonb,
  guide       text not null default '',
  template    text,
  owner_id    uuid not null,
  next_no     integer not null default 1,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists pro_boards_tenant on pro_boards (tenant_id, created_at desc);
create unique index if not exists pro_boards_one_per_process on pro_boards (tenant_id, process_kind, process_key) where archived_at is null;

create table if not exists pro_board_members (
  board_id  uuid not null references pro_boards(id) on delete cascade,
  user_id   uuid not null,
  role      text not null,
  tenant_id text not null,
  added_by  uuid,
  added_at  timestamptz not null default now(),
  primary key (board_id, user_id, role)
);
create index if not exists pro_board_members_user on pro_board_members (tenant_id, user_id);

create table if not exists pro_board_cards (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    text not null,
  board_id     uuid not null references pro_boards(id) on delete cascade,
  no           integer not null,
  title        text not null,
  fields       jsonb not null default '{}'::jsonb,
  stage        text not null,
  owner_id     uuid,
  requester_id uuid not null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  stage_at     timestamptz not null default now(),
  closed_at    timestamptz,
  unique (board_id, no)
);
create index if not exists pro_board_cards_board on pro_board_cards (board_id, stage, updated_at desc);
create index if not exists pro_board_cards_owner on pro_board_cards (tenant_id, owner_id) where closed_at is null;
create index if not exists pro_board_cards_requester on pro_board_cards (tenant_id, requester_id);

create table if not exists pro_board_events (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  text not null,
  board_id   uuid not null references pro_boards(id) on delete cascade,
  card_id    uuid not null references pro_board_cards(id) on delete cascade,
  kind       text not null check (kind in ('created', 'moved', 'message', 'question', 'answer', 'approval_request', 'decision', 'assigned', 'edited')),
  actor_kind text not null default 'person' check (actor_kind in ('person', 'ai', 'system')),
  actor_id   uuid,
  body       text not null default '',
  data       jsonb not null default '{}'::jsonb,
  state      text check (state is null or state in ('open', 'answered', 'pending', 'approved', 'rejected', 'withdrawn')),
  reply_to   uuid references pro_board_events(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp()
);
-- (clock_timestamp: the events one transaction writes — a decision and the move it makes — keep the order they were written in)
alter table pro_board_events alter column created_at set default clock_timestamp();
create index if not exists pro_board_events_card on pro_board_events (card_id, created_at);
create index if not exists pro_board_events_open on pro_board_events (board_id, kind, state) where state in ('open', 'pending');
create unique index if not exists pro_board_events_one_pending on pro_board_events (card_id) where kind = 'approval_request' and state = 'pending';

alter table pro_boards enable row level security;
alter table pro_board_members enable row level security;
alter table pro_board_cards enable row level security;
alter table pro_board_events enable row level security;
revoke all on pro_boards, pro_board_members, pro_board_cards, pro_board_events from anon;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on pro_boards, pro_board_members, pro_board_cards, pro_board_events from authenticated';
  end if;
end $$;
