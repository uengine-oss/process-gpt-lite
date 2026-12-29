// 여러 사람이 함께 물을 때 업무 화면이 느려지는지 잰다(design 「여러 사용자 · 여러 대일 때」 — 함께 도는 수 넷을 맞춘다). 모델이 필요 없다. 쓰는 법은 --help.
import fs from 'node:fs'
import path from 'node:path'
import { fork } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import * as F from '../../test/fixtures/sor.mjs'
import { FLOWS, clean, throwaway } from './company.mjs'

const HELP = `지어낸 건을 많이 넣고, 여러 사람이 원본을 바로 세는 동안 보드 목록과 건 하나를 여는 시간을 잽니다. 끝나면 지웁니다.

  node eval/dataQuestions/load.mjs [고르기]      (server 폴더에서. 버리는 DB 를 PRO_DB_HOST · PRO_DB_PORT · POSTGRES_PASSWORD 로 줍니다)

  --cases 10000     건 수(100000 까지)       --text 0       건마다 산출물에 더 넣을 글의 길이(글자)
  --people 8        함께 묻는 사람           --each 2       한 사람이 한꺼번에 여는 통계의 수
  --servers 2       앱 서버의 수(프로세스)   --seconds 10   설정마다 재는 시간
  --caps 사람/회사/서버/전체,…   견줄 설정(PRO_SOR_COUNT_PERSON · _COMPANY · _SERVER · _ALL)
                    없으면 1/2/2/4 · 2/3/4/8(지금) · 2/6/6/12 · 100/100/100/100(묶지 않음)
  --out <파일.json>`
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1] ?? d }, int = (k, d, max) => { const n = Number(arg(k, d)); return Number.isInteger(n) && n >= 0 && n <= max ? n : d }
const at = (xs, p) => (xs.length ? xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(xs.length * p) - 1)] : null), ms = (n) => (n === null ? '–' : Math.round(n))
const exists = (f) => fs.existsSync(new URL(`../../lib/sor/${f}`, import.meta.url))

if (process.env.DQ_LOAD) await server(JSON.parse(process.env.DQ_LOAD))
else await main()

// ---------- 앱 서버 하나: 묻는 사람들과 업무 화면이 같은 연결(pool)을 쓴다 ----------
async function server(job) {
  console.log = console.warn = () => {}
  const { pool } = await import('../../lib/supa.js'), { INVOLVED, getInstance } = await import('../../lib/processes.js'), { listBoards } = await import('../../lib/boards/service.js')
  const T = await import('../../lib/sor/turns.js'), S = job.real ? await import('../../lib/sor/stats.js') : null, out = { board: [], one: [], asked: [], waited: [], busy: 0, failed: {} }
  // origin.js 가 생기기 전에는 같은 일을 하는 SQL 을 여기 적은 대로 센다(자리는 제품의 turns.js 로 잡는다)
  const sql = `select t.output->$4->>'currency' as k, count(*)::int as n, sum(public.pro_sor_as_number(t.output->$4->>'amount'))::text as v from bpm_proc_inst i
    join todolist t on t.proc_inst_id = i.proc_inst_id and t.activity_id = 'request' and t.status = 'DONE' where i.tenant_id=$1 and not coalesce(i.is_deleted,false) and i.proc_def_id = $5 and ${INVOLVED} group by 1`
  const amount = { column: `@def/${job.def}/request/amount` }, plan = { table: 'cases', measures: [{ op: 'sum', ...amount }], group: [{ column: `@def/${job.def}/request/currency` }] }
  const count = async (p) => {
    const r = S ? await S.run(p, null, plan) : await T.count({ tenant: F.TENANT, user: p.id }, (c) => c.query(sql, [F.TENANT, p.email, p.id, `${job.def}_request_form`, job.def]))
    if ((S ? r.rows : r.out.rows).length < 2) throw new Error('통화 둘의 합이 나오지 않음') // (빈 답을 재지 않는다)
    return { waited: (S ? r.waited_ms : r.waited) || 0 }
  }
  const timed = async (list, fn) => { const t = performance.now(); try { await fn(); list.push(performance.now() - t) } catch (e) { const k = `${e.code || ''} ${String(e.message).slice(0, 80)}`; if (e.code === 'busy') out.busy++; else out.failed[k] = (out.failed[k] || 0) + 1 } }
  await listBoards(job.people[0]); await getInstance(job.ids[0], job.people[0]) // (처음 한 번은 재지 않는다)
  const end = Date.now() + job.seconds * 1000, going = () => Date.now() < end, rest = (n) => new Promise((r) => setTimeout(r, n))
  let k = 0
  await Promise.all([
    ...job.askers.flatMap((p) => Array.from({ length: job.each }, async () => { while (going()) await timed(out.asked, async () => { out.waited.push((await count(p)).waited) }) })),
    (async () => { while (going()) { await timed(out.board, () => listBoards(job.people[k++ % job.people.length])); await rest(100) } })(),
    (async () => { while (going()) { const p = job.people[k++ % job.people.length]; await timed(out.one, () => getInstance(job.ids[k % job.ids.length], p)); await rest(100) } })(),
  ])
  await pool.end()
  await new Promise((r) => process.send(out, r)); process.exit(0)
}

