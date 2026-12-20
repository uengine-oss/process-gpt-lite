<script setup>
// 프로세스 보드 (change process-kanban-sales-example — 2026-12-20 PO 「해당 프로세스별로 들어가서 칸반을 보고, 신청을 하고, 대화를 주고 받고」):
//   /boards                    the boards this person may open, and (a company administrator) the processes without one
//   /boards/p/:kind/:key       a process's board — the process map's 「보드」 opens it (kind map: a process of the company's map, def: a
//                              registered definition); a process without a board offers 「보드 만들기」 (its stages drafted from its steps)
//   /boards/:id                the board: one column per stage, one card per case; ?card=<id> opens a card (CardDrawer)
// Moving a card: dragged onto a column on a wide screen, from the card's drawer anywhere (a phone has no dragging). What a stage asks for
// (fields, an approval, a reason) opens the drawer with that question. Server: routes/boards.js, lib/boards/*.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import CardDrawer from '../components/board/CardDrawer.vue'
import RequestSheet from '../components/board/RequestSheet.vue'
import BoardSetup from '../components/board/BoardSetup.vue'
import { events } from '../api.js'
import { narrow } from '../viewport.js'
import { call, stageColor, ago, nameOf } from '../components/board/boardApi.js'

const route = useRoute()
const router = useRouter()
const err = ref('')
const hub = ref(null)       // {boards, admin}
const procs = ref(null)     // {processes, admin, map}
const d = ref(null)         // the open board (GET /boards/:id)
const forProc = ref(null)   // /boards/p/:kind/:key without a board: {kind, key, admin}
const requesting = ref(false)
const setup = ref(null)     // {process} (make) | {board} (change)
const tick = ref(0)
const intent = ref(null)
const flt = ref('')
const id = computed(() => route.params.id || null)

async function loadHub() {
  err.value = ''
  try {
    hub.value = await call('/boards')
    procs.value = hub.value.admin ? await call('/boards/processes').catch(() => null) : null
  } catch (e) { err.value = e.message }
}
async function loadBoard() {
  if (!id.value) return
  try { d.value = await call(`/boards/${id.value}`); err.value = '' } catch (e) { err.value = e.message; d.value = null }
}
async function openFor(kind, key) {
  forProc.value = null
  try {
    const r = await call(`/boards/for?kind=${encodeURIComponent(kind)}&key=${encodeURIComponent(key)}`)
    if (r.board) return router.replace(`/boards/${r.board}`)
    forProc.value = { kind, key, admin: r.admin }
    if (r.admin) setup.value = { process: { kind, key } }
  } catch (e) { err.value = e.message }
}
async function sync() {
  if (route.params.kind && route.params.key) return openFor(String(route.params.kind), String(route.params.key))
  if (id.value) return loadBoard()
  return loadHub()
}
watch(() => route.fullPath, (to, from) => {
  // (opening and closing a card keeps the board as it is)
  if (from && to.split('?')[0] === from.split('?')[0]) return
  d.value = null; sync()
})
let off = null, every = null
onMounted(() => {
  sync()
  // a change on this board (any card, any person — server lib/boards/service.js after): the columns, and the open card, load again
  off = events((t, x) => {
    if (t === 'reconnect') { sync(); tick.value++ }
    if (t !== 'board') return
    if (id.value && x?.boardId === id.value) { loadBoard(); tick.value++ }
    else if (!id.value) loadHub()
  })
  every = setInterval(() => { if (document.visibilityState === 'visible') { if (id.value) loadBoard(); else if (!route.params.kind) loadHub() } }, 30000)
})
onBeforeUnmount(() => { off?.(); clearInterval(every) })

// ---------- the board ----------
const b = computed(() => d.value?.board)
const me = computed(() => d.value?.me)
const today = (ts) => new Date(ts).toDateString() === new Date().toDateString()
const tiles = computed(() => {
  const cs = d.value?.cards || []
  return [
    { id: 'mine', label: '내 건', n: cs.filter((c) => c.owner_id === me.value?.id && !c.closed_at).length },
    { id: 'decide', label: '내 승인 기다림', n: cs.filter((c) => c.waiting_me).length, attn: true },
    { id: 'questions', label: '열린 질문', n: cs.filter((c) => c.open_questions > 0).length },
    { id: 'today', label: '오늘 바뀐 것', n: cs.filter((c) => today(c.last_at || c.updated_at)).length },
  ]
})
const pass = (c) => !flt.value || (flt.value === 'mine' ? c.owner_id === me.value?.id && !c.closed_at : flt.value === 'decide' ? c.waiting_me
  : flt.value === 'questions' ? c.open_questions > 0 : today(c.last_at || c.updated_at))
