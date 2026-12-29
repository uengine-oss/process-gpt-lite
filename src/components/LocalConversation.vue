<script setup>
// The run card's 「대화」 view (design docs/local-agents/design.md §5.11): the same CLI session as its terminal, as Lite's own conversation —
// built from the CLI's own records (Claude Code's session jsonl, Codex's rollout: desktop/src/runner/transcript.js), never from its
// screen. Whoever may watch the terminal sees it (the same exposure).
//   · a prompt with who put it in (「서하린 제안 · 윤태호 입력」 — the step's own prompt folded)
//   · the agent's words as markdown (safe — src/safeMarkdown.js), its thinking folded
//   · each tool call as one row: 「파일 읽음 · 견적서.md」, 「고침 · 견적서.md」 with its diff folded, 「명령 실행」 with its output folded,
//     「스킬 사용 · 견적-규칙」 …
//   · 「작업 중…」 while a turn runs
//   · what the CLI asks (a permission, a choice) as a card: only the CLI's owner presses a choice — the desktop presses the keys in its
//     terminal (prompts.js); everyone else sees 「<owner>님의 답을 기다려요」
//   · what the CLI waits for before its first message (the server's reading of its screen — relay.js, design §5.13 — the run's
//     relay.st.wait): a card with the model's line, the screen's last lines, and for the owner the keys (the recommended one marked) — the
//     same input frames as the terminal's key bar; everyone else sees 「<owner>님이 터미널에서 답해야 해요」. 「터미널 보기」 switches the
//     card to its terminal (emits 'terminal'). Before anything is read, the empty line points to the terminal too.
//   · a chat run's first message (the hand-over the server built — the chat's recap, the person's words, the work folder's notes): the
//     person's own words for this run (run.words) as the bubble, the hand-over folded under 「넘겨준 내용」 as plain text. Claude Code
//     2.1.332 records a pasted message wrapped in <pasted_content …>…</pasted_content>: the wrapper is markup and is never shown; a desktop
//     that did not mark that message as the first (0.2.11 and before, with such a record) still gets it folded.
// The input bar and the suggestions under it are the card's, shared with the terminal view.
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { api } from '../api.js'
import { safeMarkdown } from '../safeMarkdown.js'
import { josa } from '../josa.js'
import { TERM_KEYS } from '../localRelay.js'
import { unpaste } from '../pasteMarks.js'

const props = defineProps({ relay: { type: Object, required: true }, run: { type: Object, required: true } })
const emit = defineEmits(['terminal'])
const items = ref([])
const box = ref(null)
const open = ref({})       // folded rows opened by the viewer: id → true
const answering = ref('')  // the ask being answered (its press went out)
const picks = ref({})      // a choice per question of a several-question ask: askId → [index…]
const said = ref('')
const offs = []
const r = computed(() => props.run)
const live = computed(() => ['offered', 'running'].includes(r.value.state) && props.relay.st.state !== 'ended')
const owner = computed(() => !!props.relay.st.owner)
const person = computed(() => r.value.person || r.value.owner || '실행하는 사람')

onMounted(() => {
  const rl = props.relay
  offs.push(rl.on('tx', (m) => {
    const near = atBottom()
    if (m.replay) items.value = Array.isArray(m.items) ? m.items : []
    else items.value = [...items.value, ...(m.items || [])].slice(-2000)
    if (near) nextTick(toBottom)
  }))
  offs.push(rl.on('answer-failed', (m) => { if (answering.value === m.ask) answering.value = ''; said.value = m.reason === 'closed' ? '이미 답했거나 CLI 가 더는 묻지 않아요' : '데스크톱이 그 답을 넣지 못했어요' }))
  rl.subscribe(['tx'], { replay: true })
})
onBeforeUnmount(() => { for (const off of offs) off() })
function atBottom() { const el = box.value; return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 80 }
function toBottom() { const el = box.value; if (el) el.scrollTop = el.scrollHeight }

