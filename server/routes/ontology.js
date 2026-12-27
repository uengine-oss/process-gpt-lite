// HTTP routes for the process ontology (spec pgpt-pro_process-ontology): read the mail history, draw the company's
// process map, run from wherever a case comes in, and look after the map (pin · retire · revive).
import express from 'express'
import * as S from '../lib/ontology/service.js'
import * as RE from '../lib/routeErrors.js'
import * as R from '../lib/ontology/run.js'
import * as D from '../lib/ontology/taskdef.js'
import * as V from '../lib/ontology/review.js'
import * as RL from '../lib/ontology/roles.js'
import * as W from '../lib/ontology/ways.js'
import * as TM from '../lib/ontology/timers.js'
import * as DOC from '../lib/ontology/documents.js'
import { cypher, cypherTimer } from '../lib/ontology/store.js'
import { diag } from '../lib/ontology/diag.js'
import { q } from '../lib/supa.js'
import { updateMessage } from '../lib/store.js'
import { config } from '../config.js'
import { longJson } from '../lib/longJson.js'
import { L } from '../lib/lang.js'
import { formRoutes } from './ontologyForms.js'

// The pre-adoption check's warnings as the screen counts them (OntoSimPanel adoptCheck → formal.js allWarnings): the simulation's warnings as
// 자동, and a lane whose every step a server agent finishes with nobody on it (no_handoff — no one to hand an unmet 완료 기준 to). null when
// the check cannot be walked (a routine, a process that is not there — the status change answers that).
export function noHandoffOf(steps = []) {
  const lanes = new Map()
  for (const s of steps || []) {
    if (!s?.lane) continue
    const x = lanes.get(s.lane) || { all: true, person: false }
    const agentDone = s.kind ? s.kind === 'agent' : !!s.agent && !s.stop
    x.all &&= agentDone && !!s.agent && !String(s.agent).startsWith('local:')
    x.person ||= !!s.person
    lanes.set(s.lane, x)
  }
  return [...lanes].filter(([, x]) => x.all && !x.person).map(([lane]) => ({ kind: 'no_handoff', at: lane }))
}
async function adoptWarnings(me, key) {
  try {
    const sim = await (await import('../lib/ontology/procbpmn.js')).simulateProcess(me, key, { mode: 'adopted', typical: false })
    const out = [...(sim?.warnings || [])]
    for (const w of noHandoffOf(sim?.steps || [])) if (!out.some((x) => x.kind === w.kind && x.at === w.at)) out.push(w)
    return { n: out.length, warnings: out }
  } catch (e) {
    // (a process with nothing to walk — a routine, one that is not there: the status change answers that; a check that broke does not
    // let the adoption through unchecked — 503, the stage stays)
    if ([400, 404].includes(e.status)) return null
    console.warn('[ontology] adopt check', e.message)
    throw S.err(503, L('채택 전 점검을 하지 못했어요 — 잠시 뒤 다시 채택해 주세요.', 'The pre-adoption check could not run — try adopting again in a moment.'))
  }
}

