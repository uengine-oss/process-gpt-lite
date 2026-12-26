// 업무 기록 화면(change openspec/changes/process-system-of-record — 스펙 process-record, 서버 server/lib/records · routes/records.js, 화면
// src/views/RecordView.vue · src/components/records). 서버 규칙은 server/test/records*.test.js 가 본다 — 여기는 사람이 화면에서 하는 일.
//   F-PSR-01 (PC) 관리자가 켠다: 프로세스 고르기 → 꾸러미의 연결 확인(민감 여부를 정하지 않은 항목은 민감) → 켜면 이미 끝난 단계까지 쌓임
//   F-PSR-02 (PC) 표 → 한 줄 → 고치기 · 이력, 단계를 다시 내면 겹친 칸은 덮지 않고 「확인할 것」
//   F-PSR-03 (PC) 엑셀로 열기 → 저장: 「N칸 반영 · M칸 확인 필요」, 시트가 새 것으로 바뀜 (편집기는 대역 — 진짜 이음오피스 아님)
//   F-PSR-04 (PC · 휴대폰 · 밝게/어둡게) 통계: 아는 재료의 숫자 그대로
//   F-PSR-05 (PC · 휴대폰) 확인할 것: 두 값 가운데 고르기 · 비슷한 고객사 합치기
//   F-PSR-06 (PC) 담당자는 자기 건만 · 민감 항목 비공개 · 켜기 · 설정 단추 없음, 값 지우기는 지워지지 않는 곳을 말함
//   F-PSR-07 (PC) 프로세스가 바뀌면 알리고 전 연결로 계속, 연결을 다시 확인
//   F-PSR-08 (휴대폰 · 어둡게 · 영어) 카드 목록 · 한 줄 · 영어 화면에 한국어 조작 글이 남지 않음
// 자기 스택(lib/localStack.js — 회사 rec-test-ui)과 지어낸 자료(가나정밀). 모델은 없는 주소.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run psr -- npx playwright test --project=feature tests/feature/process-records.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { createRequire } from 'node:module'
import { startStack, REPO } from '../../lib/localStack.js'

process.env.PRO_TENANT_ID = 'rec-test-ui'
process.env.PRO_BACKGROUND = '0'
const ExcelJS = createRequire(path.join(REPO, 'server/package.json'))('exceljs')
const FX = await import(path.join(REPO, 'server/test/fixtures/records.mjs'))
const { admin: storage } = await import(path.join(REPO, 'server/lib/supa.js'))

