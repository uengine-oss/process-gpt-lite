// 프로세스 마이닝 → 정식 등록 → 메일 라우팅, 그리고 검토 카드의 앞 단계 산출물 칩.
// 반복된 메일 업무의 인계 기록(handover_events)을 process-miner 가 패턴으로 묶고(관리자 추천), 정식 등록하면
// process-gpt 정의(save_contract)가 되고 다음 비슷한 메일이 그 프로세스로 간다. 검토자는 앞 단계 산출물을 연다.
// (server/lib/mining/*, routes/mining.js, StepOutputs.vue · process-miner :8015 필요한 시험은 없으면 건너뜀 — 따로 된 「마이닝」 화면은 2026-12-09 지도에 흡수)
import { test, expect, api, RUN } from '../../lib/fixtures.js'
import { lock as lockDb } from '../../lib/db.js'
import { retireInstance, XLSX, MIME } from '../../lib/seed.js'
import { LOCAL_API, PGPT_URL, TENANT } from '../../lib/env.js'

// the dev stack's process-miner (the one ProcessGPT's gateway also routes /process-miner to)
const MINER = (process.env.MINER_URL || (LOCAL_API ? 'http://127.0.0.1:8015' : '')).replace(/\/$/, '')
const minerUp = async () => !!MINER && fetch(`${MINER}/health`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false)

