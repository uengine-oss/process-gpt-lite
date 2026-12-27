<script setup>
// Under an answer, for the person whose work it is (change learn-from-raised-model, spec learned-ways — server routes/learned.js):
//   learn      a higher model did it → 배워 둘까요? → what becomes of it (added to a way · a new one · nothing, and why), its text and how the earlier
//              cases did with it → kept as their own skill
//   way        their own learned way did it (opens in 설정 › 스킬)
//   wayNotice  that way failed twice in a row (learn again · rest · leave) or three times (it rests now) · two ways go together (link)
// again: the answer can still be raised — 「다시 배우기」 raises it, and what the higher model did becomes the way's next version
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'
import { useApp } from '../stores/app.js'

const props = defineProps({ msg: Object, again: Boolean })
const emit = defineEmits(['again'])
const router = useRouter()
const app = useApp()
const T = (ko, en) => (isEnglish ? en : ko)
const c = computed(() => props.msg.content || {})
const learn = computed(() => c.value.learn || null)
const here = ref('') // the state this card moved to before the message came back
const state = computed(() => here.value || learn.value?.state || '')
watch(() => learn.value?.state, () => { here.value = '' })
const kind = computed(() => draft.value?.kind || c.value.learned?.kind || learn.value?.kind || 'new')
// (the company turned learning off after this answer: nothing is asked any more. A draft already made stays to be read)
const off = computed(() => !!app.raise && !app.raise.unread && !app.raise.learn)
const at = computed(() => `/learned/answers/${props.msg.id}`)
const busy = ref(false)
const err = ref('')

