// 데모 A 「메일함이 일의 그래프가 된다」의 스택 · 대역 · 씨앗(녹화 도구 record-a 와 점검 probe-a 가 함께 쓴다). 제품 코드는 고치지 않는다.
//   - BFF: e2e/lib/localStack.js(graph: true), 테넌트 graph-demo-a(가나공간 — 지어낸 회사), PRO_BACKGROUND=0
//   - 메일: Gmail 대역(fake-gmail.mjs)이 가나공간 데모 메일함 사본(gana-mailbox.mjs)을 답한다. 윤가람의 Google 연결은 이 스택의 키링으로 봉인한 가짜 토큰.
//   - 모델: 회사 게이트웨이(stack-common.mjs startModel) — 메일 읽기 · 이름 맞추기 · 일 설명 · 프로세스 이름 · AI 후보는 실제 모델이 한다.
//   - 사람(지어낸 것, 로그인 코드 000000): 윤가람 제안팀장 · 관리자(pro-rt-graph-demo-a@uengine.org), 이도윤 · 최유나 · 한지호 · 정하나 영업, 김민지 디자이너,
//     박서연 재무 담당. 대화 인계(handover_events)는 메일함 사본의 chat_handovers 그대로(서버 scripts/ax-demo.mjs --seed 와 같은 모양).
// 끝나면 stop(): 테넌트의 행 · 데모 사람의 행 · 로그인 계정까지 지우고 남은 행을 센다.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { REPO, SCRATCH, startModel, build, preview, portsFree, cleanTenant, leftRows, dropAccounts, dbOf, sleep } from './stack-common.mjs'
import { ganaMailbox, leftovers, TENANT, CAST, ROLES_ALL, TEMPLATES } from './gana-mailbox.mjs'
import { startGmail } from './fake-gmail.mjs'

export { TENANT, CAST }
export const PORTS = { api: 9311, web: 5711, devWeb: 5712, model: 9316, gmail: 9317, graph: 9318 }
const NOWHERE = 'http://127.0.0.1:9'
const { startStack, waitFor } = await import(path.join(REPO, 'e2e/lib/localStack.js'))
export { waitFor }

const HABITS = [
  { who: 'doyun', cls: 'sheet', action: '견적서 마지막 장 오른쪽 아래에 회사 직인 이미지 넣어 줘', ask: '견적서에 회사 직인을 넣어 드릴까요?', seen: 3, accepted: 2 },
  { who: 'yuna', cls: 'sheet', action: '견적서 공급자 칸 옆에 대표 직인 넣어 줘', ask: '견적서 공급자 칸에 직인을 넣어 드릴까요?', seen: 2, accepted: 1 },
  { who: 'jiho', cls: 'sheet', action: '견적서 합계 아래에 회사 직인 이미지 넣어 줘', ask: '견적서 합계 아래에 회사 직인을 넣어 드릴까요?', seen: 4, accepted: 3, declined: 1 },
]

