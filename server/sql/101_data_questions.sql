-- 질문에 따라 자라는 회사 자료, 묶음 1(change data-grows-from-questions). 더하기만 하고 여러 번 돌려도 된다. 있던 행은 바꾸지 않는다.

-- 저장한 통계: 지우지 않고 치운다. 치운 때부터 30일이 지나면 뒤따라 도는 차례가 지운다(lib/sor/saved.js)
alter table pro_sor_queries add column if not exists put_away_at timestamptz;
alter table pro_sor_queries add column if not exists put_away_by uuid;                    -- 비면 사람이 아니라 저절로 치운 것
-- 저장소에서 2.5초를 넘긴 때, 최근 10번까지: [{"at": …, "ms": …}] (미리 셈해 둘 기준에 닿았는지 — design D5)
alter table pro_sor_queries add column if not exists slow jsonb not null default '[]';
-- 원본(건 · 단계)만 보는 정의에는 회사 자료의 연결이 없다
alter table pro_sor_queries alter column connection_id drop not null;
create index if not exists pro_sor_queries_away on pro_sor_queries (put_away_at) where put_away_at is not null;

-- 물은 말과 그때의 계획. 물은 사람만 다시 보고 지운다(관리자도 아니다). 90일이 지나면 지운다. 답의 숫자는 두지 않는다
create table if not exists pro_sor_questions (
  id         uuid primary key default gen_random_uuid(),
  tenant_id  text not null,
  user_id    uuid not null,
  said       text not null,
  scope      jsonb not null default '{"kind": "all"}',
  connection_id uuid references pro_sor_connections(id) on delete set null,
  plan       jsonb,                                 -- 비면 숫자로 답하지 못한 물음
  source     text,                                  -- table | step | state | outside
  whole      boolean,                               -- 다 셌는가
  store_ms   int,                                   -- 저장소에서 센 시간
  wait_ms    int,                                   -- 자리를 기다린 시간
  model_ms   int,
  model_calls int,
  missing_op text,                                  -- 모자란 연산의 종류(정해진 말: calc.js NEEDS). 물은 말은 넣지 않는다
  created_at timestamptz not null default now()
);
create index if not exists pro_sor_questions_mine on pro_sor_questions (tenant_id, user_id, created_at desc);
create index if not exists pro_sor_questions_old on pro_sor_questions (created_at);

-- 프로세스마다 물어볼 만한 것. 정의의 지문(fp)이 달라질 때만 다시 만든다
create table if not exists pro_sor_hints (
  tenant_id  text not null,
  proc_kind  text not null check (proc_kind in ('def', 'map')),
  proc_key   text not null,
  fp         text not null,
  asks       jsonb not null default '[]',           -- ["단계별로 몇 건이야", …] 넷까지
  made_at    timestamptz not null default now(),
  primary key (tenant_id, proc_kind, proc_key)
);

-- 단계의 칸에 적힌 글을 수 · 날짜 · 때 · 예/아니오로 읽기: 회사 자료에 넣을 때와 같은 규칙(lib/sor/types.js valueOf). 읽을 수 없으면 null
create or replace function pro_sor_as_number(v text) returns numeric language plpgsql immutable parallel safe set search_path = pg_catalog, pg_temp as $f$
declare s text := regexp_replace(regexp_replace(regexp_replace(normalize(v, nfkc), '[,\s]', '', 'g'), '^([+-]?)[₩$€¥]', '\1'), '원$', '');
begin if s ~ '^[+-]?[0-9]+([.][0-9]+)?$' then return s::numeric; end if; return null; end $f$;
create or replace function pro_sor_as_date(v text) returns date language plpgsql immutable parallel safe set search_path = pg_catalog, pg_temp as $f$
declare m text[] := regexp_match(btrim(v), '^([0-9]{4})[-./]\s?([0-9]{1,2})[-./]\s?([0-9]{1,2})[.]?$'); y int; o int; d int;
begin
  if m is null then m := regexp_match(btrim(v), '^([0-9]{4})-([0-9]{2})-([0-9]{2})T[0-9]{2}:'); end if;
  if m is null then return null; end if;
  y := m[1]; o := m[2]; d := m[3];
  if y < 1 or o not between 1 and 12 or d < 1 or d > extract(day from make_date(y, o, 1) + interval '1 month - 1 day') then return null; end if;
  return make_date(y, o, d);
end $f$;
create or replace function pro_sor_as_time(v text) returns timestamptz language plpgsql stable parallel safe set search_path = pg_catalog, pg_temp as $f$
declare s text := btrim(v); m text[]; d date;
begin
  if s !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T' then d := public.pro_sor_as_date(s); if d is not null then return d::timestamp at time zone 'Asia/Seoul'; end if; end if;
  m := regexp_match(s, '^([0-9]{4}-[0-9]{2}-[0-9]{2})[ T]([01][0-9]|2[0-3]):([0-5][0-9])(:[0-5][0-9]([.][0-9]+)?)?\s*(Z|[+-](0[0-9]|1[0-4]):?[0-5][0-9])?$');
  if m is null or public.pro_sor_as_date(m[1]) is null then return null; end if;
  if m[6] is not null then return s::timestamptz; end if;
  return s::timestamp at time zone 'Asia/Seoul';
end $f$;
create or replace function pro_sor_as_bool(v text) returns boolean language sql immutable parallel safe set search_path = pg_catalog, pg_temp as $f$
  select case when lower(btrim(v)) = any (array['true','1','y','yes','예','o','참']) then true when lower(btrim(v)) = any (array['false','0','n','no','아니오','아니요','x','거짓']) then false end $f$;
revoke all on function pro_sor_as_number(text), pro_sor_as_date(text), pro_sor_as_time(text), pro_sor_as_bool(text) from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['pro_sor_questions', 'pro_sor_hints'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon', t);
    execute format('revoke all on %I from authenticated', t);
  end loop;
end $$;
