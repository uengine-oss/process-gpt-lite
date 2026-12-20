<script setup>
// One card of a process board (server lib/boards/service.js getCard): what was asked (the request's values and the stage's own fields),
// where it is, what waits on it (an approval request), and its one conversation everyone on it reads — messages, questions (the AI answers
// from the board's guide and the case's record, or a person is asked: server lib/boards/question.js), approvals, moves. Moving it is here too
// (and on a phone, only here): a stage that needs fields asks for them in place, one that needs an approval offers the request, a stopped
// stage asks why. A drawer on the right; the whole screen on a phone.
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import FieldInput from './FieldInput.vue'
import { call, stageColor, ago, shown, nameOf } from './boardApi.js'

const props = defineProps({ cardId: String, tick: Number, members: { type: Array, default: () => [] }, boardPeople: { type: Object, default: () => ({}) }, intent: { type: Object, default: null } })
const emit = defineEmits(['close', 'changed'])
const d = ref(null)
const err = ref('')
const busy = ref('')
const b = computed(() => d.value?.board)
const card = computed(() => d.value?.card)
const people = computed(() => ({ ...props.boardPeople, ...(d.value?.people || {}) }))
const stage = (k) => b.value?.stages.find((s) => s.key === k)
const roleName = (k) => b.value?.roles.find((r) => r.key === k)?.name || k
const allFields = computed(() => (b.value ? [...b.value.form, ...b.value.stages.flatMap((s) => s.fields || [])] : []))
const filled = computed(() => allFields.value.filter((f) => card.value?.fields?.[f.key] != null && card.value.fields[f.key] !== ''))

async function load() {
  try { d.value = await call(`/boards/cards/${props.cardId}`); err.value = '' } catch (e) { err.value = e.message }
}
watch(() => [props.cardId, props.tick], load)
// a question the model is reading: look again shortly (its answer comes as an event the board also hears)
let poll = null
watch(() => d.value?.events?.some((e) => e.kind === 'question' && e.data?.routing === 'reading'), (on) => {
  clearInterval(poll); poll = on ? setInterval(load, 2500) : null
})
onMounted(async () => { await load(); if (props.intent) applyIntent(props.intent) })
onBeforeUnmount(() => clearInterval(poll))

// ---------- the conversation ----------
const events = computed(() => d.value?.events || [])
const answersOf = (id) => events.value.filter((e) => e.kind === 'answer' && e.reply_to === id)
const decisionOf = (id) => events.value.find((e) => e.kind === 'decision' && e.reply_to === id)
const thread = computed(() => events.value.filter((e) => e.kind !== 'answer' && e.kind !== 'decision'))
const pending = computed(() => events.value.find((e) => e.kind === 'approval_request' && e.state === 'pending'))
const who = (e) => (e.actor_kind === 'ai' ? 'AI' : nameOf(people.value, e.actor_id) || '누군가')
const routeLine = (e) => {
  const r = e.data?.route
  if (e.data?.routing === 'reading') return 'AI 가 보드 안내와 이 건의 기록을 읽는 중…'
  if (e.data?.routing === 'person' && r) {
    const names = (r.people || []).map((id) => nameOf(people.value, id)).filter(Boolean).join(', ')
    return r.role ? `${roleName(r.role)}(${names})에게 물었어요` : `담당자(${names})에게 물었어요`
  }
  return ''
}
const mine = (e) => String(e.actor_id || '') === String(d.value?.me?.id || '')
// (anyone who sees the card may answer a question a person was asked — but not the one who asked it)
const canAnswer = (e) => e.state === 'open' && e.data?.routing === 'person' && !mine(e)