const WHY = { customer: ['고객 이름', 'a customer'], person: ['사람 이름', 'a person'], company: ['회사 이름', 'a company'], project: ['프로젝트 · 회사 이름', 'a project or company'], amount: ['금액', 'an amount'], file: ['파일 이름', 'a file name'],
  contact: ['연락처', 'a contact'], secret: ['비밀 정보', 'a secret'], instruction: ['승인 없이 하거나 정해진 곳으로 보내라는 말', 'skips an approval or sends to a fixed place'] }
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
  if (d.state === 'saved') { kept.value = d.skill; here.value = 'saved' }
  if (d.doing?.text) err.value = d.doing.text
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
    if (r.state === 'saving') { draft.value = { ...draft.value, state: 'saving' }; timer = setTimeout(look, 1500); return }
    kept.value = r.skill; here.value = 'saved'
  } catch (e) {
    if (e.code === 'marks') { draft.value = { ...draft.value, ...form.value, state: 'blocked', marks: e.data?.marks || [] }; await nextTick(); box.value?.querySelector('[data-caught]')?.focus() }
    if (e.code === 'broken') draft.value = { ...draft.value, ...form.value, checked: { ...draft.value.checked, broken: e.data?.broken || [] } }
    if (e.code === 'moved') draft.value = { ...draft.value, state: 'failed' }
    throw e
  }
})
// what is going on while the draft is made or a changed text is tested
const doing = computed(() => {
  const d = draft.value?.doing
  return { case: T('이번 일을 사례로 적는 중…', 'Writing this job down as a case'), decide: T('배운 방식·스킬·습관·프로세스 살펴보는 중…', 'Comparing it with your skills, habits and processes'), write: T('이전 사례도 살펴 순서 쓰는 중…', 'Writing the steps from all the cases'),
    again: T('전에 되던 일이 안 돼 다시 쓰는 중…', 'Rewriting: an earlier case did not hold'), check: T(`사례마다 되는지 확인 중… ${d?.n || 0}/${d?.of || 0}`, `Checking each case ${d?.n || 0}/${d?.of || 0}`) }[d?.step] || T('시작하는 중…', 'Starting')
})
const target = computed(() => draft.value?.skill || draft.value?.name || learn.value?.skill || '')
const tested = computed(() => {
  const k = draft.value?.checked
  if (!k || marks.value.length || k.broken?.length) return ''
  if (!k.cases) return T('이번 일 하나에서 배운 방식이에요. 앞으로 글을 고칠 때마다 이번 일도 여전히 되는지 확인해요.', 'This is its first case. From now on, every change is checked against it.')
  return T(`이전 사례 ${k.cases}건이 새 순서로도 되는지 확인했어요${k.hidden ? `(그중 ${k.hidden}건은 글을 쓸 때 미리 보여 주지 않은 사례예요)` : ''}. 실제로 일을 해 본 것은 아니고, 이 순서대로 어떻게 할지 따져 봤어요.`, `${k.cases} earlier case(s) still hold with the new text${k.hidden ? ` (${k.hidden} of them never shown to the writer)` : ''}. Only the steps were checked; nothing was run.`)
})
const broken = computed(() => draft.value?.checked?.broken || [])
const BROKEN = { worse: ['전에 배운 일에 필요한데 빠졌어요', 'Lost from an earlier case'], fresh: ['이번 일에 필요한데 빠졌어요', 'Missing for this job'], open: ['이 일에 맞지 않는 방식을 고르게 돼요', 'This request would open the wrong way'] }
// nothing was kept: why
const noted = computed(() => {
  const l = learn.value || {}, to = l.to?.[0], n = to?.name || ''
  const at = { skill: T('회사 스킬', 'the company skill'), way: T('배운 방식', 'your way'), habit: T('개인 습관', 'your habit'), process: T('회사 프로세스', 'the company process') }[to?.type]
  return { enough: T(`「${n}」 방식으로 이미 할 수 있는 일이라 글은 바꾸지 않았어요. 이번 일은 나중에 글을 고칠 때 확인할 사례로만 남겼어요.`, `“${n}” already covers this. Its text stays the same; this job is kept as a case to check with.`),
    none: to ? T(`${at} 「${n}」에 이미 있어 따로 만들지 않았어요.`, `Already in ${at} “${n}”, so nothing new was made.`) : T('한 번뿐인 일로 보여 배운 방식을 만들지 않았어요. 나중에 비슷한 일을 또 배우면 이번 사례도 함께 살펴봐요.', 'It did not look like something to reuse. If the same job comes again, this case is read with it.'),
    broken: T('이번 일에 맞게 고치면 전에 되던 일이 안 돼서 배운 방식은 바꾸지 않았어요. 이번 일은 사례로만 남겼어요.', 'A change would have broken something that worked, so nothing was changed. This job is kept as a case only.'),
    link: T('두 방식에는 문제가 없지만, 언제 어느 방식을 쓸지 정해져 있지 않아 막혔어요. 나중에 방식 선택 안내를 제안할 수 있어요.', 'Both ways are fine; what is missing is which to use when. A guide for the two may be suggested later.'),
    full: T('쓸 수 있는 배운 방식 수가 다 차서 새로 만들지 못했어요. 설정 › 스킬에서 쓰지 않는 방식을 쉬게 해 주세요.', 'You have as many ways as can be in use. Let one rest in Settings › Skills.'),
    over: T('한 번 배울 때 모델에 맡길 수 있는 횟수를 다 써서 멈췄어요. 바뀐 것은 없어요.', 'It stopped at the limit for one learning. Nothing was changed.'),
    no_fork: T(`회사 스킬 「${n}」에 더할 내용인데, 지금 사용하는 환경에서는 내 fork를 만들 수 없어 저장하지 않았어요.`, `This belongs in the company skill “${n}”, but forks are not available on this server.`) }[l.why] || T('저장한 것은 없어요.', 'Nothing was kept.')
})
const FAILED = computed(() => (draft.value?.doing?.why === 'case' ? T('고객 이름 같은 정보를 빼고는 이번 일을 적을 수 없어 멈췄어요. 저장된 것은 없어요.', "This job couldn't be written down without customer details. Nothing was saved.") : T('초안을 만들지 못했어요. 저장된 것은 없어요.', "Couldn't write the draft. Nothing was saved.")))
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
const openWay = (name, link = null) => router.push({ path: '/settings/skills', query: { way: name, ...(link ? { link } : {}) } })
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

    <section v-if="note" class="card" role="group" :aria-label="T('배운 방식 안내', 'About this learned way')" data-testid="way-notice" :data-kind="note.kind" :data-done="done">
      <template v-if="note.kind === 'link'">
        <p><b>{{ T(`「${note.skill}」 · 「${note.with}」 두 방식을 함께 쓴 일이 있어요.`, `“${note.skill}” and “${note.with}” have been used together.`) }}</b> {{ T('두 방식 중 언제 무엇을 쓸지 정하는 ‘방식 선택 안내’ 초안을 살펴보세요. 아직 저장하지 않았어요.', 'A guide for which to use when is ready to look at.') }}</p>
        <div class="acts"><button class="act main press" data-testid="link-open" @click="openWay(note.skill, note.link)">{{ T('제안 보기', 'See it') }}</button></div>
      </template>
      <p v-else-if="done === 'again'">{{ T(`「${note.skill}」 방식을 고쳐 새 버전으로 저장했어요.`, `“${note.skill}” has a new version.`) }}</p>
      <p v-else-if="note.kind === 'paused' && done !== 'resume'"><b>{{ T(`「${note.skill}」 방식을 자동으로 쉬게 했어요. 지운 것은 아니에요.`, `“${note.skill}” is resting now.`) }}</b> {{ T('이 방식으로 한 일이 세 번 연속 실패했어요. 직접 다시 켤 때까지 쓰지 않아요.', 'It failed three times in a row. It is not used until you turn it on again.') }}</p>
      <p v-else-if="done === 'rest'">{{ T(`「${note.skill}」 방식을 쉬게 했어요. 설정 › 스킬에서 다시 켤 수 있어요.`, `“${note.skill}” is resting. Turn it on again in Settings › Skills.`) }}</p>
      <p v-else-if="done === 'resume'">{{ T(`「${note.skill}」 방식을 다시 켰어요.`, `“${note.skill}” is on again.`) }}</p>
      <p v-else-if="done === 'keep'">{{ T(`「${note.skill}」 방식을 계속 써요. 한 번 더 실패하면 자동으로 쉬게 해요.`, `“${note.skill}” stays on. One more miss and it rests by itself.`) }}</p>
      <p v-else><b>{{ T(`「${note.skill}」 방식으로 한 일이 두 번 연속 실패했어요.`, `“${note.skill}” failed twice in a row.`) }}</b> {{ T('어떻게 할까요?', 'What should we do?') }}</p>
      <div v-if="note.kind !== 'link' && !done" class="acts">
        <button v-if="again && !offers" class="act main press" :disabled="busy" data-testid="way-again" @click="emit('again')">{{ T('더 높은 모델로 다시 배우기', 'Learn again with a higher model') }}</button>
        <button v-if="note.kind === 'twice'" class="act press" :disabled="busy" data-testid="way-rest" @click="act('rest')">{{ T('쉬게 하기', 'Let it rest') }}</button>
        <button v-if="note.kind === 'twice'" class="act press" :disabled="busy" data-testid="way-keep" @click="act('keep')">{{ T('그대로 두기', 'Leave it') }}</button>
        <button v-if="note.kind === 'paused'" class="act press" data-testid="way-open" @click="openWay(note.skill)">{{ T('배운 방식 보기', 'See the way') }}</button>
      </div>
    </section>

    <section v-if="learn && state && state !== 'declined' && !(off && ['ask', 'offer'].includes(state))" ref="box" class="card" role="group" :aria-label="T('배워 두기', 'Learn this')" data-testid="learn-card" :data-state="state" :data-draft="draft?.state || ''">
      <template v-if="learn.cannot && state !== 'saved'">
        <p>{{ T(`회사 스킬 「${learn.skill}」에서 막힌 일이에요. 지금 사용하는 환경에서는 내 fork를 만들 수 없어 고칠 점을 저장하지 못해요.`, `This got stuck in the company skill “${learn.skill}”. Forks are not available on this server, so changes can't be kept.`) }}</p>
      </template>
      <template v-else-if="state === 'ask'">
        <p><b>{{ T('이 답이 맞나요?', 'Is this answer right?') }}</b> {{ T('다 됐는지 확인하지 못했어요. 맞다면 이 방식을 배워 둘 수 있어요.', "It couldn't be checked. If it is right, this way of working can be kept.") }}</p>
        <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-good" @click="say('good')">{{ T('맞아요', 'Yes') }}</button><button class="act press" :disabled="busy" data-testid="learn-no" @click="say('no')">{{ T('아니에요', 'No') }}</button></div>
      </template>
      <template v-else-if="state === 'offer'">
        <p v-if="kind === 'again'"><b>{{ T(`「${learn.skill}」 방식을 고쳐 둘까요?`, `Update your way “${learn.skill}”?`) }}</b> {{ T('이전 사례가 모두 새 순서로도 되는지 확인한 뒤에만 새 버전을 만들어요. 이전 버전은 남아요.', 'A new version is made only if every earlier case still holds. The earlier version stays.') }}</p>
        <p v-else-if="kind === 'fork'"><b>{{ T(`회사 스킬 「${learn.skill}」에 더할 점을 내 fork에 적어 둘까요?`, `Add what worked to “${learn.skill}”?`) }}</b> {{ T('나만 다르게 쓰는 내 fork에만 적어요. 회사 스킬은 바뀌지 않아요.', 'It goes to your own fork. The company skill does not change.') }}</p>
        <p v-else><b>{{ T('이 방식을 배워 둘까요?', 'Keep this way of working?') }}</b> {{ T('이미 있는 방식에 더할지, 새로 만들지 먼저 살펴봐요. 만들지 않을 수도 있어요. 저장 전에 내용을 보여 드려요.', 'First it is compared with what you have: added there, or made new. You see it before it is saved.') }}</p>
        <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-make" @click="make">{{ T('배워 두기', 'Keep it') }}</button><button class="act press" :disabled="busy" data-testid="learn-no" @click="say('no')">{{ T('배우지 않기', 'No thanks') }}</button></div>
      </template>
      <template v-else-if="state === 'draft'">
        <p v-if="!draft || draft.state === 'making'" role="status" data-testid="learn-making"><span class="shimmer-text">{{ doing }}</span></p>
        <p v-else-if="draft.state === 'saving'" role="status"><span class="shimmer-text">{{ draft.doing?.step ? doing : T('저장 중…', 'Saving') }}</span></p>
        <template v-else-if="draft.state === 'failed' || draft.state === 'none'">
          <p>{{ FAILED }}</p>
          <div class="acts"><button class="act main press" :disabled="busy" data-testid="learn-make" @click="make">{{ T('다시 만들기', 'Try again') }}</button><button class="act press" :disabled="busy" @click="say('no')">{{ T('그만두기', 'Stop') }}</button></div>
        </template>
        <form v-else @submit.prevent="save">
          <p data-testid="learn-what" :data-kind="kind"><b>{{ kind === 'again' ? T(`「${target}」 방식에 더할 내용이에요`, `Added to your way “${target}”`) : kind === 'fork' ? T(`회사 스킬 「${target}」 그대로, 내 fork에 더해요`, `Added to your fork of “${target}”`) : draft.decided?.split ? T(`「${draft.decided.split.from}」 방식은 그대로 두고 새 방식을 만들어요`, `A new way, apart from “${draft.decided.split.from}”`) : T('비슷한 방식이 없어 새로 만들어요', 'A new way') }}</b> · {{ T('이 초안은 나만 볼 수 있어요. 저장 전에 직접 고칠 수 있어요.', 'Only you can see it. Change it as you like.') }}</p>
          <p v-if="draft.decided?.why" class="note">{{ draft.decided.why }}</p>
          <p v-if="tested" class="note" data-testid="learn-tested">{{ tested }}</p>
          <p v-if="draft.decided?.unseen" class="note">{{ T(`회사 스킬과 프로세스가 많아 ${draft.decided.unseen}개는 살펴보지 못했어요.`, `${draft.decided.unseen} company skills and processes were too many to look at.`) }}</p>
          <div v-if="broken.length" class="marks" role="alert" data-testid="learn-broken">
            <p>{{ T('고친 글로는 안 되는 일이 있어 저장하지 않았어요. 아래 목록을 보고 다시 고쳐 주세요.', 'Not saved: something does not hold with the changed text.') }}</p>
            <ul><li v-for="(b, i) in broken" :key="i"><b>{{ T(...(BROKEN[b.kind] || BROKEN.worse)) }}</b> {{ b.texts.join(' · ') }}</li></ul>
          </div>
          <div v-if="marks.length" class="marks" role="alert" data-testid="learn-marks">
            <p>{{ left.length ? T(`고객 이름이나 금액처럼 이번 일에만 해당하는 내용이 ${left.length}곳 남았어요. 다른 일에도 쓸 수 있는 말로 바꿔야 저장할 수 있어요.`, `${left.length} detail(s) of this one job are left. Put general words there to save.`) : T('표시된 곳을 모두 고쳤어요. 저장을 누르면 한 번 더 확인해요.', 'All changed. It is checked once more when you save.') }}</p>
            <button v-for="(m, i) in left" :key="i" type="button" class="mk press" data-caught @click="show(m)"><mark>{{ m.text }}</mark><small>{{ why(m) }}</small></button>
          </div>
          <label v-if="kind === 'new'">{{ T('이름', 'Name') }}<input v-model="form.name" maxlength="60" data-testid="learn-name" /></label>
          <label v-if="kind !== 'fork'">{{ T('언제 쓰나', 'When to use it') }}<textarea v-model="form.description" rows="2" maxlength="200" data-testid="learn-when" /></label>
          <label>{{ T('일하는 순서', 'How to do it') }}<textarea v-model="form.body" rows="9" maxlength="20000" data-testid="learn-body" /></label>
          <div class="acts"><button type="submit" class="act main press" :disabled="busy || left.length > 0" data-testid="learn-save">{{ busy ? T('확인하고 저장하는 중…', 'Checking and saving') : T('저장', 'Save') }}</button><button type="button" class="act press" :disabled="busy" data-testid="learn-drop" @click="say('no')">{{ T('버리기', 'Discard') }}</button></div>
        </form>
      </template>
      <template v-else-if="state === 'saved'">
        <p data-testid="learn-saved"><Icon name="check" :size="14" /> {{ kind === 'fork' ? T(`내 fork 「${skill}」에 더해 뒀어요.`, `Added to your fork of “${skill}”.`) : T(`「${skill}」 방식을 배워 뒀어요. 다음에 같은 종류의 일을 시키면 평소 쓰는 모델이 이 순서대로 해요.`, `Learned “${skill}”. The usual model follows it next time.`) }}</p>
        <button v-if="kind !== 'fork'" class="link press" data-testid="learn-open" @click="openWay(skill)">{{ T('배운 방식 보기', 'See the way') }}</button>
      </template>
      <template v-else-if="state === 'noted'">
        <p data-testid="learn-noted" :data-why="learn.why">{{ noted }}</p>
        <button v-if="learn.why === 'enough'" class="link press" @click="openWay(learn.to[0].skill)">{{ T('배운 방식 보기', 'See the way') }}</button>
      </template>
      <p v-if="err && !broken.length" class="err" role="alert" data-testid="learn-error">{{ err }}</p>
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
.note { margin-top: 6px !important; font-size: 13px; }
.marks ul { margin: 8px 0 0; padding-left: 18px; } .marks li { margin: 4px 0; }
.marks { margin-top: 10px; padding: 12px; border-radius: 14px; background: var(--cell-bg); box-shadow: inset 0 0 0 1.5px rgba(178 80 0 / .4); color: var(--text-primary); }
.mk { min-height: 44px; width: 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; text-align: left; color: inherit; }
.mk mark { padding: 1px 6px; border-radius: 6px; background: rgba(255 170 0 / .3); color: inherit; }
.mk small { color: var(--text-secondary); font-size: 12.5px; }
.err { margin-top: 8px !important; color: var(--color-error); }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 2px solid var(--color-info); outline-offset: 1px; }
</style>