async function seed(S, box) {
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
  await S.q(`update users set is_admin = (id = $2), role = case when id = $2 then 'admin' else 'user' end where tenant_id=$1 and not coalesce(is_agent,false)`, [TENANT, P.a.id])
  await S.q('update tenants set owner=$2 where id=$1', [TENANT, P.a.id]).catch(() => {})
  for (const [role, k] of Object.entries(ROLES_ALL)) {
    await S.q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id, updated_by) values ($1,'*',$2,$3,$4)
               on conflict (tenant_id, proc_def_id, role) do update set user_id=excluded.user_id, updated_at=now()`, [TENANT, role, P[k].id, P.a.id])
  }
  for (const [k, c] of Object.entries(CAST)) await S.q(`insert into pro_role_members (tenant_id, role, user_id, added_by) values ($1,$2,$3,$4) on conflict do nothing`, [TENANT, c.role, P[k].id, P.a.id])
  for (const h of HABITS) {
    await S.q(`insert into pro_followups (tenant_id, user_id, event_cls, action, ask, origin, seen, accepted, declined, last_seen_at) values ($1,$2,$3,$4,$5,'observed',$6,$7,$8, now() - interval '3 days')`,
      [TENANT, P[h.who].id, h.cls, h.action, h.ask, h.seen, h.accepted || 0, h.declined || 0]).catch((e) => console.warn('habit', e.message))
  }
  // the chat handovers (as server/scripts/ax-demo.mjs seed: one case per mail thread when the chat was about a mail's work)
  const byEmail = Object.fromEntries(Object.entries(CAST).map(([k, c]) => [c.email, { id: P[k].id, name: c.name, role: c.role }]))
  const agents = Object.fromEntries((box.truth?.agents || []).map((a) => [a.id, a]))
  const short = (w) => (byEmail[w] ? w.replace(/^pro-rt-graph-demo-|@.*$/g, '') : w)
  const threadOf = Object.fromEntries((box.truth?.chat_cases || []).filter((c) => c.thread).map((c) => [c.case_id, c.thread]))
  const caseOf = (r) => (threadOf[r.case_id] ? `mail:${TENANT}:${threadOf[r.case_id]}` : r.case_id)
  for (const r of box.chat_handovers || []) {
    const from = byEmail[r.from]
    const to = r.to_is_agent ? { id: r.to, name: agents[r.to]?.name || r.to, role: null } : byEmail[r.to]
    if (!from || !to) throw new Error(`${r.case_id}#${r.seq}: unknown person ${!from ? r.from : r.to}`)
    const room = `dm:${TENANT}:${[short(r.from), short(r.to)].sort().join('-')}`
    await S.q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_room_id, to_room_id,
        from_user_id, from_user_name, from_role, from_is_agent, to_user_id, to_user_name, to_role, to_is_agent, agent_orch,
        activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, participant_agents,
        occurred_at, returned_at, handover_latency_sec)
      values ($1,$2,$2,$3,$4,$5,$5,$6,$7,$8,false,$9,$10,$11,$12,$13,$14,null,null,null,$15,$16,$17,$18,$19,$20)`, [
      TENANT, caseOf(r), r.source, r.is_explicit, room, String(from.id), from.name, from.role, String(to.id), to.name, to.role, !!r.to_is_agent,
      r.to_is_agent ? 'deepagents' : null, r.text, 'graph-demo seed',
      JSON.stringify((r.artifacts || []).map((name) => ({ type: 'file', name }))), JSON.stringify(r.to_is_agent ? [r.to] : []),
      r.at, r.returned_at || null, r.latency_sec])
  }
  // 윤가람's mail: a Gmail connection (the stand-in Gmail of this stack), sealed with this stack's keyring
  await S.q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'gmail',$2) on conflict (user_id) do update set provider='gmail', address=$2`, [P.a.id, CAST.a.email])
  const vault = await import(path.join(REPO, 'server/lib/vault.js'))
  const { config } = await import(path.join(REPO, 'server/config.js'))
  for (const t of ['pro_vault_items', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [P.a.id]).catch(() => {})
  await vault.putItem(P.a.id, 'oauth', config.google.vaultSite, { username: CAST.a.email, access_token: 'at-graph-demo', refresh_token: 'rt-graph-demo', expires_at: Date.now() + 12 * 3600_000,
    scope: 'openid email https://www.googleapis.com/auth/gmail.readonly', client_id: 'cid-graph-demo', tenant: TENANT }, { actor: 'mail' })
  return { P, handovers: (box.chat_handovers || []).length }
}