test.describe('프로세스 마이닝 (lib/mining)', () => {
  // (2026-12-09 PO 2차 검수 「마이닝은 기존 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수」 — change mining-admin-project-cases, D-1209-03: 따로 된
  // 「마이닝」 화면은 회사 프로세스 지도에 흡수됐고, 그 화면만 부르던 경로는 없다. 지도가 쓰는 추천 목록(「새 프로세스」의 「마이닝 추천」 재료)은 관리자만.
  // 지도 안의 원천 필터 · 옛 주소 · 들어가는 곳 없음은 e2e F-MAP-01~05, 서버는 server/test/mapSources*.test.js)
  test('F-MN-01 추천 목록은 관리자만(일반 사용자 403) — 「마이닝」 화면만 부르던 경로(/mining/me · scan · unclassified · 하나 · 대화 · 등록 · 보류 · project-flows)는 없다(404)', async ({ as }) => {
    const u = await as('mn-user')
    expect((await u.get('/mining/suggestions')).status).toBe(403)
    const id = '00000000-0000-4000-8000-000000000000'
    for (const [m, p] of [['get', '/mining/me'], ['post', '/mining/scan'], ['get', '/mining/unclassified'], ['get', `/mining/suggestions/${id}`], ['get', `/mining/suggestions/${id}/talk`],
      ['post', `/mining/suggestions/${id}/register`], ['post', `/mining/suggestions/${id}/hold`], ['get', '/mining/project-flows']]) {
      expect((await u[m](p)).status, `${m} ${p}`).toBe(404)
    }
  })

  test('F-MN-01b 옛 「마이닝」 주소는 회사 프로세스 지도로 — 영어에서도(화면 이름 「Company process map」)', async ({ browser }) => {
    // (the English demo tenant: English only; an English account is pro-en-fix-*, a Korean one pro-rt-fix-*)
    for (const lang of TENANT === 'en-demo' ? ['en'] : ['ko', 'en']) {
      const u = api.client(await api.login(lang === 'en' ? `pro-en-fix-mining-${TENANT === 'en-demo' ? 'en' : 'local'}@uengine.org` : 'pro-rt-fix-mining-viewer@uengine.org'))
      await u.post('/profile', { name: lang === 'en' ? 'Alex Kim' : '김알렉스', birth: '1990-01-01', onboarded: true })
      expect((await u.put('/me/lang', { lang })).status).toBe(200)
      const ctx = await browser.newContext({ locale: lang === 'en' ? 'en-US' : 'ko-KR', baseURL: PGPT_URL })
      await ctx.addInitScript(([s, l]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgl-lang', l) } }, [JSON.stringify(u.s), lang])
      const page = await ctx.newPage()
      try {
        await page.goto('/mining')
        // (a company without the map: the 「프로세스」 tab's list — /routines)
        await expect(page).toHaveURL(/\/(process-map|routines)/, { timeout: 30_000 })
        await expect(page.getByTestId('onto-mining-link')).toHaveCount(0)
        await expect(page.getByTestId('routine-mining-link')).toHaveCount(0)
      } finally { await ctx.close() }
    }
  })

  test('F-MN-02 인계 기록 4건 → process-miner 가 한 패턴으로 묶고 순서대로 도출 → 정식 등록 계약(단계·폼·에이전트)', async ({ db, lib, cleanup }) => {
    test.skip(!(await minerUp()), `process-miner 에 닿지 않음 (${MINER || 'MINER_URL 없음'}) — 설치 번들은 mining 프로필에서만 띄움`)
    // labels unique to this run: the pattern never merges with the tenant's real cases, and with no
    // pro_mining_cases rows the server's own scan never turns it into a recommendation
    const L = (s) => `회귀${RUN} ${s}`
    const steps = [[L('접수'), false], [L('초안 작성'), true], [L('검토'), false], [L('회신'), false]]
    const cases = [0, 1, 2, 3].map((i) => `rt-mining:${RUN}:${i}`)
    cleanup(() => db.q('delete from handover_events where tenant_id=$1 and case_id = any($2)', [db.tenant, cases]))
    const t0 = Date.now() - 3 * 3600_000
    for (const [ci, c] of cases.entries()) {
      for (const [si, [label, agent]] of steps.entries()) {
        await db.q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, to_user_id, to_user_name, to_is_agent,
                     activity_label, next_activity_label, norm_activity_label, occurred_at)
                    values ($1,$2,$2,$3,$4,$5,$6,$7,$8,$8,$8,$9)`,
        [db.tenant, c, agent ? 'agent_delegation' : 'chat_handover', !agent, agent ? 'rt-agent' : 'rt-person', agent ? '회귀 에이전트' : '회귀 담당', agent,
          label, new Date(t0 + ci * 600_000 + si * 60_000).toISOString()])
      }
    }
    // the miner checks the caller: the Lite server calls it with the service_role key (lib/mining/service.js)
    const { config } = await lib('config.js')
    const auth = { Authorization: `Bearer ${config.serviceKey}` }
    const pats = await (await fetch(`${MINER}/patterns?tenant_id=${encodeURIComponent(db.tenant)}&min_cases=4`, { headers: auth })).json()
    const p = pats.patterns.find((x) => x.case_ids.some((id) => cases.includes(id)))
    expect(p, '패턴').toBeTruthy()
    expect([...p.case_ids].sort()).toEqual([...cases].sort())
    expect(p.main_variant).toEqual(steps.map(([l]) => l))
    const disc = await fetch(`${MINER}/discover`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tenant_id: db.tenant, process_id: `rt_mined_${RUN}`, name: '회귀 마이닝', case_ids: p.case_ids }) })
    expect(disc.status).toBe(200)
    const { definition } = await disc.json()
    expect(definition.activities.map((a) => a.name)).toEqual(steps.map(([l]) => l))
    // what 정식 등록 hands to process-gpt's save_contract (no save here)
    const { buildContract } = await lib('lib/mining/service.js')
    const c = buildContract({ process_id: `rt_mined_${RUN}`, name: '회귀 마이닝', summary: '', definition, pattern: p })
    expect(c.type).toBe('process-definition-result')
    const acts = c.processDefinition.elements.filter((e) => e.elementType === 'Activity')
    expect(acts.map((a) => a.name)).toEqual(steps.map(([l]) => l))
    expect(c.forms).toHaveLength(acts.length)
    expect(c.processDefinition.elements.filter((e) => e.elementType === 'Event').map((e) => e.type).sort()).toEqual(['EndEvent', 'StartEvent'])
    expect(c.processDefinition.elements.filter((e) => e.elementType === 'Sequence').length).toBeGreaterThanOrEqual(acts.length + 1)
  })

  test('F-MN-03 등록된 프로세스의 라우팅 기준: 메일의 업무 범주가 등록 프로세스의 범주와 같을 때 (2026-11-11)', async ({ lib }) => {
    // the rule routeMail applies to the next mail (lib/mining/service.js): the mail's 업무 범주, not step words
    const { registeredFor } = await lib('lib/mining/service.js')
    const regs = [{ name: '설계 제안·견적 대응', pattern: { category: '매장 설계' } }, { name: '행사 견적·고객 회신', pattern: { category: '행사 견적' } }]
    expect(registeredFor(regs, '매장 설계')?.name).toBe('설계 제안·견적 대응')
    expect(registeredFor(regs, '행사 견적')?.name).toBe('행사 견적·고객 회신')
    expect(registeredFor(regs, '교육 일정표'), '범주가 맞는 등록 프로세스가 없으면 맡지 않음').toBeNull()
  })
})

test.describe('검토 카드의 앞 단계 산출물 (StepOutputs · GET /todos/:id/outputs)', () => {
  const DEF = 'doc_ai_draft_approval'
  test('F-PR-03 담당자는 앞 단계 산출물을 보고 자기 카드로 연다, 참여하지 않은 사람은 403', async ({ as, db, cleanup }) => {
    test.setTimeout(300_000)
    const a = await as('so-owner'), mate = await as('so-mate'), out = await as('so-outsider')
    test.skip((await a.get(`/processes/${DEF}`)).status !== 200, `프로세스 정의 ${DEF} 가 없음 — lite 프로필에는 프로세스 엔진과 예제 정의가 없음 (full 프로필에서 확인)`)
    await a.get('/team'); await mate.get('/team')
    const release = await lockDb('role:doc_ai_draft_approval:기안자')
    cleanup(release)
    cleanup(() => a.put('/roles', { defId: DEF, role: '기안자', userId: null }))
    expect((await a.put('/roles', { defId: DEF, role: '기안자', userId: mate.id })).status).toBe(200)
    const st = await a.post(`/processes/${DEF}/start`, { values: {} }, { timeout: 180_000 })
    expect(st.status, st.text).toBe(200)
    const inst = st.body.instId
    cleanup(() => retireInstance(inst))
    let todo
    await expect.poll(async () => { todo = (await mate.get('/todos')).body.find((t) => t.proc_inst_id === inst); return !!todo }, { timeout: 120_000, intervals: [3000] }).toBe(true)
    // the finished first step left a file (what an agent step's form file / output_url looks like)
    const up = await api.upload(a.token(), '기안 근거.xlsx', MIME.xlsx, await XLSX([['항목', '금액'], ['대관', 1]]))
    await expect.poll(async () => (await db.q(`update todolist set output_url=$2 where proc_inst_id=$1 and status='DONE' returning id`, [inst, up.url])).length, { timeout: 60_000, intervals: [2000] }).toBeGreaterThan(0)
    const o = await mate.get(`/todos/${todo.id}/outputs`)
    expect(o.status, o.text).toBe(200)
    expect(o.body.files.map((f) => f.url)).toContain(up.url)
    expect((await out.get(`/todos/${todo.id}/outputs`)).status).toBe(403)
    expect((await out.post(`/todos/${todo.id}/outputs/open`, { url: up.url })).status).toBe(403)
    expect((await mate.post(`/todos/${todo.id}/outputs/open`, { url: 'https://example.com/x.xlsx' })).status).toBe(404)
    // open: the reviewer's own file card (source_url), the same one on the second open
    const c1 = await mate.post(`/todos/${todo.id}/outputs/open`, { url: up.url })
    expect(c1.status, c1.text).toBe(200)
    expect(c1.body).toMatchObject({ kind: 'file', content: { source_url: up.url } })
    expect((await mate.post(`/todos/${todo.id}/outputs/open`, { url: up.url })).body.id).toBe(c1.body.id)
    expect((await mate.get('/todos/00000000-0000-4000-8000-000000000000/outputs')).status).toBe(404)
  })
})
