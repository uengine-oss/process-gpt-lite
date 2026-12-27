// 회사 자료의 지난날을 변경 기록으로 꺼낸다(운영자). 지금 자료는 바꾸지 않는다: 꺼낸 표는 회사의 _sys 스키마에 사본으로 놓이고, 개인정보를 지우면 거기서도 지워지며, 이레 뒤에 치워진다. 꺼낸 사람은 checks 에 남는다.
//   cd server && node scripts/company-data-past.mjs <회사 id>                         꺼낼 수 있는 날의 목록
//   cd server && node scripts/company-data-past.mjs <회사 id> <날의 id> --by=<꺼내는 사람> [테이블 id…]   그날의 표를 만든다
import * as DB from '../lib/sor/db.js'
import * as CH from '../lib/sor/change.js'
import { marks } from '../lib/sor/past.js'
import { upgrade } from '../lib/sor/provision.js'
import { withTenant } from '../lib/tenant.js'
import { pool } from '../lib/supa.js'

const args = process.argv.slice(2), by = args.find((x) => x.startsWith('--by='))?.slice(5).trim(), [tenant, id, ...tables] = args.filter((x) => !x.startsWith('--by='))
if (!tenant || (id && !by)) { console.error('usage: node scripts/company-data-past.mjs <company id> [<day id> --by=<your name> [<table id> …]]'); process.exit(2) }
try {
  await withTenant(tenant, async () => {
    const conn = await DB.home(tenant)
    if (!conn) throw new Error('this company has no data yet')
    await upgrade(conn)
    if (!id) { for (const m of await DB.tx(conn, { role: 'own', readOnly: true }, (c) => marks(c, conn))) console.log(m.id, m.at.toISOString(), m.shape.map((t) => t.id).join(' ')); return }
    for (const r of await CH.past(conn, { mark: id, tables: tables.length ? tables : null, by })) console.log(r.table, r.copy ? `"${DB.sysOf(conn)}"."${r.copy}" · ${r.rows} rows · from ${r.from}` : `cannot be made: ${r.why}`)
  })
} catch (e) { console.error(e.message); process.exitCode = 1 } finally { await pool.end() }
