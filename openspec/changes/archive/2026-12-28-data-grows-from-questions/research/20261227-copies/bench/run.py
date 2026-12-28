"""복제하지 않는 표(원본 + 고친 값만) 대 회사 테이블. run.py <건수> [긴 글 바이트]  → JSON 한 줄씩.
원본 = 끝난 단계의 산출물(jsonb). 고친 값 = 건 · 단계 · 칸 → 값(5%). 분류 = 건 → 값(AI 칸)."""
import sys, os, json, time, statistics as st, random
import psycopg, duckdb
sys.path.insert(0, '/w/bench'); import make_data
N = int(sys.argv[1]); BIG = int(sys.argv[2]) if len(sys.argv) > 2 else 0
D = f'/tmp/d{N}'; random.seed(7)
DSN = 'host=localhost user=supabase_admin password=bench-only dbname=postgres'
def out(**k): print(json.dumps({'n': N, 'big': BIG, **k}, ensure_ascii=False), flush=True)
if not os.path.exists(f'{D}/gen.parquet'): make_data.make(N, D)
pg = psycopg.connect(DSN, autocommit=True, prepare_threshold=None); cur = pg.cursor()
def x(s, p=None): cur.execute(s, p); return cur
def rows(s, p=None): return x(s, p).fetchall()
def val(s, p=None): return rows(s, p)[0][0]
def bench(what, fn, reps=20):
    t = time.perf_counter(); fn(); one = time.perf_counter() - t
    if one > 1: reps = 7
    for _ in range(2): fn()
    xs = []
    for _ in range(reps): t = time.perf_counter(); fn(); xs.append((time.perf_counter() - t) * 1000)
    xs.sort(); out(kind='time', what=what, ms=round(st.median(xs), 1), max=round(xs[-1], 1), reps=reps)
def once(what, fn): t = time.perf_counter(); fn(); out(kind='once', what=what, ms=round((time.perf_counter() - t) * 1000, 1))
def size(what, t): b = val('select pg_total_relation_size(%s::regclass)', (t,)); out(kind='size', what=what, mb=round(b / 1e6, 1)); return b
for s in ('co', 'lite'): x(f'drop schema if exists {s} cascade; create schema {s}')
db = duckdb.connect(); db.execute("install postgres; load postgres; set TimeZone='UTC'; set memory_limit='4GB'"); db.execute(f"attach '{DSN}' as pg (type postgres)")
db.execute(f"create table pg.lite.gen as select * from '{D}/gen.parquet'")
ME = 'p-me'
x("create table lite.insts as select case_id, case when random() < .3 then array['p-a', 'p-me'] else array['p-a','p-b'] end as participants from lite.gen; alter table lite.insts add primary key (case_id)")
long = f", 'body', (select string_agg(md5(g.id || i::text), '') from generate_series(1, {BIG // 32}) i)" if BIG else ''
x(f"""create table lite.steps (id uuid primary key, tenant_id text, case_id text, activity_id text, status text, end_date timestamptz, output jsonb);
 insert into lite.steps select s1::uuid,'t1',case_id,'intake','DONE',opened_at at time zone 'UTC', jsonb_build_object('f1', jsonb_build_object('title',title,'amount',amount,'kind',kind,'channel',channel,'email',email,'phone',phone,'note',note{long})) from lite.gen g order by opened_at;
 insert into lite.steps select s2::uuid,'t1',case_id,'close','DONE',closed_at at time zone 'UTC', jsonb_build_object('f2', jsonb_build_object('stage',stage,'owner',owner,'result',result)) from lite.gen order by closed_at;
 create unique index on lite.steps (case_id, activity_id); create index on lite.steps (activity_id, end_date);
 create table co.leads as select id::uuid, case_id, title, (case when edited then amount * 2 else amount end)::numeric as amount, kind, channel, stage, owner, email, phone, opened_at at time zone 'UTC' as opened_at, closed_at at time zone 'UTC' as closed_at, note, result from lite.gen order by opened_at;
 alter table co.leads add primary key (id); create unique index on co.leads (case_id);
 create table co.fixes (case_id text, step_id text, key text, value jsonb, by_name text, at timestamptz default now(), primary key (case_id, step_id, key));
 insert into co.fixes (case_id, step_id, key, value, by_name) select case_id,'intake','amount',to_jsonb(amount * 2),'person' from lite.gen where edited;
 create table co.grown (col uuid, case_id text, value text, made_by text, step_id text, fp text, rule int, model text, state text, primary key (col, case_id));
 insert into co.grown select '00000000-0000-4000-8000-000000000001', case_id, 'c'||(abs(hashtext(case_id)) % 8),'ai','intake',md5(case_id),1,'m','value' from lite.gen""")
