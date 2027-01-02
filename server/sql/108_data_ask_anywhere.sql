-- 어디서나 회사 자료를 묻고 말로 바로잡기(change data-ask-anywhere). 더하기만 하고 여러 번 돌려도 된다. 있던 행 가운데 바꾸는 것은 갈 곳을 묻던 「확인할 것」을 닫는 것뿐이다(맨 끝).

-- 원본 읽기의 줄 서기(lib/sor/reading.js): 물음 하나가 일감 하나다. 물음을 지우면 읽기도 멈춘다(행이 없으면 차례가 끝난다)
--   wait 줄 서 있음 · run 읽는 중 · done 다 읽음 · stopped 사람이 멈춤 · failed 끝까지 읽지 못함
alter table pro_sor_questions add column if not exists read_state   text;
alter table pro_sor_questions add column if not exists read_key     text;         -- 사람 · 범위 · 읽을 것의 지문. 같은 물음은 읽던 것을 이어 받는다
alter table pro_sor_questions add column if not exists read_how     jsonb;        -- 무엇을 읽어 무엇을 정하나(칸의 id 와 정할 값의 이름 · 보기)
alter table pro_sor_questions add column if not exists read_total   int;
alter table pro_sor_questions add column if not exists read_done    int;
alter table pro_sor_questions add column if not exists read_values  jsonb;        -- 건마다 정한 값과 근거가 된 단계. 하루 뒤 비운다
alter table pro_sor_questions add column if not exists read_result  jsonb;        -- 물은 사람이 이어 받을 답. 하루 뒤 비운다
alter table pro_sor_questions add column if not exists read_why     text;
alter table pro_sor_questions add column if not exists read_tokens  int;
alter table pro_sor_questions add column if not exists read_by      text;         -- 읽는 서버
alter table pro_sor_questions add column if not exists read_until   timestamptz;  -- 임대. 10초마다 늘리고, 30초 끊기면 끝까지 읽지 못한 것이다
alter table pro_sor_questions add column if not exists read_asked   timestamptz;
alter table pro_sor_questions add column if not exists read_ended   timestamptz;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pro_sor_questions_read_state_check') then
    alter table pro_sor_questions add constraint pro_sor_questions_read_state_check check (read_state in ('wait', 'run', 'done', 'stopped', 'failed'));
  end if;
end $$;
create index if not exists pro_sor_questions_reading on pro_sor_questions (read_asked) where read_state in ('wait', 'run');
create index if not exists pro_sor_questions_read_ended on pro_sor_questions (read_ended) where read_values is not null or read_result is not null;

-- 모아 보는 테이블: 저장한 통계와 같은 곳에 행 목록의 계획으로 둔다. raised_to: 올린 회사 테이블의 id(되돌리면 비운다)
alter table pro_sor_queries add column if not exists gathered      boolean not null default false;
alter table pro_sor_queries add column if not exists raised_to     text;
alter table pro_sor_queries add column if not exists raised_change uuid;

-- 바뀐 기록에 자료가 온 곳을 바꾼 것(links)과 뺀 행을 다시 넣은 것(row)도 남긴다. links 의 ops 에 바꾸기 앞과 뒤의 단계와 칸이 있다
alter table pro_sor_changes drop constraint if exists pro_sor_changes_kind_check;
alter table pro_sor_changes add constraint pro_sor_changes_kind_check check (kind in ('change', 'undo', 'restore', 'links', 'row'));

-- 이어지지 않은 칸은 더 묻지 않는다: 값은 단계의 산출물에 있고 물으면 거기서 답한다. 열려 있던 물음은 닫는다
update pro_sor_issues set state = 'done', answered_at = now(), answer = '{"take":"none"}' where kind = 'loose' and state = 'open';
