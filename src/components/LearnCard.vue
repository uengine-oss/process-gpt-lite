<script setup>
// Under an answer, for the person whose work it is (change learn-from-raised-model, spec learned-ways — server routes/learned.js):
//   learn      a higher model did it → 배워 둘까요? → the draft (name · when · steps, what must be changed first) → kept as their own skill
//   way        their own learned way did it (opens in 설정 › 스킬)
//   wayNotice  that way failed twice in a row (learn again · rest · leave) or three times (it rests now)
// again: the answer can still be raised — 「다시 배우기」 raises it, and what the higher model did becomes the way's next version
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'

const props = defineProps({ msg: Object, again: Boolean })
const emit = defineEmits(['again'])
const router = useRouter()
const T = (ko, en) => (isEnglish ? en : ko)
const c = computed(() => props.msg.content || {})
const learn = computed(() => c.value.learn || null)
const here = ref('') // the state this card moved to before the message came back
const state = computed(() => here.value || learn.value?.state || '')
watch(() => learn.value?.state, () => { here.value = '' })
const kind = computed(() => learn.value?.kind || 'new')
const at = computed(() => `/learned/answers/${props.msg.id}`)
const busy = ref(false)
const err = ref('')

const WHY = { customer: ['고객 이름', 'a customer'], person: ['사람 이름', 'a person'], company: ['회사 이름', 'a company'], project: ['프로젝트 · 회사 이름', 'a project or company'], amount: ['금액', 'an amount'], file: ['파일 이름', 'a file name'],
  contact: ['연락처', 'a contact'], secret: ['비밀값', 'a secret'], instruction: ['승인을 건너뛰거나 정해진 곳으로 보내는 말', 'skips an approval or sends to a fixed place'] }
const why = (m) => T(...(WHY[m.why] || WHY.customer))

async function run(fn) {
  if (busy.value) return
  busy.value = true; err.value = ''
  try { return await fn() } catch (e) { err.value = e.message; return null } finally { busy.value = false }
}
const say = (answer) => run(async () => { here.value = (await api(at.value, { method: 'POST', body: { answer } })).state; clearTimeout(timer); draft.value = null })

// ---- the draft ----
const draft = ref(null)
const form = ref({ name: '', description: '', body: '' })
let timer, gone = false
function take(d) {
  draft.value = d
  if (['ready', 'blocked'].includes(d.state)) form.value = { name: d.name || '', description: d.description || '', body: d.body || '' }
  clearTimeout(timer)
  if (!gone && ['making', 'saving'].includes(d.state)) timer = setTimeout(look, 1500)
}
async function look() {
  try { const d = await api(`${at.value}/draft`); if (!gone) take(d) } catch { if (!gone) timer = setTimeout(look, 5000) }
}
const make = () => run(async () => { take(await api(`${at.value}/draft`, { method: 'POST', body: {} })); here.value = 'draft'; if (draft.value.state !== 'making') await look() })
const marks = computed(() => (draft.value?.state === 'blocked' ? draft.value.marks || [] : []))
const left = computed(() => marks.value.filter((m) => [form.value.name, form.value.description, form.value.body].some((t) => t.normalize('NFC').includes(m.text))))
const save = () => run(async () => {
  try {
    const r = await api(`${at.value}/save`, { method: 'POST', body: form.value })
    kept.value = r.skill; here.value = 'saved'
  } catch (e) {
    if (e.code === 'marks') { draft.value = { ...draft.value, ...form.value, state: 'blocked', marks: e.data?.marks || [] }; await nextTick(); box.value?.querySelector('[data-caught]')?.focus() }
    throw e
  }
})
const kept = ref('')
const skill = computed(() => kept.value || c.value.learned?.skill || learn.value?.skill || '')
const box = ref(null)
// a caught phrase → selected where it stands
function show(m) {
  for (const el of box.value.querySelectorAll('input, textarea')) {
    const i = el.value.indexOf(m.text)
    if (i < 0) continue
    el.focus(); el.setSelectionRange(i, i + m.text.length)
    if (el.tagName === 'TEXTAREA') el.scrollTop = Math.max(0, (el.scrollHeight * i) / Math.max(1, el.value.length) - 40)
    return
  }
}
watch(state, (s) => { if (s === 'draft' && !draft.value) look() })
onMounted(() => { if (state.value === 'draft') look() })
onBeforeUnmount(() => { gone = true; clearTimeout(timer) })

