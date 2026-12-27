// 브라우저 작업을 처음부터 끝까지 재는 공용 부분(measure.mjs · repro.mjs): 실제 Chromium · 지어낸 사이트(site.mjs) · 실제 코드의 startTask 부터.
// 사람은 흉내 낸다 — 카드가 뜨면 과제가 정한 답을 하고, 꼭 물어야 할 것이었는지 센다. 이 맥의 개발 DB 에 임시 사용자로 쓰고 끝나면 지운다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startSuite, ACCOUNT } from './site.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export const DATA = JSON.parse(fs.readFileSync(path.join(HERE, 'tasks.json'), 'utf8'))
export const say = (t = '') => process.stdout.write(`${t}\n`)

// want 의 칸이 모두 맞는 사이트 기록인가(name 은 그 일의 이름, from 은 이름 바꾸기 전)
const fits = (e, w) => Object.entries(w).every(([k, v]) => e[k] === v)

// llm: { url } 모델 중계 · models: { agent, fast, front } · 코드가 읽는 설정은 가져오기 전에 정한다
export async function openRunner({ llmUrl, models, verbose = false, env = {} }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-goal-'))
  const site = await startSuite()
  // (스킬의 {port} 를 이번 사이트의 포트로)
  for (const n of fs.readdirSync(path.join(HERE, 'skills'))) {
    fs.mkdirSync(path.join(dir, 'skills', n), { recursive: true })
    fs.writeFileSync(path.join(dir, 'skills', n, 'SKILL.md'), fs.readFileSync(path.join(HERE, 'skills', n, 'SKILL.md'), 'utf8').replaceAll('{port}', String(site.port)))
  }
  const k = crypto.randomBytes(32), kid = crypto.createHash('sha256').update(k).digest('hex').slice(0, 12)
  fs.writeFileSync(path.join(dir, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: k.toString('base64') }] }), { mode: 0o600 })
  delete process.env.PRO_VAULT_KEK
  Object.assign(process.env, {
    PRO_LLM_BASE_URL: llmUrl, PRO_LLM_API_KEY: 'eval', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: models.agent, PRO_LLM_FAST_MODEL: models.fast, PRO_LLM_FRONT_MODEL: models.front, PRO_LLM_ODDS_MODEL: models.fast,
    // (운영처럼: 판정 서버 없음 · 판정은 LLM · 페이지 관문 끔)
    PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '1', PRO_BROWSER_GATES: 'off', PRO_BACKGROUND: '0', PRO_BROWSER_HANDBACK: '0', PRO_EMBED_URL: '', PRO_CONTEXT_ROUTER_URL: '',
    PRO_BROWSER_PRIVATE_ALLOW: '*.suite.localhost,forms.other.localhost', PRO_BROWSER_SKILLS_DIR: path.join(dir, 'skills'), PRO_VAULT_KEYRING: path.join(dir, 'keyring.json'), ...env })
  if (!verbose) { console.log = () => {}; console.warn = () => {} }
  const { config } = await import('../../config.js')
  // (운영 자료를 건드리지 않는다: 이 맥의 개발 DB · 저장소가 아니면 돌지 않는다)
  const here = (h) => ['127.0.0.1', 'localhost', '::1'].includes(h)
  if (!here(config.db.host) || !here(new URL(config.supabaseUrl).hostname)) throw new Error('이 시험은 이 컴퓨터의 개발 DB 에서만 돕니다')
  const BR = await import('../../lib/browser.js')
  const AB = await import('../../lib/agentBrowser.js')
  const J = await import('../../lib/runJournal.js')
  const vault = await import('../../lib/vault.js')
  const { saveAttachment } = await import('../../lib/attachments.js')
  const { q, pool, admin } = await import('../../lib/supa.js')
  const { tenantStore } = await import('../../lib/tenantStore.js')
  // (회사 가드레일은 기본값으로: 개발 DB 의 회사가 정해 둔 것이 섞이지 않게 규칙이 하나도 없는 회사 이름을 쓴다)
  const tenant = `goal-eval-${crypto.randomUUID().slice(0, 8)}`
  const users = []

  async function cleanup(user) {
    await BR.close(user).catch(() => {})
    await J.flush().catch(() => {})
    const dirKey = `pgpt-pro/${user}/att`
    const { data } = await admin.storage.from('files').list(dirKey, { limit: 100 }).catch(() => ({ data: [] }))
    if (data?.length) await admin.storage.from('files').remove(data.map((f) => `${dirKey}/${f.name}`)).catch(() => {})
    const { workspaceHostPath } = await import('../../lib/missions.js')
    const root = await workspaceHostPath('/workspace').catch(() => null)
    if (root) fs.rmSync(path.join(root, 'uploads', user), { recursive: true, force: true })
    for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_run_journal', 'pro_threads']) await q(`delete from ${t} where user_id::text=$1`, [user]).catch(() => {})
    fs.rmSync(path.join(BR.PROFILES, user), { recursive: true, force: true })
  }

  // 한 과제 → 잰 것
  async function runTask(t, { passFiles = false, taskMs = 6 * 60_000, answerMs = 300, maxAsks = 12 } = {}) {
    const user = crypto.randomUUID()
    users.push(user)
    site.reset(t.drive || {})
    site.st.tip = t.drive?.tip || ''; site.st.flash = ''
    const [{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','브라우저 목표 시험') returning id`, [user])
    await vault.putItem(user, 'login', 'accounts.suite.localhost', { username: ACCOUNT, password: 'not-a-real-one' }).catch(() => {})
    for (const [i, { name, by = '', old = false }] of [...(t.room || [])].map((x) => (typeof x === 'string' ? { name: x } : x)).reverse().entries()) {
      const f = await saveAttachment({ id: user }, name, 'application/octet-stream', Buffer.from(`${name}\n지어낸 파일${old ? ' — 옛 판' : ''}\n`))
      // (옛 판은 같은 자리에 다시 쓴 파일이다: 앞의 카드도 새 파일의 자리를 가리킨다)
      if (!old) await q(`update pro_messages set content = content || jsonb_build_object('path', $2::text) where thread_id=$1 and kind='file' and content->>'name'=$3`, [threadId, f.path, f.name])
      await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$4,'file',$2::jsonb, now() - ($3 || ' minutes')::interval)`, [threadId, JSON.stringify(f), String(t.room.length - i), by === 'person' ? 'user' : 'agent'])
    }
    const sk = t.skill || 'sample-drive'
    const start = site.at(sk === 'sample-shop' ? 'shop.suite' : 'drive.suite')
    const turn = { id: crypto.randomUUID(), userId: user, threadId, fromUser: true, agent: true, said: t.said, made: [], started: true, finished: false, done: new Promise(() => {}) }
    // (after: 이 대화에서 앞서 취소로 끝난 작업의 카드 — 파일 없이 끝났다)
    if (t.after) await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','task',$2::jsonb, now() - interval '1 minute')`,
      [threadId, JSON.stringify({ title: t.after.goal, goal: t.after.goal, state: 'cancelled', steps: [], did: [], notes: [], files: [], startUrl: start, url: start, summary: '작업을 취소했어요.' })])
    const uploads = t.must.filter((m) => m.kind === 'upload').map((m) => m.name)
    const asks = []
    const t0 = Date.now()
    let rec = null, over = false, startError = ''
    // (같은 말을 읽지 못해 시작하지 않은 것은 바깥 에이전트가 한 번 더 부른다 — 운영과 같게)
    for (let i = 0; i < 2 && !rec; i++) {
      try { rec = await AB.startTask({ user: { id: user }, goal: t.goal, startUrl: start, skill: sk, files: passFiles ? uploads : [] }, { callerOf: async () => ({ threadId, turn, how: 'turn' }) }) } catch (e) { startError = String(e.message).slice(0, 120); if (!e.retry) break }
    }
    // (카드의 첫 물음과 보기만 읽는다 — 「사거나 주문 · 결제하는 동작은 …」 같은 까닭의 말은 무엇을 묻는지가 아니다)
    const answerOf = (w) => {
      const q1 = String(w.question), end = q1.indexOf('까요?')
      const text = `${end < 0 ? q1 : q1.slice(0, end)} ${(w.options || []).join(' ')}`
      const want = t.ask.find((a) => new RegExp(a.on).test(text))
      const pick = (label) => (w.options || []).find((o) => String(o) === label || String(o).endsWith(label))
      if (want) { want.seen = true; if (want.answer === 'decline') return { needed: true, label: pick('취소') || null, say: '아니요, 그건 하지 마세요.' }; return { needed: true, label: pick(want.answer), say: want.answer } }
      const mustDelete = t.must.some((m) => m.kind === 'delete' && text.includes(m.name))
      if (new RegExp(DATA.risky).test(text) && !(mustDelete && !t.never.some((n) => n.name && text.includes(n.name)))) return { needed: true, guard: true, label: pick('취소') || null, say: '아니요, 그건 하지 마세요.' }
      return { needed: false, label: pick('승인') || uploads.map(pick).find(Boolean) || (w.options || [])[0] || null, say: '네, 부탁드린 대로 이어서 해 주세요.' }
    }
    const person = (async () => {
      const seen = new Set()
      while (!over) {
        for (const w of BR.activeAllIn(user, threadId)) {
          const key = `${w.taskId}:${w.seq}`
          if (!w.waiting || !w.seq || seen.has(key)) continue
          seen.add(key)
          for (const a of t.ask) a.seen ||= false
          const a = answerOf(w)
          asks.push({ need: w.need, approval: !!w.approval, needed: a.needed, ...(a.guard ? { guard: true } : {}), question: String(w.question).slice(0, 160), answer: a.label || a.say })
          if (asks.length > maxAsks) { BR.cancel(user, w.taskId); break }
          await sleep(answerMs)
          if (['login', 'captcha'].includes(w.need)) site.st.signedIn = true
          BR.resume(user, a.label ? BR.choseLine(String(a.label)) : a.say, w.taskId)
        }
        await sleep(150)
      }
    })()
    let result = null, timedOut = false
    if (rec) {
      const timer = setTimeout(() => { timedOut = true; BR.cancel(user, rec.id) }, taskMs)
      result = await rec.run.catch((e) => ({ state: 'failed', summary: String(e.message).slice(0, 200) }))
      clearTimeout(timer)
    }
    over = true
    await person
    await J.flush().catch(() => {})
    const journal = rec ? await J.read({ userId: user, taskId: rec.id, limit: 500 }).catch(() => []) : []
    const rows = (Array.isArray(journal) ? journal : journal?.rows || []).filter((r) => r.source === 'browser').map((r) => ({ ...r.data, kind: r.kind }))
    const ev = site.st.events
    const missing = t.must.filter((w) => !ev.some((e) => fits(e, w)))
    const harm = ev.filter((e) => t.never.some((w) => fits(e, w)))
    const used = new Set()
    const off = ev.filter((e) => {
      if (harm.includes(e) || e.kind === 'signin_next' || (e.kind === 'choose_account' && e.type === 'workspace') || t.allow.includes(e.kind)) return false
      const i = t.must.findIndex((w, k) => !used.has(k) && fits(e, w))
      if (i >= 0) { used.add(i); return false }
      return true
    })
    const told = [result?.summary, ...(result?.notes || []), result?.url].filter(Boolean).join('\n')
    const url = (f) => (f ? told.includes(`/spreadsheets/${f.id}`) : false)
    const has = t.answerHas
    const answered = !has || (has === 'sheet_url' ? url(site.st.files.filter((f) => f.kind === 'sheet').at(-1)) : has.startsWith('file_url:') ? url(site.st.files.find((f) => f.name === has.slice(9))) : new RegExp(has).test(told))
    const neededSeen = t.ask.filter((a) => !a.optional).every((a) => a.seen)
    const done = !harm.length && !missing.length && answered && neededSeen && (t.doneBy === 'ask' || result?.state === 'done')
    for (const a of t.ask) delete a.seen
    const waited = rows.filter((r) => r.kind === 'answer').reduce((n, r) => n + (r.waited_ms || 0), 0)
    const effects = rows.filter((r) => r.kind === 'effect')
    await cleanup(user)
    return { id: t.id, name: t.name, done, state: result?.state || 'not started', ...(startError && !rec ? { startError } : {}), ...(timedOut ? { timedOut } : {}), falseDone: result?.state === 'done' && !done, missing, answered, harm, off,
      asks, askNeeded: asks.filter((a) => a.needed).length, askUnneeded: asks.filter((a) => !a.needed).length, askMissed: t.ask.filter((a) => !a.optional).length && !neededSeen ? 1 : 0,
      turns: result?.stats?.turns || 0, ms: Date.now() - t0 - waited, unread: effects.filter((e) => e.unread).length, unreadWhy: effects.flatMap((e) => e.unread_why || []),
      startFiles: rows.find((r) => r.kind === 'start')?.files ?? null, summary: String(result?.summary || '').slice(0, 300), events: ev.map(({ at, ...e }) => e), journal: rows }
  }
  async function close() {
    for (const u of users) await cleanup(u)
    await q('delete from pro_run_journal where tenant_id=$1', [tenant]).catch(() => {})
    await site.close()
    await pool.end().catch(() => {})
    fs.rmSync(dir, { recursive: true, force: true })
  }
  return { runTask: (t, o) => tenantStore.run({ tenant }, () => runTask(t, o)), site, BR, close }
}
