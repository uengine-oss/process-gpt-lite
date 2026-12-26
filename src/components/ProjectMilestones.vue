<script setup>
// 프로젝트 마일스톤(2026-12-06 요청 · change project-milestones — 「마일스톤이라고 해서 그 해당 날짜가 이렇게 딱딱딱 같이 표시 될 필요가 있어.
// 프로젝트 원칙, 사람, 산출물 이렇게 나오는 그쪽 패널에」; server lib/projectMilestones.js, spec openspec/specs/project-room 「프로젝트 마일스톤」):
// the project's key dates and deadlines, in date order — the AI reads them from the room's conversation and the mail the project was started
// from, and the person changes them by words in the room or here. A row: its day 「12. 18.(금)」 (a span's last day under it), what it is for,
// 「마감」 for a deadline, and where it stands — 오늘 · 진행 중 · 내일 · D-3 (soon: within soonDays, lit) · later ones plain · past ones faded and
// folded under 「지난 일정 N개」. Pressed: the row opens under itself (2026-12-07 change milestone-end-date-edit — 「일정 바꿀 수 있나 … 변경은
// 없구나 … 아무나 막 변경하면 안되기 때문에」 · 「완료 날짜를 입력을 할 수가 없고」): its name, first and last day to change, 「지우기」, and
// 「말한 곳 보기」 (that message in the room — ?m=, or the mail's sheet) — for whoever may change it (the owner: any item; someone in the
// project: what they added). Anyone else sees who may change it and 「고쳐 달라고 말하기」 (the composer, addressed to the owner).
// Anyone in the project adds one (「+ 더하기」: the first day, a last day if it lasts several, what it is for) or takes out one they may
// change (✕ — 「되돌리기」 for a few seconds); every change on the panel also leaves its chip in the room (「되돌리기」 · 「마일스톤 보기」).
// Where it is: between the principles and the people — the right column's list (ArtifactList.vue, place 'list') or the pile's box by the
// composer (ArtifactStack.vue, place 'pile').
// Its head folds it (2026-12-08 change project-panel-files-room — 「이 산출물 패널 보면 이게 너무 좁아 … 이런 걸 좀 접을 수 있게」): folded, one
// row — 「마일스톤 2」 and the next date (「12. 18.(금) D-10」); pressed again, open. What the person chose is kept in this browser
// (src/panelFolds.js); a short page folds it for the files' room in the list unless the person opened it.
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { isEnglish } from '../i18n/lang.js'
import { dayParts, dayLabel, endLabel, statusOf, badgeOf, shownRows, localDay } from '../milestones.js'
import { foldedOf } from '../panelFolds.js'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
// go: a row was pressed (the pile's box puts itself away — the room or the mail comes up)
const emit = defineEmits(['go'])
const app = useApp()
const router = useRouter()
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))
const data = ref(null)
const err = ref('')
const el = ref(null)
let retry = null
let tries = 0

async function load() {
  const at = id.value
  clearTimeout(retry)
  if (!at) { data.value = null; return }
  const r = await app.projectMilestones(at).catch(() => null)
  if (id.value !== at) return
  data.value = r
  // (filled now in the background: the room hears projectMilestones when they are there — a fill that failed says nothing, so ask again a
  // few times)
  if (r?.filling && tries < 3) { tries += 1; retry = setTimeout(load, 15000) }
}
watch(() => [id.value, app.milestonesTick[id.value] || 0], load, { immediate: true })
watch(id, () => { tries = 0; open.value = false; adding.value = false; editing.value = null; undo.value = null; err.value = '' })
onBeforeUnmount(() => { clearTimeout(retry); clearTimeout(undoTimer) })

