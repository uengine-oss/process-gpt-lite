// 데모 B 「그래프가 일을 돌리고, 도는 중에 바뀐다」의 스택 · 대역 · 씨앗(녹화 도구 record-b 와 점검 probe-b 가 함께 쓴다). 제품 코드는 고치지 않는다.
//   - BFF: e2e/lib/localStack.js(graph: true), 테넌트 graph-demo-b(가나정밀 — 지어낸 회사), PRO_BACKGROUND=0, 지도에서 바로 도는 엔진(PRO_ONTO_ENGINE=map),
//     업무 에이전트 일꾼 켬(PRO_ONTOLOGY_WORKER=1)
//   - 모델: 회사 게이트웨이(stack-common.mjs startModel) — 메일이 어느 단계로 시작하는지, 사람 단계의 입력 화면, 완료 기준 판단은 실제 모델
//   - 업무 에이전트(deepagents) 대역: 단계 이름마다 정해 둔 답(아래 ANSWERS) — 단계 진행 · 관문 · 결과 저장은 실제 서버
//   - 사람(지어낸 것, 로그인 코드 000000): 한누리 관리자 · 정하윤 영업 · 오나래 재무 · 문하랑 대표
//   - Classic 정의 「견적 요청 처리」(server/test/fixtures/classicQuote.mjs 의 사본 — id 만 가나정밀 것으로): 요청 접수 → 자료 조사(AI 리서처) → 견적서 작성 →
//     1천만 원 이상이면 재무 검토 → 대표 승인 → 고객 회신
// 끝나면 stop(): 테넌트의 행 · 데모 사람의 행 · 로그인 계정까지 지우고 남은 행을 센다.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { REPO, SCRATCH, startModel, build, preview, portsFree, cleanTenant, leftRows, dropAccounts, dbOf, sleep } from './stack-common.mjs'

export const TENANT = 'graph-demo-b'
export const PORTS = { api: 9331, web: 5731, devWeb: 5732, model: 9336, agent: 9337, graph: 9338 }
const NOWHERE = 'http://127.0.0.1:9'
const { startStack, waitFor } = await import(path.join(REPO, 'e2e/lib/localStack.js'))
const { QUOTE_DEF } = await import(path.join(REPO, 'server/test/fixtures/classicQuote.mjs'))
export { waitFor }

export const CAST = {
  nuri: { email: 'pro-rt-graph-demo-b-nuri@uengine.org', name: '한누리', role: '관리자' },
  ha: { email: 'pro-rt-graph-demo-b-ha@uengine.org', name: '정하윤', role: '영업' },
  narae: { email: 'pro-rt-graph-demo-b-narae@uengine.org', name: '오나래', role: '재무' },
  harang: { email: 'pro-rt-graph-demo-b-harang@uengine.org', name: '문하랑', role: '대표' },
}
export const DEF = 'gana_quote'
export const CUSTOMER_MAIL = { from: '새솔전자 구매팀 <buy@saesol.example>', subject: '브래킷 정밀 가공 견적 요청',
  text: '안녕하세요, (주)새솔전자 구매팀입니다.\n브래킷 정밀 가공과 표면 처리 견적을 요청드립니다. 예산은 약 620만 원이고 납기는 12월 20일입니다.\n견적서를 보내 주세요.' }
// the quote definition as Process GPT saved it — the test fixture's, with this company's ids
export function quoteDef(ceoId) {
  const d = JSON.parse(JSON.stringify(QUOTE_DEF()).replaceAll('hanbit_quote', DEF))
  d.roles = d.roles.map((r) => (r.name === '대표' ? { ...r, endpoint: [ceoId] } : r))
  return d
}
export const FOLDERS = {
  '견적 템플릿': { description: '견적서 양식 · 단가표 — 영업 레인의 에이전트가 읽기 전용으로 봐요', files: {
    '견적서 양식.md': '# 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n|  |  |  |  |\n\n- 유효기간: 발행일부터 30일\n- 부가세 별도\n',
    '단가표.md': '# 2026 단가표\n\n| 품목 | 단가 |\n|---|---|\n| 정밀 가공(시간) | 120,000원 |\n| 표면 처리(개) | 8,000원 |\n| 검사 성적서 | 50,000원 |\n',
  } },
}

