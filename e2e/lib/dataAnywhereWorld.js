// The made-up company of data-anywhere.spec.js and of its videos (change data-ask-anywhere): a process of support requests with what people wrote in
// its steps, a process of customers, two people, and a stand-in for the model. Nothing here is a real company, person or model answer.
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from './localStack.js'

const NOWHERE = 'http://127.0.0.1:9'
export const SUPPORT = '설비 지원 요청(가상)', CUSTOMER = '거래처 등록(가상)'
const STEPS = [['take', '접수', '운영'], ['study', '분석', '운영'], ['fix', '처리', '운영']]
const FORMS = {
  take: [{ key: 'title', text: '제목', type: 'text' }, { key: 'dept', text: '요청 부서', type: 'text' }, { key: 'body', text: '문의 내용', type: 'textarea' }],
  study: [{ key: 'need', text: '요청 내용', type: 'textarea' }, { key: 'cause', text: '원인', type: 'textarea' }, { key: 'cost', text: '예상 비용', type: 'number' }],
  fix: [{ key: 'did', text: '한 일', type: 'textarea' }],
  register: [{ key: 'name', text: '거래처 이름', type: 'text' }, { key: 'grade', text: '등급', type: 'select', items: [{ key: '핵심' }, { normal: '일반' }] }, { key: 'phone', text: '연락처', type: 'tel' }],
}
// [title, department, what was asked, what was needed, why it happened, cost] — a person reading the cause can tell which were about electricity
const CASES = [
  ['포장기 3호기 멈춤', '생산 1팀', '아침부터 포장기가 켜졌다 꺼졌다 해요', '포장기를 다시 돌려 주세요', '분전함 차단기가 낡아 자꾸 내려감', 420000],
  ['도장 부스 환기 약함', '도장팀', '냄새가 빠지지 않아요', '환기 세기를 올려 주세요', '필터에 먼지가 가득 참', 180000],
  ['검사대 조명 꺼짐', '품질팀', '검사대가 어두워요', '검사대 조명을 살려 주세요', '전등으로 가는 배선이 끊어짐', 90000],
  ['지게차 충전 안 됨', '물류팀', '밤새 꽂아 두었는데 그대로예요', '충전이 되게 해 주세요', '충전기 플러그 접점이 탐', 150000],
  ['컨베이어 소음', '생산 2팀', '끽끽 소리가 나요', '소음을 없애 주세요', '베어링 윤활유가 마름', 60000],
  ['라벨 인쇄 흐림', '물류팀', '바코드가 읽히지 않아요', '라벨이 또렷하게 나오게 해 주세요', '인쇄 헤드가 닳음', 230000],
]
const MORE = ['압축기 압력 낮음', '용접기 불꽃 튐', '출입문 센서 느림', '집진기 막힘', '온도 기록 빠짐', '펌프 물샘', '모니터 깜박임', '사다리 흔들림']
const ANSWER = { did: '부품을 바꾸고 하루 동안 지켜봄' }
export const electric = (text) => /차단기|배선|플러그|전압/.test(text) // (what the stand-in answers for these made-up sentences; the product itself never judges by words)

