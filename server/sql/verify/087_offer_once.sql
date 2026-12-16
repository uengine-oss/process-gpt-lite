-- 087_offer_once 적용 확인(읽기만) — 빠졌으면 raise exception
-- 「프로젝트로 시작」 카드의 부분 고유 색인 셋이 public.pro_messages 에 있고, 고유하고, 쓸 수 있는 상태이며, 열쇠가 서버의 질의와 같은지 본다.
do $$
declare
  want text[][] := array[
    array['pro_messages_offer_files_open', $k$'source'::text) ->> 'filesKey'$k$, $k$'files'$k$],
    array['pro_messages_offer_mail_open', $k$'mail'::text) ->> 'actionId'$k$, $k$'mail'$k$],
    array['pro_messages_offer_move_open', $k$'move'::text) ->> 'conversationId'$k$, $k$'move'$k$]];
  i int;
  def text;
begin
  for i in 1 .. array_length(want, 1) loop
    select pg_get_indexdef(x.indexrelid) into def
      from pg_index x join pg_class c on c.oid = x.indexrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = want[i][1] and x.indrelid = 'public.pro_messages'::regclass
       and x.indisunique and x.indisvalid and x.indpred is not null;
    if def is null or position(want[i][2] in def) = 0 or position(want[i][3] in def) = 0
       or position('project_offer' in def) = 0 or position('offered' in def) = 0 or position('making' in def) = 0 then
      raise exception '087_offer_once not applied: %', want[i][1];
    end if;
  end loop;
end $$;