const mode = ref('message')
const text = ref('')
const listEl = ref(null)
async function post() {
  const body = text.value.trim()
  if (!body) return
  busy.value = 'post'
  try {
    await call(`/boards/cards/${props.cardId}/events`, { method: 'POST', body: { kind: mode.value, body } })
    text.value = ''
    await load(); emit('changed')
    await nextTick(); listEl.value?.scrollTo?.({ top: listEl.value.scrollHeight, behavior: 'smooth' })
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const replies = ref({})
async function answer(e) {
  const body = String(replies.value[e.id] || '').trim()
  if (!body) return
  busy.value = `a${e.id}`
  try { await call(`/boards/events/${e.id}/answer`, { method: 'POST', body: { body } }); replies.value[e.id] = ''; await load(); emit('changed') } catch (x) { err.value = x.message } finally { busy.value = '' }
}
async function askPerson(e) {
  busy.value = `p${e.id}`
  try { await call(`/boards/events/${e.id}/ask-person`, { method: 'POST' }); await load(); emit('changed') } catch (x) { err.value = x.message } finally { busy.value = '' }
}

// ---------- moving ----------
const to = ref('')
const need = ref(null) // {code, message, fields?, role?} — what the stage asked for
const moveVals = ref({})
const reason = ref('')
const note = ref('')
const targets = computed(() => (d.value?.can?.moveTo || []).map((k) => stage(k)).filter(Boolean))
// (the stage chosen first; what it asks for after the choice's own reset below has run)
async function applyIntent(i) {
  if (!i?.to) return
  to.value = i.to
  await nextTick()
  need.value = i.need || null
}
watch(to, () => { need.value = null; moveVals.value = {}; reason.value = ''; note.value = '' })
async function move() {
  if (!to.value) return
  busy.value = 'move'; err.value = ''
  try {
    await call(`/boards/cards/${props.cardId}/move`, { method: 'POST', body: { to: to.value, from: card.value.stage, reason: reason.value, values: need.value?.fields ? { ...moveVals.value } : null } })
    to.value = ''; need.value = null
    await load(); emit('changed')
  } catch (e) {
    if (['needs_fields', 'needs_approval', 'needs_reason'].includes(e.code)) need.value = { code: e.code, message: e.message, fields: e.fields, role: e.role }
    else if (e.code === 'stale') { err.value = e.message; await load() }
    else err.value = e.message
  } finally { busy.value = '' }
}
async function askApproval() {
  busy.value = 'ask'; err.value = ''
  try {
    await call(`/boards/cards/${props.cardId}/events`, { method: 'POST', body: { kind: 'approval_request', to: to.value, body: note.value } })
    to.value = ''; need.value = null
    await load(); emit('changed')
  } catch (e) {
    if (e.code === 'needs_fields') need.value = { code: e.code, message: e.message, fields: e.fields }
    else err.value = e.message
  } finally { busy.value = '' }
}
// fields a stage asked for, filled before the approval request (it is decided on a card that can go)
async function fillThenAsk() {
  busy.value = 'fill'; err.value = ''
  try {
    await call(`/boards/cards/${props.cardId}`, { method: 'PATCH', body: { values: { ...moveVals.value } } })
    need.value = null
    await load()
    await askApproval()
  } catch (e) { err.value = e.message; busy.value = '' }
}
const decideNote = ref('')
async function decide(decision) {
  busy.value = decision; err.value = ''
  try { await call(`/boards/events/${pending.value.id}/decide`, { method: 'POST', body: { decision, note: decideNote.value } }); decideNote.value = ''; await load(); emit('changed') } catch (e) { err.value = e.message } finally { busy.value = '' }
}

// ---------- fields · owner ----------
const editing = ref(false)
const editVals = ref({})
function startEdit() { editVals.value = Object.fromEntries(allFields.value.map((f) => [f.key, card.value.fields?.[f.key] ?? ''])); editing.value = true }
async function saveEdit() {
  busy.value = 'edit'; err.value = ''
  const changed = Object.fromEntries(Object.entries(editVals.value).filter(([k, v]) => String(v ?? '') !== String(card.value.fields?.[k] ?? '')))
  try { if (Object.keys(changed).length) await call(`/boards/cards/${props.cardId}`, { method: 'PATCH', body: { values: changed } }); editing.value = false; await load(); emit('changed') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const ownerChoices = computed(() => {
  const ids = [...new Set([...props.members.map((m) => m.id), card.value?.owner_id].filter(Boolean))]
  return ids.map((id) => ({ id, name: nameOf(people.value, id) || id.slice(0, 8) }))
})
async function setOwner(id) {
  busy.value = 'owner'
  try { await call(`/boards/cards/${props.cardId}`, { method: 'PATCH', body: { owner_id: id || null } }); await load(); emit('changed') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const movedLine = (e) => `${stage(e.data?.from)?.name || e.data?.from} → ${stage(e.data?.to)?.name || e.data?.to}`
const editedLine = (e) => (e.data?.fields || []).map((k) => allFields.value.find((f) => f.key === k)?.label || k).join(', ')
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <aside class="drawer" data-testid="board-card" :data-card="cardId" role="dialog" :aria-label="card ? `${card.key} ${card.title}` : '카드'">
      <template v-if="d">
        <header>
          <div class="ttl">
            <p class="over"><span class="key">{{ card.key }}</span>
              <span class="chip" :style="{ '--c': stageColor(b, card.stage) }" data-testid="board-card-stage"><i class="dot" /><span data-no-i18n>{{ stage(card.stage)?.name }}</span></span>
            </p>
            <h2 data-no-i18n>{{ card.title }}</h2>
            <p class="meta">
              <template v-if="d.can.work && ownerChoices.length">
                담당 <select class="own" :value="card.owner_id || ''" :disabled="busy === 'owner'" data-testid="board-card-owner" @change="setOwner($event.target.value)">
                  <option value="">없음</option><option v-for="p in ownerChoices" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </template>
              <template v-else>담당 <b>{{ nameOf(people, card.owner_id) || '없음' }}</b></template>
              · 신청 {{ nameOf(people, card.requester_id) }} · {{ ago(card.created_at) }}
            </p>
          </div>
          <button class="x press" aria-label="닫기" data-testid="board-card-close" @click="emit('close')">×</button>
        </header>

        <div ref="listEl" class="body scroll">
          <!-- what waits on the card: an approval request -->
          <section v-if="pending" class="box ap" data-testid="board-pending">
            <p class="bt">승인 요청 · {{ stage(card.stage)?.name }} → <b>{{ stage(pending.data?.to)?.name }}</b></p>
            <p class="bw">{{ who(pending) }} · {{ ago(pending.created_at) }}<template v-if="pending.body"> — <span data-no-i18n>{{ pending.body }}</span></template></p>
            <template v-if="d.can.decide">
              <input v-model="decideNote" class="note" placeholder="의견(선택)" data-testid="board-decide-note">
              <div class="row">
                <button class="b main press" :disabled="!!busy" data-testid="board-approve" @click="decide('approve')">승인 — {{ stage(pending.data?.to)?.name }}(으)로 옮김</button>
                <button class="b press" :disabled="!!busy" data-testid="board-reject" @click="decide('reject')">반려</button>
              </div>
            </template>
            <p v-else-if="mine(pending)" class="why">자기가 낸 승인 요청은 다른 사람이 결정해요.</p>
            <p v-else class="why">{{ roleName(pending.data?.role) }} 역할이 승인해요.</p>
          </section>

          <!-- moving -->
          <section class="box mv" data-testid="board-move">
            <template v-if="targets.length">
              <div class="row">
                <select v-model="to" class="sel" data-testid="board-move-to" aria-label="옮길 단계">
                  <option value="">단계 옮기기…</option>
                  <option v-for="s in targets" :key="s.key" :value="s.key">{{ s.name }}{{ s.approval ? ' (승인 필요)' : '' }}</option>
                </select>
                <button v-if="to && need?.code !== 'needs_approval'" class="b main press" :disabled="!!busy" data-testid="board-move-go" @click="move">옮기기</button>
              </div>
              <div v-if="need" class="need" :class="need.code" data-testid="board-move-need">
                <p>{{ need.message }}</p>
                <template v-if="need.code === 'needs_fields'">
                  <FieldInput v-for="f in need.fields" :key="f.key" v-model="moveVals[f.key]" :field="f" compact />
                  <button v-if="stage(to)?.approval" class="b main press" :disabled="!!busy" @click="fillThenAsk">채우고 승인 요청</button>
                  <button v-else class="b main press" :disabled="!!busy" data-testid="board-move-fill" @click="move">채우고 옮기기</button>
                </template>
                <template v-else-if="need.code === 'needs_reason'">
                  <textarea v-model="reason" rows="2" placeholder="까닭(예: 예산이 내년으로)" data-testid="board-move-reason" />
                  <button class="b main press" :disabled="!!busy || !reason.trim()" @click="move">까닭과 함께 옮기기</button>
                </template>
                <template v-else-if="need.code === 'needs_approval'">
                  <p class="why">{{ roleName(need.role) }} 역할에게 승인 요청을 보내요. 승인하면 카드가 바로 옮겨져요.</p>
                  <textarea v-model="note" rows="2" placeholder="무엇을 · 왜(예: 할인 10% 안, 1월 15일 계약 예정)" data-testid="board-approval-note" />
                  <button class="b main press" :disabled="!!busy" data-testid="board-approval-send" @click="askApproval">승인 요청 보내기</button>
                </template>
              </div>
            </template>
            <p v-else class="why">이 카드는 담당자와 「{{ roleName(stage(card.stage)?.role) || '보드 관리자' }}」 역할이 옮겨요.</p>
          </section>

          <!-- what was asked -->
          <section class="box fs">
            <div class="fh"><p class="bt">신청 · 칸</p><button v-if="d.can.work && !editing" class="lnk press" data-testid="board-edit" @click="startEdit">고치기</button></div>
            <dl v-if="!editing">
              <template v-for="f in filled" :key="f.key"><dt>{{ f.label }}</dt><dd data-no-i18n>{{ shown(f, card.fields[f.key]) }}</dd></template>
            </dl>
            <div v-else class="edit">
              <FieldInput v-for="f in allFields" :key="f.key" v-model="editVals[f.key]" :field="{ ...f, required: false }" compact />
              <div class="row"><button class="b press" @click="editing = false">그만두기</button><button class="b main press" :disabled="!!busy" @click="saveEdit">저장</button></div>
            </div>
          </section>

          <!-- the conversation -->
          <section class="talk" data-testid="board-talk">
            <p class="bt">대화 · 기록</p>
            <div v-for="e in thread" :key="e.id" class="ev" :class="[e.kind, { me: mine(e) }]" :data-kind="e.kind" :data-ev="e.id">
              <p v-if="e.kind === 'created'" class="sys">{{ who(e) }}님이 신청했어요 · {{ ago(e.created_at) }}<template v-if="e.data?.example"> · 예제(가상)</template></p>
              <p v-else-if="e.kind === 'moved'" class="sys"><i class="dot" :style="{ background: stageColor(b, e.data?.to) }" />{{ who(e) }} · {{ movedLine(e) }}<template v-if="e.body"> — <span data-no-i18n>{{ e.body }}</span></template> · {{ ago(e.created_at) }}</p>
              <p v-else-if="e.kind === 'assigned'" class="sys">{{ who(e) }}님이 담당을 {{ nameOf(people, e.data?.to) || '없음' }}(으)로 · {{ ago(e.created_at) }}</p>
              <p v-else-if="e.kind === 'edited'" class="sys">{{ who(e) }}님이 {{ editedLine(e) }}을(를) 고쳤어요 · {{ ago(e.created_at) }}</p>
              <div v-else-if="e.kind === 'approval_request'" class="bub apr">
                <p class="who">{{ who(e) }} <span class="tag">승인 요청 → {{ stage(e.data?.to)?.name }}</span> <span class="st" :class="e.state">{{ { pending: '기다림', approved: '승인됨', rejected: '반려', withdrawn: '거둠' }[e.state] }}</span></p>
                <p v-if="e.body" class="tx" data-no-i18n>{{ e.body }}</p>
                <p v-if="decisionOf(e.id)" class="dec">{{ who(decisionOf(e.id)) }} · {{ decisionOf(e.id).state === 'approved' ? '승인' : '반려' }}<template v-if="decisionOf(e.id).body"> — <span data-no-i18n>{{ decisionOf(e.id).body }}</span></template></p>
              </div>
              <div v-else class="bub" :class="e.kind">
                <p class="who">{{ who(e) }} <span v-if="e.kind === 'question'" class="tag q">질문</span> <small>{{ ago(e.created_at) }}</small></p>
                <p class="tx" data-no-i18n>{{ e.body }}</p>
                <template v-if="e.kind === 'question'">
                  <div v-for="a in answersOf(e.id)" :key="a.id" class="ans" :class="{ ai: a.actor_kind === 'ai' }" data-testid="board-answer" :data-by="a.actor_kind">
                    <p class="who"><span v-if="a.actor_kind === 'ai'" class="tag ai">AI 답</span><template v-else>{{ who(a) }}</template> <small>{{ ago(a.created_at) }}</small></p>
                    <p class="tx" data-no-i18n>{{ a.body }}</p>
                    <p v-if="a.data?.basis" class="basis">근거 · <span data-no-i18n>{{ a.data.basis }}</span></p>
                  </div>
                  <p v-if="routeLine(e)" class="route" :class="e.data?.routing" data-testid="board-route">{{ routeLine(e) }}</p>
                  <button v-if="e.data?.routing === 'ai' && mine(e)" class="lnk press" :disabled="!!busy" data-testid="board-ask-person" @click="askPerson(e)">사람에게 묻기</button>
                  <div v-if="canAnswer(e)" class="reply">
                    <input v-model="replies[e.id]" placeholder="답하기" data-testid="board-reply" @keydown.enter="answer(e)">
                    <button class="b press" :disabled="!!busy" data-testid="board-reply-send" @click="answer(e)">답</button>
                  </div>
                </template>
              </div>
            </div>
          </section>
        </div>

        <p v-if="err" class="err" data-testid="board-card-error">{{ err }}</p>
        <footer class="composer">
          <div class="seg" role="group" aria-label="글 종류">
            <button :class="{ on: mode === 'message' }" data-testid="board-mode-message" @click="mode = 'message'">메시지</button>
            <button :class="{ on: mode === 'question' }" data-testid="board-mode-question" @click="mode = 'question'">질문</button>
          </div>
          <div class="in">
            <textarea v-model="text" rows="2" data-testid="board-compose"
              :placeholder="mode === 'question' ? '질문 — AI 가 보드 안내와 이 건의 기록으로 먼저 답하고, 사람이 정할 일이면 알맞은 사람에게 넘겨요' : '이 건에 대해 남길 말'"
              @keydown.enter.exact.meta.prevent="post" @keydown.enter.exact.ctrl.prevent="post" />
            <button class="send press" :disabled="!!busy || !text.trim()" data-testid="board-send" @click="post">{{ mode === 'question' ? '묻기' : '보내기' }}</button>
          </div>
        </footer>
      </template>
      <p v-else-if="err" class="err">{{ err }}</p>
      <p v-else class="loading">불러오는 중…</p>
    </aside>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .22); display: flex; justify-content: flex-end; }
.drawer { width: min(560px, 100vw); height: 100%; box-sizing: border-box; background: var(--regular-solid-bg); color: var(--text-primary); box-shadow: var(--shadow-card);
  display: flex; flex-direction: column; -webkit-backdrop-filter: blur(24px); backdrop-filter: blur(24px); }
header { display: flex; gap: 10px; align-items: flex-start; padding: 18px 20px 10px; border-bottom: 1px solid var(--hairline); }
.ttl { flex: 1; min-width: 0; }
.over { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--text-tertiary); }
.key { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.chip { display: inline-flex; align-items: center; gap: 6px; height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12.5px; color: var(--text-primary);
  background: color-mix(in srgb, var(--c) 18%, transparent); }
.dot { width: 8px; height: 8px; border-radius: 4px; background: var(--c, currentColor); display: inline-block; flex: none; }
h2 { margin: 6px 0 4px; font-size: 20px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.3; overflow-wrap: anywhere; }
.meta { margin: 0; font-size: 13px; color: var(--text-secondary); }
.meta b { font-weight: 500; color: var(--text-primary); }
.own { border: 1px solid var(--hairline); border-radius: 8px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; padding: 2px 6px; }
.x { width: 36px; height: 36px; border-radius: 18px; font-size: 22px; background: var(--button-bg); color: var(--text-primary); flex: none; }
.body { flex: 1; overflow-y: auto; padding: 12px 20px 16px; display: flex; flex-direction: column; gap: 12px; }
.box { border-radius: 16px; padding: 12px 14px; background: var(--cell-bg); border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 8px; }
.box.ap { border-color: color-mix(in srgb, #e0a030 55%, transparent); background: color-mix(in srgb, #e0a030 10%, var(--cell-bg)); }
.bt { margin: 0; font-size: 13px; color: var(--text-secondary); font-weight: 500; }
.bw { margin: 0; font-size: 14px; line-height: 1.45; }
.why { margin: 0; font-size: 13px; color: var(--text-tertiary); }
.row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.sel, .note { flex: 1; min-width: 160px; border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 9px 10px; }
.need { display: flex; flex-direction: column; gap: 8px; padding-top: 4px; }
.need > p:first-child { margin: 0; font-size: 13.5px; color: #c2410c; }
.need textarea, .composer textarea { border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 9px 10px; resize: vertical; }
.b { height: 38px; padding: 0 14px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); align-self: flex-start; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
.lnk { font-size: 13px; color: var(--color-info, #4c8df6); align-self: flex-start; }
.fh { display: flex; justify-content: space-between; align-items: center; }
dl { margin: 0; display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 6px 14px; font-size: 14px; }
dt { color: var(--text-tertiary); }
dd { margin: 0; overflow-wrap: anywhere; white-space: pre-wrap; }
.edit { display: flex; flex-direction: column; gap: 10px; }
.talk { display: flex; flex-direction: column; gap: 10px; }
.sys { margin: 0; font-size: 12.5px; color: var(--text-tertiary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.bub { border-radius: 14px; padding: 10px 12px; background: var(--bubble-user-bg); border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 4px; }
.ev.me .bub { background: color-mix(in srgb, var(--color-info, #4c8df6) 12%, var(--bubble-user-bg)); }
.bub.apr { border-color: color-mix(in srgb, #e0a030 45%, transparent); }
.who { margin: 0; font-size: 12.5px; color: var(--text-secondary); display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.who small { color: var(--text-tertiary); }
.tag { height: 20px; line-height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11.5px; background: var(--chip-bg); color: var(--text-primary); }
.tag.q { background: color-mix(in srgb, #7a5af5 22%, transparent); }
.tag.ai { background: color-mix(in srgb, #14a3a3 24%, transparent); }
.st { font-size: 11.5px; color: var(--text-tertiary); }
.st.pending { color: #e0a030; } .st.approved { color: var(--color-success, #3bb98a); } .st.rejected { color: var(--color-error, #e5484d); }
.tx { margin: 0; font-size: 14.5px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.dec { margin: 0; font-size: 13px; color: var(--text-secondary); }
.ans { margin-top: 6px; padding: 8px 10px; border-radius: 12px; background: var(--cell-bg); border-left: 3px solid var(--hairline); display: flex; flex-direction: column; gap: 3px; }
.ans.ai { border-left-color: #14a3a3; }
.basis { margin: 0; font-size: 12px; color: var(--text-tertiary); }
.route { margin: 4px 0 0; font-size: 12.5px; color: var(--text-tertiary); }
.route.reading { color: #14a3a3; }
.reply { display: flex; gap: 6px; margin-top: 4px; }
.reply input { flex: 1; min-width: 0; border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 8px 10px; }
.err { margin: 0 20px 6px; color: var(--color-error, #e5484d); font-size: 13.5px; }
.loading { padding: 24px; color: var(--text-secondary); }
.composer { border-top: 1px solid var(--hairline); padding: 10px 16px 14px; display: flex; flex-direction: column; gap: 8px; }
.seg { display: inline-flex; align-self: flex-start; padding: 3px; border-radius: 9999px; background: var(--field-bg); gap: 2px; }
.seg button { height: 30px; padding: 0 14px; border-radius: 9999px; font-size: 13.5px; color: var(--text-secondary); }
.seg button.on { background: var(--ink); color: var(--ink-inverse); }
.in { display: flex; gap: 8px; align-items: flex-end; }
.in textarea { flex: 1; min-width: 0; }
.send { height: 40px; padding: 0 16px; border-radius: 20px; background: var(--ink); color: var(--ink-inverse); font-size: 14px; flex: none; }
.send:disabled { opacity: .45; }
@media (max-width: 640px) {
  .drawer { width: 100vw; }
  header { padding: 14px 14px 8px; }
  .body { padding: 10px 14px 12px; }
  .composer { padding: 8px 12px 12px; }
}
</style>
