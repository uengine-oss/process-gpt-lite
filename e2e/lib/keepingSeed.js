// A company with a few days of its data behind it (tests/feature/restore-from-change-log.spec.js and its demo). The days, the copies and what the daily look
// finds are made by the server's own functions; days(n, …) adds the looks of the days before, which no test can wait for
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from './localStack.js'

export const TENANT = 'sor-test-rfcl'
export async function boot({ slug = 'rfcl', ...ports }) {
  process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
  const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'rfcl-')), NOWHERE = 'http://127.0.0.1:9', at = (f) => path.join(REPO, f), lib = (f) => import(at(`server/lib/sor/${f}.js`))
  const FX = await import(at('server/test/fixtures/sor.mjs'))
  const S = await startStack({ tenant: TENANT, ...ports, env: { PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_COMPLETION_URL: NOWHERE, PRO_DEEPAGENTS_URL: NOWHERE, PRO_FOLDERS_ROOT: path.join(DIR, 'folders') } })
  const W = await FX.world({ admin: '백도현' }), me = W.admin
  const join = async (key, name, admin) => { const p = await S.person(`pro-rt-${slug}-${key}@uengine.org`, name); await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id); if (admin) await S.q('update users set is_admin=true where id=$1', [p.id]); return p }
  const BOSS = await join('a', '정하윤', true), MATE = await join('b', '문가람', false)
  const SOR = await lib('index'), CH = await lib('change'), CK = await lib('check'), BA = await lib('base'), PV = await lib('provision'), DB = await lib('db')
  const conn = await PV.ensureHome(me), $ = (s) => s.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`), sql = (s, p) => S.q($(s), p)
  const ops = [{ op: 'add_table', id: 't-customer', name: 'customers', label: '고객', see: 'team', title: 'c-name', columns: [{ id: 'c-name', name: 'name', label: '이름', kind: 'text', required: true }, { id: 'c-grade', name: 'grade', label: '등급', kind: 'choice', choices: ['핵심', '일반'] }] },
    { op: 'add_table', id: 't-order', name: 'orders', label: '주문', see: 'team', title: 'o-name', columns: [{ id: 'o-customer', name: 'customer_id', label: '고객', ref: 't-customer' }, { id: 'o-name', name: 'name', label: '건명', kind: 'text' }, { id: 'o-amount', name: 'amount', label: '금액', kind: 'money', unit: 'KRW' }] }]
  const v = await SOR.preview(me, { ops }); await SOR.apply(me, { ops, token: v.token })
  const add = (t, vals) => SOR.rows.add(me, null, t, { vals }).then((r) => r.id), folk = []
  for (const [i, n] of ['가람상사', '나래정밀', '다온물류', '라온테크'].entries()) folk.push(await add('t-customer', { 'c-name': n, 'c-grade': i % 2 ? '일반' : '핵심' }))
  const orders = []; for (let i = 0; i < 12; i++) orders.push(await add('t-order', { 'o-customer': folk[i % 4], 'o-name': `부품 주문 ${i + 1}`, 'o-amount': 120000 * (i + 1) }))
  // a day ends: the set of that day; then people work on
  const day = async () => (await CH.daily(conn, { now: true })).marked
  const work = async (k) => { await SOR.rows.edit(me, null, 't-order', orders[k % 12], { vals: { 'o-amount': 990000 + k } }); await add('t-order', { 'o-customer': folk[k % 4], 'o-name': `추가 주문 ${k}`, 'o-amount': 50000 }) }
  const days = async (n, { kinds = ['day'], result = 'same' } = {}) => { for (const kind of kinds) await sql(`insert into $sys.checks (at, kind, table_id, label, result, rows) select now() - make_interval(days => g), $2, x->>'id', x->>'label', $3, 12 from generate_series(1, $1) g, (select shape from $sys.marks order by at desc limit 1) m, jsonb_array_elements(m.shape) x`, [n, kind, result]) }
  const stop = async () => {
    fs.mkdirSync(at('e2e/reports'), { recursive: true }); fs.writeFileSync(at(`e2e/reports/bff-${TENANT}.log`), S.logs.join(''))
    await BA.discard(await DB.tx(conn, { role: 'own' }, (c) => BA.forget(c, conn))).catch(() => {})
    await W.clean(); await S.q('delete from auth.users where id::text = any($1)', [[BOSS.id, MATE.id]]).catch(() => {}); await S.stop(); fs.rmSync(DIR, { recursive: true, force: true })
  }
  return { S, BOSS, MATE, me, conn, sql, SOR, CH, CK, BA, day, work, days, stop }
}
