#!/bin/bash
# Test the migration against a temporary, socket-only cluster. Run from repo root.
set -euo pipefail
w=$(mktemp -d /tmp/model-retry-pg.XXXXXX)
clean() { env -i PATH="$PATH" HOME="$w" "$@"; }
clean initdb -U postgres -A trust -E UTF8 --locale=C -D "$w/db" >"$w/init.log"
trap 'clean pg_ctl -D "$w/db" stop >/dev/null && rm -rf -- "$w"' EXIT
clean pg_ctl -D "$w/db" -l "$w/server.log" -o "-p 19529 -k $w -h ''" start
pg() { clean psql -X -v ON_ERROR_STOP=1 -U postgres -h "$w" -p 19529 -d postgres "$@"; }
pg -c 'create role anon; create role authenticated;'
apply=server/sql/090_model_retry.sql
verify=server/sql/verify/090_model_retry.sql
pg -f "$apply" -f "$apply" -c 'begin read only' -f "$verify" -c 'commit'
for role in anon authenticated; do
  for stmt in 'select * from pro_model_retry' "insert into pro_model_retry values ('x','a','1','key','running')" 'update pro_model_retry set state=null' 'delete from pro_model_retry'; do
    if pg -c "set role $role; $stmt" >"$w/attempt" 2>&1; then exit 1; fi
    grep -q 'permission denied for table pro_model_retry' "$w/attempt"
  done
  for stmt in 'select * from pro_model_retry_settings' "insert into pro_model_retry_settings(tenant_id) values ('x')" 'update pro_model_retry_settings set enabled=true' 'delete from pro_model_retry_settings'; do
    if pg -c "set role $role; $stmt" >"$w/attempt" 2>&1; then exit 1; fi
    grep -q 'permission denied for table pro_model_retry_settings' "$w/attempt"
  done
  echo "PASS $role denied direct SELECT/INSERT/UPDATE/DELETE (run records and company settings)"
done
pg -c "insert into pro_model_retry values ('t1','a','1','key','running'), ('t2','a','1','key','running'), ('t1','b','1','key','running')"
if pg -c "insert into pro_model_retry values ('t1','a','1','key','running')" >"$w/attempt" 2>&1; then exit 1; fi
grep -q 'duplicate key' "$w/attempt"
echo 'PASS distinct tenant and user keys, duplicate rejected'
if pg -c 'begin; grant select (skill) on pro_model_retry to authenticated' -f "$verify" -c rollback >"$w/attempt" 2>&1; then exit 1; fi
grep -q 'unexpected access for authenticated' "$w/attempt"
echo 'PASS column grant detected'
pg -f "$verify"