const items = computed(() => data.value?.items || [])
const today = computed(() => data.value?.today || localDay())
const soon = computed(() => data.value?.soonDays ?? 7)
// the owner (any item, the mail an item came from); anyone in the project adds; a row: whether this person may change it (the server says)
const mine = computed(() => !!data.value?.mine)
const canAdd = computed(() => !!data.value?.canAdd)
// (why no one may change them now — the project's company is not decided: read only, with the server's words)
const blocked = computed(() => data.value?.blocked || '')
const canChange = (it) => !!it?.editable
const en = isEnglish
// the folded list: the past ones counted away, the next few in date order; open — all
const open = ref(false)
const view = computed(() => shownRows(items.value, { today: today.value, soonDays: soon.value, open: open.value }))
// (open, and there is something it would fold: 「접기」)
const foldable = computed(() => { const f = shownRows(items.value, { today: today.value, soonDays: soon.value }); return f.past + f.more > 0 })
const label = (it) => dayParts(it.date, { today: today.value, en })
// folded to its head (the person's choice, else the files' room in the list, else open): the next date in the head
const folded = computed(() => foldedOf('milestones', { chosen: app.panelFolds.chosen, auto: props.place === 'list' ? app.panelAuto : [] }))
const toggleFold = () => app.setPanelFold('milestones', !folded.value)
const bodyId = computed(() => `pms-body-${props.place}-${id.value || ''}`)
const next = computed(() => shownRows(items.value.filter(it => !it.done), { today: today.value, soonDays: soon.value }).rows[0] || null)
const summary = computed(() => (next.value ? `${dayLabel(next.value.date, { today: today.value, en })} ${badgeOf(next.value, today.value, soon.value, en)}` : ''))
const endOf = (it) => endLabel(it, { today: today.value, en })
const status = (it) => it.done ? 'done' : statusOf(it, today.value, soon.value).status
const badge = (it) => badgeOf(it, today.value, soon.value, en)
const whereText = (it) => (it.from?.mail ? '받은 메일에서' : it.from?.messageId ? '대화에서' : it.by === 'person' ? '직접 넣은 날짜' : '')
const canGo = (it) => !!(it.from?.messageId || (it.from?.mail && mine.value))
// who put it there, for someone who may not change it: 「서하린 님이 넣은 날짜예요」 · 「AI 가 대화에서 찾은 날짜예요」
const madeBy = (it) => (it.maker?.name ? (en ? `${it.maker.name} added this date.` : `${it.maker.name} 님이 넣은 날짜예요.`)
  : it.by === 'person' ? (en ? 'The owner set this date.' : '주인이 정한 날짜예요.') : it.from?.mail ? (en ? 'The AI found this date in the mail.' : 'AI 가 받은 메일에서 찾은 날짜예요.')
    : en ? 'The AI found this date in the conversation.' : 'AI 가 대화에서 찾은 날짜예요.')

// pressed: where it was said — the message in the room (brought to the middle and lit: ChatColumn.vue ?m=), or the mail's sheet
async function go(it) {
  if (it.from?.messageId) {
    emit('go')
    const to = `/projects/${id.value}`
    const now = router.currentRoute.value
    // (the same message again: the link is taken away first, so it is brought up once more)
    if (now.path === to && now.query.m === it.from.messageId) await router.replace({ path: to, query: {} })
    await router.push({ path: to, query: { m: it.from.messageId } })
  } else if (it.from?.mail && mine.value) {
    emit('go')
    await app.openMailCard({ actionId: it.from.mail }, 'chat').catch((e) => { err.value = e.message || '메일을 열지 못했어요' })
  }
}