export async function startDemo({ seedIt = true } = {}) {
  fs.mkdirSync(SCRATCH, { recursive: true })
  portsFree(PORTS)
  const box = ganaMailbox()
  const left = leftovers(box)
  if (left.length) throw new Error(`the mailbox copy still has ${left.join(', ')}`)
  const keyring = path.join(SCRATCH, 'keyring-a.json')
  if (!fs.existsSync(keyring)) fs.writeFileSync(keyring, JSON.stringify({ current: 'k1', keys: [{ id: 'k1', key: crypto.randomBytes(32).toString('base64') }] }), { mode: 0o600 })
  process.env.PRO_VAULT_KEYRING = keyring
  const { dist, head } = build('a')
  const calls = []
  const model = await startModel(PORTS.model, calls)
  const gmail = await startGmail(PORTS.gmail, box, TEMPLATES)
  const S = await startStack({ tenant: TENANT, apiFrom: PORTS.api, webFrom: PORTS.devWeb, graph: true, graphPort: PORTS.graph, env: {
    ...(process.env.DEMO_NODE_PATH ? { NODE_PATH: process.env.DEMO_NODE_PATH } : {}),
    PRO_VAULT_KEYRING: keyring, PRO_GOOGLE_GMAIL_URL: `http://127.0.0.1:${PORTS.gmail}/gmail/v1`, GOOGLE_CLIENT_ID: 'cid-graph-demo', GOOGLE_CLIENT_SECRET: 'secret-graph-demo',
    PRO_LLM_BASE_URL: `http://127.0.0.1:${PORTS.model}/v1`, PRO_LLM_API_KEY: 'via-proxy', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: model.model, PRO_LLM_FAST_MODEL: model.model, PRO_LLM_FRONT_MODEL: model.model, PRO_LLM_ODDS_MODEL: model.model,
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_PUBLIC_URL: `http://127.0.0.1:${PORTS.web}`,
    PRO_FORMS_DIR: path.join(SCRATCH, 'forms-a'), PRO_CANDIDATES_JUDGE: 'gateway', PRO_CLAUDE_BIN: '/nonexistent/claude',
  } })
  if (S.apiPort !== PORTS.api) console.warn(`BFF on ${S.apiPort} (wanted ${PORTS.api})`)
  const web = await preview(dist, PORTS.web, S.apiPort, S.logs, waitFor)
  const seeded = seedIt ? await seed(S, box) : null
  const WEB = `http://127.0.0.1:${PORTS.web}`
  const stop = async ({ keepAccounts = false } = {}) => {
    try { web.kill('SIGTERM') } catch { /* gone */ }
    model.close(); gmail.close()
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
  return { S, WEB, head, box, gmail, calls, ...seeded, stop }
}

// 병목 보기의 자료: 지난 3주 동안 「지도에서 바로」 돈 건(e2e process-formal.spec.js seedFlow 와 같은 모양 — pro_po_cases · bpm_proc_inst 한 행 ·
// 단계마다 todolist). 디자이너가 한 사람이라 평면도 작성에 할 일이 쌓인다. 지도(그래프)는 손대지 않는다. 사람 · 건은 지어낸 것.
export const FLOW_SEED = 'graph-demo-flow'
export async function seedFlow(S, P, KEY) {
  const H = 3_600_000, D = 24 * H, KST = 9 * H, now = Date.now()
  const days = []
  for (let d = Math.floor((now + KST) / D) * D - KST - D; days.length < 15; d -= D) { const wd = new Date(d + KST).getUTCDay(); if (wd !== 0 && wd !== 6) days.push(d) }
  const ORDER = ['요청 메일 접수', '현장 실측', '평면도 작성', '제안서 작성', '견적서 작성', '고객 회신']
  const who = { '요청 메일 접수': 'doyun', '현장 실측': 'minji', '평면도 작성': 'minji', '제안서 작성': 'yuna', '견적서 작성': 'doyun', '고객 회신': 'doyun' }
  const hours = (task, i) => ({ '요청 메일 접수': 0.5, '현장 실측': 3, '평면도 작성': [6, 8, 10, 12, 14, 16][i % 6], '제안서 작성': 4, '견적서 작성': 2, '고객 회신': 0.5 }[task])
  // open: the step index a case waits at (ORDER.length: done)
  const plan = [
    ...Array.from({ length: 9 }, (_, i) => ({ start: days[14 - i] + 9.5 * H, open: ORDER.length })),
    ...Array.from({ length: 6 }, (_, i) => ({ start: days[5 - i] + (10 + i * 0.5) * H, open: 2 })),
    ...Array.from({ length: 2 }, (_, i) => ({ start: days[i] + 11 * H, open: 1 })),
    { start: days[3] + 14 * H, open: 4 },
  ]
  const kst = (ms) => `(to_timestamp(${(ms / 1000).toFixed(3)}) at time zone 'Asia/Seoul')`
  const subjects = ['하람 소아과 대기실', '솜씨 떡집 매장', '모아 공유오피스 3층', '새봄 필라테스', '도담 수학학원 2관', '빛담 사진관', '고래 문구 본점', '한올 한복 쇼룸', '나무향 가구 쇼룸',
    '푸른숲 어린이집', '하늘정원 카페', '꿈꾸는 공방', '느린 책방 카페', '마루서점', '포근 산후조리원', '늘봄 한의원', '소담 갤러리', '온기 브런치']
  let n = 0
  for (const c of plan) {
    const i = n, inst = `${FLOW_SEED}-${n++}-${now}`
    const done = c.open >= ORDER.length
    const title = `${subjects[i % subjects.length]} 설계 · 견적`
    await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants) values ($1,$2,null,$3,$4,$5)`,
      [inst, title, done ? 'COMPLETED' : 'RUNNING', TENANT, [P.doyun.id, P.minji.id, P.yuna.id]])
    await S.q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, status, run_mode, created_at) values ($1,$2,'요청 메일 접수',$3,$4,'map',$5,$6,'hotl', to_timestamp($7))`,
      [TENANT, KEY, P.a.id, { kind: 'manual', subject: title, seed: FLOW_SEED }, [inst], done ? 'done' : 'running', c.start / 1000])
    let t = c.start
    for (let k = 0; k <= Math.min(c.open, ORDER.length - 1); k++) {
      const task = ORDER[k], open = k === c.open
      const p = P[who[task]]
      const end = open ? null : t + hours(task, i) * H
      await S.q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, agent_mode, start_date, end_date)
                 values (gen_random_uuid(), $1, $2, $3, $4, $4, $5, $6, $7::todo_status, null, ${kst(t)}, ${end ? kst(end) : 'null'})`,
      [TENANT, p.id, CAST[who[task]].name, inst, `${FLOW_SEED}-${k}`, task, open ? 'IN_PROGRESS' : 'DONE'])
      if (end) t = end
    }
  }
  return n
}
