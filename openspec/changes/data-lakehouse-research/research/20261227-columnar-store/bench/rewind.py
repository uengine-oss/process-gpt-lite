"""하루 사본 없이 되돌리기: 지금 표 + 변경 기록을 거꾸로 → 그때의 표. 그때 뜬 사본과 한 줄씩 견준다. rewind.py <건수>. run.py 와 같은 때 돌리지 않는다"""
import sys, json, time, psycopg, duckdb, os, zlib
N = int(sys.argv[1]); DSN = 'host=localhost user=supabase_admin password=bench-only dbname=postgres'
pg = psycopg.connect(DSN, autocommit=True); 
def x(s, p=None): return pg.execute(s, p)
def out(**k): print(json.dumps({'n': N, 'kind': 'rewind', **k}, ensure_ascii=False), flush=True)
x('drop schema if exists rw cascade'); x('create schema rw')
db = duckdb.connect(); db.execute('load postgres'); db.execute("set TimeZone='UTC'"); db.execute(f"attach '{DSN}' as pg (type postgres)")
db.execute(f"create table pg.rw.gen as select * from '/tmp/d{N}/gen.parquet'")
x("""create table rw.leads as select id::uuid id, customer_id::uuid customer_id, title, amount::numeric amount, currency, kind, region, stage, owner::uuid as owner, email, phone, opened_at at time zone 'UTC' opened_at, closed_at at time zone 'UTC' closed_at, note, result from rw.gen;
alter table rw.leads add primary key (id);
create table rw.log (seq bigint generated always as identity primary key, row_id uuid, op "char", old jsonb, new jsonb);
-- 제품과 같은 꼴: 문장 단위 트리거가 바뀐 칸만 전 · 후로
create function rw.t_ins() returns trigger language plpgsql as $$ begin insert into rw.log(row_id,op,new) select id,'I',jsonb_strip_nulls(to_jsonb(n.*)-'id') from new_rows n; return null; end $$;
create function rw.t_del() returns trigger language plpgsql as $$ begin insert into rw.log(row_id,op,old) select id,'D',jsonb_strip_nulls(to_jsonb(o.*)-'id') from old_rows o; return null; end $$;
create function rw.t_upd() returns trigger language plpgsql as $$ begin insert into rw.log(row_id,op,old,new) select o.id,'U',d.old,d.new from old_rows o join new_rows n on n.id=o.id
  cross join lateral (select jsonb_object_agg(k, to_jsonb(o.*)->k) old, jsonb_object_agg(k, to_jsonb(n.*)->k) new from jsonb_object_keys(to_jsonb(o.*)) k where to_jsonb(o.*)->k is distinct from to_jsonb(n.*)->k) d where d.old is not null; return null; end $$;
create trigger a after insert on rw.leads referencing new table as new_rows for each statement execute function rw.t_ins();
create trigger b after delete on rw.leads referencing old table as old_rows for each statement execute function rw.t_del();
create trigger c after update on rw.leads referencing old table as old_rows new table as new_rows for each statement execute function rw.t_upd();""")
x('create table rw.truth as table rw.leads')          # 그때 뜬 사본(정답)
E = max(50, N // 20)
# 그 뒤 하루: 5% 고침(그 가운데 일부는 두 번) · 0.5% 지움 · 0.5% 새로 들어옴 · 지웠다가 다시 넣은 것
x(f"update rw.leads set amount=amount+1, stage='x' where id in (select id from rw.truth order by md5(id::text) limit {E})")
x(f"update rw.leads set stage=null, note='고침' where id in (select id from rw.truth order by md5(id::text) limit {E//2})")
x(f"delete from rw.leads where id in (select id from rw.truth order by md5(id::text) desc limit {E//10})")
x(f"insert into rw.leads select gen_random_uuid(), customer_id, title, amount, currency, kind, region, stage, owner, email, phone, opened_at, closed_at, note, result from rw.truth limit {E//10}")
x(f"insert into rw.leads select * from rw.truth order by md5(id::text) desc limit {E//20}")
x('analyze rw.log(seq,row_id,op)')
t = time.perf_counter()
# 행마다 그 뒤의 첫 기록들: 가장 오래된 기록이 I 면 그때 없던 행, 아니면 칸마다 가장 오래된 old 값
x("""create table rw.back as with first as (select distinct on (row_id) row_id, op from rw.log where seq > 0 order by row_id, seq),
 cells as (select distinct on (l.row_id, k.key) l.row_id, k.key, k.value from rw.log l cross join lateral jsonb_each(l.old) k where l.op in ('U','D') order by l.row_id, k.key, l.seq),
 olds as (select row_id, jsonb_object_agg(key, value) j from cells group by 1),
 gone as (select l.row_id from (select distinct on (row_id) row_id, op from rw.log order by row_id, seq desc) l where op='D')
 select r.* from rw.leads l left join olds o on o.row_id=l.id left join first f on f.row_id=l.id cross join lateral jsonb_populate_record(l, coalesce(o.j,'{}')) r where f.op is distinct from 'I'
 union all select r.* from gone g join first f on f.row_id=g.row_id and f.op<>'I' join olds o on o.row_id=g.row_id cross join lateral jsonb_populate_record(null::rw.leads, o.j || jsonb_build_object('id', g.row_id)) r""")
ms = (time.perf_counter() - t) * 1000
bad = x('select count(*) from rw.truth t full join rw.back b using (id) where t is distinct from b').fetchone()[0]
s = lambda r: x('select pg_total_relation_size(%s::regclass)', (r,)).fetchone()[0]
out(what='하루 5% 고침 뒤 기록으로 그때의 표 만들기', ms=round(ms), rows=x('select count(*) from rw.back').fetchone()[0], wrong=bad, copy_bytes=s('rw.truth'), log_bytes=s('rw.log'))
# 파일 도구(DuckDB) 없이 사본을 밖에 두면: COPY → gzip
t = time.perf_counter(); z = zlib.compressobj(6, zlib.DEFLATED, 31); n = 0
with pg.cursor().copy('copy rw.truth to stdout (format csv)') as c:
    for b in c: n += len(z.compress(b))
n += len(z.flush()); out(what='사본 한 벌을 COPY + gzip 으로', ms=round((time.perf_counter() - t) * 1000), bytes=n)
x('drop schema rw cascade')
