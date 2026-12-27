"""같은 자료 · 같은 질의를 네 안에서 잰다. 쓰는 법: run.py <건수> [full|table]   결과: 표준 출력에 JSON 한 줄씩.
가 회사 테이블(지금) · 나 원본 JSON 뷰(+ 저장된 집계) · 다 Parquet(파일/ S3) + 가는 RDB 표 · 라 DuckLake(카탈로그 = PG) · 마 사본만 Parquet"""
import sys, os, json, time, random, statistics as st, subprocess, shutil, uuid, glob, threading
import psycopg, duckdb, boto3
from botocore import UNSIGNED
from botocore.config import Config
N = int(sys.argv[1]); FULL = (sys.argv[2] if len(sys.argv) > 2 else 'full') == 'full'
D = f'/tmp/d{N}'; random.seed(7)
DSN = 'host=localhost user=supabase_admin password=bench-only dbname=postgres'
def out(**k): print(json.dumps({'n': N, **k}, ensure_ascii=False), flush=True)
def rss():
    return int([l for l in open('/proc/self/status') if l.startswith('VmHWM')][0].split()[1]) // 1024
def bench(plan, what, fn, reps=20, warm=3, **k):
    t0 = time.perf_counter(); fn(); one = time.perf_counter() - t0
    if one > 5: reps, warm = 5, 0
    elif one > 1: reps, warm = 8, 1
    for _ in range(warm): fn()
    xs = []
    for _ in range(reps):
        t = time.perf_counter(); fn(); xs.append((time.perf_counter() - t) * 1000)
    xs.sort()
    p95 = xs[int(len(xs) * .95) - 1] if reps >= 20 else xs[-1]
    out(kind='time', plan=plan, what=what, ms=round(st.median(xs), 2), p95=round(p95, 2), min=round(xs[0], 2), max=round(xs[-1], 2), reps=reps, **k)
def once(plan, what, fn, **k):
    t = time.perf_counter(); r = fn(); out(kind='once', plan=plan, what=what, ms=round((time.perf_counter() - t) * 1000, 1), **k); return r
def size(plan, what, b): out(kind='size', plan=plan, what=what, bytes=int(b))
if not os.path.exists(f'{D}/gen.parquet'):
    once('준비', '자료 만들기', lambda: subprocess.run([sys.executable, '/w/bench/make_data.py', str(N), D], check=True))
pg = psycopg.connect(DSN, autocommit=True, prepare_threshold=None); cur = pg.cursor()
def x(sql, p=None): cur.execute(sql, p); return cur
def val(sql, p=None): return x(sql, p).fetchone()[0]
def du(path): return sum(os.path.getsize(f) for f in glob.glob(path + '/**/*', recursive=True) if os.path.isfile(f))
TZ = "at time zone 'Asia/Seoul'"

# ---------- 자료 싣기 ----------
for s in ('co', 'co_sys', 'lite', 'dl'): x(f'drop schema if exists {s} cascade')
x('create schema co; create schema co_sys; create schema lite')
db = duckdb.connect(); db.execute("load_extension:=1" if False else "install postgres; load postgres; install httpfs; load httpfs; install ducklake; load ducklake")
db.execute("set memory_limit='4GB'; set temp_directory='/tmp/duck'; set TimeZone='UTC'")
db.execute(f"attach '{DSN}' as pg (type postgres)")
db.execute(f"create table pg.lite.gen as select * from '{D}/gen.parquet'")
db.execute(f"create table pg.lite.cust as select * from '{D}/customers.parquet'")
x("""create table co.customers (id uuid primary key, name text not null);
 insert into co.customers select id::uuid, name from lite.cust;
 create table co.leads (id uuid primary key default gen_random_uuid(), customer_id uuid references co.customers(id), title text not null, amount numeric, currency text, kind text, region text,
   stage text, owner uuid, email text, phone text, opened_at timestamptz, closed_at timestamptz, note text, result text, created_at timestamptz not null default now(), updated_at timestamptz not null default now())""")