test.describe.configure({ mode: 'serial', timeout: 300_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const TENANT = 'rec-test-ui'
const SHOTS = path.join(REPO, 'openspec/changes/process-system-of-record/e2e')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'

const FORMS = {
  intake: [{ key: 'subject', text: '건명', type: 'text' }, { key: 'company', text: '고객사', type: 'text' }, { key: 'contact', text: '담당자 연락처', type: 'tel' }, { key: 'channel', text: '들어온 길', type: 'select', items: [{ web: '홈페이지' }, { ref: '소개' }, { fair: '전시회' }] }, { key: 'due', text: '납기 희망일', type: 'date' }],
  quote: [{ key: 'amount', text: '견적 금액', type: 'number' }, { key: 'chance', text: '수주 확률', type: 'number' }],
  close: [{ key: 'amount', text: '최종 금액', type: 'number' }, { key: 'memo', text: '메모', type: 'textarea' }],
}
const link = (step, source, object, field) => ({ step, source, object, field })
const PACK = {
  mapping: {
    objects: [
      { type: 'deal', label: '영업기회', icon: '💼', per: 'case', identity: [], title: 'subject', fields: [
        { key: 'subject', label: '건명', type: 'text', sensitive: false }, { key: 'channel', label: '들어온 길', type: 'choice', choices: ['홈페이지', '소개', '전시회'], sensitive: false }, { key: 'due', label: '납기', type: 'date', sensitive: false },
        { key: 'amount', label: '금액', type: 'number', sensitive: false }, { key: 'chance', label: '확률(%)', type: 'number', sensitive: false }, { key: 'memo', label: '메모', type: 'longtext', sensitive: null }] },
      { type: 'customer', label: '고객사', icon: '🏢', per: 'shared', identity: ['name'], title: 'name', fields: [{ key: 'name', label: '이름', type: 'text', sensitive: false }, { key: 'contact', label: '연락처', type: 'phone', sensitive: null }] },
    ],
    links: [link('intake', 'subject', 'deal', 'subject'), link('intake', 'company', 'customer', 'name'), link('intake', 'contact', 'customer', 'contact'), link('intake', 'channel', 'deal', 'channel'), link('intake', 'due', 'deal', 'due'),
      link('quote', 'amount', 'deal', 'amount'), link('quote', 'chance', 'deal', 'chance'), link('close', 'amount', 'deal', 'amount'), link('close', 'memo', 'deal', 'memo')],
    ignored: [],
    stats: [{ kind: 'sum', object: 'deal', field: 'amount' }, { kind: 'sum', object: 'deal', field: 'amount', weight: 'chance' }, { kind: 'sum', object: 'deal', field: 'amount', by: '$step' }, { kind: 'count', object: 'deal', by: 'channel' }, { kind: 'by_period', object: 'deal', field: 'due' }, { kind: 'repeat', step: 'quote' }],
  },
  store: 'db', visibility: 'people',
}
// [건명, 고객사, 들어온 길, 며칠 전, 견적, 확률, 길(close | end | null = 아직), 끝난 금액 | null, 맡은 사람]
const CASES = [
  ['교육장 책상 40조', '가온상사', '소개', 118, 32000000, 80, 'close', 31000000, 'garam'], ['회의실 음향 교체', '나래물산', '홈페이지', 101, 18500000, 50, 'close', 18000000, 'garam'],
  ['공장 안전 표지', '다솜가구', '홈페이지', 96, 4200000, 30, 'end', null, 'hayun'], ['사무실 이전 가구', '라온전자', '전시회', 74, 56000000, 60, 'close', 54500000, 'garam'],
  ['연구동 실험대', '마루식품', '소개', 66, 41000000, 70, 'close', 41000000, 'hayun'], ['전시 부스 제작', '바다상사', '전시회', 58, 27000000, 40, 'end', null, 'garam'],
  ['물류창고 선반', '나래물산', '소개', 41, 63000000, 75, 'close', 60000000, 'hayun'], ['휴게실 리모델링', '사이건설', '홈페이지', 33, 22000000, 45, 'end', null, 'garam'],
  ['식당 집기 교체', '마루식품', '소개', 20, 15000000, 65, 'close', null, 'garam'], ['로비 안내 데스크', '아름호텔', '홈페이지', 12, 9800000, 55, 'close', null, 'hayun'],
  ['강의실 의자 120개', '(주)가온상사', '소개', 9, 14400000, 60, null, null, 'garam'], ['보안 출입문', '라온전자', '홈페이지', 4, null, null, null, null, 'hayun'],
]

let S, W, SEO, GARAM, HAYUN, DEF, RID
const INST = {}
const day = (d) => new Date(Date.now() + d * 864e5 + 9 * 36e5).toISOString().slice(0, 10)
test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 9501, webFrom: 5901, env: {
    PRO_RECORDS_TICK_MS: '500', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('pro-rt-psr-seo@uengine.org', '한서윤'); GARAM = await S.person('pro-rt-psr-garam@uengine.org', '윤가람'); HAYUN = await S.person('pro-rt-psr-hayun@uengine.org', '정하윤')
  for (const p of [SEO, GARAM, HAYUN]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO, GARAM, HAYUN].map((p) => p.id)])
  DEF = await W.define({ name: '영업 기회 처리(가상)', owner: SEO.id, forms: FORMS })
  await W.define({ id: `rec_supply_${W.stamp}`, name: '비품 신청(가상)', owner: SEO.id, steps: [['ask', '신청', '직원'], ['ok', '승인', '팀장']], forms: { ask: [{ key: 'item', text: '품목', type: 'text' }, { key: 'price', text: '금액', type: 'number' }, { key: 'need', text: '필요한 날', type: 'date' }], ok: [{ key: 'opinion', text: '의견', type: 'textarea' }] } })
  await (await import(path.join(REPO, 'server/lib/records/index.js'))).installPack(DEF, PACK.mapping)
  const who = { garam: GARAM, hayun: HAYUN }
  for (const [i, [subject, company, channel, ago, amount, chance, way, final, by]] of CASES.entries()) {
    const at = ago * 24, p = who[by]
    const inst = INST[subject] = await W.start(DEF, { hoursAgo: at, people: [p], name: `${subject} · ${company}` })
    await W.step(inst, DEF, 'intake', { subject, company, contact: `02-000-${1000 + i}`, channel, due: day(20 + i * 9) }, { by: p, startedAgo: at, endedAgo: at - 3 - (i % 4) })
    if (!amount) { await W.step(inst, DEF, 'quote', null, { by: p, status: 'IN_PROGRESS', startedAgo: at - 6 }); continue }
    const w = way ? { a2ui: { event: 'submit', way: way === 'close' ? { kind: 'flow', toId: 'close', toName: '수주 확인' } : { kind: 'end', toName: '견적 거절됨' } } } : null
    const q1 = at - 8, q2 = way ? at - 8 - 20 - (i % 5) * 9 : 2
    await W.step(inst, DEF, 'quote', { amount, chance }, { by: p, startedAgo: q1, endedAgo: q2, output: { [`${DEF}_quote_form`]: { amount, chance, ...(w || {}) } } })
    if (way === 'end') await W.close(inst, { hoursAgo: q2 })
    if (way === 'close' && final) { await W.step(inst, DEF, 'close', { amount: final, memo: '세금계산서는 월말에 함께 보냄' }, { by: p, startedAgo: q2, endedAgo: q2 - 50 - i * 6 }); await W.close(inst, { hoursAgo: q2 - 50 - i * 6 }) }
    if (way === 'close' && !final) await W.step(inst, DEF, 'close', null, { by: p, status: 'IN_PROGRESS', startedAgo: q2 })
    if (!way) await W.step(inst, DEF, 'close', null, { by: p, status: 'IN_PROGRESS', startedAgo: q2 })
  }
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const r of await S.q('select id::text as id from pro_records where tenant_id=$1', [TENANT]).catch(() => [])) {
    const { data } = await storage.storage.from('files').list(`pgpt-pro/records/${r.id}`, { limit: 1000 })
    if (data?.length) await storage.storage.from('files').remove(data.map((f) => `pgpt-pro/records/${r.id}/${f.name}`))
  }
  const ids = [SEO, GARAM, HAYUN].filter(Boolean).map((p) => p.id)
  for (const id of ids) for (const [t, c] of [['pro_threads', 'user_id'], ['context_threads', 'user_id'], ['notifications', 'user_id']]) await S.q(`delete from ${t} where ${c}=$1`, [id]).catch(() => {})
  await W?.clean()
  await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
  await S.stop()
  await W?.pool.end().catch(() => {})
})

