// 회사 자료의 집 만들기: 회사 스키마 · 계정 둘 · 기록 장치(data-architecture.md 2 · 3절). 지금 Supabase 안이든 회사의 Postgres 안이든 같은 SQL 이다.
//   <s>        회사의 테이블들                주인: 구조 계정 <s>_own. 자료 계정 <s>_app 은 행만 읽고 쓴다
//   <s>_sys    acts(누가 · 왜) · log(바뀐 기록) · inbox(받은 단계) · cases(건 ↔ 행) · structure(구조 변경) · backups + 백업 사본
//              marks(날마다의 표시) · bases + base_parts(기준 사본) · checks(견준 결과) — past.js · base.js · check.js
//              grown_values(모아 보는 테이블에서 사람이 고치거나 지우거나 뺀 것 — grown.js). 자료 계정은 읽기만 하고, 쓰기는 grown_put · grown_drop 으로만 한다
// 트리거는 주인의 것이고 덧붙이기만 한다. 자료 계정은 끄지도 지우지도 못한다. 최고 관리자는 끌 수 있다 — 그때는 화면이 말한다(catalog.js logged).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from './say.js'
import { quoted, literal } from './types.js'
import * as DB from './db.js'

// what a home is made of, as a number: one made by an earlier version is brought up by the server itself (upgrade)
export const HOME = 'sor 3', VALUES = '@values'
export function homeSql(schema) {
  const s = quoted(schema), sys = quoted(`${schema}_sys`), own = quoted(`${schema}_own`), app = quoted(`${schema}_app`)
  const path = `set search_path = pg_catalog, ${sys}, pg_temp`
  return `
do $do$ begin
  if not exists (select 1 from pg_roles where rolname = ${literal(`${schema}_own`)}) then create role ${own} nologin; end if;
  if not exists (select 1 from pg_roles where rolname = ${literal(`${schema}_app`)}) then create role ${app} nologin; end if;
  -- (the account by its name, as every grant here)
  execute format('grant %I, %I to %I', ${literal(`${schema}_own`)}, ${literal(`${schema}_app`)}, current_user);
end $do$;
create schema if not exists ${s} authorization ${own};
create schema if not exists ${sys} authorization ${own};
set local role ${own};
revoke all on schema ${s} from public;
revoke all on schema ${sys} from public;
grant usage on schema ${s}, ${sys} to ${app};
alter default privileges in schema ${s} grant select, insert, update, delete on tables to ${app};
alter default privileges revoke execute on functions from public;

create table if not exists ${sys}.acts (
  id bigint generated always as identity primary key, xid xid8 not null default pg_current_xact_id(), at timestamptz not null default clock_timestamp(),
  via text not null, actor uuid, actor_name text, happened_at timestamptz, case_id text, step_id text, step_name text, change_id uuid, key text, login text not null default session_user);
create index if not exists acts_xid on ${sys}.acts (xid);
create table if not exists ${sys}.log (
  seq bigint generated always as identity primary key, at timestamptz not null default clock_timestamp(), table_id text not null, table_name text not null, row_id uuid,
  op "char" not null, old jsonb, new jsonb, act bigint references ${sys}.acts(id), login text not null default session_user);
create index if not exists log_row on ${sys}.log (table_id, row_id, seq);
create table if not exists ${sys}.inbox (key text primary key, at timestamptz not null default clock_timestamp(), case_id text, tables text[] not null default '{}');
create table if not exists ${sys}.cases (case_id text not null, table_id text not null, slot text not null default '', row_id uuid not null, at timestamptz not null default now(), primary key (case_id, table_id, slot));
create index if not exists cases_row on ${sys}.cases (table_id, row_id);
create table if not exists ${sys}.erased (table_id text not null, row_id uuid not null, col text not null, at timestamptz not null default clock_timestamp(), primary key (table_id, row_id, col));
-- what a person corrected, erased or took out where the value stays in the step (change data-ask-anywhere, design D12). The key is the case, its step and
-- its field, not a table. origin 'ai' is kept for what a model fills in (the next change); only a person's lines go into the log and the kept sets
create table if not exists ${sys}.grown_values (
  id uuid primary key default gen_random_uuid(), created_at timestamptz not null default clock_timestamp(), updated_at timestamptz not null default clock_timestamp(),
  origin text not null default 'person' check (origin in ('person', 'ai')), state text not null check (state in ('fixed', 'erased', 'out', 'row_out')),
  view_id text not null default '', proc text not null, step text not null default '', key text not null default '', case_id text not null,
  value text, src_fp text, src_at timestamptz, by_id uuid, by_name text, unique (origin, state, view_id, proc, step, key, case_id));
create index if not exists grown_case on ${sys}.grown_values (case_id);
comment on table ${sys}.grown_values is '{"id":"@values","label":"고친 값"}';
create table if not exists ${sys}.structure (
  id uuid primary key, at timestamptz not null default clock_timestamp(), actor uuid, actor_name text, ops jsonb not null, before jsonb not null, after jsonb not null, result jsonb, log_seq bigint not null default 0);
create table if not exists ${sys}.backups (
  id uuid primary key default gen_random_uuid(), change_id uuid, kind text not null, at timestamptz not null default clock_timestamp(), table_id text not null, table_name text not null,
  copy text not null, rows bigint not null, bytes bigint not null, structure jsonb not null, log_seq bigint not null);
create index if not exists backups_at on ${sys}.backups (at);
-- a day of the past is made from the log (past.js). What that takes of a home: which transaction wrote each line (one still open when a day was marked
-- has a lower number and comes in after it), the days themselves, the one kept set, and what the daily look found. No values are in marks or checks
alter table ${sys}.log add column if not exists xid xid8 not null default pg_current_xact_id();
-- (when a row was made: its time is when its line was written, which is later in a long transaction)
alter table ${sys}.log add column if not exists made timestamptz;
alter table ${sys}.structure add column if not exists xid xid8 not null default pg_current_xact_id();
alter table ${sys}.backups add column if not exists xid xid8 not null default pg_current_xact_id();
create table if not exists ${sys}.marks (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default clock_timestamp(), seq bigint not null, low bigint not null, snap pg_snapshot not null default pg_current_snapshot(),
  shape jsonb not null, copied boolean not null default false, looked_at timestamptz, looked_done timestamptz);
create index if not exists marks_at on ${sys}.marks (at);
create table if not exists ${sys}.bases (
  id uuid primary key, at timestamptz not null default clock_timestamp(), mark_id uuid not null references ${sys}.marks(id), place text not null, secret text, parts jsonb not null, rows bigint not null, bytes bigint not null, looked_at timestamptz);
create table if not exists ${sys}.base_parts (base_id uuid not null references ${sys}.bases(id) on delete cascade, key text not null, data bytea not null, primary key (base_id, key));
create table if not exists ${sys}.checks (
  id bigint generated always as identity primary key, at timestamptz not null default clock_timestamp(), kind text not null, mark_id uuid, table_id text not null, label text not null,
  result text not null, why text, rows bigint, wrong bigint, detail jsonb, slices int not null default 1, part int not null default 0, ms int not null default 0);
create index if not exists checks_at on ${sys}.checks (at);
grant select on ${sys}.cases, ${sys}.grown_values to ${app};

-- the act of this transaction, said once by the server. Nobody else may call it
create or replace function ${sys}.begin_act(a jsonb) returns bigint language plpgsql security definer ${path} as $f$
declare r bigint;
begin
  insert into acts (via, actor, actor_name, happened_at, case_id, step_id, step_name, change_id, key)
  values (coalesce(a->>'via', 'hand'), (a->>'actor')::uuid, left(a->>'name', 200), (a->>'at')::timestamptz, a->>'case_id', a->>'step_id', left(a->>'step_name', 200), (a->>'change_id')::uuid, left(a->>'key', 300)) returning id into r;
  return r;
end $f$;
-- what changed, in the same transaction: one statement → one insert into the log. Only the columns that changed are kept
-- (the empty columns are left out; what is empty inside a column's own value is that value's)
create or replace function ${sys}.filled(j jsonb) returns jsonb language sql immutable ${path} as $f$ select coalesce(jsonb_object_agg(e.key, e.value) filter (where e.value <> 'null'::jsonb), '{}') from jsonb_each(j) e $f$;
create or replace function ${sys}.track_insert() returns trigger language plpgsql security definer ${path} as $f$
begin
  insert into log (table_id, table_name, row_id, op, new, made, act)
  select tg_argv[0], tg_table_name, (to_jsonb(n.*)->>'id')::uuid, 'I', ${sys}.filled(to_jsonb(n.*) - 'id' - 'created_at' - 'updated_at'), (to_jsonb(n.*)->>'created_at')::timestamptz, (select max(id) from acts where xid = pg_current_xact_id()) from new_rows n where tg_nargs < 2 or to_jsonb(n.*)->>'origin' = tg_argv[1];
  return null;
end $f$;
create or replace function ${sys}.track_delete() returns trigger language plpgsql security definer ${path} as $f$
begin
  insert into log (table_id, table_name, row_id, op, old, act)
  select tg_argv[0], tg_table_name, (to_jsonb(o.*)->>'id')::uuid, 'D', ${sys}.filled(to_jsonb(o.*) - 'id' - 'updated_at'), (select max(id) from acts where xid = pg_current_xact_id()) from old_rows o where tg_nargs < 2 or to_jsonb(o.*)->>'origin' = tg_argv[1];
  return null;
end $f$;
create or replace function ${sys}.track_update() returns trigger language plpgsql security definer ${path} as $f$
begin
  insert into log (table_id, table_name, row_id, op, old, new, made, act)
  select tg_argv[0], tg_table_name, coalesce(p.id, b.id), case when p.id is null then 'I'::"char" when b.id is null then 'D'::"char" else 'U'::"char" end, d.old, d.new, case when p.id is null then b.made end, (select max(id) from acts where xid = pg_current_xact_id())
  from (select (to_jsonb(o.*)->>'id')::uuid as id, to_jsonb(o.*) - 'id' - 'updated_at' - 'created_at' as j from old_rows o where tg_nargs < 2 or to_jsonb(o.*)->>'origin' = tg_argv[1]) p
  full join (select (to_jsonb(n.*)->>'id')::uuid as id, to_jsonb(n.*) - 'id' - 'updated_at' - 'created_at' as j, (to_jsonb(n.*)->>'created_at')::timestamptz as made from new_rows n where tg_nargs < 2 or to_jsonb(n.*)->>'origin' = tg_argv[1]) b on b.id = p.id
  cross join lateral (select jsonb_object_agg(k, p.j->k) as old, jsonb_object_agg(k, b.j->k) as new
    from (select jsonb_object_keys(coalesce(p.j, '{}') || coalesce(b.j, '{}')) as k) x where p.j->k is distinct from b.j->k) d
  where d.old is not null or d.new is not null;
  return null;
end $f$;
create or replace function ${sys}.track_truncate() returns trigger language plpgsql security definer ${path} as $f$
begin insert into log (table_id, table_name, op, act) values (tg_argv[0], tg_table_name, 'T', (select max(id) from acts where xid = pg_current_xact_id())); return null; end $f$;
create or replace function ${sys}.touch() returns trigger language plpgsql ${path} as $f$ begin new.updated_at := now(); new.id := old.id; return new; end $f$;

-- one finished step is taken once: false when this key was here before
create or replace function ${sys}.receive(p_key text, p_case text) returns boolean language plpgsql security definer ${path} as $f$
begin insert into inbox (key, case_id) values (p_key, p_case) on conflict do nothing; return found; end $f$;
create or replace function ${sys}.received(p_key text, p_tables text[]) returns void language sql security definer ${path} as $f$ update inbox set tables = p_tables where key = p_key $f$;
create or replace function ${sys}.give_back(p_keys text[]) returns void language sql security definer ${path} as $f$ delete from inbox where key = any(p_keys) and at >= now() - interval '1 hour' and cardinality(tables) = 0 $f$;
create or replace function ${sys}.hold_case(p_case text, p_table text, p_slot text, p_row uuid) returns void language sql security definer ${path} as $f$
  insert into cases (case_id, table_id, slot, row_id) values (p_case, p_table, p_slot, p_row) on conflict (case_id, table_id, slot) do update set row_id = excluded.row_id $f$;
-- who wrote each column of a row last: a person (hand · sheet · a session of its own) or a step, and when it happened
create or replace function ${sys}.last_writers(p_table text, p_row uuid) returns table (col text, via text, at timestamptz, seq bigint) language sql stable security definer ${path} as $f$
  select distinct on (k.key) k.key, coalesce(a.via, 'direct'), coalesce(a.happened_at, l.at), l.seq
  from log l left join acts a on a.id = l.act cross join lateral jsonb_each(coalesce(l.new, '{}'::jsonb)) k
  where l.table_id = p_table and l.row_id = p_row and l.op in ('I', 'U') order by k.key, l.seq desc $f$;

-- the cells a person asked to have erased, and when
create or replace function ${sys}.erased_of(p_table text, p_row uuid) returns table (col text, at timestamptz) language sql stable security definer ${path} as $f$
  select e.col, e.at from erased e where e.table_id = p_table and e.row_id = p_row $f$;
-- one line of what a person said of a value (grown.js): put in, or in the place of the same one. was: the line they were looking at ('' for none);
-- another one there now is not written over → null
create or replace function ${sys}.grown_put(a jsonb) returns uuid language plpgsql security definer ${path} as $f$
declare r uuid; v text := coalesce(a->>'view', ''); had grown_values;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat_ws(' ', 'grown', a->>'proc', a->>'step', a->>'key', a->>'case'), 0));
  select * into had from grown_values g where g.origin = 'person' and g.state = a->>'state' and g.view_id = v and g.proc = a->>'proc' and g.step = coalesce(a->>'step', '') and g.key = coalesce(a->>'key', '') and g.case_id = a->>'case';
  if a ? 'was' and coalesce(had.value, '') is distinct from coalesce(a->>'was', '') then return null; end if;
  insert into grown_values (origin, state, view_id, proc, step, key, case_id, value, src_fp, src_at, by_id, by_name)
    values ('person', a->>'state', v, a->>'proc', coalesce(a->>'step', ''), coalesce(a->>'key', ''), a->>'case', a->>'value', a->>'fp', coalesce((a->>'at')::timestamptz, clock_timestamp()), (a->>'by')::uuid, left(a->>'name', 200))
    on conflict (origin, state, view_id, proc, step, key, case_id) do update set value = excluded.value, src_fp = excluded.src_fp, src_at = excluded.src_at, by_id = excluded.by_id, by_name = excluded.by_name returning id into r;
  return r;
end $f$;
create or replace function ${sys}.grown_drop(p_ids uuid[]) returns int language plpgsql security definer ${path} as $f$
declare n int; begin delete from grown_values where id = any(p_ids) and origin = 'person'; get diagnostics n = row_count; return n; end $f$;
-- how the columns of a table were called, change by change (was.js): the log keeps the names of its time
create or replace function ${sys}.shapes(p_table text) returns table (seq bigint, was jsonb, now jsonb) language sql stable security definer ${path} as $f$
  select s.log_seq, b.cols, a.cols from structure s
    left join lateral (select x->'columns' as cols from jsonb_array_elements(s.before) x where x->>'id' = p_table limit 1) b on true
    left join lateral (select x->'columns' as cols from jsonb_array_elements(s.after) x where x->>'id' = p_table limit 1) a on true
  where a.cols is not null or b.cols is not null order by s.at $f$;

-- reading what people wrote as another kind: null when it cannot be read so
create or replace function ${sys}.as_number(v text) returns numeric language plpgsql immutable ${path} as $f$
declare s text := regexp_replace(regexp_replace(regexp_replace(normalize(v, nfkc), '[,\\s]', '', 'g'), '^([+-]?)[₩$€¥]', '\\1'), '원$', '');
begin if s ~ '^[+-]?[0-9]+([.][0-9]+)?$' then return s::numeric; end if; return null; end $f$;
create or replace function ${sys}.as_date(v text) returns date language plpgsql immutable ${path} as $f$
declare m text[] := regexp_match(btrim(v), '^([0-9]{4})[-./] ?([0-9]{1,2})[-./] ?([0-9]{1,2})[.]?$');
begin if m is null then return null; end if; return make_date(m[1]::int, m[2]::int, m[3]::int); exception when others then return null; end $f$;
create or replace function ${sys}.as_time(v text) returns timestamptz language plpgsql stable ${path} as $f$
declare d date := ${sys}.as_date(v);
begin
  if d is not null then return d::timestamp at time zone 'Asia/Seoul'; end if;
  if btrim(v) !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}[ T][0-9]{2}:[0-9]{2}' then return null; end if;
  if btrim(v) ~ '(Z|[+-][0-9]{2}:?[0-9]{2})$' then return btrim(v)::timestamptz; end if;
  return btrim(v)::timestamp at time zone 'Asia/Seoul';
exception when others then return null; end $f$;
create or replace function ${sys}.as_bool(v text) returns boolean language sql immutable ${path} as $f$
  select case when lower(btrim(v)) = any (array['true','1','y','yes','예','o','참']) then true when lower(btrim(v)) = any (array['false','0','n','no','아니오','아니요','x','거짓']) then false end $f$;

comment on schema ${sys} is ${literal(HOME)};
revoke all on all functions in schema ${sys} from public;
grant execute on function ${sys}.receive(text, text), ${sys}.received(text, text[]), ${sys}.give_back(text[]), ${sys}.hold_case(text, text, text, uuid), ${sys}.last_writers(text, uuid), ${sys}.shapes(text), ${sys}.erased_of(text, uuid), ${sys}.grown_put(jsonb), ${sys}.grown_drop(uuid[]) to ${app};
${trackSql(`${schema}_sys`, 'grown_values', VALUES, { sys: `${schema}_sys`, origin: 'person' }).join(';\n')};
reset role;
`
}
// the triggers every table of the company carries (made with the table by the change plan)
// origin: only the lines that say so are noted (what a model filled in is not)
export function trackSql(schema, table, tableId, { sys: at = `${schema}_sys`, origin = null } = {}) {
  const t = `${quoted(schema)}.${quoted(table)}`, sys = quoted(at), a = literal(tableId) + (origin ? `, ${literal(origin)}` : '')
  return ['drop trigger if exists sor_touch on ' + t, `create trigger sor_touch before update on ${t} for each row execute function ${sys}.touch()`,
    ...[['insert', 'referencing new table as new_rows'], ['update', 'referencing old table as old_rows new table as new_rows'], ['delete', 'referencing old table as old_rows']]
      .flatMap(([op, ref]) => [`drop trigger if exists sor_${op} on ${t}`, `create trigger sor_${op} after ${op} on ${t} ${ref} for each statement execute function ${sys}.track_${op}(${a})`]),
    `drop trigger if exists sor_truncate on ${t}`, `create trigger sor_truncate after truncate on ${t} for each statement execute function ${sys}.track_truncate(${a})`]
}
export const TRIGGERS = ['sor_touch', 'sor_insert', 'sor_update', 'sor_delete', 'sor_truncate']