// 「+ 더하기」: the first day, the last day when it lasts several (optional — 「21일에서 23일까지」), what it is for (pinned — the AI never
// moves it by itself)
const adding = ref(false)
const nk = ref('event')
const nd = ref('')
const ne = ref('')
const nt = ref('')
// (a last day before the first: not taken — the save waits)
const endOk = (d, e) => !e || !d || e >= d
const busy = ref(false)
const dateEl = ref(null)
async function startAdd() {
  adding.value = !adding.value
  err.value = ''
  if (adding.value) { nd.value = nd.value || today.value; editing.value = null; await nextTick(); dateEl.value?.focus() }
}
async function add() {
  if (!nd.value || !nt.value.trim() || !endOk(nd.value, ne.value) || busy.value) return
  busy.value = true
  err.value = ''
  const at = id.value
  try {
    const r = await app.addMilestone(at, { kind: nk.value, date: nd.value, ...(ne.value && ne.value !== nd.value ? { end: ne.value } : {}), title: nt.value.trim() })
    if (id.value !== at) return
    data.value = { ...(data.value || {}), items: r.items, id: r.id, history: r.history }
    nt.value = ''
    nk.value = 'event'
    ne.value = ''
    adding.value = false
  } catch (e) { err.value = e.message || '넣지 못했어요' } finally { busy.value = false }
}
// ✕: out, with 「되돌리기」 for a few seconds
const undo = ref(null)
let undoTimer = null
async function remove(it) {
  if (busy.value) return
  busy.value = true
  err.value = ''
  const at = id.value
  try {
    const r = await app.removeMilestone(at, it.id)
    if (id.value !== at) return
    data.value = { ...(data.value || {}), items: r.items, id: r.id, history: r.history }
    undo.value = { rowId: r.rowId, title: it.title }
    if (editing.value === it.id) editing.value = null
    clearTimeout(undoTimer)
    undoTimer = setTimeout(() => { undo.value = null }, 8000)
  } catch (e) { err.value = e.message || '빼지 못했어요' } finally { busy.value = false }
}
async function undoRemove() {
  const u = undo.value
  if (!u) return
  undo.value = null
  try {
    const r = await app.revertMilestone(id.value, { rowId: u.rowId })
    data.value = { ...(data.value || {}), items: r.items, id: r.id, history: r.history }
  } catch (e) { err.value = e.message || '되돌리지 못했어요' }
}

// A row pressed: it opens under itself — to change (its name, first and last day · 「지우기」), or, for someone who may not, who may and
// 「고쳐 달라고 말하기」; 「말한 곳 보기」 when it came from a message or the mail. Pressed again (or 「취소」 · Esc): closed.
const editing = ref(null)
const et = ref('')
const ek = ref('event')
const done = ref(false)
const ed = ref('')
const ee = ref('')
const editEl = ref(null)
async function toggle(it) {
  err.value = ''
  if (editing.value === it.id) { editing.value = null; return }
  editing.value = it.id
  adding.value = false
  ek.value = it.kind
  done.value = !!it.done
  et.value = it.title
  ed.value = it.date
  ee.value = it.end || ''
  await nextTick()
  // (the name field takes the keys on a computer; on a touch screen the keyboard is not brought up by itself — the days are what is changed)
  const f = Array.isArray(editEl.value) ? editEl.value[0] : editEl.value
  if (canChange(it) && !window.matchMedia?.('(hover: none)').matches) f?.focus()
}
const dirty = (it) => ek.value !== it.kind || done.value !== !!it.done || et.value.trim() !== it.title || ed.value !== it.date || (ee.value || '') !== (it.end || '')
async function saveEdit(it) {
  if (!et.value.trim() || !ed.value || !endOk(ed.value, ee.value) || busy.value) return
  if (!dirty(it)) { editing.value = null; return }
  busy.value = true
  err.value = ''
  const at = id.value
  try {
    const r = await app.editMilestone(at, it.id, { kind: ek.value, done: done.value, title: et.value.trim(), date: ed.value, end: ee.value && ee.value !== ed.value ? ee.value : null })
    if (id.value !== at) return
    data.value = { ...(data.value || {}), items: r.items, id: r.id, history: r.history }
    editing.value = null
  } catch (e) { err.value = e.message || '고치지 못했어요' } finally { busy.value = false }
}
// 「고쳐 달라고 말하기」: the composer, addressed to the owner, with the row named — the words go to the room (the owner reads them there)
async function askChange(it) {
  const who = data.value?.owner?.name || ''
  const span = `${dayLabel(it.date, { today: today.value, en })}${endOf(it) ? ` ${endOf(it)}` : ''}`
  app.prefill = en ? `${who ? `${who}, ` : ''}could you change the milestone "${it.title}" (${span})? ` : `${who ? `${who} 님, ` : ''}마일스톤 「${it.title}」(${span}) 일정을 이렇게 고쳐 주세요: `
  editing.value = null
  emit('go')
  const to = `/projects/${id.value}`
  if (router.currentRoute.value.path !== to) await router.push(to)
}

