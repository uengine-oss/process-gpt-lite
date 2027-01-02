<script setup>
// 「작업 기록」: what a browser task did, kept by the server for a post-mortem (server lib/runJournal.js, GET /api/journal?task=<card id>
// — 2026-12-01, a NotebookLM task that ran for minutes on the person's phone with nothing to say where it was stuck: 「시스템 내에도 뭔가
// 로그를 남겨서 포스트모템이 가능하도록 해봐」). Folded; opened, one short line per row — its local time and what happened (an action and
// how long the model and the action took, a stall, a loop, what it asked and the answer, the PC going off, how it ended). While the task
// runs it asks again every few seconds for what came after the last row. 「기록 복사」 puts the whole list on the clipboard as plain text —
// the full time and each row's raw data at the end of its line — for the person to send a developer.
// The lines are built here in the screen's language (data-no-i18n: a site's or an element's name is never translated).
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'

const props = defineProps({ task: { type: String, required: true }, live: Boolean })
const POLL_MS = 5000

const open = ref(false)
const rows = ref([])
const loading = ref(false)
const err = ref('')
const copied = ref('')
const list = ref(null)
let gen = 0
let timer = null
let copyTimer = null

const L = (ko, en) => (isEnglish ? en : ko)
const keyOf = (r) => `${r.at}|${r.source}|${r.kind}|${JSON.stringify(r.data || {})}`

async function load(more = false) {
  const my = gen
  const since = more && rows.value.length ? rows.value.at(-1).at : null
  // (opened on a running task: its newest rows in sight; a finished one reads from its start)
  const stick = rows.value.length ? atBottom() : props.live
  try {
    const r = await api(`/journal?task=${encodeURIComponent(props.task)}${since ? `&since=${encodeURIComponent(since)}` : ''}`)
    if (my !== gen) return
    const got = (Array.isArray(r?.rows) ? r.rows : []).filter((x) => x && x.kind)
    if (more) {
      const seen = new Set(rows.value.map(keyOf))
      const fresh = got.filter((x) => !seen.has(keyOf(x)))
      if (fresh.length) rows.value = [...rows.value, ...fresh]
    } else rows.value = got
    err.value = ''
    if (stick) nextTick(toBottom)
  } catch (e) {
    if (my === gen) err.value = String(e?.message || e).slice(0, 160)
  } finally {
    if (my === gen) loading.value = false
  }
}
// the newest rows stay in sight while they come, unless the person scrolled up to read
function atBottom() {
  const el = list.value
  return !!el && el.scrollHeight - el.scrollTop - el.clientHeight < 24
}
function toBottom() { if (list.value) list.value.scrollTop = list.value.scrollHeight }

function schedule() {
  clearTimeout(timer)
  timer = null
  if (open.value && props.live) timer = setTimeout(async () => { timer = null; await load(true); schedule() }, POLL_MS)
}
function toggle() {
  open.value = !open.value
  gen++
  clearTimeout(timer)
  timer = null
  if (!open.value) return
  rows.value = []
  loading.value = true
  err.value = ''
  load(false).then(schedule)
}
// it ended while open: once more from the start (rows written by another part of the server a moment late), then no more asking
watch(() => props.live, (now, was) => {
  if (!open.value) return
  if (was && !now) load(false)
  schedule()
})
onBeforeUnmount(() => { gen++; clearTimeout(timer); clearTimeout(copyTimer) })