export async function build(conn) { return DB.tx(conn, { role: null, statementMs: 30_000, lockMs: 5000 }, (c) => c.query(homeSql(conn.schema_name))) }
// a home made before this version: the same SQL once more — it only adds. It waits for nobody long: one that is busy is asked again at the next turn
export async function upgrade(conn) {
  const at = () => DB.tx(conn, { role: null, readOnly: true }, (c) => c.query(`select obj_description(oid, 'pg_namespace') as v from pg_namespace where nspname = $1`, [DB.sysOf(conn)])).then((r) => r.rows[0]?.v || null)
  if (await at() === HOME) return false
  await DB.patient(() => DB.tx(conn, { role: null, statementMs: 60_000 }, async (c) => { await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sor-home:${conn.schema_name}`]); await c.query(homeSql(conn.schema_name)) }))
  return true
}
// the company's home, made the first time it is needed (two servers at once: one row, the same SQL)
export async function ensureHome(user, tenant = config.tenantId) {
  const had = await DB.home(tenant)
  if (had) return had
  await q(`insert into pro_sor_connections (tenant_id, kind, name, schema_name, created_by) values ($1,'inside',$2,$3,$4) on conflict do nothing`, [tenant, L('회사 자료', 'Company data'), DB.schemaFor(tenant), user?.id || null])
  const conn = await DB.home(tenant)
  try { await build(conn) } catch (e) {
    if (e.code === '23505' || e.code === '42710' || e.code === 'XX000') { await build(conn); return conn } // the other server made it in the same moment
    await q(`delete from pro_sor_connections where id=$1 and not exists (select 1 from pro_sor_owners where connection_id=$1)`, [conn.id])
    throw e
  }
  return conn
}