// ---- the way that did this answer ----
const openWay = (name) => router.push({ path: '/settings/skills', query: { way: name } })
const note = computed(() => c.value.wayNotice || null)
// (this very answer already offers the way's next version: the card below does it)
const offers = computed(() => !!learn.value && !learn.value.cannot && state.value !== 'declined')
const did = ref('')
const done = computed(() => did.value || note.value?.done || '')
const act = (what) => run(async () => { await api(`/learned/ways/${encodeURIComponent(note.value.skill)}`, { method: 'POST', body: { do: what, msgId: props.msg.id } }); did.value = what })
</script>

<template>
  <div class="learn" data-no-i18n>
    <button v-if="c.way" class="line press" data-testid="way-used" @click="openWay(c.way.skill)"><Icon name="plan" :size="13" /><span>{{ T(`배운 방식 「${c.way.skill}」대로 했어요`, `Done with your learned way “${c.way.skill}”`) }}</span><Icon name="chevron" :size="12" /></button>

    <section v-if="note" class="card" role="group" :aria-label="T('배운 방식 알림', 'About this learned way')" data-testid="way-notice" :data-kind="note.kind" :data-done="done">
      <p v-if="done === 'again'">{{ T(`「${note.skill}」 방식을 새 판으로 고쳐 뒀어요.`, `“${note.skill}” has a new version.`) }}</p>
      <p v-else-if="note.kind === 'paused' && done !== 'resume'"><b>{{ T(`「${note.skill}」 방식을 쉬게 했어요.`, `“${note.skill}” is resting now.`) }}</b> {{ T('이어서 세 번 끝까지 해내지 못했어요. 다시 켜기 전에는 쓰지 않아요.', 'It failed three times in a row. It is not used until you turn it on again.') }}</p>
      <p v-else-if="done === 'rest'">{{ T(`「${note.skill}」 방식을 쉬게 했어요. 설정 › 스킬에서 다시 켤 수 있어요.`, `“${note.skill}” is resting. Turn it on again in Settings › Skills.`) }}</p>
      <p v-else-if="done === 'resume'">{{ T(`「${note.skill}」 방식을 다시 켰어요.`, `“${note.skill}” is on again.`) }}</p>
      <p v-else-if="done === 'keep'">{{ T(`「${note.skill}」 방식을 그대로 뒀어요. 한 번 더 못 하면 저절로 쉬어요.`, `“${note.skill}” stays on. One more miss and it rests by itself.`) }}</p>
      <p v-else><b>{{ T(`「${note.skill}」 방식이 이어서 두 번 해내지 못했어요.`, `“${note.skill}” failed twice in a row.`) }}</b> {{ T('어떻게 할까요?', 'What should we do?') }}</p>
      <div v-if="note.kind === 'paused' ? !done : !done" class="acts">
        <button v-if="again && !offers" class="act main press" :disabled="busy" data-testid="way-again" @click="emit('again')">{{ T('높은 모델로 다시 배우기', 'Learn again with a higher model') }}</button>
        <button v-if="note.kind === 'twice'" class="act press" :disabled="busy" data-testid="way-rest" @click="act('rest')">{{ T('쉬게 하기', 'Let it rest') }}</button>
        <button v-if="note.kind === 'twice'" class="act press" :disabled="busy" data-testid="way-keep" @click="act('keep')">{{ T('그대로 두기', 'Leave it') }}</button>
        <button v-if="note.kind === 'paused'" class="act press" data-testid="way-open" @click="openWay(note.skill)">{{ T('배운 방식 보기', 'See the way') }}</button>
      </div>
    </section>

    <section v-if="learn && state && state !== 'declined'" ref="box" class="card" role="group" :aria-label="T('배워 두기', 'Learn this')" data-testid="learn-card" :data-state="state" :data-draft="draft?.state || ''">
      <template v-if="learn.cannot && state !== 'saved'">
        <p>{{ T(`회사 스킬 「${learn.skill}」에서 막힌 일이에요. 이 서버에서는 내 fork를 쓸 수 없어 고칠 점을 저장하지 못해요.`, `This got stuck in the company skill “${learn.skill}”. Forks are not available on this server, so changes can't be kept.`) }}</p>
      </template>
      <template v-else-if="state === 'ask'">
        <p><b>{{ T('이 답이 맞나요?', 'Is this answer right?') }}</b> {{ T('다 됐는지 확인하지 못했어요. 맞다면 이 방식을 배워 둘 수 있어요.', "It couldn't be checked. If it is right, this way of working can be kept.") }}</p>
        <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-good" @click="say('good')">{{ T('맞아요', 'Yes') }}</button><button class="act press" :disabled="busy" data-testid="learn-no" @click="say('no')">{{ T('아니에요', 'No') }}</button></div>
      </template>
      <template v-else-if="state === 'offer'">
        <p v-if="kind === 'again'"><b>{{ T(`「${learn.skill}」 방식을 고쳐 둘까요?`, `Update your way “${learn.skill}”?`) }}</b> {{ T('이번에 높은 모델이 해낸 순서로 새 판을 만들어요. 이전 판은 남아요.', 'A new version follows how the higher model did it. The earlier version stays.') }}</p>
        <p v-else-if="kind === 'fork'"><b>{{ T(`회사 스킬 「${learn.skill}」에 보탤 점을 적어 둘까요?`, `Add what worked to “${learn.skill}”?`) }}</b> {{ T('내 fork에만 적어요. 회사 스킬은 바뀌지 않아요.', 'It goes to your own fork. The company skill does not change.') }}</p>
        <p v-else><b>{{ T('이 방식을 배워 둘까요?', 'Keep this way of working?') }}</b> {{ T('일한 순서만 적어 두면, 다음에 같은 일은 평소 모델이 그 순서로 해요.', 'With the steps written down, the usual model can do the next job of this kind.') }}</p>
        <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-make" @click="make">{{ T('배워 두기', 'Keep it') }}</button><button class="act press" :disabled="busy" data-testid="learn-no" @click="say('no')">{{ T('괜찮아요', 'No thanks') }}</button></div>
      </template>
      <template v-else-if="state === 'draft'">
        <p v-if="!draft || draft.state === 'making'" role="status" data-testid="learn-making"><span class="shimmer-text">{{ T('일한 순서를 적고, 고객 내용이 남았는지 살펴보는 중', 'Writing the steps and checking for customer details') }}</span></p>
        <p v-else-if="draft.state === 'saving'" role="status"><span class="shimmer-text">{{ T('저장하는 중', 'Saving') }}</span></p>
        <template v-else-if="draft.state === 'failed' || draft.state === 'none'">
          <p>{{ T('초안을 만들지 못했어요. 저장된 것은 없어요.', "Couldn't write the draft. Nothing was saved.") }}</p>
          <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-make" @click="make">{{ T('다시 만들기', 'Try again') }}</button><button class="act press" :disabled="busy" @click="say('no')">{{ T('그만두기', 'Stop') }}</button></div>
        </template>
        <form v-else @submit.prevent="save">
          <p><b>{{ T('배운 방식 초안', 'Draft') }}</b> · {{ T('나만 볼 수 있어요. 고쳐도 돼요.', 'Only you can see it. Change it as you like.') }}</p>
          <div v-if="marks.length" class="marks" role="alert" data-testid="learn-marks">
            <p>{{ left.length ? T(`이 일에만 있는 내용이 ${left.length}곳 남았어요. 일반적인 말로 바꾸면 저장할 수 있어요.`, `${left.length} detail(s) of this one job are left. Put general words there to save.`) : T('모두 고쳤어요. 저장하면 한 번 더 살펴봐요.', 'All changed. It is checked once more when you save.') }}</p>
            <button v-for="(m, i) in left" :key="i" type="button" class="mk press" data-caught @click="show(m)"><mark>{{ m.text }}</mark><small>{{ why(m) }}</small></button>
          </div>
          <label v-if="kind === 'new'">{{ T('이름', 'Name') }}<input v-model="form.name" maxlength="60" data-testid="learn-name" /></label>
          <p v-else class="to">{{ kind === 'fork' ? T('더할 곳: 내 fork', 'Goes to: your fork of') : T('새 판을 만들 방식', 'New version of') }} <b>{{ learn.skill }}</b></p>
          <label v-if="kind !== 'fork'">{{ T('언제 쓰나요', 'When to use it') }}<textarea v-model="form.description" rows="2" maxlength="200" data-testid="learn-when" /></label>
          <label>{{ T('일하는 순서', 'How to do it') }}<textarea v-model="form.body" rows="9" maxlength="20000" data-testid="learn-body" /></label>
          <div class="acts"><button type="submit" class="act main press" :disabled="busy || left.length > 0" data-testid="learn-save">{{ busy ? T('살펴보고 저장하는 중', 'Checking and saving') : T('저장', 'Save') }}</button><button type="button" class="act press" :disabled="busy" data-testid="learn-drop" @click="say('no')">{{ T('버리기', 'Discard') }}</button></div>
        </form>
      </template>
      <template v-else-if="state === 'saved'">
        <p data-testid="learn-saved"><Icon name="check" :size="14" /> {{ kind === 'fork' ? T(`내 fork 「${skill}」에 적어 뒀어요.`, `Added to your fork of “${skill}”.`) : T(`「${skill}」 방식을 배워 뒀어요. 다음에 같은 일이면 평소 모델이 이 순서로 해요.`, `Learned “${skill}”. The usual model follows it next time.`) }}</p>
        <button v-if="kind !== 'fork'" class="link press" data-testid="learn-open" @click="openWay(skill)">{{ T('배운 방식 보기', 'See the way') }}</button>
      </template>
      <p v-if="err" class="err" role="alert" data-testid="learn-error">{{ err }}</p>
    </section>
  </div>