// ---------- the business agent (deepagents) stand-in: an answer per step, the n-th time it is asked ----------
export const heard = []
const ANSWERS = {
  '요청 접수': ['새솔전자 구매팀의 견적 요청을 정리했어요. 품목: 브래킷 정밀 가공 · 표면 처리, 예산 약 620만 원, 납기 12월 20일.'],
  '자료 조사': ['지난 견적 1건(2026년 3월)의 단가를 찾았어요. 정밀 가공 시간당 115,000원. 표면 처리 단가 이력은 없어요.',
    '지난 1년 새솔전자 견적 3건의 단가를 모두 찾았어요. 정밀 가공 시간당 115,000~120,000원, 표면 처리 개당 8,000원. 2026 단가표와 같아요.'],
  '견적서 작성': ['견적서 초안을 만들었어요. 정밀 가공 40시간 4,800,000원 + 표면 처리 200개 1,600,000원 = 합계 6,400,000원(부가세 별도), 납기 12월 20일.'],
  '고객 회신': ['새솔전자 구매팀께 보낼 회신이에요.\n\n제목: [가나정밀] 브래킷 정밀 가공 견적서 송부\n안녕하세요, 가나정밀 영업팀입니다. 요청하신 브래킷 정밀 가공 · 표면 처리 견적서를 첨부해 드립니다. 합계 6,400,000원(부가세 별도), 납기 12월 20일입니다. 검토 후 말씀 주세요.'],
}
function startAgent(port) {
  const asked = new Map()
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
      const msg = String(body.message || '')
      const step = Object.keys(ANSWERS).find((k) => msg.slice(0, 400).includes(k))
      const n = step ? (asked.get(step) || 0) : 0
      if (step) asked.set(step, n + 1)
      const answer = step ? ANSWERS[step][Math.min(n, ANSWERS[step].length - 1)] : '확인했어요.'
      heard.push({ at: new Date().toISOString(), step: step || null, n, message: msg.slice(0, 600) })
      const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
      await sleep(Number(process.env.AGENT_PAUSE_MS || 2500))
      res.write(`data: ${JSON.stringify({ type: 'token', content: answer })}\n\n`)
      res.write(`data: ${JSON.stringify({ type: 'done', content: answer })}\n\n`)
      res.end()
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

async function seed(S) {
  const emails = Object.values(CAST).map((c) => c.email)
  const was = (await S.q('select id::text as id from users where email = any($1)', [emails])).map((r) => r.id)
  await cleanTenant(S.q, TENANT, was)
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const P = {}
  for (const [k, c] of Object.entries(CAST)) {
    P[k] = await S.person(c.email, c.name)
    await S.join(P[k])
    await S.api(P[k].token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {})
  }
  await S.q('update users set is_admin=(id=$2) where tenant_id=$1 and not coalesce(is_agent,false)', [TENANT, P.nuri.id])
  await S.q('update tenants set owner=$2 where id=$1', [TENANT, P.nuri.id]).catch(() => {})
  for (const [role, k] of [['영업', 'ha'], ['재무', 'narae'], ['대표', 'harang']]) {
    await S.q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*',$2,$3)`, [TENANT, role, P[k].id])
  }
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, owner, saved_at) values ($1,$2,$3,$4,'bpmn',false,$5, now() - interval '30 days')`,
    [DEF, '견적 요청 처리', quoteDef(P.harang.id), TENANT, P.nuri.id])
  const folders = {}
  for (const [name, f] of Object.entries(FOLDERS)) {
    const row = await S.api(P.nuri.token, '/folders', { method: 'POST', body: { name, description: f.description } })
    await S.api(P.nuri.token, `/folders/${row.slug}`, { method: 'PATCH', body: { template: true } })
    for (const [file, text] of Object.entries(f.files)) {
      const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${row.slug}/files?path=${encodeURIComponent(file)}`, {
        method: 'POST', headers: { Authorization: `Bearer ${P.nuri.token}`, 'Content-Type': 'application/octet-stream' }, body: Buffer.from(text) })
      if (!up.ok) throw new Error(`upload ${name}/${file}: ${up.status} ${await up.text()}`)
    }
    for (const k of ['ha', 'narae', 'harang']) await S.api(P.nuri.token, `/folders/${row.slug}/members`, { method: 'POST', body: { type: 'user', id: P[k].id, role: 'viewer' } })
    folders[name] = row
  }
  // the map already knows 「견적서 작성」 from the company's mail (a process found there, 관찰 — not one a mail starts): the Classic preview shows
  // the Classic step merging into it (the same seed as the process-map-formal e2e)
  await S.graph.seed({ tasks: [{ key: '견적서 작성', role: '영업', n: 14 }, { key: '견적서 발송', role: '영업', n: 12 }],
    processes: [{ key: 'found:quote-mail', name: '견적 메일 응대', tasks: ['견적서 작성', '견적서 발송'], status: 'paused', cases: 14, band: 'paved' }],
    next: [{ from: '견적서 작성', to: '견적서 발송', n: 12, p: 0.86 }, { from: '견적서 발송', to: '__end__', n: 12, p: 1 }], roles: [{ key: '영업' }] })
  return { P, folders }
}