// ---- one row → a short line ----
const pad = (n) => String(n).padStart(2, '0')
const hms = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '--:--:--' : `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}` }
const num = (v) => (v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v))
// the covering options of the intent question together, when it is more than the one that covered it most (lib/browser.js intentGoes reads the sum)
const together = (d) => num(d.covered_p) != null && num(d.covered_p) > (num(d.intent_p) ?? 0)
// how long: 0.8s · 12s · 3분 12초 · 1시간 4분
function dur(ms) {
  const n = num(ms)
  if (n == null) return ''
  if (n < 60_000) return `${(n / 1000).toFixed(n < 10_000 ? 1 : 0)}s`
  const s = Math.round(n / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60
  return h ? L(`${h}시간 ${m}분`, `${h}h ${m}m`) : L(`${m}분 ${r}초`, `${m}m ${r}s`)
}
const host = (u) => String(u || '').replace(/^[a-z]+:\/\//i, '').replace(/^www\./, '').split(/[/?#]/)[0]
const quote = (s) => (s ? L(`「${s}」`, `"${s}"`) : '')
const join = (...parts) => parts.filter((p) => p !== '' && p != null && p !== false).join(' · ')
// why the agent judged words a principle (server lib/projectPrinciple.js WHY)
const PRINCIPLE_WHY = { asked: ['넣으라고 함', 'asked to'], standing: ['앞으로 늘 지킬 것', 'a standing rule'], recurring: ['되풀이할 뜻', 'meant to recur'] }
// what covered an action of an agent's task (server lib/browser.js coveredBy): [ko, en]
const COVERED_BY = { answer: ['카드에서 고른 답', 'your answer on a card'], confirm: ['고른 답 · 승인한 동작의 확인', 'the confirm of what you picked or approved'], words: ['사람의 말', 'your words'], rule: ['방 규칙', 'the room rule'], plan: ['프로젝트 원칙', 'the project principles'], habit: ['브라우저 습관', 'browser habits'], schedule: ['예약의 할 일', "the schedule's work"], approval: ['기억된 승인', 'a remembered approval'], look: ['보기만', 'only looking'], sign_in: ['정해 둔 로그인 자리', "the service's own sign-in place"] }
// which model answered when the first one gave no judgment (server: 'fast' · 'working')
const stoodIn = (by) => (by === 'working' ? L('일하는 모델이 받침', 'working model stood in') : L('빠른 모델이 받침', 'fast model stood in'))
// why a judgment gave nothing (server lib/judge.js failKind, and lib/browser.js effectGate's 'no check …' · 'check not in shape') — the
// approval card's four reasons, with what more the journal knows
const NO_READING = {
  timeout: ['시간 안에 답하지 않음', 'no answer in time'],
  'cut off': ['답을 읽지 못함: 답이 중간에 끊겼음', 'answer not read: it was cut off'],
  'empty answer': ['답을 읽지 못함: 답에 내용이 없음', 'answer not read: it was empty'],
  'not JSON': ['답을 읽지 못함: 정해진 형식이 아님', 'answer not read: not in the expected format'],
  'not every option': ['답을 읽지 못함: 점수가 빠진 항목이 있음', 'answer not read: some items had no score'],
  'not adding up': ['답을 읽지 못함: 항목별 확률의 합이 1을 크게 넘음', 'answer not read: the probabilities add up to far more than 1'],
  'no option': ['답을 읽지 못함: 고른 항목이 없음', 'answer not read: no option picked'],
  'check not in shape': ['답을 읽지 못함: 에이전트가 적은 판정이 정해진 형식이 아님', "answer not read: the agent's check is not in the expected format"],
  'no check in the answer': ['에이전트가 판정을 적지 않음', 'the agent wrote no check'],
  error: ['판정 AI 서비스 오류', 'judging AI service error'],
  'no judge': ['판정을 맡을 AI 모델이 설정되지 않음', 'no AI model is set up to judge'],
}
const SERVICE = 'model service '
// the same reason from several tries is said once, with how many times
const counted = (list) => [...new Set(list)].map((w) => {
  const n = list.filter((x) => x === w).length
  return n > 1 ? L(`${w} ${n}번`, `${w} ×${n}`) : w
}).join(', ')
function noReading(k) {
  if (Object.hasOwn(NO_READING, k)) return L(...NO_READING[k])
  const status = String(k).startsWith(SERVICE) ? String(k).slice(SERVICE.length) : ''
  return status ? L(`판정 AI 서비스 오류 ${status}`, `judging AI service error ${status}`) : k
}
// what it waited for (the card's own words: TaskCard.vue label)
const NEED = {
  login: () => L('로그인 필요', 'sign-in needed'), blocked: () => L('로그인을 막음', 'sign-in blocked'), captcha: () => L('사람 확인 필요', 'human check needed'),
  choice: () => L('선택 필요', 'a choice needed'), approve: () => L('승인 필요', 'approval needed'), stuck: () => L('같은 화면에서 멈춤', 'stuck on the same screen'),
  limit: () => L('동작 한도', 'action limit'), offline: () => L('PC 연결 끊김', 'PC disconnected'), other: () => L('확인 필요', 'a check needed'),
  left: () => L('남은 일 있음', 'something left to do'),
}
const need = (n) => (Object.hasOwn(NEED, n) ? NEED[n]() : n || '')
const STATE = {
  done: () => L('완료', 'done'), failed: () => L('실패', 'failed'), needs_review: () => L('확인 필요', 'needs review'), cancelled: () => L('취소', 'cancelled'),
  needs_input: () => L('사람을 기다림', 'waiting for you'), running: () => L('진행 중', 'running'),
}
const state = (s) => (Object.hasOwn(STATE, s) ? STATE[s]() : s || '')
// the answers that are not the person's words (server lib/browser.js SPECIAL)
const SPECIAL = {
  __offline__: () => L('PC 꺼짐', 'PC off'), __to_server__: () => L('서버에서 이어서', 'go on on the server'), __to_pc__: () => L('내 PC에서 이어서', 'go on on my PC'), __pc_back__: () => L('PC 다시 켜짐', 'PC back'),
  __offline_timeout__: () => L('PC를 기다리다 그만둠', 'gave up waiting for the PC'), cancelled: () => L('취소', 'cancelled'), '(hidden)': () => L('(가림)', '(hidden)'),
}
const answerOf = (v) => (Object.hasOwn(SPECIAL, v) ? SPECIAL[v]() : quote(v))
// a sign-in token's time left when it was refused or used: before or after it expired
function expiry(left) {
  const n = num(left)
  if (n == null) return L('만료 시각 모름', 'expiry unknown')
  return n > 0 ? L(`만료 ${dur(n * 1000)} 전`, `${dur(n * 1000)} before expiry`) : L(`만료 ${dur(-n * 1000)} 후`, `${dur(-n * 1000)} after expiry`)
}
// anything else: its kind and its data as key=value
function compact(v) {
  if (v == null) return String(v)
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v)
  return s.length > 80 ? `${s.slice(0, 80)}…` : s
}
const raw = (r) => join(r.source && r.source !== 'browser' ? r.source : '', r.kind, Object.entries(r.data || {}).map(([k, v]) => `${k}=${compact(v)}`).join(' '))

// the agent's own judgment of its action (server lib/browserSelfCheck.js): what it took it for, and why
const DOES = { look: ['보기만', 'only looks'], own: ['내 공간의 일', 'in your own workspace'], sign_in: ['로그인', 'signing in'], shop: ['장바구니 · 옵션', 'a shopping step'], payment: ['결제', 'paying'], send: ['보내기 · 공유', 'sending or sharing'],
  publish: ['게시 · 공개 범위', 'publishing'], remove_own: ['내 항목 지우기', 'removing your own item'], irreversible: ['되돌릴 수 없는 일', 'cannot be undone'], unsure: ['모름', 'not sure'] }
const bySelf = (g) => join(L(`스스로 판정: ${DOES[g.does]?.[0] || (g.missed ? noReading(g.missed) : '답 없음')}`, `judged itself: ${DOES[g.does]?.[1] || (g.missed ? noReading(g.missed) : 'no answer')}`), g.why)
// why a task could not be moved to the other browser (server lib/browser.js: 'action' · 'server', else the browser's own error)
const MOVE_WHY = { action: () => L('브라우저에서 하던 동작이 끝나지 않음', 'the action under way did not end'), server: () => L('서버 브라우저를 열지 못함', "the server's browser did not open") }
const moveWhy = (w) => (Object.hasOwn(MOVE_WHY, w) ? MOVE_WHY[w]() : w)
// why a task stopped in the server's browser stayed there (server lib/browserWays.js whyNotPc, lib/browser.js goesToPc)
const STAYS = {
  'moved once': () => L('이미 한 번 내 PC로 옮김', 'moved to my PC once already'), "by a schedule's permission": () => L('예약 허락으로 내 계정 사용', "uses my account by a schedule's permission"),
  'nobody watching': () => L('사람 없이 하는 작업', 'a task nobody watches'), 'reads only': () => L('로그인 없이 공개 페이지를 읽기만 하는 작업', 'only reads public pages, not signed in'),
  'not a task of its own': () => L('다른 일에 딸려 있어 따로 옮길 수 없음', 'part of other work, cannot move on its own'), 'the person chose the server': () => L('사람이 서버 브라우저를 고름', 'you chose the server browser'),
  "an address on the PC's own network": () => L('내 PC가 연결된 내부 네트워크의 주소라 열지 않음', "an address on my PC's own network, not opened there"), 'the PC is busy': () => L('내 PC 브라우저가 다른 작업 중', "my PC's browser is on another task"),
}
const staysWhy = (w) => (Object.hasOwn(STAYS, w) ? STAYS[w]() : /^no PC\b/.test(w || '') ? L('지금 작업을 받을 내 PC가 없음', 'no PC of mine takes tasks now') : w)
// why a page was not kept as a PDF (server lib/browser.js pagePdf)
const PDF_WHY = {
  'pdf-unsupported': () => L('PC 앱이 이전 버전이라 PDF 저장 기능 없음', 'the desktop app is an older version that cannot save PDFs'), 'pdf-timeout': () => L('정해진 시간 안에 PDF를 만들지 못함', 'the PDF was not made in time'),
  'pdf-too-large': () => L('PDF 파일이 받을 수 있는 크기보다 큼', 'the PDF is larger than can be kept'), 'pdf-failed': () => L('페이지를 PDF로 만들지 못함', 'the page could not be made into a PDF'),
}
const LINES = {
  start: (d) => join(d.resumed ? L('이어서 시작', 'Resumed') : L('시작', 'Started'),
    d.where === 'local' ? join(L('내 PC', 'my PC'), d.device) : d.where === 'server' ? L('서버 브라우저', 'server browser') : d.where,
    quote(d.title), num(d.steps) != null ? L(`계획 ${d.steps}단계`, `plan of ${d.steps} steps`) + (num(d.plan_ms) ? ` (${dur(d.plan_ms)})` : '') : '',
    host(d.url), d.skill ? L(`스킬 ${d.skill}`, `skill ${d.skill}`) : '', d.waited_in_line ? L('줄 서서 기다린 뒤', 'after waiting in line') : ''),
  queued: (d) => join(L('줄에서 기다림', 'Waiting in line'), d.ahead ? L(`앞 작업 ${quote(d.ahead)}`, `ahead: ${quote(d.ahead)}`) : '', d.why),
  no_browser: (d) => join(L('브라우저를 열지 못함', "Couldn't open the browser"), d.error),
  act: (d) => {
    const t = d.ms && typeof d.ms === 'object' ? d.ms : {}
    const look = (num(t.snap) || 0) + (num(t.shot) || 0)
    return join(L(`${d.n ?? '?'}번째 동작`, `Action ${d.n ?? '?'}`), `${d.tool || '?'}${d.url ? ` ${d.url}` : d.target ? ` '${d.target}'` : ''}`, d.host,
      look >= 1000 ? L(`화면 ${dur(look)}`, `screen ${dur(look)}`) : '', num(t.judge) >= 1000 ? L(`판단 ${dur(t.judge)}`, `judge ${dur(t.judge)}`) : '',
      num(t.llm) != null ? L(`모델 ${dur(t.llm)}`, `model ${dur(t.llm)}`) : '', num(t.act) != null ? L(`동작 ${dur(t.act)}`, `act ${dur(t.act)}`) : '',
      // (the effect gate's judgments of the action, inside its time — server lib/browser.js effectGate: on which model the first came, and
      // whether the fast model stood in after the front model gave none)
      d.gate && num(d.gate.ms) != null ? L(`동작 판정 ${dur(d.gate.ms)}`, `action check ${dur(d.gate.ms)}`) + (d.gate.model ? ` · ${d.gate.model}` : '')
        + (d.gate.fallback ? ` · ${stoodIn(d.gate.fallback)}` : '') : d.gate?.self ? bySelf(d.gate) : '', d.out)
  },
  // who judges the actions of this task (server lib/browser.js selfMode)
  judged_by: (d) => d.how === 'self' ? L('물어야 할지 에이전트가 스스로 판정', 'The agent judges by itself what to ask') : L('물어야 할지 따로 판정', 'What to ask is judged separately'),
  finish_check: (d) => join(L('마치기 전 확인', 'Check before finishing'), d.self ? L('에이전트가 스스로', 'by the agent itself') : '', d.unread ? L('답을 받지 못함', 'no answer came')
    : d.self ? L(`시킨 일 ${num(d.parts) ?? 0}가지 · 빠진 것 ${num(d.missing) ?? 0}`, `${num(d.parts) ?? 0} parts asked for · ${num(d.missing) ?? 0} missing`) + (num(d.blocked) ? L(` · 막힌 것 ${d.blocked}`, ` · ${d.blocked} blocked`) : '') + (num(d.approval) ? L(` · 승인을 기다리는 것 ${d.approval}`, ` · ${d.approval} waiting for approval`) : '') : d.order ? L('주문이 남았는지 한 번 더', 'whether the order was left') : num(d.blocked) ? L(`막혀서 못 한 일이 있을 확률 ${d.blocked}`, `chance something was blocked ${d.blocked}`) : '',
    num(d.left) ? L(`남은 일 ${d.left}가지 알리고 끝냄`, `ended saying ${d.left} left`) : '', d.back ? L('돌려보냄', 'sent back') : ''),
  finish: (d) => join(L('답을 내고 마침', 'Finished with an answer'), num(d.n) != null ? L(`${d.n}번째 동작`, `action ${d.n}`) : ''),
  stall: (d) => join(L('움직임 없음', 'Nothing moving'), d.what, num(d.for_ms) != null ? L(`${dur(d.for_ms)} 동안`, `for ${dur(d.for_ms)}`) : ''),
  stall_over: () => L('다시 움직임', 'Moving again'),
  model_retry: (d) => L('AI 모델이 늦어 다시 물음', 'AI model slow — asked again') + (num(d.after_ms) ? L(` (${dur(d.after_ms)} 뒤)`, ` (after ${dur(d.after_ms)})`) : ''),
  stuck: (d) => {
    const last = d.last ? L(` (마지막: ${d.last})`, ` (last: ${d.last})`) : ''
    const how = d.how === 'loop' ? L('같은 동작을 되풀이해 멈춤', 'Stopped — repeating the same action') : L('같은 화면에서 되풀이해 멈춤', 'Stopped — same screen again and again')
    return join(how + last, num(d.tries) ? L(`${d.tries}번 시도`, `${d.tries} tries`) : '', d.site)
  },
  ask: (d) => join(L('사람에게 물음', 'Asked you'), need(d.need), quote(d.question), num(d.options) ? L(`선택지 ${d.options}개`, `${d.options} options`) : '', d.reason),
  answer: (d) => join(L('답을 받음', 'Got the answer'), answerOf(d.value),
    num(d.waited_ms) != null ? L(`${dur(d.waited_ms)} 기다림`, `waited ${dur(d.waited_ms)}`) : ''),
  pc_off: (d) => join(L('PC 연결 끊김', 'PC disconnected'), d.device, d.reopen_failed ? L('다시 열기 실패', 'reopening failed') : ''),
  pc_back: (d) => join(L('PC 다시 연결됨', 'PC back'), d.device),
  pc_back_failed: (d) => join(L('PC 다시 잇기 실패', "Couldn't get back to the PC"), d.device, d.error),
  pc_reopen: (d) => join(L('PC 브라우저를 다시 엶', 'Reopened the PC browser'), d.device, num(d.n) ? L(`${d.n}번째`, `#${d.n}`) : ''),
  to_server: (d) => L('서버 브라우저로 옮김', 'Moved to the server browser') + (d.device ? L(` (${d.device}에서)`, ` (from ${d.device})`) : ''),
  to_server_failed: (d) => join(L('서버 브라우저로 옮기지 못해 내 PC에서 이어서 함', "Couldn't move to the server browser — goes on on my PC"), moveWhy(d.why)),
  to_pc: (d) => join(L('내 PC 브라우저로 옮김', "Moved to my PC's browser"), d.device, need(d.need)),
  to_pc_failed: (d) => join(L('내 PC 브라우저로 옮기지 못해 서버에서 이어서 함', "Couldn't move to my PC's browser — goes on on the server"), moveWhy(d.why)),
  stays_here: (d) => join(L('서버 브라우저에 그대로 남음', 'Stayed in the server browser'), need(d.need), staysWhy(d.why)),
  pdf_failed: (d) => join(L('PDF로 저장하지 못함', "Couldn't save as a PDF"), d.where === 'local' ? L('내 PC', 'my PC') : d.where === 'server' ? L('서버 브라우저', 'server browser') : '', Object.hasOwn(PDF_WHY, d.why) ? PDF_WHY[d.why]() : d.why),
  budget: (d) => join(L('동작 한도 늘림', 'Action limit raised'), num(d.actions) != null ? L(`동작 ${d.actions}번 뒤`, `after ${d.actions} actions`) : '',
    num(d.progress) ? L(`처리 ${d.progress}개`, `${d.progress} done`) : '', num(d.budget) != null ? L(`새 한도 ${d.budget}`, `new limit ${d.budget}`) : ''),
  error: (d) => join(L('오류', 'Error'), d.error),
  // (change browser-learn-from-pc-view) a press of the person's own hand while the task waited for them — in the window of 「이 PC에서 보기」 or
  // through 「직접 제어」 — and where the page went (paths only: never the page's title or words)
  hand: (d) => join(d.via === 'pc' ? L('이 PC 창에서 손으로 누름', 'Pressed by hand in the PC window') : L('직접 제어로 누름', 'Pressed by hand (take control)'),
    d.control ? `'${d.control}'` : '', d.host, d.from ? `${d.from}${d.to ? ` → ${d.to}` : ''}` : ''),
  // the habit judgment at the task's end (server lib/browserHabits.js learnHabits): what was asked, how it was read, where it went
  habit: (d) => join(L('습관 판정', 'Habit check'), d.how === 'shown' ? L('직접 보여 줌', 'shown by hand') + (d.via === 'pc' ? L('(이 PC 창)', ' (PC window)') : '') : L('카드에서 승인', 'approved on a card'),
    d.host, d.pick ? `${d.pick} ${num(d.p) ?? ''}`.trim() : '',
    d.saved ? (d.scope === 'own' ? L('내 브라우저 습관으로 남김', 'kept as my browser habit') : L('프로젝트 원칙에 남김', 'kept in the project principles'))
      : d.already ? L('이미 있는 습관', 'already a habit') : d.undone ? L('되돌린 습관이라 남기지 않음', 'taken back before — not kept') : d.full ? L('습관이 가득 참', 'habits full')
        : d.why ? L(`남기지 않음(${d.why})`, `not kept (${d.why})`) : ''),
  // an agent's task: an action judged before it was done (server lib/browser.js effectGate) — what it was read as, whether the person's words
  // ask for it (the second question), and what came of it
  // (unread_why: what each try that gave nothing came to — timeout · model service 5xx · not JSON …; intent: whether what the person asked
  // for or agreed to covers it — and by what: their words · the room rule · the plan · their answer on a card, or the confirm of what it did;
  // declined_before: they declined this action before on a card of this task, so it was not asked)
  effect: (d) => join(L(`동작 판정 · ${d.control || d.host || '?'}`, `Action check · ${d.control || d.host || '?'}`), d.unread ? L('판정을 받지 못함', 'no reading came') : `${d.pick || '?'} ${num(d.p) ?? ''}`.trim(),
    Array.isArray(d.unread_why) && d.unread_why.length ? `(${counted(d.unread_why.map(noReading))})` : '', d.asked_again ? L('한 번 더 물음', 'asked again') : '',
    d.self ? L('에이전트가 스스로 판정', 'judged by the agent itself') + (d.why ? ` (${d.why})` : '') : '', d.twice ? L('공유 · 공개라 한 번 더 판정', 'sharing — judged once more') : '', d.quote ? L(`사람의 말 ${quote(d.quote)}`, `their words ${quote(d.quote)}`) : '',
    d.judge_model ? `${d.judge_model}${num(d.judge_ms) != null ? ` ${dur(d.judge_ms)}` : ''}` : '', d.judge_fallback ? stoodIn(d.judge_fallback) : '',
    d.asked ? L(`사람의 말: ${d.asked} ${num(d.asked_p) ?? ''}`.trim(), `their words: ${d.asked} ${num(d.asked_p) ?? ''}`.trim()) : d.asked_unread ? L('사람의 말 판정을 받지 못함', 'no reading of their words came') + (d.asked_why ? `: ${noReading(d.asked_why)}` : '') : '',
    d.covered_by ? L(`요청 범위: ${COVERED_BY[d.covered_by]?.[0] || d.covered_by} ${num(d.intent_p) ?? ''}`.trim() + (together(d) ? ` · 합 ${num(d.covered_p)}` : ''), `within the request: ${COVERED_BY[d.covered_by]?.[1] || d.covered_by} ${num(d.intent_p) ?? ''}`.trim() + (together(d) ? ` · together ${num(d.covered_p)}` : ''))
      : d.intent ? L(`요청 범위 판정: ${d.intent} ${num(d.intent_p) ?? ''}`.trim(), `request check: ${d.intent} ${num(d.intent_p) ?? ''}`.trim()) : d.intent_unread ? L('요청 범위 판정을 받지 못함', 'no request check came') + (d.intent_why ? `: ${noReading(d.intent_why)}` : '') : '',
    d.declined_before ? L('앞서 거절한 동작', 'declined before') : '', d.named_site ? L('말한 사이트', 'named site') : '', ({ ok: L('진행', 'went on'), intent: L('요청 범위라 진행', 'went on — within the request'), approve: L('승인 카드', 'approval card'), refuse: L('하지 않음', 'not done') })[d.decision] || d.decision),
  // a removal approved with 「다음부터 묻지 않기」: kept for this schedule, or for the person on this site (server lib/browser.js rememberAllow)
  allow: (d) => join(L('다음부터 묻지 않기로 기억', "Remembered: don't ask again"), d.site, d.scope === 'schedule' ? L('이 예약', 'this schedule') : L('내 작업', 'my tasks')),
  end: (d) => join(L(`끝 · ${state(d.state)}`, `Ended · ${state(d.state)}`) + (d.need ? ` (${need(d.need)})` : ''),
    num(d.ms) != null ? L(`총 ${dur(d.ms)}`, `total ${dur(d.ms)}`) : '', num(d.turns) != null ? L(`동작 ${d.turns}번`, `${d.turns} actions`) : '',
    num(d.avg_ms) ? L(`평균 ${dur(d.avg_ms)}`, `avg ${dur(d.avg_ms)}`) : '', d.reason),
  'agent:browser_task': (d) => join(L('에이전트가 맡긴 작업', 'Task from the agent'), d.attended ? L('사람이 지켜봄', 'attended') : L('사람 없이', 'unattended'),
    d.read_only_why ? L(`읽기만 · ${d.read_only_why}`, `read only · ${d.read_only_why}`) : '',
    // (the reading of which sites the words name — first try, second, or none — and the room's rule)
    d.sites_read ? L(`사이트 읽기: ${d.sites_read}`, `site reading: ${d.sites_read}`) + (Array.isArray(d.sites_read_failed) && d.sites_read_failed.length ? ` (${d.sites_read_failed.join(', ')})` : '') : '',
    d.room_rule ? L(`방 규칙: ${d.room_rule}`, `room rule: ${d.room_rule}`) : '', d.host),
  // no reading of which site the person's words mean came: the first time in a turn no task starts, and the agent calls again (lib/agentBrowser.js)
  'agent:browser_task_unread': (d) => join(L('에이전트가 맡긴 작업 · 시작하지 않음', 'Task from the agent · not started'), d.sites_read ? L(`사이트 읽기: ${d.sites_read}`, `site reading: ${d.sites_read}`) + (Array.isArray(d.sites_read_failed) && d.sites_read_failed.length ? ` (${d.sites_read_failed.join(', ')})` : '') : '',
    L('에이전트가 다시 부름', 'the agent calls again')),
  // the room's judge on a project room's message (server lib/agent.js — lib/roomRules.js readRoom): which way it went
  'agent:room': (d) => join(L(`방 판정 · ${d.pick || '?'}`, `Room reading · ${d.pick || '?'}`), d.unread ? L('판정을 받지 못함', 'no reading came') : '',
    d.rule ? L('규칙 있음', 'has a rule') : L('규칙 없음', 'no rule'), d.doc ? L('연 문서 있음', 'a document open') : '',
    num(d.outputs) ? L(`최근 결과물 ${d.outputs}`, `${d.outputs} recent outputs`) : '', d.via, num(d.ms) != null ? dur(d.ms) : ''),
  // the agent put the person's words into the project's principles while it worked (server lib/projectPrinciple.js — 2026-12-06): why it judged
  // them a principle, where they went, and whether they were there already or the list was full
  // (member: a turn of someone the owner invited — not put in, only the owner changes the principles)
  'agent:principle': (d) => join(d.member ? L(`원칙에 넣지 않음(함께하는 사람의 턴) · ${PRINCIPLE_WHY[d.why]?.[0] || d.why || '?'}`, `Not added (a member's turn) · ${PRINCIPLE_WHY[d.why]?.[1] || d.why || '?'}`)
    : L(`원칙에 넣음 · ${PRINCIPLE_WHY[d.why]?.[0] || d.why || '?'}`, `Added to the principles · ${PRINCIPLE_WHY[d.why]?.[1] || d.why || '?'}`),
    d.to === 'decisions' ? L('정한 것', 'decided') : L('지킬 것', 'keep to'), d.full ? L('가득 참', 'list full') : d.already ? L('이미 있음', 'already there') : ''),
  'agent:principle_apply_offered': (d) => join(L('원칙만 넣은 턴 · 「지금 반영하기」를 둠', 'A principle only · offered "Apply now"'), d.doc ? L('연 문서 있음', 'a document open') : '',
    num(d.outputs) ? L(`최근 결과물 ${d.outputs}`, `${d.outputs} recent outputs`) : ''),
  // (rows written before 2026-12-06) words kept for the project's work: did they ask for work now too? — now: the work went on; keep · unsure: the chip
  'agent:room_now': (d) => join(L(`지금 할 일 판정 · ${d.pick || '?'}`, `Work-now reading · ${d.pick || '?'}`), d.unread ? L('판정을 받지 못함', 'no reading came') : '',
    d.pick === 'now' ? L('원칙에 넣고 일을 이어 감', 'kept as a principle, work goes on') : L('원칙에만 넣음', 'kept as a principle only'),
    d.doc ? L('연 문서 있음', 'a document open') : '', num(d.outputs) ? L(`최근 결과물 ${d.outputs}`, `${d.outputs} recent outputs`) : '', d.via, num(d.ms) != null ? dur(d.ms) : ''),
  'mcp:call': (d) => join(L(`도구 ${d.tool || '?'}`, `Tool ${d.tool || '?'}`), dur(d.ms), d.state, d.error ? L(`오류: ${d.error}`, `error: ${d.error}`) : ''),
  'mcp:refused_token': (d) => join(L('로그인 토큰 거절', 'Sign-in token refused'), expiry(d.left_s), d.handed ? L('건네받은 토큰', 'handed token') : '', d.path),
  'mcp:handed_token': (d) => join(L('건네받은 로그인 토큰 사용', 'Used a handed sign-in token'), expiry(d.left_s), d.path),
}
// how a row stands out: something went wrong (bad), something happened to the task (ev), or one more routine action (quiet)
const BAD = new Set(['error', 'stuck', 'no_browser', 'pc_off', 'pc_back_failed', 'to_server_failed', 'to_pc_failed', 'pdf_failed', 'refused_token'])
const QUIET = new Set(['act', 'call', 'handed_token'])
function toneOf(r) {
  const d = r.data || {}
  if (BAD.has(r.kind) || (r.kind === 'act' && d.out) || (r.kind === 'call' && d.error) || (r.kind === 'end' && d.state === 'failed')) return 'bad'
  return QUIET.has(r.kind) ? 'quiet' : 'ev'
}
function lineOf(r) {
  const f = LINES[`${r.source}:${r.kind}`] || (r.source === 'browser' || !r.source ? LINES[r.kind] : null)
  try { return (f && f(r.data || {})) || raw(r) } catch { return raw(r) }
}
const shown = computed(() => rows.value.map((r) => ({ at: r.at, kind: r.kind, time: hms(r.at), line: lineOf(r), tone: toneOf(r), allow: r.kind === 'effect' && r.data?.covered_by === 'approval' ? r.data.allow || null : null })))
// 「거두기」 on a line that went on by a remembered approval: the schedule's (Settings › 예약된 작업's 「기억 거두기」) or the person's on that site
const unremembered = ref(new Set())
async function unremember(a) {
  const key = `${a.scope}:${a.scheduleId || a.host}`
  try {
    if (a.scope === 'schedule' && a.scheduleId) await api(`/schedules/${a.scheduleId}/login/allow/revoke`, { method: 'POST', body: {} })
    else await api('/browser/allows', { method: 'DELETE', body: { host: a.host } })
    unremembered.value = new Set([...unremembered.value, key])
  } catch (e) { err.value = e.message }
}
const allowKey = (a) => `${a.scope}:${a.scheduleId || a.host}`

// ---- 「기록 복사」: one line per row — full time, where it came from, the short line, the raw data ----
function asText() {
  const head = `# run journal · task=${props.task} · ${rows.value.length} rows · copied ${new Date().toISOString()}`
  return [head, ...rows.value.map((r) => [r.at, `${r.source}/${r.kind}`, lineOf(r), r.conv ? `conv=${r.conv}` : '', JSON.stringify(r.data || {})].filter(Boolean).join('  '))].join('\n')
}
async function copy() {
  const text = asText()
  let ok = false
  try { await navigator.clipboard.writeText(text); ok = true } catch { /* an app's web view or a page on http may refuse */ }
  if (!ok) {
    try {
      const t = Object.assign(document.createElement('textarea'), { value: text })
      t.setAttribute('readonly', '')
      t.style.cssText = 'position:fixed;opacity:0;top:0;left:0'
      document.body.appendChild(t)
      t.select()
      ok = document.execCommand('copy')
      t.remove()
    } catch { /* nothing more to try */ }
  }
  copied.value = ok ? 'ok' : 'fail'
  clearTimeout(copyTimer)
  copyTimer = setTimeout(() => { copied.value = '' }, 2500)
}
</script>

<template>
  <div class="rj" :class="{ open }" data-testid="run-journal">
    <button class="tog press" :aria-expanded="open" data-testid="run-journal-toggle" @click.stop="toggle">작업 기록 <Icon name="chevron" :size="12" class="car" /></button>
    <div v-if="open" class="box" data-testid="run-journal-body">
      <div v-if="rows.length" class="head">
        <small class="n" data-testid="run-journal-count">{{ rows.length }}줄</small>
        <small v-if="live" class="live" aria-hidden="true"><i /></small>
        <button class="copy press" :class="copied" data-testid="run-journal-copy" @click.stop="copy">{{ copied === 'ok' ? '복사했어요' : copied === 'fail' ? '복사하지 못했어요' : '기록 복사' }}</button>
      </div>
      <p v-if="loading && !rows.length" class="note">불러오는 중…</p>
      <p v-else-if="!rows.length && !err" class="note" data-testid="run-journal-empty">기록이 없어요</p>
      <ol v-if="rows.length" ref="list" class="list" data-testid="run-journal-list" data-no-i18n>
        <li v-for="(r, i) in shown" :key="i" :class="r.tone" :data-kind="r.kind" data-testid="run-journal-row"><time :datetime="r.at">{{ r.time }}</time><span class="ln">{{ r.line }}<template v-if="r.allow"> · <button v-if="!unremembered.has(allowKey(r.allow))" class="unrem press" data-testid="run-journal-unremember" @click.stop="unremember(r.allow)">거두기</button><small v-else class="unrem done">거뒀어요</small></template></span></li>
      </ol>
      <p v-if="err" class="err" data-testid="run-journal-error">기록을 불러오지 못했어요<span data-no-i18n> · {{ err }}</span></p>
    </div>
  </div>
</template>

<style scoped>
.rj { margin-top: 8px; min-width: 0; max-width: 100%; }
.tog { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 12px; border-radius: 9999px; background: var(--bubble-agent-bg); color: var(--text-secondary);
  font-size: 12.5px; line-height: 1; -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); }