export function ontologyRoutes(auth) {
  const r = express.Router()
  // Server-Timing: how many Cypher statements the route ran and their time, and the route's own time (the map's latency
  // is read in the browser's network panel, ontology diag)
  const h = (fn) => async (req, res) => {
    const t = { n: 0, ms: 0 }, t0 = performance.now()
    try {
      const body = await cypherTimer.run(t, () => fn(req))
      if (!res.headersSent) res.set('Server-Timing', `onto;desc="cypher x${t.n}";dur=${t.ms.toFixed(1)}, app;dur=${(performance.now() - t0).toFixed(1)}`)
      res.json(body)
    } catch (e) {
      // (an unexpected one: in the person's run journal, and its first line for an administrator — lib/routeErrors.js)
      const more = e.status ? {} : await RE.unexpected(req, e, { area: 'ontology', isAdmin: S.isAdmin })
      // (a refusal may carry what the screen needs to show instead — 409 with the card as it is now: entryCard.js refused)
      if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : '처리하지 못했어요.', ...more, ...(e.status && e.body && typeof e.body === 'object' ? e.body : {}) })
    }
  }
  // h for a route that waits on model calls for minutes (갈림길 조건 · 말로 고치기 계획 · 형식 규칙 찾기): the same answer and errors as h
  // when it is done within 15 s; after that the response is under way at once and its JSON follows (lib/longJson.js — Cloudflare
  // in front of production cuts a response with no headers after 100 s: 524)
  const hl = (fn) => (req, res) => {
    const t = { n: 0, ms: 0 }, t0 = performance.now()
    // (an unexpected error is noted before the answer goes — lib/routeErrors.js; fail itself does not wait)
    // (what is added for this request rides on a wrapper, never on the error itself — one error object can be thrown to many requests)
    const work = () => cypherTimer.run(t, () => fn(req)).catch(async (e) => {
      if (e?.status) throw e
      throw { unexpected: true, more: await RE.unexpected(req, e, { area: 'ontology', isAdmin: S.isAdmin }) }
    })
    return longJson(res, work, {
      fail: (e) => ({ status: e?.status || 500, body: e?.status ? { error: e.message } : { error: '처리하지 못했어요.', ...(e?.unexpected ? e.more : {}) } }),
      onQuick: (r) => r.set('Server-Timing', `onto;desc="cypher x${t.n}";dur=${t.ms.toFixed(1)}, app;dur=${(performance.now() - t0).toFixed(1)}`),
    })
  }
  const admin = async (req) => { if (!(await S.isAdmin(req.user))) throw S.err(403, '관리자만 할 수 있어요.') }
  const num = (v) => (v === undefined || v === null || v === '' ? undefined : Number(v))
  // a card's choice is kept on its message (every screen of that person sees the same card), only on their own message
  const keepOnCard = async (me, messageId, content) => {
    if (!messageId) return
    const [m] = await q(`select m.id from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2`, [messageId, me.id])
    if (m) await updateMessage(me.id, messageId, content)
  }

  // 지도
  r.get('/ontology/status', auth, h((req) => S.status(req.user)))
  // where the map's time goes, from inside the server pod (administrators): ?n=20&map=3&write=1
  r.get('/ontology/diag', auth, h(async (req) => {
    await admin(req)
    return diag({ n: num(req.query.n), mapRuns: num(req.query.map) ?? 3, write: req.query.write === '1' })
  }))
  r.post('/ontology/mail-history', auth, h((req) => S.readMailAndBuild(req.user, { days: Math.min(180, Math.max(7, Number(req.body?.days) || 90)) })))
  // (a Classic 옮기기 job whose server went away — its heartbeat stopped — is taken over here, from the shared job row: classic.js resumeStale)
  r.get('/ontology/jobs/:id', auth, h(async (req) => {
    const j = await S.job(req.params.id)
    if (j.kind !== 'classic' || j.status !== 'running') return j
    const resumed = await (await import('../lib/ontology/classic.js')).resumeStale(j.id).catch((e) => { console.warn('[ontology] classic resume', e.message); return false })
    return resumed ? { ...j, resumed: true } : j
  }))
  // 규정 · 업무 정의서: 파일 그대로 올리면 process-gpt 의 문서 읽기로 절차를 뽑아 지도 곁에 둔다
  // the same upload takes a chat export (카카오톡 대화 내보내기 CSV · TXT): its messages are read like mail
  r.post('/ontology/documents', auth, express.raw({ type: () => true, limit: '60mb' }), h(async (req) => {
    const name = decodeURIComponent(String(req.headers['x-file-name'] || 'document.txt'))
    const C = await import('../lib/ontology/chatlog.js')
    return C.isChatExport(name, req.body) ? C.startChatHistory(req.user, { name, buf: req.body }) : DOC.startDocument(req.user, { name, buf: req.body })
  }))
  r.get('/ontology/documents', auth, h(() => DOC.documents()))
  r.post('/ontology/build', auth, h(async (req) => { await admin(req); return S.startBuild(req.user) }))
  r.get('/ontology/map', auth, h((req) => S.map({ validAt: req.query.at || undefined, systemAt: req.query.system || undefined })))
  r.get('/ontology/labels', auth, h(() => S.labels()))
  // 원천 필터(procSources.js — 「마이닝」 화면을 지도에 흡수하며 옮긴 것, change mining-admin-project-cases · D-1209-03): 프로세스마다 메일 · 프로젝트
  // 건 수와 켠 원천만 센 합 — 숫자뿐이라 구성원 누구나(건의 내용은 근거의 규칙으로만)
  r.get('/ontology/process-sources', auth, h(async () => (await import('../lib/ontology/procSources.js')).processSources()))
  // 흐름 분석(flowload.js): 일마다 지금 쌓인 할 일(지도 엔진 · 스냅샷 건의 todolist 행) · 걸린 시간 · 병목 · 흔한 길 · 회사의 제약(역할) — 보기는 누구나,
  // 열린 할 일의 건 제목 · 맡은 사람은 관리자만
  r.get('/ontology/flow', auth, h(async (req) => (await import('../lib/ontology/flowload.js')).flowView(req.user, { proc: String(req.query.proc || ''), validAt: req.query.at || undefined })))
  // 고쳐 보기 · 개선안(flowplan.js · improveplans.js, 설계 §5): 계산은 누구나, 안은 누구나 만들고 합의에 올림, 정하기 · 하지 않기는 관리자
  const IP = () => import('../lib/ontology/improveplans.js')
  r.post('/ontology/flow/whatif', auth, h(async (req) => (await import('../lib/ontology/flowload.js')).whatIfView(req.user, { proc: String(req.body?.proc || ''), levers: Array.isArray(req.body?.levers) ? req.body.levers : [] })))
  r.get('/ontology/flow/people', auth, h(async (req) => (await IP()).peopleFor(req.user, String(req.query.role || ''))))
  r.get('/ontology/plans', auth, h(async (req) => (await IP()).listPlans(req.user, String(req.query.proc || ''))))
  r.post('/ontology/plans', auth, h(async (req) => (await IP()).savePlan(req.user, { proc: String(req.body?.proc || ''), name: String(req.body?.name || ''), levers: Array.isArray(req.body?.levers) ? req.body.levers : [], words: String(req.body?.words || '') })))
  r.get('/ontology/plans/:id', auth, h(async (req) => (await IP()).getPlan(req.user, req.params.id)))
  r.delete('/ontology/plans/:id', auth, h(async (req) => (await IP()).removePlan(req.user, req.params.id)))
  r.post('/ontology/plans/:id/vote', auth, h(async (req) => (await IP()).votePlan(req.user, req.params.id)))
  r.post('/ontology/plans/:id/agree', auth, h(async (req) => (await IP()).agreePlan(req.user, req.params.id)))
  r.post('/ontology/plans/:id/decide', auth, h(async (req) => (await IP()).decidePlan(req.user, req.params.id, { note: String(req.body?.note || '') })))
  r.post('/ontology/plans/:id/decline', auth, h(async (req) => (await IP()).declinePlan(req.user, req.params.id, { note: String(req.body?.note || '') })))
  r.get('/ontology/plans/:id/review', auth, h(async (req) => (await IP()).reviewPlan(req.user, req.params.id)))
  // 개인 습관을 지도에 보이는 기준(관리자가 정하고, 보기는 누구나)
  r.get('/ontology/settings', auth, h(() => S.habitSettings()))
  r.put('/ontology/settings', auth, h(async (req) => { await admin(req); return S.setHabitSettings(req.user, { mode: String(req.body?.mode || ''), min: req.body?.min }) }))

  // 프로세스 채택(관리자): 채택한 프로세스만 들어오는 메일을 받는다. 단계는 건의 실행 방식도 정한다(runmode.js modeOfStage — 제안:
  // 단계마다 사람이 정함 · 자동: 사람이 지켜봄). 건은 시작할 때의 방식을 지니므로(pro_po_cases.run_mode) 바꿔도 진행 중인 건은 그대로 —
  // 새 건부터 바뀐다(running: 그대로 가는 진행 중인 건 수, 화면이 알려 준다)
  // 채택 전 점검(rec-1815 · 스펙 process-map-formal): the screen's check (OntoSimPanel) sends ack — true when the person saw the warnings and
  // adopts anyway. To 자동, the server always walks the same check itself (simulateProcess as 자동 + 넘길 사람 없는 AI 레인, the screen's
  // formal.js noHandoff), whatever sent the request: warnings without ack: 409 (a request with no ack at all — a screen that cannot show the
  // check, a script — is told to refresh: check 'refresh'); more warnings than the person saw (the map changed since the check): 409. The
  // ledger keeps the server's count and the graph's name — the body's warnings only say what the person saw, its name is not kept.
  r.post('/ontology/processes/status', auth, h(async (req) => {
    await admin(req)
    const status = String(req.body?.status || '')
    if (!['adopted', 'paused', 'suggested'].includes(status)) throw S.err(400, 'status 는 adopted · paused · suggested 예요.')
    let checked = null
    if (status === 'adopted') {
      checked = await adoptWarnings(req.user, String(req.body?.key || ''))
      const seen = Math.max(0, Math.round(Number(req.body?.warnings) || 0))
      if (checked?.n && !(req.body && Object.hasOwn(req.body, 'ack'))) {
        throw Object.assign(S.err(409, L(`채택 전 점검에 경고 ${checked.n}개가 있어요 — 화면을 새로 고친 뒤 채택 전 점검을 보고 다시 채택해 주세요.`,
          `The pre-adoption check has ${checked.n} warnings — refresh the page, read the check and adopt again.`)), { body: { warnings: checked.n, check: 'refresh' } })
      }
      if (checked?.n && req.body.ack !== true) {
        throw Object.assign(S.err(409, L(`채택 전 점검에 경고 ${checked.n}개가 있어요 — 경고를 보고 「그래도 채택해요」를 체크한 뒤 채택해 주세요.`,
          `The pre-adoption check has ${checked.n} warnings — tick "adopt anyway" after reading them.`)), { body: { warnings: checked.n, check: 'ack' } })
      }
      if (checked?.n && seen < checked.n) {
        throw Object.assign(S.err(409, L(`점검한 뒤 경고가 늘었어요(${seen}개 → ${checked.n}개) — 다시 점검해 주세요.`, `The warnings went up since the check (${seen} → ${checked.n}) — check again.`)),
          { body: { warnings: checked.n, check: 'stale' } })
      }
    }
    const rows = await cypher('MATCH (b:Process {key:$key}) SET b.status=$status, b.owner=$owner RETURN b.key AS key, b.status AS status, b.name AS name',
      { key: String(req.body?.key || ''), status, owner: req.user.email || '' }, { actor: req.user.email, reason: `프로세스 ${status === 'adopted' ? '자동으로 승격' : status === 'suggested' ? '제안으로' : '관찰로'}` })
    if (!rows.length) throw S.err(404, '프로세스를 찾지 못했어요.')
    // 조직이 정한 일: 승격은 결정 원장에 남는다. 채택 전 점검(시뮬레이션)의 경고를 보고도 채택하면 그 까닭(사람이 적은 글)과
    // 서버가 센 경고 수도 함께(녹화 rec-1815). 이름은 회사 그래프의 것(화면이 보낸 name 은 남기지 않는다)
    const reason = String(req.body?.reason ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || null
    const warnings = checked ? Math.min(999, checked.n) : 0
    await V.ledger(req.user, status === 'adopted' ? 'ontology.promote' : 'ontology.demote',
      `${status === 'adopted' ? '자동으로 승격' : status === 'suggested' ? '제안으로' : '관찰로'}: ${rows[0].name || rows[0].key}${warnings ? ` — 채택 전 점검 경고 ${warnings}개를 보고` : ''}`,
      { process: rows[0].key, status, ...(reason ? { reason } : {}), ...(warnings ? { warnings } : {}) })
    const [run] = await q(`select count(*)::int as n from pro_po_cases where tenant_id=$1 and bundle=$2 and status='running'`, [config.tenantId, rows[0].key]).catch(() => [])
    return { ...rows[0], running: run?.n || 0 }
  }))

  // 스냅샷 · 시작 일 · 건
  r.get('/ontology/snapshot', auth, h((req) => R.snapshot({ procKey: String(req.query.proc || ''), entry: String(req.query.entry || ''), theta: num(req.query.theta), validAt: req.query.at || undefined })))
  r.post('/ontology/entry', auth, h((req) => R.chooseEntry({ subject: req.body?.subject, text: req.body?.text, procKey: req.body?.proc })))
  // before a start: does what is written meet the first step's completion criteria (lib/firstStep.js · stepCheck.js)
  const valuesOf = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : null)
  const tokenOf = (b) => ({ seal: typeof b?.check === 'string' ? b.check : null, ticked: Array.isArray(b?.checked) ? b.checked.map(String).slice(0, 40) : [] })
  r.post('/ontology/cases/check', auth, h(async (req) => ({ check: await (await import('../lib/firstStep.js')).checkMapStart(req.user, { proc: String(req.body?.proc || ''), entry: String(req.body?.entry || ''),
    body: String(req.body?.body ?? '').slice(0, 3000), values: valuesOf(req.body?.values) }) })))
  r.post('/ontology/cases', auth, h(async (req) => {
    // 「진행」 from a card: the card is claimed first (one conditional UPDATE — entryCard.js): a card already started or declined, or being
    // started on another screen, starts nothing → 409 with the card as it is now (a screen that missed the change shows it)
    const EC = await import('../lib/ontology/entryCard.js')
    const claimed = await EC.claimStart(req.user, req.body?.messageId)
    // (a card named that is not one of theirs — gone, or someone else's — starts nothing: its request is not theirs to read, and a start with
    // no request would be an empty case)
    if (req.body?.messageId && !claimed) throw S.err(404, L('이 카드를 찾지 못했어요.', 'This card was not found.'))
    const proc = String(req.body?.proc || ''), entry = String(req.body?.entry || '')
    // who does each role, as the person left it on the ask card before 진행 (bindings.js — a role nobody could be found for must be chosen)
    const picks = (Array.isArray(req.body?.picks) ? req.body.picks : []).filter((p) => p?.role && p?.userId).slice(0, 30).map((p) => ({ role: String(p.role).slice(0, 120), userId: String(p.userId) }))
    const typed = (k, n) => String(req.body?.[k] ?? '').slice(0, n)
    let r2, values
    try {
      // what the server computed or read stays the server's (spec map-case-view): a card's start reads the request, its kind and the start's
      // odds off the card (entryCard.js requestFromCard — the person's choice is the process and the start step); with no card named a person
      // started it by hand — their own words, kind manual, no odds
      values = claimed ? EC.requestFromCard((await EC.ownCard(req.user, claimed))?.content, { proc, entry })
        : { procKey: proc, entry, subject: typed('subject', 300), body: typed('body', 3000), values: valuesOf(req.body?.values), check: tokenOf(req.body), from: typed('from', 300), customer: typed('customer', 200), kind: 'manual', file: null, odds: null }
      // (a board's 「＋ 신규」: the first step's content typed there — mapengine.js startMapCase typed; change process-board-case-flow D1)
      if (!claimed && req.body?.typed === true && !values.body.trim() && !Object.values(values.values || {}).some((v) => v !== null && v !== undefined && String(v).trim() !== '')) throw S.err(400, L('첫 단계의 내용을 적어 주세요.', 'Write what the first step takes.'))
      if (!claimed && req.body?.typed === true && String(req.body?.body ?? '').length > 3000) throw S.err(400, L('첫 단계의 내용은 3,000자까지 적을 수 있어요.', 'The first step takes up to 3,000 characters.'))
      r2 = await R.startCase(req.user, { ...values, picks, typed: !claimed && req.body?.typed === true })
    } catch (e) {
      await EC.releaseStart(req.user, claimed).catch((x) => console.warn('[ontology] release card', x.message))
      throw e
    }
    if (claimed) await keepOnCard(req.user, claimed, { state: 'started', picked: true, choice: values.odds, caseId: r2.caseId, instId: r2.instId,
      skipped: r2.snapshot.skipped, nodes: r2.snapshot.nodes, procDefId: r2.snapshot.procDefId, bindings: r2.bindings || null, starting: null })
    // (started from a board looked at for a project: the case hangs on it, as a registered definition's start does — routes/process.js)
    if (!claimed && req.body?.projectId) await (await import('../lib/boards/projects.js')).linkStarted(req.user, { instId: r2.instId, projectId: String(req.body.projectId) })
    return r2
  }))
  // 「아니요, 이번엔 그냥 할게요」와 그 까닭(declines.js): 카드 메시지에 남겨 모든 화면이 같은 카드를 보고, 다음 채팅 요청을 견줄 때 읽는다 — 자기 카드만.
  // reason: unrelated · not-now(칩) · note(직접 적은 말 — 모델이 읽는다) · skip(까닭 없이 넘어가기)
  r.post('/ontology/entry/decline', auth, h(async (req) => (await import('../lib/ontology/declines.js')).declineCard(req.user, String(req.body?.messageId || ''), {
    reason: req.body?.reason ? String(req.body.reason) : null, note: String(req.body?.note || '').slice(0, 1000), skip: req.body?.skip === true })))
  r.get('/ontology/cases', auth, h(() => q(`select id, bundle as proc, entry_task, trigger, status, instances, history, engine, map_pin, created_at from pro_po_cases where tenant_id=$1 order by created_at desc limit 30`, [config.tenantId])))
  r.get('/ontology/cases/:id', auth, h(async (req) => {
    const c = await R.getCase(req.params.id)
    // who does each role, as the case view shows it (bindings.js) · whether the viewer may change the case (runmode.js controlOf — the screen
    // hides 「다른 일로 옮기기」 when not; the server checks again on every act)
    const mine = !!(await (await RM()).controlOf(req.user, c))
    return { ...c, bindings: (await import('../lib/ontology/bindings.js')).bindingsView(Array.isArray(c.bindings) ? c.bindings : []), controls: { mine } }
  }))
  // 지도에서 바로 실행(mapengine.js): 실행 방식의 엔진(보기는 누구나, 바꾸기는 관리자) · 건의 흐름도(지금 지도 · 고정했으면 시작한 날의 지도로
  // 그때그때 그린다, 남기지 않음) · 건마다 지도 고정(관리자)
  const ME = () => import('../lib/ontology/mapengine.js')
  r.get('/ontology/engine', auth, h(async (req) => (await ME()).engineView(req.user)))
  r.put('/ontology/engine', auth, h(async (req) => { await admin(req); return (await ME()).setEngine(req.user, req.body?.engine ? String(req.body.engine) : null) }))
  r.get('/ontology/cases/:id/flow', auth, h(async (req) => (await ME()).flowOf(req.params.id)))
  // 역할마다 맡을 사람(bindings.js): 시작하기 전(묻는 카드)에 이 프로세스를 그 일부터 시작하면 누가 맡는지 · 고를 수 있는 회사 사람 · 진행 중인 건에서
  // 바꾸기(그 역할의 끝나지 않은 단계만 — 회사 설정은 그대로)
  r.get('/ontology/start-bindings', auth, h(async (req) => {
    const view = await R.procGraph(String(req.query.proc || ''))
    const entry = String(req.query.entry || '')
    if (!view.tasks.has(entry)) throw S.err(400, '그 일은 이 프로세스에 없어요.')
    const B = await import('../lib/ontology/bindings.js')
    return { proc: view.proc.key, entry, stage: view.proc.status || null, bindings: B.bindingsView(await B.resolveBindings(view, entry, { starter: req.user.id })) }
  }))
  r.get('/ontology/people', auth, h(() => q(`select u.id::text as id, coalesce(nullif(u.username,''), u.email) as name, u.email,
      exists (select 1 from pro_team_members m where m.tenant_id=u.tenant_id and m.user_id=u.id) as team
    from users u where u.tenant_id=$1 and not coalesce(u.is_agent,false) order by 4 desc, 2 limit 200`, [config.tenantId])))
  r.put('/ontology/cases/:id/bindings', auth, h(async (req) => (await ME()).setBinding(req.user, req.params.id, { role: String(req.body?.role || ''), userId: String(req.body?.userId || '') })))
  r.put('/ontology/cases/:id/map-pin', auth, h(async (req) => { await admin(req); return (await ME()).setPin(req.user, req.params.id, req.body?.pin === true) }))
  // 채팅에 올린 파일도 사건이다(events.js onFile): 채팅 메시지와 함께 오면 서버가 보고(lib/agent.js), 여기로는 이미 올린 첨부(POST /api/attachments 의
  // path)를 다시 보낼 수 있다 — 자기 첨부만. 묻기만 하고 저절로 시작하지 않는다.
  r.post('/ontology/events/file', auth, h(async (req) => {
    const own = `/workspace/uploads/${req.user.id}/`
    const files = (Array.isArray(req.body?.files) ? req.body.files : []).filter((f) => f?.name && String(f.path || '').startsWith(own) && !String(f.path).includes('..')).slice(0, 5)
    if (!files.length) throw S.err(400, '올린 파일(path)이 없어요 — 먼저 /api/attachments 로 올려 주세요.')
    const { getThread } = await import('../lib/store.js')
    const threadId = req.body?.threadId && (await getThread(req.user.id, String(req.body.threadId)).catch(() => null)) ? String(req.body.threadId) : null
    return (await import('../lib/ontology/events.js')).onFile({ user: req.user, threadId, files, said: String(req.body?.text || '').slice(0, 2000) }) || { none: true }
  }))
  // 다른 일로 옮기기 · 습관 물음에 답하기: the case's owner or an administrator, as 멈추기 · 되감기 (run.js moveByPerson · answerHabit check first —
  // 403 before anything is asked or kept). A move that passes a 꼭 하는 단계 only says so until the person confirms with a reason (steprule.js).
  r.post('/ontology/cases/:id/move', auth, h(async (req) => {
    const task = String(req.body?.task || '')
    const r2 = await R.moveByPerson(req.user, req.params.id, { task, reason: String(req.body?.reason || '').slice(0, 300), confirm: req.body?.confirm === true })
    if (r2?.confirm) return r2
    await keepOnCard(req.user, req.body?.messageId, { movedTo: task, instId: r2.instId, skipped: r2.snapshot.skipped, nodes: r2.snapshot.nodes, procDefId: r2.snapshot.procDefId })
    return r2
  }))
  r.get('/ontology/cases/:id/habit', auth, h((req) => R.habitFor(req.params.id)))
  // (the person's choice only — to and accepted; the step it came after and its share are the server's: run.js habitAnswerOf)
  r.post('/ontology/cases/:id/habit', auth, h(async (req) => {
    const to = String(req.body?.to || '')
    const r2 = await R.answerHabit(req.user, req.params.id, { to, accepted: req.body?.accepted === true })
    await keepOnCard(req.user, req.body?.messageId, { answered: { to, accepted: req.body?.accepted === true, moved: !!r2.moved } })
    return r2
  }))

  // 실행 방식(runmode.js): 사람이 지켜봄 · 단계마다 사람이 정함 — 따로 고르지 않는다: 프로세스의 단계(위 /ontology/processes/status 의
  // 제안 · 자동)가 정하고, 건은 시작할 때의 방식을 지닌다. 보기(단계가 주는 방식)는 누구나. 예전의 방식 바꾸기(회사 기본값 · 프로세스마다)는
  // 410 — 남은 pro_run_modes · default_mode 행은 읽지 않는다. 건 지켜보기 · 멈추기 · 이어 가기 · 이 단계로 되감기 · 기다리는 단계 정하기
  // (진행 · 다른 갈래 · 멈추기)는 건을 맡은 사람이나 관리자
  const RM = () => import('../lib/ontology/runmode.js')
  const SR = () => import('../lib/ontology/steprule.js')
  const EC = () => import('../lib/ontology/edgecond.js')
  const noModeSwitch = h(async () => { throw S.err(410, '실행 방식은 따로 고르지 않아요 — 프로세스의 단계가 정해요(제안: 단계마다 사람이 정함 · 자동: 사람이 지켜봄). 지도의 「관찰 · 제안 · 자동」에서 바꿔 주세요.') })
  r.get('/ontology/run-mode', auth, h(async () => (await RM()).modesView()))
  r.put('/ontology/run-mode', auth, noModeSwitch)
  r.post('/ontology/processes/run-mode', auth, noModeSwitch)
  r.get('/ontology/processes/steps', auth, h(async (req) => {
    const M = await RM(), key = String(req.query.key || '')
    return { key, ...(await M.modeOf(key)), steps: [...(await M.stepFacts(key)).values()] }
  }))
  r.post('/ontology/processes/step-rule', auth, h(async (req) => { await admin(req); return (await RM()).setStepPolicy(req.user, String(req.body?.key || ''), String(req.body?.task || ''), req.body?.policy ? String(req.body.policy) : null) }))
  r.get('/ontology/cases/:id/run', auth, h(async (req) => (await RM()).runView(req.user, req.params.id)))
  r.post('/ontology/cases/:id/pause', auth, h(async (req) => (await RM()).pauseCase(req.user, req.params.id)))
  r.post('/ontology/cases/:id/resume', auth, h(async (req) => (await RM()).resumeCase(req.user, req.params.id)))
  r.post('/ontology/cases/:id/rewind', auth, h(async (req) => (await RM()).rewindCase(req.user, req.params.id, { task: String(req.body?.task || ''), confirm: req.body?.confirm === true })))
  r.post('/ontology/steps/:id', auth, h(async (req) => (await RM()).decide(req.user, req.params.id, { action: String(req.body?.action || ''), to: String(req.body?.to || ''), confirm: req.body?.confirm === true, reason: String(req.body?.reason || '') })))
  // 간선 설정(edgecond.js): 이벤트 → 태스크 간선마다, 프로세스마다 조건(꼭 · 선택 · 사안에 따라)과 단계 분류 — 보기는 누구나, 바꾸기는 관리자.
  // 이벤트 key 에 「:」가 들어 있어 간선은 쿼리(event · task)로 고른다.
  r.get('/ontology/processes/:proc/edge-conditions', auth, h(async (req) => (await EC()).edgeList(req.user, req.params.proc)))
  r.get('/ontology/processes/:proc/edge-condition', auth, h(async (req) => (await EC()).edgeView(req.user, req.params.proc, { event: String(req.query.event || ''), task: String(req.query.task || '') })))
  r.put('/ontology/processes/:proc/edge-condition', auth, h(async (req) => { await admin(req); return (await EC()).setEdgeCondition(req.user, req.params.proc, req.body || {}) }))
  // 시험용으로 들어온 메일(개발 · 시연 서버에서만): 진짜 메일이 들어올 때와 같은 길(run.js routeMail)로 건을 연다 — 이 기기에서, 관리자만,
  // 보낸 사람은 예약된 시험용 도메인(.test · .example · .invalid · example.com/net/org)만. 실제 메일함에는 아무것도 읽거나 쓰지 않는다.
  r.post('/ontology/simulate-mail', auth, h(async (req) => {
    await admin(req)
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    if (process.env.PRO_DEMO_LOGIN === '0' || !local) throw S.err(404, '찾지 못했어요.')
    const from = String(req.body?.from || '').slice(0, 200)
    const addr = (from.match(/<([^>]+)>/)?.[1] || from).trim().toLowerCase()
    if (!/@([a-z0-9-]+\.)*(test|example|invalid|localhost)$|@example\.(com|net|org)$/.test(addr)) throw S.err(400, '시험용 메일은 보낸 사람이 시험용 도메인(.test · .example · example.com)이어야 해요.')
    return (await R.routeMail(req.user.id, { from, subject: String(req.body?.subject || '').slice(0, 300), text: String(req.body?.text || '').slice(0, 4000) })) || { routed: false }
  }))

  // 일 정의
  r.get('/ontology/tasks/:key', auth, h((req) => D.getTask(req.params.key)))
  // 근거: the mails · chat messages · chat handovers this work was read from (subjects and originals: their owner only)
  // 갈림길 조건(§25): 한 일 뒤 갈래마다 「어떤 경우에 이쪽으로」 — 보기 · 한 갈림길 뽑기(관리자) · 모두 뽑기(관리자, 작업)
  r.get('/ontology/branches/:task', auth, h(async (req) => (await import('../lib/ontology/conditions.js')).branchView(req.user, req.params.task)))
  r.post('/ontology/branches/:task', auth, hl(async (req) => { await admin(req); const C = await import('../lib/ontology/conditions.js'); await C.judgeConditions({ task: req.params.task }); return C.branchView(req.user, req.params.task) }))
  r.post('/ontology/conditions', auth, h(async (req) => { await admin(req); return S.startConditions(req.user, { force: !!req.body?.force }) }))
  r.get('/ontology/conditions', auth, h(async () => ({ job: await (await import('../lib/ontology/history.js')).latestJob('conditions') })))
  // AI 후보(§24): 일마다 AI 가 맡을 수 있는지 · 사람이 꼭 해야 하는지
  r.get('/ontology/candidates', auth, h(async () => ({ ...(await (await import('../lib/ontology/candidates.js')).candidateList()), job: await (await import('../lib/ontology/history.js')).latestJob('candidates') })))
  r.post('/ontology/candidates', auth, h(async (req) => { await admin(req); return S.startCandidates(req.user, { all: !!req.body?.all }) }))
  r.get('/ontology/candidates/:task', auth, h(async (req) => ({ candidate: await (await import('../lib/ontology/candidates.js')).candidateOf(req.params.task) })))
  r.post('/ontology/candidates/:task', auth, h(async (req) => { await admin(req); return (await import('../lib/ontology/candidates.js')).decideCandidate(req.user, req.params.task, req.body || {}) }))
  // 프로세스 다듬기 ① 바로잡기 · ② 단계 가르기(plan-process-refinement §3): 찾은 흐름 · 다듬은 흐름 · AI 점검 · 고친 기록 · 단계 분류.
  // 보기는 누구나, 점검 · 고치기 · 분류는 관리자
  const RF = () => import('../lib/ontology/refine.js')
  r.get('/ontology/refine/:proc', auth, h(async (req) => (await RF()).refineView(req.user, req.params.proc)))
  r.post('/ontology/refine/:proc/review', auth, h(async (req) => { await admin(req); return S.startRefine(req.user, req.params.proc) }))
  r.post('/ontology/refine/:proc/issues/:id', auth, h(async (req) => { await admin(req); return (await RF()).decideIssue(req.user, req.params.proc, req.params.id, { action: String(req.body?.action || '') }) }))
  r.post('/ontology/refine/:proc/corrections', auth, h(async (req) => { await admin(req); return (await RF()).addCorrection(req.user, req.params.proc, { op: req.body?.op, args: req.body?.args, why: String(req.body?.why || '') }) }))
  r.delete('/ontology/refine/:proc/corrections/:id', auth, h(async (req) => { await admin(req); return (await RF()).removeCorrection(req.user, req.params.proc, req.params.id) }))
  r.get('/ontology/tasks/:key/evidence', auth, h(async (req) => (await import('../lib/ontology/evidence.js')).taskEvidence(req.user, req.params.key, {
    limit: Math.min(100, Math.max(5, Number(req.query.limit) || 40)), before: req.query.before || null })))
  r.post('/ontology/tasks/:key/draft', auth, h(async (req) => { await admin(req); return D.draftDefinition(req.params.key, { template: req.body?.template }) }))
  r.put('/ontology/tasks/:key/definition', auth, h(async (req) => { await admin(req); return D.saveDefinition(req.user, req.params.key, String(req.body?.definition || '')) }))
  // 이 일을 할 에이전트(서버 에이전트 · 담당자 컴퓨터의 CLI 에이전트 — lib/localAgents): body {agent, whenOffline, serverAgent, waitMinutes, runner}
  r.put('/ontology/tasks/:key/agent', auth, h(async (req) => { await admin(req); return D.setAgent(req.user, req.params.key, req.body || {}) }))
  // 일이 쓰는 양식 · 형식 규칙 · 스킬 보기 · 건의 단계가 만든 파일(routes/ontologyForms.js)
  formRoutes(r, { auth, h, hl, admin })

  // 역할: 보기는 누구나, 정의 초안 · 확정은 관리자
  r.get('/ontology/roles/:key', auth, h((req) => RL.roleView(req.params.key)))
  r.post('/ontology/roles/:key/draft', auth, h(async (req) => { await admin(req); return RL.draftRole(req.params.key) }))
  r.put('/ontology/roles/:key', auth, h(async (req) => { await admin(req); return RL.saveRole(req.user, req.params.key, req.body || {}) }))
  r.put('/ontology/roles/:key/members', auth, h(async (req) => { await admin(req); return W.setMember(req.user, req.params.key, String(req.body?.userId || ''), req.body?.on !== false) }))

  // 일의 방법: 습관 주인이 공유에 답하고(본인만), 같은 목표의 방법을 견주고(누구나), 고른 방법을 그 일의 스킬로(관리자)
  r.post('/ontology/ways/answer', auth, h((req) => W.answerShare(req.user, { messageId: req.body?.messageId, followupId: String(req.body?.followupId || ''), answer: String(req.body?.answer || '') })))
  // 타이머 사건: 회사가 프로세스에 거는 타이머, 켬 · 멈춤 · 지움(사람의 예약도 그래프에서 멈출 수 있다)
  r.post('/ontology/timers', auth, h(async (req) => { await admin(req); return TM.addProcessTimer(req.user, { proc: String(req.body?.proc || ''), entry: String(req.body?.entry || ''), cron: String(req.body?.cron || ''), name: req.body?.name }) }))
  r.post('/ontology/timers/from-mail', auth, h((req) => TM.acceptMailTimer(req.user, String(req.body?.messageId || ''))))
  r.put('/ontology/timers/:key', auth, h(async (req) => { await admin(req); return TM.setTimerStatus(req.user, req.params.key, String(req.body?.status || '')) }))
  r.post('/ontology/routines/autonomy', auth, h(async (req) => { await admin(req); return W.setRoutineAutonomy(req.user, { role: String(req.body?.role || ''), task: String(req.body?.task || ''), auto: req.body?.auto === true }) }))
  r.get('/ontology/ways', auth, h((req) => W.waysFor(req.query.task ? String(req.query.task) : null)))
  r.post('/ontology/ways/:id/skill', auth, h(async (req) => { await admin(req); return W.makeSkill(req.user, req.params.id, String(req.headers.authorization || '').replace(/^Bearer\s+/i, '')) }))

  // 검토 · 고정 · 은퇴
  r.get('/ontology/review', auth, h(() => V.agenda()))
  r.post('/ontology/tasks/:key/pin', auth, h(async (req) => { await admin(req); return V.pinTask(req.user, req.params.key, { pinned: req.body?.pinned !== false, validFrom: req.body?.validFrom, reason: req.body?.reason || '' }) }))
  r.post('/ontology/edges', auth, h(async (req) => { await admin(req); return V.setEdge(req.user, String(req.body?.from || ''), String(req.body?.to || ''), { status: req.body?.status, validFrom: req.body?.validFrom, reason: req.body?.reason || '' }) }))
  r.get('/ontology/decisions', auth, h(() => V.decisions()))

  // 말로 고치기 · 더하기(editmap.js): 말 → 동작 → 미리 보기는 누구나, 적용 · 말로 만든 프로세스 지우기는 관리자(서버가 막는다).
  // 채팅의 초안 카드 「지도에 넣기」 · 「○○ 프로세스에서 … 바꿔 줘」 카드. 의견(opinions.js): 남기기는 누구나, 해소는 관리자.
  const EM = () => import('../lib/ontology/editmap.js')
  const OP = () => import('../lib/ontology/opinions.js')
  const arr = (v) => (Array.isArray(v) ? v.slice(0, 40) : [])
  r.post('/ontology/edit/plan', auth, hl(async (req) => (await EM()).planEdit(req.user, { proc: String(req.body?.proc || ''), scope: req.body?.scope || null, words: String(req.body?.words || ''), answer: String(req.body?.answer || '') })))
  r.post('/ontology/edit/apply', auth, h(async (req) => (await EM()).applyEdit(req.user, { proc: String(req.body?.proc || ''), scope: req.body?.scope || null, words: String(req.body?.words || ''),
    ops: arr(req.body?.ops), messageId: req.body?.messageId || null, resolve: req.body?.resolve?.opinions ? { opinions: arr(req.body.resolve.opinions).map(String), note: String(req.body.resolve.note || '') } : null })))
  r.delete('/ontology/said/:proc', auth, h(async (req) => (await EM()).removeSaid(req.user, req.params.proc)))
  r.post('/ontology/edit/from-draft/:msgId', auth, h(async (req) => (await EM()).fromDraft(req.user, req.params.msgId)))
  r.post('/ontology/edit/chat/:msgId', auth, h(async (req) => (await EM()).chatEditAction(req.user, req.params.msgId, req.body || {})))
  r.post('/ontology/opinions', auth, h(async (req) => (await OP()).voice(req.user, { proc: String(req.body?.proc || ''), scope: req.body?.scope || null, words: String(req.body?.words || ''), ops: arr(req.body?.ops),
    source: String(req.body?.source || 'map'), caseId: req.body?.caseId || null, todoId: req.body?.todoId || null, task: req.body?.task || null, messageId: req.body?.messageId || null })))
  r.get('/ontology/processes/:proc/opinions', auth, h(async (req) => (await OP()).opinionsView(req.user, req.params.proc)))
  r.get('/ontology/opinions/:id/preview', auth, h(async (req) => (await OP()).opinionPreview(req.user, req.params.id)))
  r.post('/ontology/processes/:proc/opinions/resolve', auth, h(async (req) => (await OP()).resolve(req.user, req.params.proc, { action: String(req.body?.action || ''), opinion: req.body?.opinion || null,
    opinions: arr(req.body?.opinions).map(String), note: String(req.body?.note || '') })))
  return r
}