once('가', '회사 테이블에 한꺼번에 넣기', lambda: x("""insert into co.leads select id::uuid, customer_id::uuid, title, case when edited then round(amount*1.1) else amount end, currency, kind, region, stage, owner::uuid, email, phone, opened_at at time zone 'UTC', closed_at at time zone 'UTC', note, result,
   opened_at at time zone 'UTC', closed_at at time zone 'UTC' from lite.gen order by opened_at"""))
x('create index on co.leads (customer_id); create index on co.leads (created_at)')
if FULL:
    # 원본 단계 기록: 건마다 둘. 값 말고 화면이 함께 남기는 것(누른 단추)도 조금
    x("""create table lite.steps (id uuid primary key, tenant_id text, proc_inst_id text, proc_def_id text, activity_id text, activity_name text, user_id text, status text, start_date timestamp, end_date timestamp, updated_at timestamptz, output jsonb);
    insert into lite.steps select s1::uuid, 't1', case_id, 'lead', 'intake', '접수', owner, 'DONE', opened_at, opened_at, opened_at, jsonb_build_object('f1', jsonb_build_object('customer_id', customer_id, 'title', title, 'amount', amount, 'currency', currency, 'kind', kind, 'region', region, 'channel', channel, 'email', email, 'phone', phone, 'note', note, 'a2ui', jsonb_build_object('event','submit','button','다음'))) from lite.gen order by opened_at;
    insert into lite.steps select s2::uuid, 't1', case_id, 'lead', 'close', '마무리', owner, 'DONE', opened_at, closed_at, closed_at, jsonb_build_object('f2', jsonb_build_object('stage', stage, 'owner', owner, 'result', result, 'a2ui', jsonb_build_object('event','submit','button','끝내기'))) from lite.gen order by closed_at;
    create unique index on lite.steps (proc_inst_id, activity_id); create index on lite.steps (tenant_id, status, end_date);
    create table lite.outbox (process_id uuid, todo_id uuid, rev int, tenant_id text, key text, case_id text, step_id text, step_name text, actor uuid, started_at timestamptz, ended_at timestamptz, fp text, src_at timestamptz, version int, tables text[], payload jsonb, state text, seq bigserial, sent_at timestamptz, primary key (process_id, todo_id, rev));
    insert into lite.outbox (process_id, todo_id, rev, tenant_id, key, case_id, step_id, step_name, actor, started_at, ended_at, fp, src_at, version, tables, state, sent_at)
      select '00000000-0000-4000-8000-000000000001', id, 1, 't1', 'step:'||id||':1', proc_inst_id, activity_id, activity_name, user_id::uuid, start_date, end_date, md5(output::text), updated_at, 1, array['00000000-0000-4000-8000-0000000000aa'], 'sent', updated_at from lite.steps;
    create index on lite.outbox (process_id, seq) where state in ('wait','held');
    create table co_sys.acts (id bigint generated always as identity primary key, xid xid8 default pg_current_xact_id(), at timestamptz default clock_timestamp(), via text, actor uuid, actor_name text, happened_at timestamptz, case_id text, step_id text, step_name text, change_id uuid, key text, login text default session_user);
    insert into co_sys.acts (via, actor, actor_name, happened_at, case_id, step_id, step_name, key) select 'step', user_id::uuid, 'person', end_date, proc_inst_id, activity_id, activity_name, 'step:'||id||':1' from lite.steps;
    create index on co_sys.acts (xid);
    create table co_sys.log (seq bigint generated always as identity primary key, at timestamptz default clock_timestamp(), table_id text, table_name text, row_id uuid, op "char", old jsonb, new jsonb, act bigint, login text default session_user);
    insert into co_sys.log (table_id, table_name, row_id, op, new, act) select '00000000-0000-4000-8000-0000000000aa','leads', id::uuid, 'I', jsonb_build_object('customer_id', customer_id,'title',title,'amount',amount,'currency',currency,'kind',kind,'region',region,'email',email,'phone',phone,'opened_at',opened_at,'note',note), 1 from lite.gen;
    insert into co_sys.log (table_id, table_name, row_id, op, old, new, act) select '00000000-0000-4000-8000-0000000000aa','leads', id::uuid, 'U', '{"stage":null,"owner":null,"result":null,"closed_at":null}', jsonb_build_object('stage',stage,'owner',owner,'result',result,'closed_at',closed_at), 1 from lite.gen;
    insert into co_sys.log (table_id, table_name, row_id, op, old, new, act) select '00000000-0000-4000-8000-0000000000aa','leads', id::uuid, 'U', jsonb_build_object('amount',amount), jsonb_build_object('amount',round(amount*1.1)), 1 from lite.gen where edited;
    create index on co_sys.log (table_id, row_id, seq);
    create table co_sys.inbox (key text primary key, at timestamptz default clock_timestamp(), case_id text, tables text[]);
    insert into co_sys.inbox select key||':00000000-0000-4000-8000-0000000000aa', now(), case_id, tables from lite.outbox;
    create table co_sys.cases (case_id text, table_id text, slot text default '', row_id uuid, at timestamptz default now(), primary key (case_id, table_id, slot));
    insert into co_sys.cases select case_id, '00000000-0000-4000-8000-0000000000aa', '', id::uuid, now() from lite.gen;
    create index on co_sys.cases (table_id, row_id)""")
