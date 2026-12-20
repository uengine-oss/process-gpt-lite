-- 095_process_boards 적용 확인(읽기만) — 빠졌으면 raise exception
-- 네 테이블이 있고 RLS 가 켜져 있으며, 열린 승인 요청을 카드마다 하나로 묶는 부분 고유 색인이 있는지 본다.
do $$
declare
  t text;
begin
  foreach t in array array['pro_boards', 'pro_board_members', 'pro_board_cards', 'pro_board_events'] loop
    if to_regclass('public.' || t) is null then
      raise exception '095_process_boards not applied: % is missing', t;
    end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then
      raise exception '095_process_boards not applied: % has no row level security', t;
    end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'pro_boards'
       and column_name in ('next_no', 'process_kind', 'process_key')) <> 3 then
    raise exception '095_process_boards not applied: pro_boards.next_no · process_kind · process_key';
  end if;
  if to_regclass('public.pro_boards_one_per_process') is null then
    raise exception '095_process_boards not applied: pro_boards_one_per_process';
  end if;
  if not exists (select 1 from pg_index x join pg_class c on c.oid = x.indexrelid
                  where c.relname = 'pro_board_events_one_pending' and x.indisunique and x.indisvalid and x.indpred is not null) then
    raise exception '095_process_boards not applied: pro_board_events_one_pending';
  end if;
end $$;