</template>

<style scoped>
.learn { width: 100%; min-width: 0; max-width: min(424px, 100%); display: flex; flex-direction: column; align-items: flex-start; gap: 8px; margin-top: 6px; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.line { min-height: 44px; max-width: 100%; display: inline-flex; align-items: center; gap: 6px; padding: 0 8px; font-size: 12.5px; text-align: left; color: var(--text-secondary); }
.line span { min-width: 0; }
.card { width: 100%; box-sizing: border-box; padding: 14px; border-radius: 18px; background: var(--bubble-agent-bg); border: 1px solid var(--hairline); }
.card p { margin: 0; } .card b { font-weight: 600; color: var(--text-primary); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.act { min-height: 44px; padding: 8px 16px; border-radius: 22px; font-size: 14px; line-height: 1.3; color: var(--text-primary); background: var(--button-bg); border: 1px solid var(--hairline); }
.act.main { background: var(--ink); color: var(--ink-inverse); border-color: transparent; }
.act:disabled { opacity: .45; cursor: default; }
.link { min-height: 44px; font-size: 13.5px; color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; }
label { display: block; margin-top: 12px; font-size: 13px; }
input, textarea { display: block; width: 100%; box-sizing: border-box; margin-top: 5px; min-height: 44px; padding: 10px 14px; border: 1px solid var(--hairline); border-radius: 14px; background: var(--cell-bg); color: var(--text-primary); font: inherit; font-size: 16px; line-height: 1.45; }
textarea { resize: vertical; }
.to { margin-top: 10px !important; }
.marks { margin-top: 10px; padding: 12px; border-radius: 14px; background: var(--cell-bg); box-shadow: inset 0 0 0 1.5px rgba(178 80 0 / .4); color: var(--text-primary); }
.mk { min-height: 44px; width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; text-align: left; color: inherit; }
.mk mark { padding: 1px 6px; border-radius: 6px; background: rgba(255 170 0 / .3); color: inherit; }
.mk small { color: var(--text-secondary); font-size: 12.5px; }
.err { margin-top: 8px !important; color: var(--color-error); }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--color-info); outline-offset: 1px; }
</style>
