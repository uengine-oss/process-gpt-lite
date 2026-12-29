// 다른 서버 하나의 대역: 자리를 잡고 'held' 를 적은 뒤 붙들고 있는다. 인자: 회사 · 사람 · 문장이 도는 초
const [, , tenant, user, secs] = process.argv
const { count } = await import('../../lib/sor/turns.js')
const { pool } = await import('../../lib/supa.js')
await count({ tenant, user }, async (c) => { process.stdout.write('held\n'); await c.query('select pg_sleep($1)', [Number(secs)]) }).catch((e) => process.stdout.write(`${e.code}\n`))
await pool.end()