export async function startDemo({ seedIt = true } = {}) {
  fs.mkdirSync(SCRATCH, { recursive: true })
  portsFree(PORTS)
  const { dist, head } = build('b')
  const calls = []
  const model = await startModel(PORTS.model, calls)
  const agent = await startAgent(PORTS.agent)
  const S = await startStack({ tenant: TENANT, apiFrom: PORTS.api, webFrom: PORTS.devWeb, graph: true, graphPort: PORTS.graph, env: {
    ...(process.env.DEMO_NODE_PATH ? { NODE_PATH: process.env.DEMO_NODE_PATH } : {}),
    PRO_LLM_BASE_URL: `http://127.0.0.1:${PORTS.model}/v1`, PRO_LLM_API_KEY: 'via-proxy', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: model.model, PRO_LLM_FAST_MODEL: model.model, PRO_LLM_FRONT_MODEL: model.model, PRO_LLM_ODDS_MODEL: model.model,
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${PORTS.agent}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_ONTOLOGY_WORKER: '1', PRO_ONTO_ENGINE: 'map', PRO_PUBLIC_URL: `http://127.0.0.1:${PORTS.web}`,
    PRO_CANDIDATES_JUDGE: 'gateway', PRO_CLAUDE_BIN: '/nonexistent/claude',
  } })
  if (S.apiPort !== PORTS.api) console.warn(`BFF on ${S.apiPort} (wanted ${PORTS.api})`)
  const web = await preview(dist, PORTS.web, S.apiPort, S.logs, waitFor)
  const seeded = seedIt ? await seed(S) : null
  const WEB = `http://127.0.0.1:${PORTS.web}`
  const stop = async ({ keepAccounts = false } = {}) => {
    try { web.kill('SIGTERM') } catch { /* gone */ }
    model.close(); agent.close()
    const ids = seeded ? Object.values(seeded.P).map((p) => p.id) : []
    await S.stop()
    await sleep(1500)
    const db = await dbOf()
    try {
      await cleanTenant(db.q, TENANT, ids)
      if (!keepAccounts) await dropAccounts(db.q, Object.values(CAST).map((c) => c.email))
      return await leftRows(db.q, TENANT, ids)
    } finally { await db.end() }
  }
  return { S, WEB, head, calls, heard, ...seeded, stop }
}