// ---------- 자료를 넣고 설정마다 서버들을 띄운다 ----------
async function main() {
  if (process.argv.includes('--help')) { console.log(HELP); process.exit(0) }
  if (!throwaway()) { console.error('버리는 DB 를 환경으로 주세요: PRO_DB_HOST=127.0.0.1 PRO_DB_PORT=… POSTGRES_PASSWORD=…'); process.exit(2) }
  if (!exists('turns.js')) { console.error('lib/sor/turns.js 가 아직 없습니다'); process.exit(2) }
  const cases = int('cases', 10_000, 100_000), people = Math.max(1, int('people', 8, 50)), each = Math.max(1, int('each', 2, 10)), servers = Math.max(1, int('servers', 2, 6)), seconds = Math.max(2, int('seconds', 10, 120)), text = int('text', 0, 20_000)
  const caps = arg('caps', '1/2/2/4,2/3/4/8,2/6/6/12,100/100/100/100').split(',').map((s) => s.split('/').map(Number))
  if (caps.some((c) => c.length !== 4 || c.some((n) => !Number.isInteger(n) || n < 1))) { console.error('--caps 는 사람/회사/서버/전체 의 꼴입니다'); process.exit(2) }
  const real = exists('origin.js') && exists('coverage.js')
  await F.env({ PGPT_ROOT: '/nonexistent', PRO_SUPABASE_URL: 'http://127.0.0.1:9', SERVICE_ROLE_KEY: 'eval', ANON_KEY: 'eval' })
  const W = await F.world(), rows = []
  let code = 0
  try {
    const who = []; for (let i = 0; i < people; i++) who.push(await W.person(`구성원 ${i + 1}`, `p${i}`))
    const f = FLOWS.buy, def = await W.define('buy', { id: `dq_load_${W.stamp}`, name: f.name, steps: f.steps, forms: f.forms }), from = Date.now()
    // 건마다 구성원 셋이 함께한다. 단계 둘: 신청(끝남, 금액이 적힘)과 승인(열에 셋은 끝나지 않음)
    for (let lo = 1; lo <= cases; lo += 5000) {
      const v = [F.TENANT, def, lo, Math.min(cases, lo + 4999), who.map((p) => p.id), text]
      await W.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, end_date, participants, current_activity_ids, updated_at)
        select $2::text || '.' || md5($2::text || i), '구매-' || i, $2, $1, (case when i % 10 < 3 then 'RUNNING' else 'COMPLETED' end)::process_status, d, case when i % 10 >= 3 then d + interval '2 days' end,
          array[($5::text[])[1 + i % cardinality($5::text[])], ($5::text[])[1 + (i * 7 + 1) % cardinality($5::text[])], ($5::text[])[1 + (i * 3 + 2) % cardinality($5::text[])]], case when i % 10 < 3 then '{approve}'::text[] else '{}' end, d at time zone 'Asia/Seoul'
        from (select i, (now() at time zone 'Asia/Seoul') - make_interval(mins => i * 13 % 500000 + 3000) as d from generate_series($3::int, $4::int) i where $6::int >= 0) s`, v)
      await W.q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, end_date, output)
        select gen_random_uuid(), $1, ($5::text[])[1 + i % cardinality($5::text[])], c, c, $2, s.k, s.n, (case when s.k = 'request' or i % 10 >= 3 then 'DONE' else 'IN_PROGRESS' end)::todo_status, d, case when s.k = 'request' or i % 10 >= 3 then d + interval '1 day' end,
          case when s.k = 'request' then jsonb_build_object($2::text || '_request_form', jsonb_build_object('item', '모니터', 'amount', to_char((i * 7919 % 900 + 10) * 1000, 'FM9,999,999'), 'currency', case when i % 5 = 0 then 'USD' else 'KRW' end, 'why', repeat('가', $6::int))) end
        from (select i, $2::text || '.' || md5($2::text || i) as c, (now() at time zone 'Asia/Seoul') - make_interval(mins => i * 13 % 500000 + 3000) as d from generate_series($3::int, $4::int) i) x cross join (values ('request', '신청'), ('approve', '승인')) s(k, n)`, v)
    }
    await W.q('analyze bpm_proc_inst'); await W.q('analyze todolist')
    const ids = (await W.q('select proc_inst_id as id from bpm_proc_inst where tenant_id=$1 order by md5(proc_inst_id) limit 50', [F.TENANT])).map((r) => r.id)
    console.log(`건 ${cases}개를 ${((Date.now() - from) / 1000).toFixed(1)}초에 넣음 · 서버 ${servers} · 묻는 사람 ${people}명이 ${each}개씩 · 설정마다 ${seconds}초 · ${real ? 'stats.run 으로 셈' : 'origin.js 가 아직 없어 같은 일을 하는 SQL 을 turns.js 의 자리에서 셈'}\n`)
    console.log(`| 사람/회사/서버/전체 | 센 수(초마다) | 세기 절반 · 95%(ms) | 기다림 95%(ms) | 자리 없음 | 보드 목록 절반 · 95% · 가장 긴 것(ms) | 건 하나 절반 · 95% · 가장 긴 것(ms) | 실패 |\n|${'---|'.repeat(8)}`)
    // 앞과 뒤에 아무도 묻지 않을 때를 잰다: 컴퓨터가 그사이 느려졌으면 두 값이 다르다
    for (const cap of [null, ...caps, null]) {
      const [person, company, one, total] = cap || [1, 1, 1, 1], outs = await Promise.all(Array.from({ length: servers }, (_, n) => new Promise((ok, no) => {
        const job = { people: who, askers: cap ? who.filter((_, i) => i % servers === n) : [], each, seconds, def, ids, real }
        const child = fork(fileURLToPath(import.meta.url), [], { cwd: path.dirname(fileURLToPath(import.meta.url)), env: { ...process.env, DQ_LOAD: JSON.stringify(job), PRO_SOR_COUNT_PERSON: person, PRO_SOR_COUNT_COMPANY: company, PRO_SOR_COUNT_SERVER: one, PRO_SOR_COUNT_ALL: total } })
        let got = null
        child.on('message', (m) => { got = m }); child.on('error', no); child.on('exit', (c) => (got ? ok(got) : no(new Error(`서버가 답 없이 끝남(${c})`))))
      })))
      const x = { board: [], one: [], asked: [], waited: [], busy: 0, failed: {} }
      for (const o of outs) { for (const k of ['board', 'one', 'asked', 'waited']) x[k].push(...o[k]); x.busy += o.busy; for (const [k, n] of Object.entries(o.failed)) x.failed[k] = (x.failed[k] || 0) + n }
      const three = (l) => `${ms(at(l, 0.5))} · ${ms(at(l, 0.95))} · ${ms(at(l, 1))}`, bad = Object.values(x.failed).reduce((a, b) => a + b, 0), name = cap ? cap.join('/') : rows.length ? '아무도 묻지 않음(뒤)' : '아무도 묻지 않음(앞)'
      rows.push({ name, asked: x.asked.length, per_s: x.asked.length / seconds, count: [at(x.asked, 0.5), at(x.asked, 0.95)], wait95: at(x.waited, 0.95), busy: x.busy, board: [0.5, 0.95, 1].map((p) => at(x.board, p)), one: [0.5, 0.95, 1].map((p) => at(x.one, p)), failed: x.failed })
      console.log(`| ${name} | ${(x.asked.length / seconds).toFixed(1)} | ${ms(at(x.asked, 0.5))} · ${ms(at(x.asked, 0.95))} | ${ms(at(x.waited, 0.95))} | ${x.busy} | ${three(x.board)} | ${three(x.one)} | ${bad} |`)
      for (const [k, n] of Object.entries(x.failed)) console.log(`  실패 ${n}: ${k}`)
      if (bad) code = 1
    }
    if (arg('out')) fs.writeFileSync(arg('out'), JSON.stringify({ at: new Date().toISOString(), cases, people, each, servers, seconds, text, real, rows }, null, 2))
  } catch (e) { console.error(e); code = 1 } finally {
    await W.q('delete from todolist where tenant_id=$1', [F.TENANT]); await W.q('delete from bpm_proc_inst where tenant_id=$1', [F.TENANT])
    await clean(W); await W.pool.end()
  }
  process.exit(code)
}