x("alter table lite.steps alter output set statistics 0; alter table co.leads alter title set statistics 0, alter note set statistics 0, alter result set statistics 0")
for t in ('lite.insts','lite.steps','co.leads','co.fixes','co.grown'): x('vacuum analyze ' + t)
x('checkpoint')
size('원본', 'lite.steps'); size('회사 테이블', 'co.leads'); size('고친 값(5%)', 'co.fixes'); size('AI 칸 하나', 'co.grown')
MON = lambda c: f"to_char(date_trunc('month', {c} at time zone 'Asia/Seoul'), 'YYYY-MM')"
RAW = "(s.output->'f1'->>'amount')::numeric"
FIX = f"coalesce((f.value #>> '{{}}')::numeric, {RAW})"
J = "left join co.fixes f on f.case_id = s.case_id and f.step_id = 'intake' and f.key = 'amount'"
SEE = f"join lite.insts i on i.case_id = s.case_id and '{ME}' = any(i.participants)"
q_t = f"select {MON('opened_at')} m, count(*), sum(amount) from co.leads group by 1 order by 1"
q_r = f"select {MON('s.end_date')} m, count(*), sum({RAW}) from lite.steps s where s.activity_id = 'intake' group by 1 order by 1"
q_f = f"select {MON('s.end_date')} m, count(*), sum({FIX}) from lite.steps s {J} where s.activity_id = 'intake' group by 1 order by 1"
assert rows(q_t) == rows(q_f), '회사 테이블과 원본 + 고친 값의 답이 다르다'
out(kind='check', what='달마다 금액: 회사 테이블 = 원본 + 고친 값', same=True, raw_differs=rows(q_t) != rows(q_r))
bench('달마다 금액 · 회사 테이블', lambda: rows(q_t)); bench('달마다 금액 · 원본만', lambda: rows(q_r)); bench('달마다 금액 · 원본 + 고친 값', lambda: rows(q_f))
bench('달마다 금액 · 볼 수 있는 건 30% · 회사 테이블', lambda: rows(f"select {MON('s.opened_at')} m, count(*), sum(amount) from co.leads s {SEE} group by 1"))
bench('달마다 금액 · 볼 수 있는 건 30% · 원본 + 고친 값', lambda: rows(f"select {MON('s.end_date')} m, count(*), sum({FIX}) from lite.steps s {J} {SEE} where s.activity_id = 'intake' group by 1"))
# 두 단계의 칸을 함께: 결과별 금액
two_t = "select stage, count(*), sum(amount) from co.leads group by 1 order by 1"
two_f = f"select e.output->'f2'->>'stage', count(*), sum({FIX}) from lite.steps s left join lite.steps e on e.case_id = s.case_id and e.activity_id = 'close' {J} where s.activity_id = 'intake' group by 1 order by 1"
assert rows(two_t) == rows(two_f)
bench('두 단계의 칸을 함께 · 회사 테이블', lambda: rows(two_t)); bench('두 단계의 칸을 함께 · 원본 + 고친 값', lambda: rows(two_f))
bench('분류별 금액 · 원본 + 고친 값 + AI 칸', lambda: rows(f"select g.value, count(*), sum({FIX}) from lite.steps s join co.grown g on g.case_id = s.case_id and g.col = '00000000-0000-4000-8000-000000000001' {J} where s.activity_id = 'intake' group by 1"))
bench('최근 50건 목록 · 회사 테이블', lambda: rows('select * from co.leads order by opened_at desc limit 50'))
bench('최근 50건 목록 · 원본 + 고친 값', lambda: rows(f"select s.case_id, s.output->'f1', {FIX} from lite.steps s {J} where s.activity_id = 'intake' order by s.end_date desc limit 50"))
ids = [r[0] for r in rows('select case_id from lite.gen order by md5(case_id) limit 1000')]
bench('한 건 보기 · 원본 + 고친 값', lambda: rows(f"select s.output, {FIX} from lite.steps s {J} where s.case_id = %s and s.activity_id = 'intake'", (random.choice(ids),)), 300)
bench('한 건 고치기 · 고친 값만 적기', lambda: x("insert into co.fixes (case_id, step_id, key, value, by_name) values (%s,'intake','title','\"t\"','person') on conflict (case_id, step_id, key) do update set value = excluded.value", (random.choice(ids),)), 300)
# 집이 다른 데이터베이스일 때: 작은 쪽(고친 값)을 매개변수로 보낸다 / 원본의 값을 집으로 보낸다
def send_small():
    f = rows("select case_id, value #>> '{}' from co.fixes where step_id = 'intake' and key = 'amount'")
    return rows(f"select {MON('s.end_date')} m, count(*), sum(coalesce(f.v::numeric, {RAW})) from lite.steps s left join unnest(%s::text[], %s::text[]) f(c, v) on f.c = s.case_id where s.activity_id = 'intake' group by 1 order by 1", ([r[0] for r in f], [r[1] for r in f]))