// answers: said → (at) => the plan model's answer · chat: which sentences the router sends to the company's data · read: the judging model's wait in ms per batch
export async function world({ tenant, apiFrom, webFrom, cases = 46, env = {} }) {
  const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
  const M = { answers: {}, talks: {}, chat: new Set(), read: 0, readFail: false, seen: [], batch: 0, talkMs: 0, words: null }
  const nap = (ms) => new Promise((r) => setTimeout(r, ms))
  const at = (x) => { const f = (step, name) => x.processes.flatMap((p) => p.steps).find((s) => s.name === step)?.fields.find((y) => y.name === name)?.id; return { f, p: (n) => x.processes.find((y) => y.name.startsWith(n))?.id, x } }
  const say = async (body) => {
    const sys = String(body.messages?.[0]?.content || ''), names = (body.tools || []).map((t) => t.function?.name), last = [...body.messages].reverse().find((m) => m.role === 'user')?.content
    if (names.includes('company_data')) { const t = String(typeof last === 'string' ? last : ''); return [...M.chat].some((c) => t.includes(c)) ? { tool: { name: 'company_data', args: {} } } : { content: 'DELEGATE' } }
    let x; try { x = JSON.parse(last) } catch { return { content: M.words?.(sys, String(last)) || 'OK' } }
    M.seen.push(x)
    if (x.cases) { const n = ++M.batch; await nap(M.read * n); return M.readFail ? null : { json: { cases: x.cases.map((c) => ({ n: c.n, value: electric(c.texts.map((y) => y.text).join(' ')), at: c.texts[0]?.at })) } } }
    if (x.gone && x.fields) return { json: { moved: x.gone.map((g) => ({ gone: g.id, to: x.fields.find((f) => f.name === g.name)?.id || null })) } }
    if (x.process && x.steps) { const f = x.steps.flatMap((s) => s.fields.map((y) => ({ ...y, step: s.step }))).filter((y) => y.source !== '$case'); return { json: { tables: [{ key: 't', name: 'customers', label: '거래처', see: 'team', rows: 'case', title: 'c0', columns: f.map((y, i) => ({ key: `c${i}`, label: y.name, kind: 'text', sensitive: false })) }], links: f.map((y, i) => ({ step: y.step, source: y.source, table: 't', column: `c${i}` })) } } }
    if (x.process) return { json: { asks: [] } }
    if (sys.startsWith('너는 회사의 업무 자료')) { await nap(M.talkMs); return { json: M.talks[x.text]?.(at(x)) || { kind: 'say', say: '무엇을 바꾸거나 셀지 조금 더 적어 주세요.' } } }
    if (x.processes) return { json: M.answers[x.text]?.(at(x)) || { none: true } }
    return { content: '{}' }
  }
  const model = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', async () => {
    let r = null; try { r = await say(JSON.parse(b)) } catch { /* not a question of ours */ }
    if (res.destroyed) return
    res.writeHead(r ? 200 : 500, { 'Content-Type': 'application/json' })
    res.end(r ? JSON.stringify({ choices: [{ message: r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] } : { role: 'assistant', content: r.json ? JSON.stringify(r.json) : r.content }, finish_reason: r.tool ? 'tool_calls' : 'stop' }] }) : '{}') }) })
  await new Promise((r) => model.listen(0, '127.0.0.1', r))
  const S = await startStack({ tenant, apiFrom, webFrom, env: { PRO_SOR_TICK_MS: '500', PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE, ...env } })
  const W = await FX.world({ admin: '백도현' }), stop = async (ids) => { await S.q('delete from pro_threads where user_id::text = any($1)', [ids]).catch(() => {}); await W.clean(); await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {}); await S.stop(); model.closeAllConnections?.(); model.close() }
  const SEO = await S.person(`${tenant}-seo@example.test`, '한서윤'), GARAM = await S.person(`${tenant}-garam@example.test`, '윤가람')
  for (const p of [SEO, GARAM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, GARAM.id]])
  const ask = await W.define('support', { name: SUPPORT, owner: SEO.id, steps: STEPS, forms: FORMS }), customer = await W.define('customer', { name: CUSTOMER, owner: SEO.id, steps: [['register', '거래처 등록', '영업']], forms: FORMS })
  // every third case is one Garam worked on too; the last few have only come in
  const LIST = []
  const one = async (v, i) => {
    const [title, dept, body, need, cause, cost] = v, people_ = i % 3 === 0 ? [SEO, GARAM] : [SEO], id = await W.start(ask, { people: people_, name: title, hoursAgo: 40 + i * 9 })
    await W.step(id, ask, 'take', { title, dept, body }, { by: people_.at(-1), name: '접수', startedAgo: 38 + i * 9, endedAgo: 37 + i * 9 })
    const now = i % 11 === 10 ? 'study' : i % 4 === 3 ? 'fix' : null
    if (now !== 'study') await W.step(id, ask, 'study', { need, cause, cost: String(cost) }, { by: SEO, name: '분석', startedAgo: 20 + i, endedAgo: 18 + i })
    if (!now) { await W.step(id, ask, 'fix', ANSWER, { by: SEO, name: '처리', startedAgo: 9 + i, endedAgo: 8 + i }); await W.close(id) } else { await W.step(id, ask, now, null, { by: SEO, name: now === 'fix' ? '처리' : '분석', status: 'IN_PROGRESS', startedAgo: 6 + i }); await S.q('update bpm_proc_inst set current_activity_ids=$2 where proc_inst_id=$1', [id, [now]]) }
    LIST.push({ id, title, need, body, cause, cost })
  }
  for (let i = 0; i < cases; i++) await one(i < CASES.length ? CASES[i] : [`${MORE[i % MORE.length]} ${Math.ceil(i / MORE.length)}구역`, ['생산 1팀', '물류팀', '품질팀'][i % 3], '전부터 이상했는데 오늘 더 심해졌어요', '다음 주 전까지 고쳐 주세요', i % 9 === 1 ? '전압이 낮아 자주 꺼짐' : '오래 써서 부품이 닳음', 40000 + i * 5000], i)
  for (const [name, grade] of [['가나정밀(가상)', 'key'], ['다라전자(가상)', 'normal'], ['마바물산(가상)', 'normal']]) await W.run(customer, 'register', { name, grade, phone: '02-000-1000' }, { by: SEO })
  const open = async (browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) => {
    const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
    await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
    const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e))); await p.goto(url); return p
  }
  // a project's room with both of them in it, holding the first cases
  const room = async (title, n = 5) => {
    const [t] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1,'project',$2) returning id`, [SEO.id, title])
    await S.q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, GARAM.id, SEO.id, tenant])
    for (const c of LIST.slice(0, n)) await S.q('insert into pro_instance_projects (tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)', [tenant, c.id, t.id])
    return t.id
  }
  return { S, W, M, SEO, GARAM, ask, customer, LIST, open, room, stop: () => stop([SEO.id, GARAM.id]) }
}
// what the plan model says for the questions both the spec and the videos ask
export const PLANS = {
  '원인이 전기 문제인 요청은 몇 건이야?': (a) => ({ read: { name: '전기 문제', kind: 'checkbox', rule: '원인이 전기 문제이면 예', from: [a.f('분석', '원인')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'process', op: 'is', value: a.p('설비') }, { column: 'read', op: 'is', value: true }] } }),
  '지금 처리를 기다리는 건은 몇 건이야?': (a) => ({ plan: { table: 'steps', measures: [{ op: 'count' }], where: [{ column: 'process', op: 'is', value: a.p('설비') }, { column: 'state', op: 'is', value: 'now' }], group: [{ column: 'step' }] } }),
  '이 프로젝트의 건은 몇 건이야?': () => ({ plan: { table: 'cases', measures: [{ op: 'count' }] } }),
  '이 건의 예상 비용은 얼마야?': (a) => ({ plan: { table: 'cases', list: [{ column: 'name' }, { column: a.f('분석', '예상 비용') }] } }),
}
export const TALKS = {
  '설비 지원 요청을 제목, 요청 부서, 원인, 예상 비용으로 모아 줘': (a) => ({ kind: 'gather', process: a.p('설비'), name: '설비 요청 모음', columns: ['name', a.f('접수', '요청 부서'), a.f('분석', '원인'), a.f('분석', '예상 비용')], why: '건마다 한 행이면 되고, 행을 따로 더할 일이 없어요.', say: '원본에서 바로 모아 보여 드릴게요.' }),
  '거래처를 회사 테이블로 관리해 줘': (a) => ({ kind: 'table', process: a.p('거래처'), why: '거래처는 여러 프로세스가 함께 쓰고, 사람이 직접 더할 수도 있어야 해요.', say: '「거래처」 테이블을 만들게요.' }),
}
