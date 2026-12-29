<script setup>
// 「더 높은 모델로」 (change raise-model-and-learn, spec raise-model — server routes/raise.js, src/raise.js): on a turn under way (its card, its
// panel) and under the last answer of a conversation. One press gives the work to the next rung; ▾ opens the ladder (a rung picked, what was
// missing said). It asks only when something leaves the company for the first time in this room, and when something was already done outside.
//   turn: a live turn (src/turnState.js) · msg: an answer (loud: it did not go well — offered, never done by itself)
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { useApp } from '../stores/app.js'
import { isEnglish } from '../i18n/lang.js'
import { narrow } from '../viewport.js'
import { standing, dearer, troubled, toolName } from '../raise.js'

const props = defineProps({ turn: { type: Object, default: null }, msg: { type: Object, default: null } })
const app = useApp()
const router = useRouter()
const T = (ko, en) => (isEnglish ? en : ko)
onMounted(() => { app.loadRaise() })

const threadId = computed(() => props.turn?.threadId || props.msg?.thread_id)
const r = computed(() => props.turn?.raise || null)
const from = computed(() => (props.turn ? r.value?.rung : props.msg?.content?.raise?.rung))
const st = computed(() => standing(app.raise, from.value))
const state = computed(() => (props.turn ? r.value?.state || '' : 'ready'))
const shown = computed(() => !!st.value && (props.turn ? ['ready', 'raising', 'choosing'].includes(state.value) : true))
const trouble = computed(() => (props.msg ? troubled(props.msg.content) : ''))
const why = computed(() => ({
  unchecked: T('결과를 살펴보지 못했어요. 실패했다는 뜻은 아니에요.', "The result could not be checked. That does not mean it failed."),
  missed: T('하지 못한 단계가 있어요.', 'Some steps were not done.'),
  failed: T('끝까지 하지 못했어요.', 'It did not get to the end.'),
}[trouble.value] || ''))
const next = computed(() => st.value?.next || null)
// (the rung after the next may be in the plan when the next is not: the seat's tiers need not follow the ladder)
const spent = computed(() => app.raise?.left === 0)
const nameOf = (key) => st.value?.rungs.find((x) => x.key === key)?.name || ''
function costText(to) {
  const d = dearer(st.value?.now, to)
  if (d.n) return T(`비용 약 ${d.n}배`, `about ${d.n}× the cost`)
  return d.same ? T('비용은 비슷해요', 'similar cost') : T('비용이 더 들어요', 'costs more')
}
const resets = computed(() => (app.raise?.resetsAt ? new Date(app.raise.resetsAt).toLocaleString(isEnglish ? 'en-US' : 'ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''))
const overText = computed(() => T(`오늘 올릴 수 있는 횟수를 다 썼어요. ${resets.value}에 다시 열려요.`, `You've used up today's raises. They come back ${resets.value}.`))

// ---- pressing ----
const busy = ref(false)
const err = ref('')
const sheet = ref('') // '' | pick | external | outward
const pickKey = ref('')
const note = ref('')
const asked = ref({}) // what the open question is about: {to, provider, tools}
const agreed = ref(false)
let idle
async function go({ to = null, choice = null } = {}) {
  if (busy.value) return
  busy.value = true; err.value = ''
  const t = props.turn
  try {
    const res = await api(`/threads/${threadId.value}/raise`, { method: 'POST', body: {
      ...(t ? { turnId: t.turnId, from: from.value, ...(t.msgId ? { saidId: t.msgId } : {}) } : { msgId: props.msg.id }),
      ...(to ? { to } : {}), ...(note.value.trim() ? { note: note.value.trim() } : {}), ...(agreed.value ? { external: true } : {}), ...(choice ? { choice } : {}) } })
    close()
    note.value = ''; agreed.value = false
    if (t) app.followRaise(threadId.value, t.turnId, res?.id)
    app.loadRaise(true)
    // (an answer's: its new card takes this button's place in a moment)
    clearTimeout(idle)
    idle = setTimeout(() => { busy.value = false }, t ? 0 : 6000)
    return
  } catch (e) {
    const d = e.data || {}
    if (e.code === 'external' || e.code === 'outward') {
      asked.value = { to: d.rung || to, provider: d.provider || '', tools: Array.isArray(d.tools) ? d.tools : [], text: e.message }
      open(e.code)
    } else {
      err.value = e.code === 'over' ? overText.value : e.message
      if (['over', 'seat', 'off', 'top', 'rung', 'not_last'].includes(e.code)) app.loadRaise(true)
      if (sheet.value && sheet.value !== 'pick') close()
    }
  }
  busy.value = false
}
onBeforeUnmount(() => clearTimeout(idle))
const agree = () => { agreed.value = true; go({ to: asked.value.to }) }

// a raise of a turn that stopped to show what was already done outside
const choosing = ref(false)
async function choose(choice) {
  if (choosing.value) return
  choosing.value = true
  const t = props.turn, id = r.value?.id
  try {
    await api(`/raise/${id}/choice`, { method: 'POST', body: { choice } })
    app.patchRaise(threadId.value, t.turnId, { state: 'raising', id, to: r.value?.to, chosen: true, ...(choice === 'stay' ? { stay: true } : {}) })
  } catch (e) { err.value = e.message; app.loadTurns(threadId.value) } finally { choosing.value = false }
}

// ---- the ladder and the questions (a card in the middle, a phone's from the bottom) ----
const box = ref(null)
let back = null
function open(what) {
  if (!sheet.value) back = document.activeElement
  err.value = ''
  sheet.value = what
  if (what === 'pick') pickKey.value = (st.value.rungs.slice(st.value.at + 1).find((x) => !x.locked) || (st.value.top ? st.value.now : {})).key || ''
  nextTick(() => { (box.value?.querySelector('[data-first]') || box.value)?.focus() })
}
function close() {
  if (!sheet.value) return
  sheet.value = ''
  agreed.value = false
  if (back?.isConnected) back.focus()
}
function keys(e) {
  if (e.key === 'Escape') { e.stopPropagation(); return close() }
  if (e.key !== 'Tab') return
  const all = [...box.value.querySelectorAll('button:not(:disabled), input:not(:disabled), textarea, a[href]')]
  if (!all.length) return
  const last = all[all.length - 1]
  if (e.shiftKey && (document.activeElement === all[0] || document.activeElement === box.value)) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); all[0].focus() }
}
// (the turn ended or moved on while its sheet was open)
watch(() => [state.value, shown.value], ([s, on]) => { if (props.turn && sheet.value && (s !== 'ready' || !on)) close() })
const again = computed(() => !!st.value?.top) // the highest rung already: once more only with what was missing said
const canGo = computed(() => !!pickKey.value && !busy.value && !spent.value && (!again.value || !!note.value.trim()))
const named = (t) => toolName(t.tool, isEnglish)
// (「다시 배우기」 of the card under it: the same press — components/LearnCard.vue)
defineExpose({ press: () => { if (st.value?.top) open('pick'); else if (!spent.value && next.value && !next.value.locked) go(); else open('pick') } })
const plans = () => { close(); router.push('/settings/usage') }
</script>

<template>
  <div v-if="shown" class="raise" :class="{ live: !!turn, loud: !!trouble }" data-no-i18n data-testid="raise" :data-state="state" :data-from="from">
    <!-- a turn: the raise under way -->
    <p v-if="state === 'raising'" class="going" role="status" data-testid="raise-going"><span class="shimmer-text">{{ r.stay ? T('하던 모델로 이어 하는 중', 'Going on with the same model') : T('더 높은 모델로 올리는 중', 'Raising to a higher model') }}</span><b v-if="!r.stay && nameOf(r.to)"> · {{ nameOf(r.to) }}</b></p>
    <section v-else-if="state === 'choosing'" class="outside" role="group" :aria-label="T('이미 바깥에 한 일', 'Already done outside')" data-testid="raise-choosing">
      <p class="q">{{ T('이미 바깥에 한 일이 있어요. 어떻게 이어 갈까요?', 'Some work was already done outside. How should it go on?') }}</p>
      <ul><li v-for="t in r.tools || []" :key="t.tool" :data-state="t.state"><Icon :name="t.state === 'unknown' ? 'alert' : 'check'" :size="13" /><b>{{ named(t).name }} <i v-if="named(t).detail">{{ named(t).detail }}</i></b><small>{{ t.state === 'unknown' ? T('결과 모름', 'result unknown') : T('끝남', 'done') }}</small></li></ul>
      <div class="acts">
        <button class="act main press" :disabled="choosing" data-testid="raise-keep" @click="choose('keep')">{{ T('한 일은 두고 이어 하기', 'Keep it and go on') }}</button>
        <button class="act press" :disabled="choosing" data-testid="raise-reuse" @click="choose('reuse')">{{ T('이 도구를 다시 쓰게 하기', 'Let it use these tools again') }}</button>
        <button class="act press" :disabled="choosing" data-testid="raise-stay" @click="choose('stay')">{{ T('올리지 않기', "Don't raise") }}</button>
      </div>
    </section>
    <template v-else>
      <p v-if="turn" class="now" data-testid="raise-now">{{ T('지금 등급', 'Level now') }}: <b>{{ st.now.name }}</b></p>
      <p v-if="trouble && !st.top" class="ask" data-testid="raise-ask">{{ why }} <b>{{ T('더 높은 모델로 다시 해 볼까요?', 'Try again with a higher model?') }}</b></p>
      <!-- the top of the ladder -->
      <div v-if="st.top" class="top" data-testid="raise-top">
        <span>{{ turn ? T('가장 높은 모델이 하고 있어요', 'The highest model is on it') : T('가장 높은 모델이 한 답이에요', 'The highest model gave this answer') }}</span>
        <button v-if="!turn" class="link press" data-testid="raise-again" @click="open('pick')">{{ T('아쉬운 점 적어 다시 시키기', 'Say what was missing and ask again') }}</button>
      </div>
      <p v-else-if="spent" class="none" data-testid="raise-over">{{ overText }}</p>
      <div v-else class="split" :class="{ busy }">
        <button v-if="next.locked" class="go locked press" data-testid="raise-locked" @click="plans"><Icon name="lock" :size="14" /><span class="w"><b>{{ T('지금 요금제에 없는 등급', 'Not in your plan') }}</b><small>{{ next.name }} · {{ T('요금제 보기', 'See plans') }}</small></span></button>
        <button v-else class="go press" :disabled="busy" data-testid="raise-go" @click="go()">
          <Icon name="up" :size="15" />
          <span class="w"><b>{{ busy ? T('올리는 중', 'Raising') : trouble ? T('더 높은 모델로 다시', 'Again with a higher model') : T('더 높은 모델로', 'Higher model') }}</b><small>{{ st.now.name }} → {{ next.name }} · {{ costText(next) }}</small></span>
        </button>
        <button class="pick press" :disabled="busy" aria-haspopup="dialog" :aria-expanded="sheet === 'pick'" :aria-label="T('모델 등급 고르기', 'Choose the model level')" data-testid="raise-pick" @click="open('pick')"><Icon name="chevron" :size="14" /></button>
      </div>
    </template>
    <p v-if="err && !sheet" class="err" role="alert" data-testid="raise-error">{{ err }}</p>

    <Teleport to="body">
      <div v-if="sheet" class="rscrim" data-no-i18n data-testid="raise-scrim" @click.self="close">
        <section ref="box" class="rsheet" :class="{ low: narrow }" role="dialog" aria-modal="true" tabindex="-1" aria-labelledby="raise-title" data-testid="raise-sheet" :data-view="sheet" @keydown="keys">
          <template v-if="sheet === 'pick'">
            <h3 id="raise-title">{{ again ? T('무엇이 아쉬웠나요?', 'What was missing?') : T('어느 모델에게 맡길까요?', 'Which model should do it?') }}</h3>
            <div v-if="!again" class="rungs" role="radiogroup" aria-labelledby="raise-title">
              <label v-for="(g, i) in st.rungs" :key="g.key" class="rung" :class="{ on: pickKey === g.key, past: i < st.at, here: i === st.at, locked: g.locked && i > st.at }" :data-testid="`raise-rung-${i}`">
                <input v-model="pickKey" type="radio" name="raise-rung" :value="g.key" :disabled="i <= st.at || g.locked" :data-first="pickKey === g.key ? '' : null" />
                <span class="n">{{ g.name }}<small v-if="g.external && g.provider"> · {{ g.provider }}</small></span>
                <span class="s"><template v-if="i < st.at">{{ T('더 낮은 등급', 'lower') }}</template><template v-else-if="i === st.at">{{ T('지금', 'now') }}</template><template v-else>{{ costText(g) }}<template v-if="g.locked"> · {{ T('요금제에 없음', 'not in your plan') }} <Icon name="lock" :size="12" /></template></template></span>
              </label>
            </div>
            <label class="note"><span v-if="!again">{{ T('무엇이 아쉬웠나요? (안 써도 돼요)', 'What was missing? (optional)') }}</span>
              <textarea v-model="note" rows="3" maxlength="1000" :data-first="again ? '' : null" :aria-label="T('아쉬운 점', 'What was missing')" data-testid="raise-note" /></label>
            <p v-if="spent" class="none">{{ overText }}</p>
            <p v-else-if="app.raise?.left != null" class="left">{{ T(`오늘 ${app.raise.left}번 더 올릴 수 있어요.`, `${app.raise.left} left today.`) }}</p>
            <p v-if="err" class="err" role="alert">{{ err }}</p>
            <div class="acts">
              <button class="act press" @click="close">{{ T('닫기', 'Close') }}</button>
              <button class="act main press" :disabled="!canGo" data-testid="raise-sheet-go" @click="go({ to: again ? null : pickKey })">{{ turn ? T('이 모델로 이어 하기', 'Go on with this model') : T('이 모델로 다시', 'Again with this model') }}</button>
            </div>
          </template>
          <template v-else-if="sheet === 'external'">
            <h3 id="raise-title">{{ T('회사 밖 모델로 보낼까요?', 'Send it outside the company?') }}</h3>
            <p class="say" data-testid="raise-external">{{ asked.text }}</p>
            <p v-if="turn" class="say dim">{{ T('보내지 않으면 하던 일은 그대로 이어져요.', 'If you decline, the work goes on as it is.') }}</p>
            <div class="acts">
              <button class="act press" data-first data-testid="raise-external-no" @click="close">{{ T('보내지 않기', "Don't send") }}</button>
              <button class="act main press" :disabled="busy" data-testid="raise-external-yes" @click="agree">{{ T('보내고 올리기', 'Send and raise') }}</button>
            </div>
          </template>
          <template v-else>
            <h3 id="raise-title">{{ T('이미 바깥에 한 일이 있어요', 'Some work was already done outside') }}</h3>
            <ul class="did"><li v-for="t in asked.tools" :key="t.tool" :data-state="t.state"><Icon :name="t.state === 'unknown' ? 'alert' : 'check'" :size="13" /><b>{{ named(t).name }} <i v-if="named(t).detail">{{ named(t).detail }}</i></b><small>{{ t.state === 'unknown' ? T('결과 모름', 'result unknown') : T('끝남', 'done') }}</small></li></ul>
            <p class="say dim">{{ T('「한 일은 두고」를 고르면 다음 모델은 이 도구를 쓸 수 없어 같은 일이 두 번 되지 않아요.', 'With “Keep it”, the next model cannot use these tools, so nothing is done twice.') }}</p>
            <div class="acts tall">
              <button class="act main press" data-first :disabled="busy" data-testid="raise-ask-keep" @click="go({ to: asked.to, choice: 'keep' })">{{ T('한 일은 두고 이어 하기', 'Keep it and go on') }}</button>
              <button class="act press" :disabled="busy" data-testid="raise-ask-reuse" @click="go({ to: asked.to, choice: 'reuse' })">{{ T('이 도구를 다시 쓰게 하기', 'Let it use these tools again') }}</button>
              <button class="act press" data-testid="raise-ask-stay" @click="close">{{ T('올리지 않기', "Don't raise") }}</button>
            </div>
          </template>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.raise { min-width: 0; max-width: min(424px, 100%); font-size: 13px; line-height: 1.45; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.raise p { margin: 0; }
.raise.live { margin-top: 10px; }
.raise.loud { width: 100%; box-sizing: border-box; margin-top: 8px; padding: 12px 14px; border-radius: 18px; background: var(--bubble-agent-bg); border: 1px solid var(--hairline); }
.now b { font-weight: 600; color: var(--text-primary); }
.ask { margin-bottom: 10px !important; font-size: 13.5px; }
.ask b { font-weight: 600; color: var(--text-primary); }
.split { display: inline-flex; max-width: 100%; border-radius: 16px; border: 1px solid var(--hairline); background: var(--button-bg); overflow: hidden; }
.live .split { margin-top: 6px; }
.go, .pick { min-height: 44px; display: flex; align-items: center; color: var(--text-primary); }
.go { min-width: 0; gap: 8px; padding: 5px 12px; text-align: left; }
.go .w { min-width: 0; display: flex; flex-direction: column; }
.go b { font-size: 13.5px; font-weight: 600; line-height: 1.3; }
.go small { font-size: 12px; line-height: 1.35; color: var(--text-secondary); }
.pick { flex: none; width: 44px; justify-content: center; border-left: 1px solid var(--hairline); }
.pick :deep(svg) { rotate: 90deg; }
.loud .split { background: var(--ink); border-color: transparent; }
.loud .go, .loud .pick { color: var(--ink-inverse); }
.loud .go small { color: inherit; opacity: .8; }
.loud .pick { border-left-color: color-mix(in srgb, var(--ink-inverse) 25%, transparent); }
.split.busy { opacity: .65; }
.go:focus-visible, .pick:focus-visible, .act:focus-visible, .link:focus-visible { outline: 2px solid var(--color-info); outline-offset: -2px; }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; }
.link { min-height: 44px; padding: 0 4px; font-size: 13px; color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; }
.none { padding: 6px 0; }
.err { margin-top: 6px !important; color: var(--color-error); }
.going { padding: 10px 0 4px; font-size: 13.5px; }
.going b { font-weight: 600; color: var(--text-primary); }
.outside { padding: 12px; border-radius: 16px; background: var(--cell-bg); box-shadow: inset 0 0 0 1.5px rgba(178 80 0 / .4); }
.outside .q { font-size: 14px; font-weight: 600; color: var(--text-primary); }
ul { list-style: none; margin: 8px 0 10px; padding: 0; display: flex; flex-direction: column; gap: 6px; }
li { display: flex; align-items: baseline; gap: 7px; color: var(--text-primary); overflow-wrap: anywhere; }
li b { font-weight: 500; }
li b i { font-style: normal; font-weight: 400; font-size: 12px; color: var(--text-secondary); margin-left: 4px; }
li small { color: var(--text-secondary); font-size: 12px; white-space: nowrap; }
li[data-state="unknown"] :deep(svg) { color: var(--color-attention); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.act { min-height: 44px; padding: 8px 16px; border-radius: 22px; font-size: 14px; line-height: 1.3; color: var(--text-primary); background: var(--button-bg); border: 1px solid var(--hairline); }
.act.main { background: var(--ink); color: var(--ink-inverse); border-color: transparent; }
.act:disabled { opacity: .45; cursor: default; }
.outside .act { flex: 1 1 auto; }

.rscrim { position: fixed; inset: 0; z-index: 120; display: grid; place-items: center; padding: 16px; background: rgba(0 0 0 / .36); animation: fade-in .2s both; }
.rsheet { width: min(420px, 100%); max-height: min(85dvh, 720px); overflow: auto; box-sizing: border-box; padding: 20px; border-radius: 24px; border: 1px solid var(--hairline); background: var(--regular-solid-bg);
  color: var(--text-primary); font-size: 14px; line-height: 1.5; word-break: keep-all; overflow-wrap: anywhere; box-shadow: var(--shadow-card); outline: 0; animation: pop-in .25s var(--spring) both; }
.rscrim:has(.low) { place-items: end stretch; padding: 0; }
.rsheet.low { width: 100%; border-radius: 24px 24px 0 0; border-width: 1px 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px)); }
h3 { margin: 0 0 12px; font-size: 17px; font-weight: 600; line-height: 1.35; }
.rungs { display: flex; flex-direction: column; gap: 6px; }
.rung { min-height: 44px; box-sizing: border-box; display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 14px; background: var(--cell-bg); cursor: pointer; }
.rung.on { box-shadow: inset 0 0 0 2px var(--ink); }
.rung.past, .rung.locked, .rung.here { cursor: default; }
.rung.past, .rung.locked { color: var(--text-secondary); }
.rung input { flex: none; width: 18px; height: 18px; margin: 0; accent-color: var(--ink); }
.rung .n { flex: 1; min-width: 0; font-weight: 500; }
.rung .n small { font-weight: 400; color: var(--text-secondary); }
.rung .s { flex: none; max-width: 55%; font-size: 12.5px; color: var(--text-secondary); text-align: right; }
.note { display: block; margin-top: 14px; }
.note span { display: block; margin-bottom: 6px; font-size: 13px; color: var(--text-secondary); }
.note textarea { width: 100%; box-sizing: border-box; resize: vertical; min-height: 76px; padding: 10px 14px; border: 1px solid var(--hairline); border-radius: 14px; background: var(--cell-bg); color: inherit; font: inherit; font-size: 16px; }
.left { margin: 10px 0 0; font-size: 12.5px; color: var(--text-secondary); }
.rsheet .none, .rsheet .err { margin: 10px 0 0; }
.say { margin: 0 0 8px; }
.dim { color: var(--text-secondary); font-size: 13px; }
.rsheet .acts { margin-top: 16px; justify-content: flex-end; }
.rsheet .acts.tall { flex-direction: column; align-items: stretch; }
</style>