# 긴 글 칸의 통계는 모으지 않는다: 이 이미지의 기본 정렬 규칙(en_US)에서 한글 긴 글의 통계 모으기가 한 칸에 몇 분씩 걸렸다. 재는 질의의 계획에는 쓰이지 않는다
x('alter table co.leads alter title set statistics 0, alter note set statistics 0, alter result set statistics 0')
x('vacuum analyze co.leads'); x('vacuum analyze co.customers')
if FULL:
    x('alter table lite.steps alter output set statistics 0; alter table co_sys.log alter old set statistics 0, alter new set statistics 0')
    for t in ('lite.steps', 'lite.outbox', 'co_sys.acts', 'co_sys.log', 'co_sys.inbox', 'co_sys.cases'): x('vacuum analyze ' + t)
x('checkpoint')
rel = lambda t: val('select pg_total_relation_size(%s::regclass)', (t,))
size('가', '회사 테이블(색인 포함)', rel('co.leads') + rel('co.customers'))
if FULL:
    for t, n in (('lite.steps', '원본 단계 기록'), ('co_sys.log', '변경 기록(전 · 후 값)')): size('가', n, rel(t))
    size('가', '보낸 표시 · 받은 표시 · 누가 · 건 잇기(값 없음)', sum(rel(t) for t in ('lite.outbox', 'co_sys.acts', 'co_sys.inbox', 'co_sys.cases')))
    c1 = 'co_sys.b_0'
    once('가', '하루 사본 한 벌 뜨기(같은 DB 안)', lambda: x(f'create table {c1} as table co.leads'))
    one = rel(c1); size('가', '하루 사본 한 벌', one)
    copies = min(7, max(1, int(2048 * 1024 * 1024 // one)))       # 제품의 상한: 7벌 · 회사마다 2GB
    for i in range(1, copies): x(f'create table co_sys.b_{i} as table co.leads')
    size('가', f'하루 사본 전부({copies}벌)', one * copies); out(kind='note', what='사본 수', value=copies)

# ---------- 질의 ----------
def queries(src, cust, sql_month, ilike='ilike'):
    return {'달마다 건수 · 금액': f'select {sql_month} m, count(*), sum(amount) from {src} group by 1 order by 1',
      '고객별 건수 · 금액': f'select c.name, count(*), sum(s.amount) from {src} s left join {cust} c on c.id = s.customer_id group by 1 order by 2 desc limit 50',
      '조건 걸고 종류별 평균': f"select kind, count(*), avg(amount) from {src} where stage = 'won' and opened_at >= timestamptz '2026-01-01 00:00+09' group by 1",
      '글에 든 말 찾아 세기': f"select count(*) from {src} where note {ilike} '%{chr(0xAC00+27*31)}{chr(0xAC00+27*77)}%'"}
pgm = f"to_char(date_trunc('month', opened_at {TZ}), 'YYYY-MM')"
ids = [r[0] for r in x('select id::text from co.leads order by md5(id::text) limit 2000').fetchall()]
for k, s in queries('co.leads', 'co.customers', pgm).items(): bench('가', k, lambda s=s: x(s).fetchall())
bench('가', '한 건 보기', lambda: x('select * from co.leads where id=%s::uuid', (random.choice(ids),)).fetchall(), 1000)
bench('가', '최근 50건 목록', lambda: x('select * from co.leads order by created_at desc limit 50').fetchall(), 200)

if FULL:
    x("""create view lite.leads_v as select s.proc_inst_id as case_id, (s.output->'f1'->>'customer_id')::uuid as customer_id, s.output->'f1'->>'title' as title, (s.output->'f1'->>'amount')::numeric as amount, s.output->'f1'->>'currency' as currency, s.output->'f1'->>'kind' as kind, s.output->'f1'->>'region' as region,
      s.output->'f1'->>'email' as email, s.output->'f1'->>'phone' as phone, s.output->'f1'->>'note' as note, s.end_date at time zone 'UTC' as opened_at, e.output->'f2'->>'stage' as stage, (e.output->'f2'->>'owner')::uuid as owner, e.output->'f2'->>'result' as result, e.end_date at time zone 'UTC' as closed_at
      from lite.steps s left join lite.steps e on e.proc_inst_id = s.proc_inst_id and e.activity_id = 'close' where s.activity_id = 'intake'""")
    once('나', '식 색인 둘 만들기', lambda: x("create index leads_x1 on lite.steps (((output->'f1'->>'customer_id')::uuid)) where activity_id='intake'; create index leads_x2 on lite.steps ((end_date at time zone 'UTC') desc) where activity_id='intake'"))
    size('나', '식 색인 둘', rel('lite.leads_x1') + rel('lite.leads_x2'))
    cases = [r[0] for r in x('select case_id from lite.gen order by md5(case_id) limit 2000').fetchall()]
    for k, s in queries('lite.leads_v', 'co.customers', pgm).items(): bench('나', k, lambda s=s: x(s).fetchall())
    bench('나', '한 건 보기', lambda: x('select * from lite.leads_v where case_id=%s', (random.choice(cases),)).fetchall(), 1000)
    bench('나', '최근 50건 목록', lambda: x('select * from lite.leads_v order by opened_at desc limit 50').fetchall(), 200)
    x(f"create materialized view lite.mv as select {pgm} m, customer_id, kind, stage, currency, count(*) n, sum(amount) amount from lite.leads_v group by 1,2,3,4,5")
    size('나', '저장된 집계', rel('lite.mv')); out(kind='note', what='저장된 집계의 줄 수', value=val('select count(*) from lite.mv'))
    bench('나', '저장된 집계 새로 고침(전체 다시)', lambda: x('refresh materialized view lite.mv'), 5, 0)
    bench('나', '저장된 집계에서 달마다', lambda: x('select m, sum(n), sum(amount) from lite.mv group by 1 order by 1').fetchall())
    out(kind='note', what='사람이 고쳐서 원본 기록과 다른 건', value=val('select count(*) from lite.gen g join co.leads l on l.id=g.id::uuid join lite.leads_v v on v.case_id=g.case_id where v.amount<>l.amount'))

# ---------- 다: Parquet ----------
P = f'{D}/pq'; shutil.rmtree(P, ignore_errors=True); os.makedirs(P)
SEL = f"select id::varchar id, customer_id::varchar customer_id, title, amount::decimal(18,2) amount, currency, kind, region, stage, owner::varchar as owner, email, phone, opened_at, closed_at, note, result, created_at, updated_at, strftime(opened_at + interval 9 hour, '%Y-%m') as month"
once('다', '회사 자료를 Parquet 으로 내보내기(달마다)', lambda: db.execute(f"copy ({SEL} from pg.co.leads) to '{P}/leads' (format parquet, compression zstd, partition_by (month), overwrite)"))
db.execute(f"copy (select id::varchar id, name from pg.co.customers) to '{P}/customers.parquet' (format parquet, compression zstd)")
size('다', '회사 자료 Parquet', du(P + '/leads'))
if FULL:
    once('다', '원본 단계 기록을 Parquet 으로', lambda: db.execute(f"copy (select * replace (id::varchar as id, output::varchar as output) from pg.lite.steps) to '{P}/steps.parquet' (format parquet, compression zstd)"))
    size('다', '원본 단계 기록 Parquet', os.path.getsize(f'{P}/steps.parquet'))
    db.execute(f"copy (select * replace (row_id::varchar as row_id, op::varchar as op, old::varchar as old, new::varchar as new) from pg.co_sys.log) to '{P}/log.parquet' (format parquet, compression zstd)")
    size('다', '변경 기록 Parquet', os.path.getsize(f'{P}/log.parquet'))
    x("create table lite.hot as select id, customer_id, amount, currency, kind, stage, opened_at, closed_at, owner from co.leads; alter table lite.hot add primary key (id); create index on lite.hot (customer_id)")
    size('다', '가는 RDB 표(자주 보는 칸 9개)', rel('lite.hot'))
month = {r[0]: r[1] for r in x(f"select id::text, to_char(opened_at {TZ}, 'YYYY-MM') from co.leads where id = any(%s::uuid[])", (ids,)).fetchall()}
s3 = boto3.client('s3', endpoint_url='http://localhost:8333', config=Config(signature_version=UNSIGNED), region_name='us-east-1')
B = f'b{N}'
try: s3.create_bucket(Bucket=B)
except Exception as e: print(e, file=sys.stderr)
for f in glob.glob(P + '/leads/**/*.parquet', recursive=True) + [f'{P}/customers.parquet']: s3.upload_file(f, B, os.path.relpath(f, P))
db.execute("set s3_endpoint='localhost:8333'; set s3_use_ssl=false; set s3_url_style='path'")
dm = "strftime(opened_at + interval 9 hour, '%Y-%m')"
for plan, root in (('다 파일', P), ('다 S3', f's3://{B}')):
    src = f"read_parquet('{root}/leads/*/*.parquet', hive_partitioning=true)"
    for k, s in queries(src, f"'{root}/customers.parquet'", dm).items(): bench(plan, k, lambda s=s: db.execute(s).fetchall())
    def one_():
        i = random.choice(ids); return db.execute(f"select * from read_parquet('{root}/leads/month={month[i]}/*.parquet') where id = ?", [i]).fetchall()
    bench(plan, '한 건 보기', one_, 200); bench(plan, '최근 50건 목록', lambda: db.execute(f'select * from {src} order by created_at desc limit 50').fetchall(), 20)
def rewrite(i, change):
    d = f'{P}/leads/month={month[i]}'; f = glob.glob(d + '/*.parquet')
    db.execute(f"copy (select * replace ({change}) from read_parquet({f!r}, hive_partitioning=false)) to '{d}/new.tmp' (format parquet, compression zstd)")
    for o in f: os.remove(o)
    os.rename(f'{d}/new.tmp', f'{d}/data_0.parquet')
def edit_file(): i = random.choice(ids); rewrite(i, f"case when id='{i}' then 1 else amount end as amount")
bench('다 파일', '한 건 고치기(그 달 파일 다시 쓰기)', edit_file, 20)

# ---------- 라: DuckLake ----------
if FULL:
    dl = f'{D}/dl'; shutil.rmtree(dl, ignore_errors=True)
    x('create schema dl')
    db.execute(f"attach 'ducklake:postgres:{DSN}' as lake (data_path '{dl}/', meta_schema 'dl')")
    db.execute(f"create table lake.leads as {SEL} from pg.co.leads limit 0"); db.execute('alter table lake.leads set partitioned by (month)')
    once('라', '회사 자료 싣기', lambda: db.execute(f'insert into lake.leads {SEL} from pg.co.leads'))
    db.execute('create table lake.customers as select id::varchar id, name from pg.co.customers')
    size('라', '파일', du(dl)); size('라', '카탈로그(PG 안)', val("select coalesce(sum(pg_total_relation_size(c.oid)),0) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='dl' and c.relkind='r'"))
    for k, s in queries('lake.leads', 'lake.customers', dm).items(): bench('라', k, lambda s=s: db.execute(s).fetchall())
    def l1(): i = random.choice(ids); return db.execute('select * from lake.leads where month=? and id=?', [month[i], i]).fetchall()
    bench('라', '한 건 보기', l1, 200); bench('라', '최근 50건 목록', lambda: db.execute('select * from lake.leads order by created_at desc limit 50').fetchall(), 20)
    def lu(): i = random.choice(ids); db.execute('update lake.leads set amount=2 where month=? and id=?', [month[i], i])
    bench('라', '한 건 고치기', lu, 20)
    # 지운 값이 정말 파일에서 사라지나: 고유한 메일 값을 찾아 모든 파일을 읽어 본다
    vi = ids[3]; mail = val('select email from co.leads where id=%s::uuid', (vi,))
    def left():
        n = 0
        for f in glob.glob(dl + '/**/*.parquet', recursive=True):
            c = [r[0] for r in db.execute(f"describe select * from read_parquet('{f}')").fetchall()]
            if 'email' in c: n += db.execute(f"select count(*) from read_parquet('{f}') where email=?", [mail]).fetchone()[0]
        return n
    out(kind='note', what='라: 지우기 전 그 값이 든 파일 줄', value=left())
    once('라', '한 사람 값 지우기: 명령만', lambda: db.execute('update lake.leads set email=null, phone=null where month=? and id=?', [month[vi], vi]))
    out(kind='note', what='라: 명령 뒤 파일에 남은 줄', value=left())
    def chain():
        for s in ("call ducklake_flush_inlined_data('lake')", "call ducklake_rewrite_data_files('lake', delete_threshold => 0)", "call ducklake_merge_adjacent_files('lake')", "call ducklake_expire_snapshots('lake', older_than => now())", "call ducklake_cleanup_old_files('lake', cleanup_all => true)"):
            try: db.execute(s).fetchall()
            except Exception as e: out(kind='note', what='라: 정리 오류', value=f'{s}: {str(e)[:300]}')
    once('라', '한 사람 값 지우기: 정리까지(다시 쓰기 · 만료 · 파일 지우기)', chain)
    out(kind='note', what='라: 정리 뒤 파일에 남은 줄', value=left())

# ---------- 고치기 · 지우기 · 새 칸 · 사본 ----------
def edit_pg():
    i = random.choice(ids)
    with pg.transaction():
        if FULL: a = val("insert into co_sys.acts (via, actor_name) values ('hand','person') returning id")
        old = val('select amount from co.leads where id=%s::uuid for update', (i,)); new = random.randrange(10**6)
        x('update co.leads set amount=%s, updated_at=now() where id=%s::uuid', (new, i))
        if FULL: x("insert into co_sys.log (table_id, table_name, row_id, op, old, new, act) values ('00000000-0000-4000-8000-0000000000aa','leads',%s::uuid,'U',jsonb_build_object('amount',%s::numeric),jsonb_build_object('amount',%s::numeric),%s)", (i, old, new, a))
bench('가', '한 건 고치기(변경 기록까지)', edit_pg, 500)
if FULL:
    T = '00000000-0000-4000-8000-0000000000aa'
    def erase_pg(who=iter(ids[10:])):
        i = next(who)
        with pg.transaction():
            x('update co.leads set email=null, phone=null where id=%s::uuid', (i,))
            x("update co_sys.log set old = nullif(old - array['email','phone'],'{}'), new = nullif(new - array['email','phone'],'{}') where table_id=%s and row_id=%s::uuid", (T, i))
            for c in range(copies): x(f'update co_sys.b_{c} set email=null, phone=null where id=%s::uuid', (i,))
    bench('가', f'한 사람 값 지우기(사본 {copies}벌까지)', erase_pg, 20)
    # 마: 사본만 Parquet
    S = f'{D}/snap'; shutil.rmtree(S, ignore_errors=True); os.makedirs(S)
    cp = SEL.split(', strftime')[0]
    once('마', '하루 사본 한 벌을 Parquet 으로', lambda: db.execute(f"copy ({cp} from pg.co.leads) to '{S}/0.parquet' (format parquet, compression zstd)"))
    size('마', '하루 사본 한 벌 Parquet', os.path.getsize(f'{S}/0.parquet'))
    for i in range(1, 7): shutil.copy(f'{S}/0.parquet', f'{S}/{i}.parquet')
    def erase_snap():
        i = random.choice(ids)
        for j in range(7):
            db.execute(f"copy (select * replace (case when id='{i}' then null else email end as email, case when id='{i}' then null else phone end as phone) from '{S}/{j}.parquet') to '{S}/{j}.new' (format parquet, compression zstd)"); os.rename(f'{S}/{j}.new', f'{S}/{j}.parquet')
    bench('마', '한 사람 값 지우기: 사본 파일 7개 다시 쓰기', erase_snap, 5, 0)
    once('마', '사본 파일에서 되돌릴 표 만들기', lambda: db.execute(f"create or replace table pg.lite.back as select * from '{S}/0.parquet'"))
    once('가', '사본 표에서 되돌릴 표 만들기', lambda: x('create table lite.back2 as table co_sys.b_0'))
    ok = val("select count(*) from co.leads l join lite.back b on b.id=l.id::text where (l.amount, l.title, l.note, l.result, l.stage) is distinct from (b.amount, b.title, b.note, b.result, b.stage)")
    out(kind='note', what='마: 파일에서 되돌린 표와 다른 행', value=ok)
    # 새 칸: 접수 때 받았지만 이어 두지 않았던 「channel」
    b0 = rel('co.leads'); l0 = rel('co_sys.log')
    def newcol():
        with pg.transaction():
            x("alter table co.leads add column channel text")
            x("update co.leads l set channel = s.output->'f1'->>'channel' from co_sys.cases c join lite.steps s on s.proc_inst_id=c.case_id and s.activity_id='intake' where c.row_id=l.id")
            x("insert into co_sys.log (table_id, table_name, row_id, op, old, new, act) select %s,'leads',id,'U','{\"channel\":null}',jsonb_build_object('channel',channel),1 from co.leads", (T,))
    once('가', '새 칸 하나를 지난 자료까지 채우기(한꺼번에 · 변경 기록 포함)', newcol)
    size('가', '새 칸 채운 뒤 늘어난 회사 테이블(정리 전)', rel('co.leads') - b0); size('가', '새 칸 채운 뒤 늘어난 변경 기록', rel('co_sys.log') - l0)
    once('나', '새 칸 하나를 뷰에 더하기', lambda: x("create view lite.leads_v2 as select v.*, s.output->'f1'->>'channel' as channel from lite.leads_v v join lite.steps s on s.proc_inst_id=v.case_id and s.activity_id='intake'"))
    bench('나', '새 칸별 건수', lambda: x('select channel, count(*) from lite.leads_v2 group by 1').fetchall())
    bench('가', '새 칸별 건수', lambda: x('select channel, count(*) from co.leads group by 1').fetchall())
    once('다', '새 칸 하나를 원본 Parquet 에서 뽑아 회사 자료 다시 쓰기', lambda: db.execute(f"copy (select l.*, s.output->'f1'->>'channel' as channel from read_parquet('{P}/leads/*/*.parquet', hive_partitioning=true) l join '{D}/gen.parquet' g on g.id=l.id join (select proc_inst_id, output::json as output from '{P}/steps.parquet' where activity_id='intake') s on s.proc_inst_id=g.case_id) to '{P}/leads2' (format parquet, compression zstd, partition_by (month), overwrite)"))
    # 질문이 왔을 때: 정리된 칸이 없으면 원본을 훑는다(뷰 없이 원본 표 · 원본 파일을 바로)
    word = chr(0xAC00 + 27 * 31) + chr(0xAC00 + 27 * 77)
    raw = "lite.steps where activity_id='intake'"
    rawp = f"read_parquet('{P}/steps.parquet') where activity_id='intake'"
    bench('원본 PG', '질문: 채널별 건수 · 금액', lambda: x(f"select output->'f1'->>'channel', count(*), sum((output->'f1'->>'amount')::numeric) from {raw} group by 1").fetchall())
    bench('정리된 PG', '질문: 채널별 건수 · 금액', lambda: x("select channel, count(*), sum(amount) from co.leads group by 1").fetchall())
    bench('원본 Parquet', '질문: 채널별 건수 · 금액', lambda: db.execute(f"select output->'f1'->>'channel', count(*), sum((output->'f1'->>'amount')::decimal(18,2)) from (select output::json as output from {rawp}) group by 1").fetchall())
    bench('정리된 Parquet', '질문: 채널별 건수 · 금액', lambda: db.execute(f"select channel, count(*), sum(amount) from read_parquet('{P}/leads2/*/*.parquet', hive_partitioning=true) group by 1").fetchall())
    bench('원본 PG', '질문: 글에 든 말이 있는 건', lambda: x(f"select count(*) from lite.steps where output::text ilike '%{word}%'").fetchall())
    bench('정리된 PG', '질문: 글에 든 말이 있는 건', lambda: x(f"select count(*) from co.leads where note ilike '%{word}%' or result ilike '%{word}%'").fetchall())
    bench('원본 Parquet', '질문: 글에 든 말이 있는 건', lambda: db.execute(f"select count(*) from '{P}/steps.parquet' where output like '%{word}%'").fetchall())
    # 새 분류: 모델이 낸 답(건 → 값)을 어디에 두나. 모델 부르는 시간은 뺀 저장만
    once('곁표', '새 분류를 곁표에 채우기(건 → 값)', lambda: x("create table co.leads_kind (lead_id uuid primary key references co.leads(id) on delete cascade, value text not null, made_by text not null); insert into co.leads_kind select id, 'c'||(abs(hashtext(id::text)) % 8), 'v1' from co.leads"))
    x('vacuum analyze co.leads_kind'); size('곁표', '새 분류 곁표', rel('co.leads_kind'))
    bench('곁표', '새 분류별 건수 · 금액', lambda: x('select k.value, count(*), sum(l.amount) from co.leads l join co.leads_kind k on k.lead_id=l.id group by 1').fetchall())
    once('곁표', '새 분류를 거두기(곁표 버리기)', lambda: x('drop table co.leads_kind'))
    # 만든 집계를 버리고 다시
    g = f"select {pgm} m, channel, kind, count(*) n, sum(amount) amount from co.leads group by 1,2,3"
    x(f'create materialized view co.gold as {g}'); size('정리된 PG', '집계 하나', rel('co.gold'))
    def regold(): x('drop materialized view co.gold'); x(f'create materialized view co.gold as {g}')
    bench('정리된 PG', '집계 버리고 다시 만들기', regold, 8, 0); bench('정리된 PG', '집계에서 읽기', lambda: x('select channel, sum(n), sum(amount) from co.gold group by 1').fetchall(), 200)
    bench('정리된 Parquet', '집계 버리고 다시 만들기', lambda: db.execute(f"copy (select month, channel, kind, count(*) n, sum(amount) amount from read_parquet('{P}/leads2/*/*.parquet', hive_partitioning=true) group by 1,2,3) to '{P}/gold.parquet' (format parquet, compression zstd)"), 8, 0)
out(kind='note', what='재는 프로그램(DuckDB 포함) 최대 메모리 MB', value=rss())
for s in ('co', 'co_sys', 'lite', 'dl'): x(f'drop schema if exists {s} cascade')