async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url)
  return p
}
const shot = async (p, n, full = false) => { await p.waitForTimeout(500); if (full) { const h = await p.evaluate(() => { const e = document.querySelector('.rv .page'); return e.scrollHeight + e.getBoundingClientRect().top }); const v = p.viewportSize(); await p.setViewportSize({ width: v.width, height: Math.min(4000, Math.ceil(h)) }); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }); await p.setViewportSize(v) } else await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const fine = async (p) => { expect(p.errors).toEqual([]); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true) }
const row = (p, t) => p.getByTestId('record-row').filter({ hasText: t })
const issuesNow = () => S.api(SEO.token, `/records/${RID}/issues`)

test('F-PSR-01 켜기: 제안을 확인해야 쌓인다', async ({ browser }) => {
  const p = await open(browser, SEO, WIDE, '/records')
  await expect(p.getByText('아직 켜 둔 업무 기록이 없어요')).toBeVisible()
  await p.getByTestId('record-new').click()
  // no pack, no model: the plain proposal, one kind of object
  await p.getByTestId('record-candidate').filter({ hasText: '비품 신청' }).click()
  await expect(p.getByText('단계의 항목을 그대로 옮긴 기본 연결이에요')).toBeVisible({ timeout: 60_000 })
  await shot(p, 'a0-propose-plain-pc-light', true)
  await p.getByRole('button', { name: '다른 프로세스' }).click()
  await p.getByTestId('record-candidate').filter({ hasText: '영업 기회 처리' }).click()
  await expect(p.getByText('산업 꾸러미에 들어 있던 연결이에요')).toBeVisible()
  await expect(p.getByTestId('record-setup-object')).toHaveCount(2)
  await expect(p.getByText('민감한지 확인하지 않은 항목 2개')).toBeVisible()
  await expect(p.getByLabel('지식의 엑셀 파일')).toBeDisabled()
  expect((await S.q('select count(*)::int as n from pro_record_events e join pro_records r on r.id=e.record_id where r.tenant_id=$1', [TENANT]))[0].n).toBe(0)
  await p.locator('[data-field="contact"] [data-testid="record-setup-sensitive"]').selectOption('y')
  await p.locator('[data-field="memo"] [data-testid="record-setup-sensitive"]').selectOption('n')
  await shot(p, 'a1-propose-pack-pc-light', true)
  await p.getByTestId('record-enable').click()
  await p.waitForURL(/\/records\/[0-9a-f-]{36}/)
  RID = p.url().match(/records\/([0-9a-f-]{36})/)[1]
  await expect(p.getByText('모두 12개')).toBeVisible({ timeout: 60_000 })
  await fine(p); await p.context().close()
})