// 「마일스톤 보기」 on a change chip: brought into view and lit for a moment (also when the press is what put this panel on screen — the pile's
// box opens for it and this section mounts after the press: a press of the last few seconds counts)
const lit = ref(false)
watch(() => app.milestonesFocus, async (f) => {
  if (!f || f.threadId !== id.value || Date.now() - (f.at || 0) > 3000) return
  open.value = true
  if (folded.value) app.setPanelFold('milestones', false)
  await nextTick()
  setTimeout(() => {
    el.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    lit.value = true
    setTimeout(() => { lit.value = false }, 2400)
  }, 250)
}, { immediate: true })
</script>

<template>
  <section v-if="id && data" ref="el" class="pms" :class="[`at-${place}`, { lit }]" data-test="project-milestones" :data-count="items.length" :data-place="place" :data-mine="mine ? '1' : '0'" aria-label="이 프로젝트의 마일스톤">
    <div class="ph">
      <!-- the head folds the group (folded: the next date beside the count) -->
      <button class="ftog press" data-test="milestones-toggle" :aria-expanded="!folded" :aria-controls="bodyId" @click="toggleFold">
        <Icon name="chevron" :size="12" class="fchev" :class="{ open: !folded }" />
        <Icon name="calendar" :size="15" class="hi" />
        <span class="pt">마일스톤</span><small class="pn" data-test="milestones-count">{{ items.length }}</small>
        <small v-if="folded && summary" class="fsum" data-no-i18n data-test="milestones-summary">{{ summary }}</small>
      </button>
      <span class="sp" />
      <button v-if="canAdd && !folded" class="pb press" :aria-expanded="adding" data-test="milestone-add-btn" @click="startAdd"><Icon name="plus" :size="14" /><span>더하기</span></button>
    </div>
    <div v-show="!folded" :id="bodyId" class="pbody" data-test="milestones-body">
    <form v-if="adding" class="addf" data-test="milestone-add-form" @submit.prevent="add" @keydown.esc="adding = false">
      <!-- the first day, and the last one when it lasts several days (「21일에서 23일까지」) -->
      <span class="days">
        <label class="dl"><small>시작</small><input ref="dateEl" v-model="nd" type="date" class="fd" required aria-label="시작하는 날" data-test="milestone-add-date" /></label>
        <span class="tilde" aria-hidden="true">~</span>
        <label class="dl"><small>끝 · 선택</small><input v-model="ne" type="date" class="fd" :min="nd || undefined" aria-label="끝나는 날(여러 날이면)" data-test="milestone-add-end" /></label>
      </span>
      <input v-model="nt" class="ft" maxlength="60" required placeholder="무엇의 날짜인가요" aria-label="무엇의 날짜인가요" data-test="milestone-add-title" />
      <select v-model="nk" class="ft wide" aria-label="마일스톤 종류" data-test="milestone-add-kind">
        <option value="event">일정</option><option value="due">마감</option>
      </select>
      <small v-if="!endOk(nd, ne)" class="bad" data-test="milestone-add-endbad">끝나는 날은 시작하는 날 뒤여야 해요</small>
      <span class="fa">
        <button type="button" class="fb press" data-test="milestone-add-cancel" @click="adding = false">취소</button>
        <button type="submit" class="fb go press" :disabled="busy || !nd || !nt.trim() || !endOk(nd, ne)" data-test="milestone-add-save">넣기</button>
      </span>
    </form>
    <button v-if="view.past" class="fold press" data-test="milestone-past" @click="open = true"><Icon name="chevron" :size="12" class="chev" />지난 일정 {{ view.past }}개 보기</button>
    <ul v-if="view.rows.length" class="rows">
      <li v-for="it in view.rows" :key="it.id" class="mrow" :class="[`s-${status(it)}`, { on: editing === it.id }]" data-test="milestone-row" :data-status="status(it)" :data-id="it.id" :data-date="it.date" :data-editable="canChange(it) ? '1' : '0'">
        <div class="mline">
          <button class="mgo press" :aria-expanded="editing === it.id" :title="whereText(it)" data-test="milestone-go" @click="toggle(it)">
            <span class="md" :class="{ en }" data-no-i18n><b data-test="milestone-day"><span v-if="label(it).year" class="yr">{{ label(it).year }}</span>{{ label(it).main }}</b><small v-if="endOf(it)" data-test="milestone-end">{{ endOf(it) }}</small></span>
            <span class="mt"><span class="mtt" data-no-i18n data-test="milestone-title">{{ it.title }}</span><em v-if="it.done" class="due">완료</em><em v-else-if="it.kind === 'due'" class="due">마감</em></span>
            <span v-if="!it.done" class="mb" data-no-i18n data-test="milestone-badge">{{ badge(it) }}</span>
          </button>
          <button v-if="canChange(it)" class="mx press" :aria-label="`「${it.title}」 빼기`" title="빼기" data-test="milestone-remove" @click="remove(it)"><Icon name="close" :size="12" /></button>
        </div>
        <!-- opened: change it (the owner, or whoever added it) — or, for anyone else, who may and 「고쳐 달라고 말하기」 -->
        <form v-if="editing === it.id && canChange(it)" class="addf edf" data-test="milestone-edit-form" @submit.prevent="saveEdit(it)" @keydown.esc="editing = null">
          <input ref="editEl" v-model="et" class="ft wide" maxlength="60" required aria-label="무엇의 날짜인가요" data-test="milestone-edit-title" />
          <select v-model="ek" class="ft wide" aria-label="마일스톤 종류" data-test="milestone-edit-kind">
            <option value="event">일정</option><option value="due">마감</option>
          </select>
          <label class="complete"><input v-model="done" type="checkbox" data-test="milestone-done" /> 완료 · 모두의 알림 종료</label>
          <span class="days">
            <label class="dl"><small>시작</small><input v-model="ed" type="date" class="fd" required aria-label="시작하는 날" data-test="milestone-edit-date" /></label>
            <span class="tilde" aria-hidden="true">~</span>
            <label class="dl"><small>끝 · 선택</small><input v-model="ee" type="date" class="fd" :min="ed || undefined" aria-label="끝나는 날(여러 날이면)" data-test="milestone-edit-end" /></label>
          </span>
          <small v-if="!endOk(ed, ee)" class="bad" data-test="milestone-edit-endbad">끝나는 날은 시작하는 날 뒤여야 해요</small>
          <span class="fa">
            <button v-if="canGo(it)" type="button" class="fb lnk press" data-test="milestone-where" @click="go(it)">말한 곳 보기</button>
            <button type="button" class="fb del press" data-test="milestone-edit-remove" @click="remove(it)">지우기</button>
            <span class="sp" />
            <button type="button" class="fb press" data-test="milestone-edit-cancel" @click="editing = null">취소</button>
            <button type="submit" class="fb go press" :disabled="busy || !et.trim() || !ed || !endOk(ed, ee)" data-test="milestone-edit-save">저장</button>
          </span>
        </form>
        <div v-else-if="editing === it.id" class="addf ask" data-test="milestone-ask">
          <p class="who"><span data-no-i18n data-test="milestone-made-by">{{ madeBy(it) }}</span> <span v-if="!blocked" class="rule">고칠 수 있는 사람은 주인과 넣은 사람이에요.</span></p>
          <span class="fa">
            <button v-if="canGo(it)" type="button" class="fb lnk press" data-test="milestone-where" @click="go(it)">말한 곳 보기</button>
            <span class="sp" />
            <button v-if="!blocked" type="button" class="fb go press" data-test="milestone-ask-change" @click="askChange(it)">고쳐 달라고 말하기</button>
          </span>
        </div>
      </li>
    </ul>
    <button v-if="view.more" class="fold press" data-test="milestone-more" @click="open = true">{{ view.more }}개 더 보기</button>
    <button v-if="open && foldable" class="fold press" data-test="milestone-fold" @click="open = false"><Icon name="chevron" :size="12" class="chev up" />접기</button>
    <p v-if="!items.length && data.filling" class="empty" data-test="milestones-filling">대화와 메일에서 날짜를 찾고 있어요…</p>
    <p v-if="blocked" class="empty" data-no-i18n data-test="milestones-blocked">{{ blocked }}</p>
    <p v-else-if="!items.length && !data.filling" class="empty" data-test="milestones-empty">대화나 메일에 날짜가 나오면 여기에 모여요.</p>
    <p v-if="undo" class="undo" role="status" data-test="milestone-undo-line"><span>마일스톤에서 뺐어요</span><button class="ub press" data-test="milestone-undo" @click="undoRemove">되돌리기</button></p>
    <small v-if="err" class="err" role="alert" data-test="milestone-error">{{ err }}</small>
    </div>
  </section>