// ---------- what the items say ----------
const results = computed(() => { const m = new Map(); for (const it of items.value) if (it.t === 'result') m.set(it.call, it); return m })
const done = computed(() => new Set(items.value.filter((it) => it.t === 'ask-done').map((it) => it.ask)))
const lastTurn = computed(() => [...items.value].reverse().find((it) => it.t === 'turn') || null)
const working = computed(() => live.value && r.value.state === 'running' && (lastTurn.value ? lastTurn.value.state === 'start' : items.value.length > 0) && !openAsks.value.length && !wait.value)
const openAsks = computed(() => (live.value ? items.value.filter((it) => it.t === 'ask' && !done.value.has(it.ask?.id)) : []))
const steerOf = (id) => (r.value.steers || []).find((s) => s.id === id) || null
// who put a message in: the steer it was (its suggester and its worker), else the CLI's owner (typed in the terminal)
function whoOf(it) {
  const s = it.steerId ? steerOf(it.steerId) : null
  const from = s?.from || it.from
  const by = s?.name || it.by || person.value
  return from ? `${from} 제안 · ${by} 입력` : `${by} 입력`
}
const base = (p) => String(p || '').split(/[\\/]/).filter(Boolean).pop() || String(p || '')
const host = (u) => { try { return new URL(u).host } catch { return u } }
// a tool call, as Lite says it
function toolOf(it) {
  const i = it.input || {}
  const res = results.value.get(it.call)
  const n = it.name
  const map = {
    Read: ['파일 읽음', base(i.path)], Write: [res?.kind === 'update' ? '고쳐 씀' : '만듦', base(i.path)], Edit: ['고침', base(i.path)], MultiEdit: ['고침', base(i.path)],
    NotebookEdit: ['노트 고침', base(i.path)], apply_patch: ['고침', i.files?.length ? `${base(i.path)} 외 ${i.files.length - 1}개` : base(i.path)],
    Bash: ['명령 실행', i.description || i.command || ''], shell: ['명령 실행', ''], exec_command: ['명령 실행', ''], shell_command: ['명령 실행', ''], local_shell: ['명령 실행', ''],
    Skill: ['스킬 사용', i.skill || ''], Grep: ['찾음', i.pattern || ''], Glob: ['파일 찾음', i.pattern || ''], WebFetch: ['웹 읽음', host(i.url || '')],
    WebSearch: ['웹 검색', i.query || ''], web_search: ['웹 검색', i.query || ''], TodoWrite: ['할 일 정리', ''], update_plan: ['할 일 정리', ''],
    Task: ['하위 에이전트', i.description || ''], Agent: ['하위 에이전트', i.description || ''], AskUserQuestion: ['물음', i.questions?.[0]?.question || ''],
    ToolSearch: ['도구 찾음', ''], ExitPlanMode: ['계획', ''],
    // (Claude Code 2.1.341 waits for its MCP servers before its first tool — the 2026-12-14 recording showed the bare name)
    WaitForMcpServers: ['MCP 서버 기다림', ''],
  }
  const [label, target] = map[n] || [n, i.path ? base(i.path) : i.command || '']
  return { label, target, res, state: res ? (res.ok === false ? 'bad' : 'ok') : live.value ? 'run' : 'gone' }
}
// the lines of a diff: the CLI's own patch, else the edit's old and new text
function diffOf(it) {
  const res = results.value.get(it.call)
  const patch = res?.patch || it.patch
  if (patch?.length) return patch.flatMap((h, k) => [...(k ? [{ t: 'h', s: '⋯' }] : []), ...h.lines.map((l) => ({ t: l.startsWith('@@') ? 'h' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : 'ctx', s: l.startsWith('@@') ? l : l.slice(1) }))])
  const i = it.input || {}
  const edits = i.edits?.length ? i.edits : i.old != null || i.new != null ? [{ old: i.old || '', new: i.new || '' }] : []
  return edits.flatMap((e, k) => [...(k ? [{ t: 'h', s: '⋯' }] : []), ...String(e.old).split('\n').filter((x, j, a) => x || a.length > 1).map((s) => ({ t: 'del', s })), ...String(e.new).split('\n').map((s) => ({ t: 'add', s }))])
}
const hasDetail = (it) => {
  const i = it.input || {}
  const res = results.value.get(it.call)
  return !!(diffOf(it).length || i.content || i.command || res?.out || i.todos?.length || res?.answers || i.questions?.length)
}
const firstLines = (t, n = 2) => { const ls = String(t || '').split('\n').filter((l) => l.trim()); return ls.slice(0, n).join('\n') + (ls.length > n ? ' …' : '') }
// a pasted message as Claude Code records it → the words that were pasted, the CLI's marks off (src/pasteMarks.js — the desktop's own rule)
const unwrap = (t) => unpaste(t || '')
const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim()
// Our hand-over's own markers only — never a keyword in the person's words (server lib/localAgents/chat.js promptFor · wordsOf, lib/fileRefs.js
// turnRefs, lib/lang.js langInstruction):
//   · the section header promptFor's template writes on a line of its own — 「[<사람> 님의 메시지]」 (skills/process-discovery/prompts/
//     local-chat.md; 「[… 's message]」 in a company's English wording) — the first one: the recap above it is flattened to single lines,
//     which cannot hold one
//   · after it, the paragraphs the server added to the person's words: the attached files' list (「[첨부한 파일]」 · 「[Attached files]」),
//     the files and mails they pointed at (「(사용자가 끌어다 놓아 가리킨 파일 — …)」 · 「(사용자가 가리킨 메일 — …)」 and their English), and
//     English mode's language note (「[Instruction] …」) — words queued after the note stay
const MESSAGE_HEAD = /^\[[^\]\n]*(?: 님의 메시지|'s message)\]$/m
const ADDED = ['[첨부한 파일]\n', '[Attached files]\n', '[Instruction] ']
const POINTED = ['(사용자가 끌어다 놓아 가리킨 파일 — ', '(Files the person dragged in to point at — ', '(사용자가 가리킨 메일 — ', '(The mail the person pointed at — ',
  '(The mails the person pointed at — ']
// the person's own words in a hand-over (null: not a hand-over)
function personPart(t) {
  const m = MESSAGE_HEAD.exec(t)
  if (!m) return null
  const paras = t.slice(m.index + m[0].length).split(/\n{2,}/).map((x) => x.replace(/^\n+/, ''))
  const out = []
  for (let i = 0; i < paras.length; i++) {
    const p = paras[i]
    if (ADDED.some((x) => p.startsWith(x))) continue
    // (a pointed block runs to its closing parenthesis — a mail's body may hold blank lines)
    if (POINTED.some((x) => p.startsWith(x))) { while (i < paras.length && !paras[i].trimEnd().endsWith(')')) i++; continue }
    out.push(p)
  }
  return out.join('\n\n')
}
const isHandOver = (it) => personPart(unwrap(it.text)) != null
// the room's plan and rule the server gave with a message (server chat.js roomOf · withRoom): in a hand-over before the folder's notes, and
// after the person's words in a message into a running CLI or a resumed session's first words — known by its own section headers on lines
// of their own (never by the person's words). The plan's header was 「[프로젝트 계획]」 until 2026-12-04 and is 「[프로젝트 원칙(계획)]」 since
// (people see the plan as 「프로젝트 원칙」 — server lib/projectNote.js): both are read, older runs keep theirs
const ROOM_HEAD = /^\[(?:이 방에서 정해 둔 것|프로젝트 계획|프로젝트 원칙\(계획\)|이 방의 규칙|What this room has set|Project plan|Project principles \(plan\)|This room's rule)\]/m
const hasRoom = (it) => ROOM_HEAD.test(unwrap(it.text))
// A chat CLI's message that holds more than the person typed: the room's plan and rule after the words, attached files' links. The bubble is
// what they typed (the card's steers carry it — server chat.js cardOf), else the words before the room's part; the rest is folded.
// '' when the CLI got just that.
const steerSaid = (it) => {
  if (!r.value.chat || it.t !== 'user' || it.cmd) return ''
  const t = unwrap(it.text)
  const typed = it.steerId ? String(steerOf(it.steerId)?.text || '').trim() : ''
  if (typed && flat(typed) !== flat(t)) return typed
  const m = ROOM_HEAD.exec(t)
  return m && m.index > 0 ? t.slice(0, m.index).trim() : ''
}
const startedMs = computed(() => Date.parse(r.value.startedAt || ''))
// the run's own first message. For a chat, among the person's messages from when the run started on (a resumed session's history comes
// first — older; a minute for the clocks), not a steer, newest first, the first that is this run's: a hand-over whose person's words hold
// the run's words, the words themselves (a resumed session is given only them, with any attachments after them), or a message that holds them
// with more around it — newest first: a short reply (「네」) is also in older hand-overs and their recaps. Else, or for a step, the one the
// desktop marked — only one from this run: a desktop up to 0.2.11 marks any message of a resumed session's history that starts with the run's
// words — and else a step's first message in its session.
const firstId = computed(() => {
  const users = items.value.filter((it) => it.t === 'user' && !it.cmd)
  const since = startedMs.value - 60_000
  const ofRun = (it) => !(Date.parse(it.at) < since)
  const w = r.value.chat ? flat(r.value.words).slice(0, 60) : ''
  if (w) {
    const found = users.filter((it) => !it.steerId && ofRun(it)).reverse().find((it) => {
      const part = personPart(unwrap(it.text))
      if (part != null) return flat(part).includes(w)
      const t = flat(unwrap(it.text))
      return t.startsWith(w) || (t.length > w.length && t.includes(w))
    })
    if (found) return found.id
  }
  const marked = users.find((it) => it.first && ofRun(it))
  if (marked) return marked.id
  return r.value.chat ? null : users[0]?.id || null
})
// A message shown as the person's words with the rest folded: this chat run's first message, and an earlier run's hand-over in a resumed
// session's history (older than this run, not a steer — a steer or what was typed in the terminal keeps its 「… 제안 · … 입력」) — never a
// step's prompt (「단계 프롬프트」 keeps its fold) nor a command. → {said, first} or null
function handOverOf(it) {
  if (it.t !== 'user' || it.cmd) return null
  if (it.id === firstId.value) {
    if (!r.value.chat) return null
    if (r.value.words) return { said: r.value.words, first: true }
    const part = personPart(unwrap(it.text))?.trim()
    return part ? { said: part, first: true } : null
  }
  if (it.steerId || !(Date.parse(it.at) < startedMs.value)) return null
  const part = personPart(unwrap(it.text))?.trim()
  return part ? { said: part, first: false } : null
}
// what was handed over besides the words: a hand-over (the chat's recap, the folder's notes), or attachments after the words — nothing when
// the message is the words alone (a resumed session)
const handedMore = (it) => flat(unwrap(it.text)) !== flat(handOverOf(it)?.said)
const toggle = (id) => { open.value = { ...open.value, [id]: !open.value[id] } }
const md = (t) => safeMarkdown(t)

// the rows shown: the conversation without its bookkeeping (results go with their call; turns and answered asks are not rows)
const rows = computed(() => items.value.filter((it) => ['user', 'text', 'thinking', 'tool', 'note'].includes(it.t) || (it.t === 'ask' && !done.value.has(it.ask?.id) && live.value)))

// ---------- what the CLI waits for before its first message ----------
const wait = computed(() => (live.value && props.relay.st.wait) || null)
// [key, label, 을/를 as the key is read: 엔터 · 위 화살표 · 이에스씨 · 탭 · 일 · 이 · 삼 · 사 · 와이 · 엔]
const WAIT_KEYS = [['enter', 'Enter', '를'], ['up', '↑', '를'], ['down', '↓', '를'], ['esc', 'Esc', '를'], ['tab', 'Tab', '을'], ['1', '1', '을'], ['2', '2', '를'],
  ['3', '3', '을'], ['4', '4', '를'], ['y', 'y', '를'], ['n', 'n', '을']]
const keyOf = (k) => WAIT_KEYS.find((x) => x[0] === k) || [k, k, '를']
const keyReul = (k) => `${keyOf(k)[1]}${keyOf(k)[2]}`
const agentName = computed(() => r.value.label || 'CLI')
const pressed = ref('')
let pressTimer = null
// the owner's key: the same input frame as the terminal's key bar (the server passes only theirs on); the card waits for the screen to change
function press(k) {
  if (!owner.value || pressed.value || !TERM_KEYS[k]) return
  if (!props.relay.send({ type: 'input', data: TERM_KEYS[k] })) { said.value = '터미널에 아직 연결되지 않았어요'; return }
  pressed.value = k
  clearTimeout(pressTimer)
  pressTimer = setTimeout(() => { pressed.value = '' }, 4000)
}
// (a new reading of the screen: the keys are back)
watch(() => wait.value?.at, () => { pressed.value = ''; clearTimeout(pressTimer) })
// (the screen box opens at its bottom: a terminal asks at the bottom of its screen — what came before scrolls up, as in the terminal)
const screenBox = ref(null)
watch(() => wait.value?.lines, () => nextTick(() => { const el = screenBox.value; if (el) el.scrollTop = el.scrollHeight }), { immediate: true })
onBeforeUnmount(() => clearTimeout(pressTimer))

// ---------- the owner answers what the CLI asks ----------
const toolWord = (t) => ({ Bash: '명령 실행', Write: '파일 쓰기', Edit: '파일 고치기', MultiEdit: '파일 고치기', WebFetch: '웹 읽기', WebSearch: '웹 검색' }[t] || t)
async function answer(ask, value) {
  if (!owner.value || answering.value) return
  answering.value = ask.id; said.value = ''
  try { await api(`/local-agents/jobs/${encodeURIComponent(r.value.jobId)}/answer`, { method: 'POST', body: { ask: ask.id, answer: value } }) }
  catch (e) { answering.value = ''; said.value = e.message }
}
function pick(ask, q, k) {
  const cur = [...(picks.value[ask.id] || Array(ask.questions.length).fill(null))]
  cur[q] = k
  picks.value = { ...picks.value, [ask.id]: cur }
  if (ask.questions.length === 1) answer(ask, [k])
}
const allPicked = (ask) => (picks.value[ask.id] || []).filter((x) => x != null).length === ask.questions.length
watch(done, (d) => { if (answering.value && d.has(answering.value)) answering.value = '' })
</script>

<template>
  <div class="cv" data-test="local-run-conversation" :data-working="working ? 'yes' : 'no'">
    <div ref="box" class="scroller">
      <p v-if="!rows.length && !wait" class="empty" data-test="local-run-conv-empty">
        <template v-if="relay.st.state === 'connecting'">대화를 불러오는 중…</template>
        <template v-else-if="live">CLI 가 시작하기를 기다려요 — 오래 걸리면 「터미널」에서 확인해 주세요 <button type="button" class="lnk" data-test="local-run-conv-term" @click="emit('terminal')">터미널 보기</button></template>
        <template v-else>남은 대화가 없어요</template>
      </p>
      <template v-for="it in rows" :key="it.id">
        <!-- a chat run's first message, or an earlier run's hand-over in a resumed session's history: the person's own words, the hand-over
             folded under them -->
        <div v-if="handOverOf(it)" class="msg user handover" data-test="local-run-conv-user" :data-first="handOverOf(it).first ? 'yes' : null" data-handover="yes">
          <small class="who" data-test="local-run-conv-who">{{ person }} · {{ handOverOf(it).first ? (run.resumed ? '채팅에서 이어서 보냄' : '채팅에서 보냄') : '앞선 실행 · 채팅에서 보냄' }}</small>
          <div class="bubble" data-test="local-run-conv-words"><pre class="plain">{{ handOverOf(it).said }}</pre></div>
          <div v-if="handedMore(it)" class="think given">
            <button type="button" class="row-btn" :aria-expanded="!!open[it.id]" data-test="local-run-conv-given" @click="toggle(it.id)"><span class="caret" :class="{ on: open[it.id] }">›</span> {{ run.handoff ? '넘겨준 내용 — Lite 가 넘긴 일 · 지킬 것' : !isHandOver(it) ? (hasRoom(it) ? '넘겨준 내용 — 프로젝트 원칙 · 규칙' : '넘겨준 내용 — 첨부한 파일') : hasRoom(it) ? '넘겨준 내용 — 프로젝트 원칙 · 규칙 · 대화 요약 · 작업 폴더 안내' : '넘겨준 내용 — 대화 요약 · 작업 폴더 안내' }}</button>
            <pre v-if="open[it.id]" class="given-tx" data-test="local-run-conv-given-text">{{ unwrap(it.text) }}</pre>
          </div>
        </div>
        <!-- a message the CLI took: who put it in -->
        <div v-else-if="it.t === 'user'" class="msg user" :class="{ first: it.id === firstId, cmd: it.cmd }" data-test="local-run-conv-user" :data-first="it.id === firstId ? 'yes' : null" :data-steer="it.steerId || ''">
          <small class="who" data-test="local-run-conv-who">{{ it.id === firstId ? (run.chat ? (run.resumed ? '이어서 보낸 메시지' : '첫 메시지 · 대화 요약과 폴더 안내 포함') : '단계 프롬프트') : it.cmd ? `${person} · 명령` : whoOf(it) }}</small>
          <div v-if="it.id === firstId" class="bubble fold">
            <pre class="plain">{{ open[it.id] ? unwrap(it.text) : firstLines(unwrap(it.text)) }}</pre>
            <button type="button" class="lnk" @click="toggle(it.id)">{{ open[it.id] ? '접기' : '펼치기' }}</button>
          </div>
          <template v-else-if="steerSaid(it)">
            <div class="bubble" data-test="local-run-conv-words"><pre class="plain">{{ steerSaid(it) }}</pre></div>
            <div class="think given">
              <button type="button" class="row-btn" :aria-expanded="!!open[it.id]" data-test="local-run-conv-given" @click="toggle(it.id)"><span class="caret" :class="{ on: open[it.id] }">›</span> {{ run.handoff ? '넘겨준 내용 — Lite 가 넘긴 일 · 지킬 것' : hasRoom(it) ? '넘겨준 내용 — 프로젝트 원칙 · 규칙' : '넘겨준 내용 — 첨부한 파일' }}</button>
              <pre v-if="open[it.id]" class="given-tx" data-test="local-run-conv-given-text">{{ unwrap(it.text) }}</pre>
            </div>
          </template>
          <div v-else class="bubble"><pre class="plain">{{ unwrap(it.text) }}</pre></div>
        </div>
        <!-- what the agent said -->
        <div v-else-if="it.t === 'text'" class="msg agent md" data-test="local-run-conv-text" v-html="md(it.text)" />
        <!-- its thinking, folded -->
        <div v-else-if="it.t === 'thinking'" class="think" data-test="local-run-conv-thinking">
          <button type="button" class="row-btn" :aria-expanded="!!open[it.id]" @click="toggle(it.id)"><span class="caret" :class="{ on: open[it.id] }">›</span> 생각</button>
          <p v-if="open[it.id]" class="think-tx">{{ it.text }}</p>
        </div>
        <!-- a tool call: one row, its detail folded -->
        <div v-else-if="it.t === 'tool'" class="tool" :class="toolOf(it).state" data-test="local-run-conv-tool" :data-tool="it.name" :data-tool-state="toolOf(it).state">
          <button type="button" class="row-btn" :disabled="!hasDetail(it)" :aria-expanded="!!open[it.id]" data-test="local-run-conv-tool-open" @click="toggle(it.id)">
            <span class="dot" />
            <b class="lbl">{{ toolOf(it).label }}</b><span v-if="toolOf(it).target" class="tgt">{{ ` · ${toolOf(it).target}` }}</span>
            <span v-if="hasDetail(it)" class="caret" :class="{ on: open[it.id] }">›</span>
          </button>
          <div v-if="open[it.id]" class="detail" data-test="local-run-conv-detail">
            <code v-if="it.input?.command" class="cmdline">$ {{ it.input.command }}</code>
            <div v-if="diffOf(it).length" class="diff" data-test="local-run-conv-diff">
              <div v-for="(l, k) in diffOf(it)" :key="k" class="dl" :class="l.t"><span class="sg">{{ l.t === 'add' ? '+' : l.t === 'del' ? '−' : '' }}</span><span class="ln">{{ l.s }}</span></div>
            </div>
            <pre v-else-if="it.input?.content" class="out">{{ it.input.content }}</pre>
            <ul v-if="it.input?.todos?.length" class="todos"><li v-for="(t, k) in it.input.todos" :key="k" :class="t.state">{{ t.text }}</li></ul>
            <ul v-if="toolOf(it).res?.answers" class="todos"><li v-for="(v, q) in toolOf(it).res.answers" :key="q">{{ q }} → <b>{{ v }}</b></li></ul>
            <pre v-if="toolOf(it).res?.out && !diffOf(it).length" class="out" :class="{ bad: toolOf(it).res.ok === false }">{{ toolOf(it).res.out }}</pre>
          </div>
        </div>
        <p v-else-if="it.t === 'note'" class="note" :class="it.kind" data-test="local-run-conv-note">{{ it.kind === 'interrupted' ? '멈춤 — 이번 턴을 멈췄어요' : it.text }}</p>
        <!-- what the CLI asks: the owner answers here (or in the terminal), everyone else waits for them -->
        <div v-else-if="it.t === 'ask'" class="ask" data-test="local-run-ask" :data-ask="it.ask.id" :data-ask-kind="it.ask.kind">
          <template v-if="it.ask.kind === 'permission'">
            <b class="q">{{ toolWord(it.ask.tool) }}{{ josa(toolWord(it.ask.tool), '을', '를') }} 허락할까요?</b>
            <small v-if="it.ask.description" class="sub">{{ it.ask.description }}</small>
            <code v-if="it.ask.brief" class="cmdline">{{ it.ask.brief }}</code>
            <div v-if="owner" class="choices">
              <button v-for="c in it.ask.choices" :key="c" type="button" class="choice press" :class="c" :disabled="!!answering" :data-choice="c" data-test="local-run-ask-choice" @click="answer(it.ask, c)">
                {{ { yes: '허락', always: '허락 — 앞으로 묻지 않기', no: '거절' }[c] }}
              </button>
            </div>
          </template>
          <template v-else>
            <div v-for="(q, qi) in it.ask.questions" :key="qi" class="qq">
              <b class="q">{{ q.question }}</b>
              <div v-if="owner" class="choices col">
                <button v-for="(o, k) in q.options" :key="k" type="button" class="choice opt press" :class="{ on: (picks[it.ask.id] || [])[qi] === k }" :disabled="!!answering" :data-choice="k" data-test="local-run-ask-choice" @click="pick(it.ask, qi, k)">
                  <span>{{ o.label }}</span><small v-if="o.description">{{ o.description }}</small>
                </button>
              </div>
              <ul v-else class="opts"><li v-for="(o, k) in q.options" :key="k">{{ o.label }}</li></ul>
            </div>
            <button v-if="owner && it.ask.questions.length > 1" type="button" class="choice yes press" :disabled="!!answering || !allPicked(it.ask)" data-test="local-run-ask-send" @click="answer(it.ask, picks[it.ask.id])">답 보내기</button>
          </template>
          <small v-if="!owner" class="wait" data-test="local-run-ask-wait">{{ person }}님의 답을 기다려요</small>
          <small v-else-if="answering === it.ask.id" class="wait">터미널에 답을 넣는 중…</small>
        </div>
      </template>
      <!-- the CLI waits in its terminal before it takes the first message (the server read its screen) -->
      <div v-if="wait" class="ask startwait" data-test="local-run-wait" :data-key="wait.key || ''">
        <b class="q">{{ agentName }}{{ josa(agentName) }} {{ wait.mid ? '일하는 중에 터미널에서 답을 기다려요' : '시작하기 전에 터미널에서 답을 기다려요' }}</b>
        <small v-if="wait.explain" class="sub explain" data-test="local-run-wait-explain">{{ wait.explain }}</small>
        <small v-if="wait.consent" class="sub consent" data-test="local-run-wait-consent">직접 정해야 하는 화면이에요. 내용을 읽고 골라 주세요</small>
        <small v-if="wait.tried" class="sub" data-test="local-run-wait-tried">자동으로 골랐지만 화면이 넘어가지 않았어요. 직접 골라 주세요</small>
        <small v-if="wait.limited" class="sub" data-test="local-run-wait-limited">설명 한도에 닿아 화면만 보여요</small>
        <pre v-if="wait.lines?.length" ref="screenBox" class="screen" data-test="local-run-wait-screen">{{ wait.lines.join('\n') }}</pre>
        <div v-if="owner" class="keys" data-test="local-run-wait-keys">
          <button v-for="[k, label] in WAIT_KEYS" :key="k" type="button" class="key press" :class="{ rec: wait.key === k }" :disabled="!!pressed" :data-key="k"
            :aria-label="wait.key === k ? `${label} — 추천` : label" data-test="local-run-wait-key" @click="press(k)">{{ label }}<small v-if="wait.key === k" class="tag">추천</small></button>
        </div>
        <small v-if="owner && pressed" class="wait" data-test="local-run-wait-sent">{{ keyReul(pressed) }} 눌렀어요 — 화면이 바뀌면 다시 읽어요</small>
        <small v-else-if="owner" class="wait">{{ wait.key ? `${keyReul(wait.key)} 누르면 이어서 켜져요` : '화면을 보고 알맞은 키를 눌러 주세요' }}</small>
        <small v-else class="wait" data-test="local-run-wait-other">{{ person }}님이 터미널에서 답해야 해요</small>
        <button type="button" class="lnk" data-test="local-run-wait-term" @click="emit('terminal')">터미널 보기</button>
      </div>
      <p v-if="working" class="working" data-test="local-run-working"><span class="spin" /> 작업 중…</p>
    </div>
    <p v-if="said" class="said" data-test="local-run-conv-said">{{ said }}</p>
  </div>
</template>

<style scoped>
.cv { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.scroller { max-height: 460px; overflow-y: auto; overflow-x: hidden; display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border-radius: 14px;
  background: var(--field-bg); border: 1px solid var(--hairline); min-width: 0; overscroll-behavior: contain; }
.empty { margin: 6px 0; color: var(--text-secondary); font-size: 13px; }
.msg { min-width: 0; max-width: 100%; }
.msg.user { display: flex; flex-direction: column; align-items: flex-end; gap: 3px; }
.who { color: var(--text-secondary); font-size: 11.5px; }
.bubble { max-width: 92%; padding: 8px 11px; border-radius: 14px 14px 4px 14px; background: var(--chip-bg); box-shadow: 0 1px 0 var(--hairline); min-width: 0; }
.first .bubble { background: transparent; border: 1px dashed var(--hairline); border-radius: 12px; max-width: 100%; }
.cmd .bubble { font-family: "SF Mono", Menlo, monospace; }
.plain { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: inherit; font-size: 13.5px; line-height: 1.5; }
.first .plain { color: var(--text-secondary); font-size: 12.5px; }
.lnk { color: var(--color-info); font-size: 12px; background: none; padding: 0; margin-top: 2px; }
.md { font-size: 14px; line-height: 1.6; overflow-wrap: anywhere; }
.md :deep(p) { margin: 0 0 6px; } .md :deep(p:last-child) { margin-bottom: 0; }
.md :deep(ul), .md :deep(ol) { margin: 2px 0 6px; padding-left: 20px; }
.md :deep(code) { font: 12.5px "SF Mono", Menlo, monospace; background: var(--button-bg); padding: 1px 5px; border-radius: 6px; }
.md :deep(pre) { margin: 4px 0; padding: 8px 10px; border-radius: 10px; background: var(--button-bg); overflow-x: auto; max-width: 100%; }
.md :deep(pre code) { background: none; padding: 0; }
.md :deep(table) { border-collapse: collapse; display: block; overflow-x: auto; max-width: 100%; font-size: 13px; }
.md :deep(th), .md :deep(td) { border: 1px solid var(--hairline); padding: 3px 8px; }
.md :deep(blockquote) { margin: 4px 0; padding-left: 10px; border-left: 3px solid var(--hairline); color: var(--text-secondary); }
.row-btn { display: flex; align-items: center; gap: 6px; width: 100%; min-width: 0; text-align: left; padding: 4px 2px; border-radius: 8px; font-size: 13px; color: var(--text-primary); }
.row-btn:disabled { cursor: default; }
.think .row-btn { color: var(--text-secondary); font-size: 12.5px; }
.think-tx { margin: 2px 0 0 16px; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-secondary); font-size: 12.5px; line-height: 1.55; }
.caret { display: inline-block; transition: transform .15s; color: var(--text-tertiary); flex: none; } .caret.on { transform: rotate(90deg); }
.tool { min-width: 0; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: var(--color-success); flex: none; }
.tool.run .dot { background: var(--color-info); animation: pulse 1.2s ease-in-out infinite; }
.tool.bad .dot { background: var(--color-error); }
.tool.gone .dot { background: var(--text-tertiary); }
.lbl { font-weight: 600; flex: none; }
.tgt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-secondary); font-family: "SF Mono", Menlo, monospace; font-size: 12.5px; }
.tool .caret { margin-left: auto; }
.detail { margin: 2px 0 4px 13px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.cmdline { display: block; font: 12px/1.5 "SF Mono", Menlo, monospace; padding: 6px 9px; border-radius: 9px; background: var(--button-bg); overflow-x: auto; white-space: pre; max-width: 100%; }
/* a diff scrolls inside itself (a phone keeps its width) */
.diff { max-height: 260px; overflow: auto; border-radius: 10px; border: 1px solid var(--hairline); font: 12px/1.6 "SF Mono", Menlo, monospace; max-width: 100%; background: var(--regular-solid-bg); }
.dl { display: flex; white-space: pre; min-width: max-content; padding-right: 10px; }
.dl .sg { flex: none; width: 18px; text-align: center; color: var(--text-tertiary); user-select: none; }
.dl.add { background: rgba(15 157 88 / .14); } .dl.add .sg { color: var(--color-success); }
.dl.del { background: rgba(214 69 69 / .14); } .dl.del .sg { color: var(--color-error); }
.dl.h { color: var(--text-tertiary); }
.out { margin: 0; max-height: 220px; overflow: auto; padding: 7px 10px; border-radius: 10px; background: var(--button-bg); font: 12px/1.5 "SF Mono", Menlo, monospace; white-space: pre-wrap; overflow-wrap: anywhere; max-width: 100%; }
.out.bad { color: var(--color-error); }
.todos { margin: 0; padding-left: 18px; font-size: 13px; } .todos .completed { text-decoration: line-through; color: var(--text-secondary); }
.note { margin: 0; font-size: 12.5px; color: var(--text-secondary); } .note.error { color: var(--color-error); }
.ask { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 16px; background: var(--regular-solid-bg); border: 1.5px solid color-mix(in srgb, var(--color-info) 55%, transparent);
  box-shadow: var(--shadow-card); min-width: 0; }
.q { font-size: 14px; font-weight: 600; overflow-wrap: anywhere; }
.sub { color: var(--text-secondary); font-size: 12.5px; }
.qq { display: flex; flex-direction: column; gap: 6px; }
.choices { display: flex; flex-wrap: wrap; gap: 6px; } .choices.col { flex-direction: column; }
.choice { min-height: 34px; padding: 6px 14px; border-radius: 17px; background: var(--button-bg); color: var(--text-primary); font-size: 13.5px; text-align: left; display: flex; flex-direction: column; gap: 1px; }
.choice.yes { background: var(--ink); color: var(--ink-inverse); align-self: flex-start; }
.choice.no { color: var(--color-error); }
.choice.opt { border-radius: 12px; border: 1px solid var(--hairline); } .choice.opt.on { border-color: var(--color-info); }
.choice small { color: var(--text-secondary); font-size: 12px; }
.choice:disabled { opacity: .45; }
.opts { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); }
.wait { color: var(--text-secondary); font-size: 12.5px; }
.working { margin: 0; display: flex; align-items: center; gap: 8px; color: var(--text-secondary); font-size: 13px; }
.spin { width: 10px; height: 10px; border-radius: 50%; border: 2px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; flex: none; }
.said { margin: 0; font-size: 12px; color: var(--color-error); }
/* a chat run's hand-over, folded under the person's words */
.handover .bubble { align-self: flex-end; }
.given { align-self: stretch; min-width: 0; }
.given-tx { margin: 2px 0 0 16px; max-height: 320px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-secondary); font-family: inherit;
  font-size: 12.5px; line-height: 1.55; padding: 8px 10px; border-radius: 10px; border: 1px dashed var(--hairline); }
/* the CLI waits before its first message: the screen in a box of its own (never wider than the card), the keys */
.startwait .explain { color: var(--text-primary); font-size: 13px; line-height: 1.5; }
.startwait .consent { color: var(--color-attention, var(--color-info)); font-size: 12.5px; font-weight: 600; }
.screen { margin: 0; max-height: 200px; overflow: auto; padding: 8px 10px; border-radius: 10px; background: var(--button-bg); font: 11.5px/1.45 "SF Mono", Menlo, monospace;
  white-space: pre; max-width: 100%; min-width: 0; }
.keys { display: flex; flex-wrap: wrap; gap: 6px; }
.key { min-width: 40px; height: 34px; padding: 0 12px; border-radius: 10px; background: var(--button-bg); color: var(--text-primary); font: 13px "SF Mono", Menlo, monospace;
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid var(--hairline); }
.key.rec { background: var(--ink); color: var(--ink-inverse); border-color: var(--ink); font-weight: 600; }
.key .tag { font: 11px -apple-system, system-ui, sans-serif; opacity: .85; }
.key:disabled { opacity: .45; }
@media (max-width: 760px) { .scroller { max-height: 62vh; padding: 8px 10px; } .bubble { max-width: 96%; } }
</style>