test('F-PSR-02 표 · 고치기 · 이력 · 겹친 칸', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/records/${RID}`)
  await S.api(SEO.token, `/records/${RID}/settings`, { method: 'PUT', body: { visibility: 'team' } })
  await p.reload()
  await expect(p.getByText('모두 12개')).toBeVisible()
  await row(p, '강의실 의자 120개').click()
  const one = p.getByTestId('record-one')
  await one.locator('[data-field="amount"] input').fill('15,000,000')
  await one.getByTestId('record-save').click()
  await expect(p.getByTestId('record-note')).toHaveText('고쳤어요.')
  await expect(row(p, '강의실 의자 120개')).toContainText('15,000,000')
  // the step is handed in again with another number: the hand's value stays, the clash waits
  await S.q(`update todolist set output=$2, updated_at=now(), end_date=(now() at time zone 'Asia/Seoul') where proc_inst_id=$1 and activity_id='quote'`, [INST['강의실 의자 120개'], JSON.stringify({ [`${DEF}_quote_form`]: { amount: 14900000, chance: 70 } })])
  await expect.poll(async () => (await issuesNow()).map((x) => x.kind).sort(), { timeout: 60_000 }).toEqual(['conflict', 'same'])
  await expect(row(p, '강의실 의자 120개')).toContainText('15,000,000')
  await expect(p.getByTestId('record-waiting')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'b1-rows-pc-light')
  await row(p, '강의실 의자 120개').click()
  await expect(p.getByTestId('record-history')).toContainText('「견적」 단계')
  await expect(p.getByTestId('record-history')).toContainText('고침')
  await shot(p, 'b2-one-pc-light')
  await fine(p); await p.context().close()
  const d = await open(browser, GARAM, WIDE, `/records/${RID}`, { theme: 'dark' })
  await expect(d.getByText('모두 12개')).toBeVisible()
  await shot(d, 'b3-rows-pc-dark'); await d.context().close()
})

test('F-PSR-03 엑셀로 열어 저장', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/records/${RID}`)
  // (a stand-in for the editor: the page the frame opens says ready, and answers ⌘S with the file this test edited)
  let file = null, times = 0
  await p.route('**/office/**', (r) => (r.request().url().includes('stub-save')
    ? (async () => { times++; r.fulfill({ json: { url: await edit(file) } }) })()
    : (() => { if (r.request().resourceType() !== 'document') return r.fulfill({ status: 204, body: '' }); return r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset=utf-8><body style="font:14px sans-serif;padding:24px;color:#666"><div id=root><p>(시험용 편집기 대역)</p></div><script>const say=(m)=>parent.postMessage({source:'ieum-office',...m},location.origin);addEventListener('keydown',async(e)=>{if(e.key==='s'&&(e.ctrlKey||e.metaKey)){const j=await(await fetch('/office/stub-save')).json();say({type:'saved',url:j.url})}});setTimeout(()=>say({type:'ready'}),200)</script>` }) })()))
  p.on('response', async (r) => { if (r.url().endsWith('/sheet') && r.request().method() === 'POST') file = await r.json() })
  // what the person does in the sheet: one cell nobody else touched, one that a step changes meanwhile
  async function edit(f) {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(Buffer.from(await (await fetch(f.url)).arrayBuffer()))
    const ws = wb.worksheets[0], head = ws.getRow(1).values.map(String)
    const c = (r, h) => r.getCell(head.findIndex((x) => x === h))
    ws.eachRow((r, i) => { if (i === 1) return; if (c(r, '건명').value === '로비 안내 데스크') { c(r, '확률(%)').value = 85; c(r, '금액').value = 9500000 } })
    const key = `pgpt-pro/records/${RID}/e2e-${crypto.randomUUID()}.xlsx`
    const { error } = await storage.storage.from('files').upload(key, Buffer.from(await wb.xlsx.writeBuffer()), { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
    if (error) throw error
    return storage.storage.from('files').getPublicUrl(key).data.publicUrl
  }
  await S.q('update bpm_proc_inst set participants = participants || $2 where proc_inst_id=$1', [INST['로비 안내 데스크'], [GARAM.id]])
  await expect.poll(async () => { await S.q('update pro_records set next_run_at=now() where id=$1', [RID]); const r = await S.api(GARAM.token, `/records/${RID}/rows?type=deal&search=${encodeURIComponent('로비')}`); return r.rows[0]?._edit }, { timeout: 90_000 }).toBe(true)
  await p.getByTestId('record-sheet').click()
  await expect(p.getByTestId('record-sheet-save')).toBeEnabled()
  await expect(p.frameLocator('iframe').getByText('시험용 편집기 대역')).toBeVisible()
  await expect.poll(() => file?.url).toBeTruthy()
  // meanwhile the step is handed in again
  await S.q(`update todolist set output=$2, updated_at=now(), end_date=(now() at time zone 'Asia/Seoul') where proc_inst_id=$1 and activity_id='quote'`, [INST['로비 안내 데스크'], JSON.stringify({ [`${DEF}_quote_form`]: { amount: 10200000, chance: 55 } })])
  await expect.poll(async () => (await S.api(SEO.token, `/records/${RID}/rows?type=deal&search=${encodeURIComponent('로비')}`)).rows[0].vals.amount, { timeout: 60_000 }).toBe(10200000)
  await p.waitForTimeout(800)
  await p.getByTestId('record-sheet-save').click()
  await expect(p.getByTestId('record-sheet-said')).toContainText('1칸 반영 · 1칸 확인 필요')
  expect(times).toBe(1)
  await expect(p.frameLocator('iframe').getByText('시험용 편집기 대역')).toBeVisible(); await expect(p.getByTestId('oef-opening')).toHaveCount(0)
  await shot(p, 'c1-sheet-said-pc-light')
  const now = (await S.api(SEO.token, `/records/${RID}/rows?type=deal&search=${encodeURIComponent('로비')}`)).rows[0].vals
  expect([now.amount, now.chance]).toEqual([10200000, 85])
  await p.getByRole('button', { name: '확인할 것 보기' }).click()
  await expect(p.getByTestId('record-issue')).toHaveCount(3)
  await fine(p); await p.context().close()
})

test('F-PSR-04 통계', async ({ browser }) => {
  for (const [opts, theme, n] of [[WIDE, 'light', 'pc-light'], [WIDE, 'dark', 'pc-dark'], [PHONE, 'light', 'phone-light'], [PHONE, 'dark', 'phone-dark']]) {
    const p = await open(browser, SEO, opts, `/records/${RID}?tab=stats`, { theme })
    const st = p.getByTestId('record-stats')
    await expect(st.getByText('12건', { exact: true })).toBeVisible()
    await expect(st.getByText('진행 중 4 · 끝남 8')).toBeVisible()
    // 6 went on to 수주 확인, 3 ended there; the two whose last hand-in kept no way are said, not counted
    const w = p.getByTestId('record-ways')
    await expect(w).toContainText('67% (6번)'); await expect(w).toContainText('33% (3번)')
    await expect(w).toContainText('고른 길이 남지 않은 2번')
    await shot(p, `d1-stats-${n}`, true)
    if (n === 'pc-light') { await p.getByRole('button', { name: '표로 보기' }).click(); await shot(p, 'd2-stats-table-pc-light', true) }
    await fine(p); await p.context().close()
  }
})

test('F-PSR-05 확인할 것', async ({ browser }) => {
  for (const [opts, theme, n] of [[PHONE, 'light', 'phone-light'], [PHONE, 'dark', 'phone-dark'], [WIDE, 'dark', 'pc-dark']]) {
    const v = await open(browser, SEO, opts, `/records/${RID}?tab=issues`, { theme })
    await expect(v.getByTestId('record-issue')).toHaveCount(3)
    await shot(v, `e1-issues-${n}`, true); await fine(v); await v.context().close()
  }
  const p = await open(browser, SEO, WIDE, `/records/${RID}?tab=issues`)
  await expect(p.getByTestId('record-issue')).toHaveCount(3)
  await shot(p, 'e1-issues-pc-light', true)
  const c = p.getByTestId('record-issue').filter({ hasText: '강의실 의자' })
  await expect(c).toContainText('15,000,000'); await expect(c).toContainText('14,900,000')
  await c.getByTestId('issue-sent').click()
  await expect(p.getByText('고른 값으로 바꿨어요.')).toBeVisible()
  const same = p.locator('[data-testid="record-issue"][data-kind="same"]')
  await same.getByTestId('issue-merge').first().click()
  await expect(p.getByText('하나로 합쳤어요.')).toBeVisible()
  await p.getByTestId('record-issue').getByTestId('issue-keep').click()
  await expect(p.getByText('확인할 것이 없어요')).toBeVisible()
  const deals = (await S.api(SEO.token, `/records/${RID}/rows?type=deal`)).rows
  expect(deals.find((r) => r.vals.subject === '강의실 의자 120개').vals.amount).toBe(14900000)
  expect((await S.api(SEO.token, `/records/${RID}/rows?type=customer`)).total).toBe(8)
  await fine(p); await p.context().close()
})

test('F-PSR-06 보는 범위 · 지우기', async ({ browser }) => {
  await S.api(SEO.token, `/records/${RID}/settings`, { method: 'PUT', body: { visibility: 'people' } })
  const p = await open(browser, HAYUN, WIDE, `/records/${RID}`)
  await expect(p.getByText('내가 함께한 건의 기록만 보여요')).toBeVisible()
  await expect(row(p, '연구동 실험대')).toBeVisible(); await expect(row(p, '휴게실 리모델링')).toHaveCount(0)
  await expect(p.getByTestId('tab-setup')).toHaveCount(0)
  await p.context().close()
  const no = await open(browser, HAYUN, WIDE, '/records?new=1')
  await expect(no.getByText('켤 수 있는 프로세스가 없어요')).toBeVisible(); await no.context().close()
  const a = await open(browser, SEO, WIDE, `/records/${RID}`)
  await a.getByTestId('record-object').filter({ hasText: '고객사' }).click()
  await row(a, '바다상사').click()
  await a.getByRole('button', { name: '값 지우기…' }).click()
  await expect(a.getByTestId('record-erase')).toContainText('지워지지 않는 곳')
  await a.getByTestId('record-erase').scrollIntoViewIfNeeded()
  await shot(a, 'f1-erase-pc-light')
  await a.getByText('고른 항목만').click()
  await a.getByTestId('record-erase').getByLabel('연락처').check()
  await a.getByTestId('record-erase-go').click()
  await expect(a.getByTestId('record-note')).toContainText('값을 지웠어요')
  await fine(a); await a.context().close()
})

test('F-PSR-07 프로세스가 바뀜 · 설정', async ({ browser }) => {
  await W.form(DEF, 'quote', [...FORMS.quote, { key: 'margin', text: '예상 이익률', type: 'number' }])
  await S.q('update pro_records set def_checked_at=null, next_run_at=now() where id=$1', [RID])
  const p = await open(browser, SEO, WIDE, `/records/${RID}`)
  await expect(p.getByTestId('record-def-change')).toContainText('예상 이익률', { timeout: 90_000 })
  await p.getByRole('button', { name: '연결 확인하기' }).click()
  await expect(p.getByTestId('record-setup-open')).toContainText('예상 이익률')
  await expect(p.getByTestId('record-confirm')).toBeDisabled()
  await p.getByTestId('record-setup-place').selectOption({ label: '「영업기회」에 새 항목으로' })
  await p.locator('[data-field="margin"] [data-testid="record-setup-sensitive"]').selectOption('y')
  await shot(p, 'g1-setup-pc-light', true)
  await p.getByTestId('record-confirm').click()
  await expect(p.getByText('연결을 바꿨어요.')).toBeVisible()
  await expect(p.getByTestId('record-def-change')).toHaveCount(0)
  await fine(p); await p.context().close()
  const d = await open(browser, SEO, PHONE, `/records/${RID}?tab=setup`, { theme: 'dark' })
  await expect(d.getByTestId('record-confirm')).toBeVisible(); await shot(d, 'g2-setup-phone-dark', true); await fine(d); await d.context().close()
})

test('F-PSR-08 휴대폰 · 영어', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, SEO, PHONE, `/records/${RID}`, { theme })
    await expect(p.getByText('모두 12개')).toBeVisible()
    await shot(p, `h1-rows-phone-${theme}`)
    await row(p, '물류창고 선반').click(); await expect(p.getByTestId('record-history')).toBeVisible()
    await shot(p, `h2-one-phone-${theme}`); await fine(p); await p.context().close()
  }
  for (const [t, wait] of [['', 'record-row'], ['?tab=stats', 'record-ways'], ['?tab=setup', 'record-setup']]) {
    const e = await open(browser, SEO, WIDE, `/records/${RID}${t}`, { lang: 'en' })
    await expect(e.getByTestId(wait).first()).toBeVisible()
    await e.waitForTimeout(1500)
    const left = await e.evaluate(() => { const out = []; const w = document.createTreeWalker(document.querySelector('.rv .page'), NodeFilter.SHOW_TEXT); while (w.nextNode()) { const n = w.currentNode; if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()) } return out })
    expect(left.filter((x) => !CASES.some(([s, c]) => x.includes(s) || x.includes(c)) && x !== 'confirmed by 한서윤')).toEqual([])
    if (!t) await shot(e, 'i1-rows-pc-en'); if (t.includes('stats')) await shot(e, 'i2-stats-pc-en', true)
    await e.context().close()
  }
})
