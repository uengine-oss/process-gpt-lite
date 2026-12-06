<script setup>
// 프로젝트 마일스톤(2026-12-06 요청 · change project-milestones — 「마일스톤이라고 해서 그 해당 날짜가 이렇게 딱딱딱 같이 표시 될 필요가 있어.
// 프로젝트 원칙, 사람, 산출물 이렇게 나오는 그쪽 패널에」; server lib/projectMilestones.js, spec openspec/specs/project-room 「프로젝트 마일스톤」):
// the project's key dates and deadlines, in date order — the AI reads them from the room's conversation and the mail the project was started
// from, and the person changes them by words in the room or here. A row: its day 「12. 18.(금)」 (a span's last day under it), what it is for,
// 「마감」 for a deadline, and where it stands — 오늘 · 진행 중 · 내일 · D-3 (soon: within soonDays, lit) · later ones plain · past ones faded and
// folded under 「지난 일정 N개」. Pressed: where it was said (that message in the room — ?m=, or the mail's sheet). The owner adds one
// (「+ 더하기」: a day and what it is for) or takes one out (✕ — 「되돌리기」 for a few seconds); someone else in the project reads only.
// Where it is: between the principles and the people — the right column's list (ArtifactList.vue, place 'list') or the pile's box by the
// composer (ArtifactStack.vue, place 'pile').
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { isEnglish } from '../i18n/lang.js'
import { dayParts, endLabel, statusOf, badgeOf, shownRows, localDay } from '../milestones.js'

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
watch(id, () => { tries = 0; open.value = false; adding.value = false; undo.value = null; err.value = '' })
onBeforeUnmount(() => { clearTimeout(retry); clearTimeout(undoTimer) })

const items = computed(() => data.value?.items || [])
const today = computed(() => data.value?.today || localDay())
const soon = computed(() => data.value?.soonDays ?? 7)
const canEdit = computed(() => !!data.value && !data.value.readOnly)
const en = isEnglish
// the folded list: the past ones counted away, the next few in date order; open — all
const open = ref(false)
const view = computed(() => shownRows(items.value, { today: today.value, soonDays: soon.value, open: open.value }))
// (open, and there is something it would fold: 「접기」)
const foldable = computed(() => { const f = shownRows(items.value, { today: today.value, soonDays: soon.value }); return f.past + f.more > 0 })
const label = (it) => dayParts(it.date, { today: today.value, en })
const endOf = (it) => endLabel(it, { today: today.value, en })
const status = (it) => statusOf(it, today.value, soon.value).status
const badge = (it) => badgeOf(it, today.value, soon.value, en)
const whereText = (it) => (it.from?.mail ? '받은 메일에서' : it.from?.messageId ? '대화에서' : it.by === 'person' ? '직접 넣은 날짜' : '')
const canGo = (it) => !!(it.from?.messageId || (it.from?.mail && canEdit.value))

// pressed: where it was said — the message in the room (brought to the middle and lit: ChatColumn.vue ?m=), or the mail's sheet
async function go(it) {
  if (it.from?.messageId) {
    emit('go')
    const to = `/projects/${id.value}`
    const now = router.currentRoute.value
    // (the same message again: the link is taken away first, so it is brought up once more)
    if (now.path === to && now.query.m === it.from.messageId) await router.replace({ path: to, query: {} })
    await router.push({ path: to, query: { m: it.from.messageId } })
  } else if (it.from?.mail && canEdit.value) {
    emit('go')
    await app.openMailCard({ actionId: it.from.mail }, 'chat').catch((e) => { err.value = e.message || '메일을 열지 못했어요' })
  }
}