.tog .car { flex: none; rotate: 90deg; transition: rotate .2s; }
.rj.open .tog .car { rotate: -90deg; }
.box { margin-top: 6px; padding: 8px 12px 10px; border-radius: 16px; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(20px); backdrop-filter: blur(20px); min-width: 0; }
.head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 28px; }
.head .n { font-size: 12px; color: var(--text-tertiary); }
.live i { display: block; width: 6px; height: 6px; border-radius: 50%; background: #0F9D58; animation: pulse 1.6s ease-in-out infinite; }
.copy { margin-left: auto; height: 28px; padding: 0 12px; border-radius: 9999px; background: rgba(127 127 127 / .13); color: var(--text-primary); font-size: 12.5px; font-weight: 500; }
.copy.ok { color: #0F9D58; }
.note { margin: 2px 0; font-size: 12.5px; color: var(--text-secondary); }
.list { list-style: none; margin: 6px 0 0; padding: 0; max-height: min(360px, 50vh); overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 3px; }
.list li { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 8px; align-items: baseline; font-size: 12.5px; line-height: 1.45; color: var(--text-primary); }
.list time { font: 11.5px ui-monospace, Menlo, monospace; color: var(--text-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.list .ln { min-width: 0; overflow-wrap: anywhere; word-break: break-word; }
.list li.quiet { color: var(--text-secondary); }
.list li.bad { color: var(--color-error); }
.unrem { padding: 0 8px; height: 22px; border-radius: 9999px; background: rgba(127 127 127 / .13); color: var(--text-primary); font-size: 12px; }
.unrem.done { background: none; color: var(--text-tertiary); }
.err { margin: 6px 0 0; font-size: 12.5px; line-height: 1.45; color: var(--color-error); overflow-wrap: anywhere; }
</style>