const columns = computed(() => (b.value?.stages || []).map((s) => ({ ...s, cards: (d.value?.cards || []).filter((c) => c.stage === s.key && pass(c)) })))
const roleName = (k) => b.value?.roles.find((r) => r.key === k)?.name || ''
const openCard = (c) => { intent.value = null; router.push({ query: { ...route.query, card: c.id } }) }
const closeCard = () => { const { card: _c, ...q } = route.query; intent.value = null; router.push({ query: q }) }

// dragging (wide screens): a card onto another column → the move; what the stage asks for opens the card with that question
const dragging = ref(null)
const over = ref('')
function dragStart(c, e) { dragging.value = c; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', c.id) } catch { /* old browser */ } }
async function drop(s) {
  const c = dragging.value
  dragging.value = null; over.value = ''
  if (!c || c.stage === s.key) return
  try {
    await call(`/boards/cards/${c.id}/move`, { method: 'POST', body: { to: s.key, from: c.stage } })
    await loadBoard(); tick.value++
  } catch (e) {
    if (['needs_fields', 'needs_approval', 'needs_reason'].includes(e.code)) {
      intent.value = { to: s.key, need: { code: e.code, message: e.message, fields: e.fields, role: e.role } }
      router.push({ query: { ...route.query, card: c.id } })
    } else { err.value = e.message; await loadBoard() }
  }
}
const sent = async (card) => { requesting.value = false; await loadBoard(); router.push({ query: { ...route.query, card: card.id } }) }
const saved = (board) => { setup.value = null; forProc.value = null; if (board?.id && board.id !== id.value) router.push(`/boards/${board.id}`); else loadBoard() }
const processLink = computed(() => (b.value?.process?.kind === 'map' ? { path: '/process-map', query: { proc: b.value.process.key } } : null))
const kindName = (k) => (k === 'map' ? '프로세스 지도' : '등록된 프로세스')
</script>

<template>
  <div class="bv" :class="{ narrow }">
    <TopBar />
    <div class="page scroll">
      <!-- the hub -->
      <div v-if="!id && !route.params.kind" class="hub" data-testid="board-hub">
        <div class="head">
          <h1>프로세스 보드</h1>
          <span class="sub">프로세스마다 건을 단계별로 보고, 신청하고, 카드에서 묻고 답해요</span>
          <span class="sp" />
          <router-link class="lk" to="/process-map">프로세스 지도 →</router-link>
        </div>
        <div v-if="hub" class="boards">
          <button v-for="x in hub.boards" :key="x.id" class="bcard glass press" data-testid="board-hub-item" :data-board="x.id" @click="router.push(`/boards/${x.id}`)">
            <span class="kind">{{ kindName(x.process.kind) }}</span>
            <span class="nm" data-no-i18n>{{ x.name }}</span>
            <span class="nums">
              <template v-if="x.counts.open != null">진행 중 {{ x.counts.open }}건 · 내 건 {{ x.counts.mine }}건</template>
              <template v-else>내 신청 {{ x.counts.requested }}건</template>
            </span>
          </button>
          <p v-if="!hub.boards.length" class="empty">아직 볼 수 있는 보드가 없어요.{{ hub.admin ? ' 아래 프로세스에서 보드를 만들어 보세요.' : ' 관리자가 프로세스에 보드를 만들면 여기에 보여요.' }}</p>
        </div>
        <template v-if="procs?.processes?.some((p) => !p.board)">
          <p class="cap">보드가 없는 프로세스</p>
          <div class="plist">
            <div v-for="p in procs.processes.filter((x) => !x.board)" :key="`${p.kind}:${p.key}`" class="prow" data-testid="board-hub-process">
              <span class="kind">{{ kindName(p.kind) }}</span><span class="pn" data-no-i18n>{{ p.name }}</span>
              <button class="b press" @click="router.push(`/boards/p/${p.kind}/${encodeURIComponent(p.key)}`)">보드 만들기</button>
            </div>
          </div>
        </template>
      </div>

      <!-- a process without a board -->
      <div v-else-if="route.params.kind && forProc" class="hub">
        <div class="head"><router-link class="back" to="/boards" aria-label="보드 목록">‹</router-link><h1>이 프로세스에는 아직 보드가 없어요</h1></div>
        <p class="empty">{{ forProc.admin ? '보드를 만들면 이 프로세스의 단계가 칸반의 열이 돼요.' : '회사 관리자가 보드를 만들 수 있어요.' }}</p>
        <button v-if="forProc.admin" class="b main press" @click="setup = { process: { kind: forProc.kind, key: forProc.key } }">보드 만들기</button>
      </div>

      <!-- the board -->
      <div v-else-if="b" class="board" data-testid="board" :data-board="b.id">
        <div class="head">
          <router-link class="back" to="/boards" aria-label="보드 목록">‹</router-link>
          <div class="tt">
            <p class="proc">
              <span>{{ kindName(b.process.kind) }}</span>
              <router-link v-if="processLink" :to="processLink" data-testid="board-process-link">프로세스 보기 →</router-link>
            </p>
            <h1 data-no-i18n>{{ b.name }}</h1>
          </div>
          <span class="sp" />
          <button v-if="d.access.request" class="b main press" data-testid="board-request-open" @click="requesting = true">＋ 신청</button>
          <button v-if="d.access.manage" class="b press" data-testid="board-settings" @click="setup = { board: b }">설정</button>
        </div>
        <div class="tiles" role="group" aria-label="거르기">
          <button v-for="t in tiles" :key="t.id" class="tile press" :class="{ on: flt === t.id, attn: t.attn && t.n }" :data-tile="t.id" @click="flt = flt === t.id ? '' : t.id">
            <b>{{ t.n }}</b><span>{{ t.label }}</span>
          </button>
          <p v-if="!d.access.seeAll" class="own">내가 신청한 건만 보여요</p>
        </div>
        <div class="cols" data-testid="board-columns">
          <section v-for="s in columns" :key="s.key" class="col" :class="[s.kind, { empty: !s.cards.length, over: over === s.key }]" :data-stage="s.key"
            :style="{ '--c': stageColor(b, s.key) }" @dragover.prevent="over = s.key" @dragleave="over = over === s.key ? '' : over" @drop.prevent="drop(s)">
            <header>
              <i class="dot" />
              <span class="sn" data-no-i18n>{{ s.name }}</span>
              <span class="cnt">{{ s.cards.length }}</span>
              <span v-if="s.approval" class="gate" :title="`${roleName(s.approval.role)} 승인`">승인</span>
            </header>
            <p v-if="s.hint || s.role" class="hint" data-no-i18n>{{ s.hint }}<template v-if="s.role"> · {{ roleName(s.role) }}</template></p>
            <button v-for="c in s.cards" :key="c.id" class="card press" :class="{ closed: !!c.closed_at, waiting: c.waiting_me, on: route.query.card === c.id }"
              :draggable="!narrow" data-testid="board-card-item" :data-card="c.id" @dragstart="dragStart(c, $event)" @dragend="dragging = null; over = ''" @click="openCard(c)">
              <span class="k">{{ c.key }}</span>
              <span class="t" data-no-i18n>{{ c.title }}</span>
              <span class="m">
                <span v-if="c.owner_id" class="ow" data-no-i18n>{{ nameOf(d.people, c.owner_id) }}</span>
                <span class="ag">{{ ago(c.last_at || c.updated_at) }}</span>
                <span v-if="c.talk" class="bd">대화 {{ c.talk }}</span>
                <span v-if="c.open_questions" class="bd q">질문 {{ c.open_questions }}</span>
                <span v-if="c.pending_to" class="bd ap" :class="{ me: c.waiting_me }">승인 기다림 → {{ b.stages.find((x) => x.key === c.pending_to)?.name }}</span>
              </span>
            </button>
            <p v-if="!s.cards.length" class="none">없음</p>
          </section>
        </div>
      </div>
      <p v-if="err" class="err glass" data-testid="board-error">{{ err }}</p>
    </div>

    <CardDrawer v-if="id && route.query.card" :card-id="String(route.query.card)" :tick="tick" :members="d?.members || []" :board-people="d?.people || {}" :intent="intent"
      @close="closeCard" @changed="loadBoard" />
    <RequestSheet v-if="requesting && b" :board="b" @close="requesting = false" @sent="sent" />
    <BoardSetup v-if="setup" :process="setup.process || null" :board="setup.board || null" :members="d?.members || []" @close="setup = null" @saved="saved" />
  </div>
</template>

<style scoped>
.bv { position: absolute; inset: 0; }
.page { position: absolute; top: 76px; left: 0; right: 0; bottom: 0; overflow-y: auto; }
.hub { max-width: 1100px; margin: 0 auto; padding: 8px 24px 60px; }
.head { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; margin: 4px 0 14px; }
h1 { margin: 0; font-size: 26px; font-weight: 500; letter-spacing: -0.02em; }
.sub { color: var(--text-secondary); font-size: 14px; }
.sp { flex: 1; }
.lk { font-size: 14px; color: var(--text-secondary); }
.boards { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 12px; }
.bcard { text-align: left; border-radius: 20px; padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; color: var(--text-primary); }
.bcard .nm { font-size: 20px; font-weight: 500; letter-spacing: -0.02em; }
.kind { font-size: 12px; color: var(--text-tertiary); }
.nums { font-size: 13px; color: var(--text-secondary); }
.empty { color: var(--text-secondary); font-size: 14.5px; line-height: 1.5; }
.cap { margin: 26px 0 8px; font-size: 13px; color: var(--text-tertiary); letter-spacing: .04em; }
.plist { display: flex; flex-direction: column; gap: 6px; }
.prow { display: flex; align-items: center; gap: 10px; padding: 10px 14px; border-radius: 14px; background: var(--cell-bg); border: 1px solid var(--hairline); }
.prow .pn { flex: 1; font-size: 15px; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.board { padding: 4px 24px 24px; display: flex; flex-direction: column; min-height: calc(100% - 28px); }
.back { font-size: 22px; color: var(--text-secondary); width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; border-radius: 17px; background: var(--button-bg); text-decoration: none; }
.tt { min-width: 0; }
.proc { margin: 0; font-size: 12.5px; color: var(--text-tertiary); display: flex; gap: 8px; }
.proc a { color: var(--color-info, #4c8df6); }
.tiles { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-bottom: 12px; }
.tile { display: inline-flex; align-items: baseline; gap: 6px; height: 36px; padding: 0 14px; border-radius: 18px; background: var(--cell-bg); border: 1px solid var(--hairline); color: var(--text-secondary); font-size: 13px; }
.tile b { font-size: 16px; color: var(--text-primary); font-weight: 600; }
.tile.attn { border-color: #e0a030; }
.tile.on { background: var(--ink); color: var(--ink-inverse); border-color: transparent; }
.tile.on b { color: inherit; }
.own { margin: 0; font-size: 13px; color: var(--text-tertiary); }
.cols { display: flex; gap: 12px; align-items: flex-start; overflow-x: auto; padding-bottom: 12px; scroll-snap-type: x proximity; flex: 1; }
.col { flex: 1 0 204px; max-width: 300px; scroll-snap-align: start; border-radius: 18px; padding: 10px; background: var(--cell-bg); border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 8px;
  transition: background .2s, border-color .2s; }
.col.empty { flex: 0 0 136px; }
.col.over { border-color: var(--c); background: color-mix(in srgb, var(--c) 10%, var(--cell-bg)); }
.col header { display: flex; align-items: center; gap: 7px; padding: 2px 4px; }
.dot { width: 9px; height: 9px; border-radius: 5px; background: var(--c); flex: none; }
.sn { font-size: 14.5px; font-weight: 500; }
.cnt { font-size: 12.5px; color: var(--text-tertiary); }
.gate { margin-left: auto; font-size: 11px; padding: 1px 7px; border-radius: 8px; background: color-mix(in srgb, #e0a030 22%, transparent); color: var(--text-primary); }
.hint { margin: -4px 4px 2px; font-size: 12px; color: var(--text-tertiary); line-height: 1.35; }
.card { text-align: left; border-radius: 14px; padding: 10px 12px; background: var(--regular-solid-bg); border: 1px solid var(--hairline); border-left: 3px solid var(--c);
  display: flex; flex-direction: column; gap: 5px; color: var(--text-primary); cursor: pointer; }
.card.closed { opacity: .72; }
.card.waiting { box-shadow: 0 0 0 2px color-mix(in srgb, #e0a030 60%, transparent); }
.card.on { box-shadow: 0 0 0 2px var(--c); }
.k { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11.5px; color: var(--text-tertiary); }
.t { font-size: 14.5px; line-height: 1.35; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.m { display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; font-size: 12px; color: var(--text-tertiary); }
.ow { color: var(--text-secondary); }
.bd { padding: 1px 7px; border-radius: 8px; background: var(--field-bg); color: var(--text-secondary); }
.bd.q { background: color-mix(in srgb, #7a5af5 20%, transparent); color: var(--text-primary); }
.bd.ap { background: color-mix(in srgb, #e0a030 20%, transparent); color: var(--text-primary); }
.bd.ap.me { background: #e0a030; color: #fff; }
.none { margin: 2px 4px; font-size: 12.5px; color: var(--text-tertiary); }
.err { margin: 12px 24px; padding: 12px 16px; border-radius: 14px; color: var(--color-error, #e5484d); font-size: 14px; }
@media (max-width: 640px) {
  .page { top: 68px; }
  .hub { padding: 4px 16px 48px; }
  h1 { font-size: 22px; }
  .board { padding: 2px 12px 16px; }
  .head { margin: 2px 0 10px; }
  .tiles { flex-wrap: nowrap; overflow-x: auto; margin: 0 -12px 10px; padding: 0 12px; }
  .tile { flex: none; }
  .cols { scroll-snap-type: x mandatory; margin: 0 -12px; padding: 0 12px 12px; gap: 10px; }
  .col, .col.empty { flex: 0 0 calc(100vw - 48px); max-width: none; }
}
</style>