// 「+ 더하기」: a day and what it is for (pinned — the AI never moves it by itself)
const adding = ref(false)
const nd = ref('')
const nt = ref('')
const busy = ref(false)
const dateEl = ref(null)
async function startAdd() {
  adding.value = !adding.value
  err.value = ''
  if (adding.value) { nd.value = nd.value || today.value; await nextTick(); dateEl.value?.focus() }
}
async function add() {
  if (!nd.value || !nt.value.trim() || busy.value) return
  busy.value = true
  err.value = ''
  const at = id.value
  try {
    const r = await app.addMilestone(at, { date: nd.value, title: nt.value.trim() })
    if (id.value !== at) return
    data.value = { ...(data.value || {}), items: r.items, id: r.id, history: r.history }
    nt.value = ''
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

// 「마일스톤 보기」 on a change chip: brought into view and lit for a moment (also when the press is what put this panel on screen — the pile's
// box opens for it and this section mounts after the press: a press of the last few seconds counts)
const lit = ref(false)
watch(() => app.milestonesFocus, async (f) => {
  // (「흐름 보기」 asks for the panel too — part 'flow': the flow below brings itself into view, ProjectFlow.vue)
  if (!f || f.part || f.threadId !== id.value || Date.now() - (f.at || 0) > 3000) return
  open.value = true
  await nextTick()
  setTimeout(() => {
    el.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    lit.value = true
    setTimeout(() => { lit.value = false }, 2400)
  }, 250)
}, { immediate: true })
</script>

<template>
  <section v-if="id && data" ref="el" class="pms" :class="[`at-${place}`, { lit }]" data-test="project-milestones" :data-count="items.length" :data-place="place" aria-label="이 프로젝트의 마일스톤">
    <div class="ph">
      <Icon name="calendar" :size="15" class="hi" />
      <span class="pt">마일스톤</span><small class="pn" data-test="milestones-count">{{ items.length }}</small>
      <span class="sp" />
      <button v-if="canEdit" class="pb press" :aria-expanded="adding" data-test="milestone-add-btn" @click="startAdd"><Icon name="plus" :size="14" /><span>더하기</span></button>
    </div>
    <form v-if="adding" class="addf" data-test="milestone-add-form" @submit.prevent="add" @keydown.esc="adding = false">
      <input ref="dateEl" v-model="nd" type="date" class="fd" required aria-label="날짜" data-test="milestone-add-date" />
      <input v-model="nt" class="ft" maxlength="60" required placeholder="무엇의 날짜인가요" aria-label="무엇의 날짜인가요" data-test="milestone-add-title" />
      <span class="fa">
        <button type="button" class="fb press" data-test="milestone-add-cancel" @click="adding = false">취소</button>
        <button type="submit" class="fb go press" :disabled="busy || !nd || !nt.trim()" data-test="milestone-add-save">넣기</button>
      </span>
    </form>
    <button v-if="view.past" class="fold press" data-test="milestone-past" @click="open = true"><Icon name="chevron" :size="12" class="chev" />지난 일정 {{ view.past }}개 보기</button>
    <ul v-if="view.rows.length" class="rows">
      <li v-for="it in view.rows" :key="it.id" class="mrow" :class="`s-${status(it)}`" data-test="milestone-row" :data-status="status(it)" :data-id="it.id" :data-date="it.date">
        <button class="mgo press" :class="{ nogo: !canGo(it) }" :aria-disabled="!canGo(it)" :title="whereText(it)" data-test="milestone-go" @click="go(it)">
          <span class="md" :class="{ en }" data-no-i18n><b data-test="milestone-day"><span v-if="label(it).year" class="yr">{{ label(it).year }}</span>{{ label(it).main }}</b><small v-if="endOf(it)">{{ endOf(it) }}</small></span>
          <span class="mt"><span class="mtt" data-no-i18n data-test="milestone-title">{{ it.title }}</span><em v-if="it.kind === 'due'" class="due">마감</em></span>
          <span class="mb" data-no-i18n data-test="milestone-badge">{{ badge(it) }}</span>
        </button>
        <button v-if="canEdit" class="mx press" :aria-label="`「${it.title}」 빼기`" title="빼기" data-test="milestone-remove" @click="remove(it)"><Icon name="close" :size="12" /></button>
      </li>
    </ul>
    <button v-if="view.more" class="fold press" data-test="milestone-more" @click="open = true">{{ view.more }}개 더 보기</button>
    <button v-if="open && foldable" class="fold press" data-test="milestone-fold" @click="open = false"><Icon name="chevron" :size="12" class="chev up" />접기</button>
    <p v-if="!items.length && data.filling" class="empty" data-test="milestones-filling">대화와 메일에서 날짜를 찾고 있어요…</p>
    <p v-else-if="!items.length" class="empty" data-test="milestones-empty">대화나 메일에 날짜가 나오면 여기에 모여요.</p>
    <p v-if="undo" class="undo" role="status" data-test="milestone-undo-line"><span>마일스톤에서 뺐어요</span><button class="ub press" data-test="milestone-undo" @click="undoRemove">되돌리기</button></p>
    <small v-if="err" class="err" role="alert" data-test="milestone-error">{{ err }}</small>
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
.hi { flex: none; color: var(--text-secondary); }
.pt { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.at-list .pt { font-size: 15px; }
.pn { font-size: 12.5px; color: var(--text-tertiary); }
.sp { flex: 1; }
.pb { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px; font-size: 12.5px; font-weight: 500;
  color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.rows { list-style: none; margin: 2px 0 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.mrow { position: relative; display: flex; align-items: center; min-width: 0; border-radius: 12px; }
.mgo { flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; padding: 6px 8px; border-radius: 12px; text-align: left; color: var(--text-primary); }
.mgo.nogo { cursor: default; }
@media (hover: hover) { .mrow:hover { background: var(--field-bg); } .pb:hover, .fold:hover { background: rgba(127, 127, 127, .22); } }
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
.addf input { min-width: 0; height: 32px; padding: 0 10px; border: 1px solid var(--hairline, rgba(127, 127, 127, .25)); border-radius: 10px; font: inherit; font-size: 13px;
  color: var(--text-primary); background: var(--regular-solid-bg, #fff); color-scheme: light dark; }
.addf .fd { flex: 0 0 136px; }
.addf .ft { flex: 1 1 120px; }
.fa { flex: 1 0 100%; display: flex; justify-content: flex-end; gap: 6px; }
.fb { height: 28px; padding: 0 12px; border-radius: 14px; font-size: 12.5px; font-weight: 500; color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.fb.go { color: var(--ink-inverse); background: var(--ink); }
.fb:disabled { opacity: .45; }
.undo { display: flex; align-items: center; gap: 8px; margin: 4px 6px 0; font-size: 12px; color: var(--text-secondary); }
.ub { height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; font-weight: 600; color: var(--text-primary); background: rgba(127, 127, 127, .16); }
.err { margin: 2px 6px 0; font-size: 12px; color: var(--color-error); }
</style>