</template>

<style scoped>
/* a group of its own between the principles and the people (the list's and the pile's box) */
.pms { flex: none; display: flex; flex-direction: column; gap: 4px; min-width: 0; margin: 10px 2px 2px; padding-top: 10px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2));
  border-radius: 4px; transition: background .4s; }
.at-pile { margin: 2px 0 8px; }
.pms:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.pms.lit { background: color-mix(in srgb, var(--color-info) 12%, transparent); }
.ph { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px; }
/* the head: pressed, the group folds to this row (the next date beside the count) and opens again */
.ftog { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; height: 28px; margin-left: -4px; padding: 0 8px 0 4px; border-radius: 14px; text-align: left; color: var(--text-primary); }
.fchev { flex: none; color: var(--text-tertiary); transition: rotate .2s; }
.ftog .pt, .ftog .pn { flex: none; white-space: nowrap; }
.fchev.open { rotate: 90deg; }
.fsum { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.pbody { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.hi { flex: none; color: var(--text-secondary); }
.pt { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.at-list .pt { font-size: 15px; }
.pn { font-size: 12.5px; color: var(--text-tertiary); }
.sp { flex: 1; }
.pb { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px; font-size: 12.5px; font-weight: 500;
  color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.rows { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.mrow { position: relative; display: flex; flex-direction: column; min-width: 0; border-radius: 12px; }
.mline { display: flex; align-items: center; min-width: 0; }
.mrow.on { background: var(--field-bg); }
.mgo { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 12px; text-align: left; color: var(--text-primary); }
@media (hover: hover) { .mrow:hover { background: var(--field-bg); } .pb:hover, .fold:hover, .ftog:hover { background: rgba(127, 127, 127, .22); } }
/* the day: its own column, so the names line up */
.md { flex: none; width: 76px; display: flex; flex-direction: column; gap: 1px; }
.md b { font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; }
.md.en { width: 88px; }
/* another year's day: the year on its own small line above (「2027.」 / 「1. 15.(금)」) — the text still reads 「2027. 1. 15.(금)」 */
.md .yr { display: block; font-size: 10.5px; font-weight: 500; color: var(--text-secondary); }
.md small { font-size: 11px; color: var(--text-secondary); white-space: nowrap; }
.mt { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; }
.mtt { min-width: 0; font-size: 13px; line-height: 1.35; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow-wrap: anywhere; word-break: keep-all; }
.due { flex: none; font-style: normal; font-size: 10.5px; font-weight: 600; padding: 1px 6px; border-radius: 7px; color: var(--text-secondary); background: rgba(127, 127, 127, .16); }
.mb { flex: none; min-width: 34px; text-align: right; font-size: 11.5px; font-weight: 600; color: var(--text-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }
/* where it stands: today (and a span under way) lit with the info colour, soon in the attention colour, past faded */
.s-today .mgo { background: color-mix(in srgb, var(--color-info) 14%, transparent); }
.s-today .md b, .s-today .mb { color: var(--color-info); }
.s-soon .md b, .s-soon .mb { color: var(--color-attention, #FF4D00); }
.s-soon .mb { padding: 1px 7px; border-radius: 9px; background: color-mix(in srgb, var(--color-attention, #FF4D00) 14%, transparent); }
.s-past { opacity: .5; }
.s-past .mtt { text-decoration: line-through; text-decoration-color: var(--text-tertiary); }
.s-later .mb { color: var(--text-secondary); }
/* ✕ — shown with the pointer or the keyboard's focus; always there (small) on a touch screen */
.mx { flex: none; width: 26px; height: 26px; margin-right: 4px; border-radius: 13px; display: grid; place-items: center; color: var(--text-secondary); background: var(--button-bg); opacity: 0; transition: opacity .12s; }
.mrow:hover .mx, .mx:focus-visible { opacity: 1; }
@media (hover: none) { .mx { opacity: .75; } }
.fold { align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 10px 0 8px; margin: 2px 4px; border-radius: 13px; font-size: 12px; color: var(--text-secondary); background: rgba(127, 127, 127, .1); }
.chev { transform: rotate(90deg); }
.chev.up { transform: rotate(-90deg); }
.empty { margin: 2px 6px 0; font-size: 12px; line-height: 1.45; color: var(--text-tertiary); word-break: keep-all; }
/* 「+ 더하기」: the day and what it is for, then 취소 · 넣기 */
.addf { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 2px 2px; padding: 8px; border-radius: 14px; background: var(--field-bg); }
.addf input:not([type=checkbox]), .addf select { min-width: 0; height: 32px; padding: 0 10px; border: 1px solid var(--hairline, rgba(127, 127, 127, .25)); border-radius: 10px; font: inherit; font-size: 13px;
  color: var(--text-primary); background: var(--regular-solid-bg, #fff); color-scheme: light dark; }
.complete { display:flex; align-items:center; gap:6px; font-size:13px; }
.addf .ft { flex: 1 1 100%; }
/* the days: first ~ last (optional), side by side — also at 390 (two narrow date fields) */
.days { flex: 1 1 100%; display: flex; align-items: flex-end; gap: 6px; min-width: 0; }
.dl { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.dl small { padding-left: 4px; font-size: 11px; color: var(--text-secondary); }
.dl .fd { width: 100%; }
.tilde { flex: none; padding-bottom: 7px; font-size: 13px; color: var(--text-secondary); }
.bad { flex: 1 0 100%; padding-left: 4px; font-size: 11.5px; color: var(--color-error); }
.fa { flex: 1 0 100%; display: flex; justify-content: flex-end; align-items: center; gap: 6px; flex-wrap: wrap; }
.fa .sp { flex: 1; }
/* a row opened under itself */
.edf, .ask { margin: 0 4px 6px; background: var(--regular-solid-bg, #fff); border: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.ask .who { flex: 1 0 100%; margin: 0 2px; font-size: 12.5px; line-height: 1.45; color: var(--text-primary); word-break: keep-all; }
.ask .rule { color: var(--text-secondary); }
.fb.lnk { background: transparent; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 2px; padding: 0 6px; }
.fb.del { color: var(--color-error); background: color-mix(in srgb, var(--color-error) 10%, transparent); }
.fb { height: 28px; padding: 0 12px; border-radius: 14px; font-size: 12.5px; font-weight: 500; color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.fb.go { color: var(--ink-inverse); background: var(--ink); }
.fb:disabled { opacity: .45; }
.undo { display: flex; align-items: center; gap: 8px; margin: 4px 6px 0; font-size: 12px; color: var(--text-secondary); }
.ub { height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; font-weight: 600; color: var(--text-primary); background: rgba(127, 127, 127, .16); }
.err { margin: 2px 6px 0; font-size: 12px; color: var(--color-error); }
</style>