assert send_small() == rows(q_t); bench('다른 데이터베이스 · 고친 값을 원본 쪽으로 보내기', send_small)
def send_big(k):
    r = rows(f"select s.case_id, s.end_date, s.output->'f1'->>'amount' from lite.steps s where s.activity_id = 'intake' limit {k}")
    return rows("select g.value, count(*), sum(coalesce((f.value #>> '{}')::numeric, o.v::numeric)) from unnest(%s::text[], %s::text[]) o(c, v) join co.grown g on g.case_id = o.c left join co.fixes f on f.case_id = o.c and f.step_id = 'intake' and f.key = 'amount' group by 1", ([a[0] for a in r], [a[2] for a in r]))
for k in (10_000, 100_000):
    if k <= N: bench(f'다른 데이터베이스 · 원본 값 {k}건을 집으로 보내기', lambda: send_big(k))
# 미리 저장한 셈: 만드는 시간 · 크기
once('셈을 미리 저장(달 · 종류 · 채널)', lambda: x(f"create table co.gold as select {MON('s.end_date')} m, s.output->'f1'->>'kind' k, s.output->'f1'->>'channel' c, count(*) n, sum({FIX}) a from lite.steps s {J} where s.activity_id = 'intake' group by 1,2,3"))
size('미리 저장한 셈', 'co.gold')
# 옛 기록을 Parquet 으로 옮겨도 같은 답인가: 앞의 두 해는 파일, 나머지는 RDB. 저마다 합칠 수 있는 조각(수 · 합 · 작은 값 · 큰 값)만 세고 서버가 합친다
if not BIG:
    CUT = '2025-12-01'
    db.execute(f"copy (select case_id, activity_id, end_date, output::varchar as output from pg.lite.steps where activity_id = 'intake' and end_date < timestamptz '{CUT}') to '{D}/old.parquet' (format parquet, compression zstd)")
    fx = rows("select case_id, (value #>> '{}')::float8 from co.fixes where key = 'amount'"); db.execute('create or replace temp table fx(c varchar, v double)')
    import pyarrow as pa; t = pa.table({'c': [a[0] for a in fx], 'v': [a[1] for a in fx]}); db.execute('insert into fx select * from t')
    P = f"select k, count(*), sum(a), min(a), max(a) from (select output::json->'f1'->>'kind' k, coalesce(fx.v, (output::json->'f1'->>'amount')::double) a from '{D}/old.parquet' s left join fx on fx.c = s.case_id) group by 1"
    R = f"select s.output->'f1'->>'kind', count(*), sum({FIX}), min({FIX}), max({FIX}) from lite.steps s {J} where s.activity_id = 'intake'"
    def both():
        m = {}
        for part in (db.execute(P).fetchall(), rows(R + f" and s.end_date >= timestamptz '{CUT}' group by 1")):
            for k, n, s, lo, hi in part:
                a = m.get(k, (0, 0, 1e99, -1e99)); m[k] = (a[0] + n, a[1] + float(s), min(a[2], float(lo)), max(a[3], float(hi)))
        return {k: (v[0], round(v[1] / v[0], 2), v[2], v[3]) for k, v in m.items()}
    whole = {k: (n, round(float(s) / n, 2), float(lo), float(hi)) for k, n, s, lo, hi in rows(R + ' group by 1')}
    a, b = [r for r in db.execute(P).fetchall()], rows(R + f" and s.end_date >= timestamptz '{CUT}' group by 1")
    naive = {k: round((s1 / n1 + float({r[0]: r for r in b}[k][2]) / {r[0]: r for r in b}[k][1]) / 2, 2) for k, n1, s1, *_ in a}
    out(kind='check', what='파일 + RDB 의 답 = 모두 RDB 인 답(수 · 평균 · 작은 값 · 큰 값)', same=both() == whole, avg_of_avg_same=all(naive[k] == whole[k][1] for k in whole), in_file=sum(r[1] for r in a))
    out(kind='size', what='옮긴 원본의 파일', mb=round(os.path.getsize(f'{D}/old.parquet') / 1e6, 1)); bench('종류별 평균 · 파일 + RDB', both); bench('종류별 평균 · 모두 RDB', lambda: rows(R + ' group by 1'))
for s in ('co', 'lite'): x(f'drop schema {s} cascade')
