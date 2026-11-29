<script setup>
// Classic 정의를 지도로 옮기기(녹화 rec-1815 「클래식에서 라이트로 넘어올 때 기존의 프로세스들을 마이그레이션 할 수 있는 기능」 — 계약
// GET /ontology/classic?q=&offset= · POST /ontology/classic/plan · POST /ontology/classic/apply {ids, again} → 작업 테이블 /ontology/jobs/:id):
// 회사의 Classic 프로세스 정의를 고르고(찾기는 서버에서 — 정의가 많아도 이름 · id 로, 「더 보기」로 다음 쪽) → 미리 보기(단계 · 역할 · 길, 옮기며
// 잃는 것, 같은 일로 봄 — 같은 이름의 일은 하나로 합쳐짐) → 관리자가 「지도로 옮기기」. 원 정의는 그대로(「옮김」 표시만), 옮긴 정의를 다시
// 옮겨도 하나. 옮긴 뒤 정의가 바뀐 것(「정의가 바뀜」)은 다시 고를 수 있고, 고르면 같은 프로세스를 지금 정의대로 다시 옮긴다(again).
// 한 번에 50개까지. 끝나면 작업의 detail.results 로 정의마다 옮김 · 다시 옮김 · 이미 옮김 · 옮기지 못함(까닭) · 찾지 못함을 보이고, 실제로 옮긴
// 것만 센다 — 모두 옮겼으면 바로 emit applied, 아니면 결과를 보이고 「지도에서 보기」.
// 미리 보기(트랙 B planClassic)는 정의마다 단계 · 회사에 이미 있는 일로 맞춘 것(matched) · 레인 초안(lanes, 에이전트 역할) · 일 정의 초안
// (drafts — 이미 정의가 있으면 덮지 않음) · 뺀 동작(refused) · 그림(after — 지도가 그린다, emit preview), canApply(관리자). 적용은 회사당
// 작업 하나 — 이미 도는 작업이 있으면 그 줄에 선다(queued).
// emits applied({job, ids, names, outcome}) · preview({after, name} | null) · close
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import Icon from '../Icon.vue'
import { api } from '../../api.js'
import { classicPlanSummary, lossyText, mergeText, modeKo, agentLabel, classicOutcome, CLASSIC_TRIMMED_KO } from './formal.js'

const props = defineProps({ admin: Boolean, call: { type: Function, default: null } })
const emit = defineEmits(['applied', 'close', 'preview'])
const call = (...a) => (props.call || api)(...a)
const MAX = 50

const defs = ref(null)
const more = ref(null) // the next page's offset (null: none)
const err = ref('')
const busy = ref('')
const chosen = ref([])
const plans = ref(null) // [{id, ops, lossy, merges, matched?, lanes?, drafts?, refused?, after?, missing?, why?}]
const canApply = ref(null) // the plan's canApply (null: not told — the admin flag decides)
const shown1 = ref('') // the plan whose drawing the map shows
const job = ref(null)
const q = ref('')
const searched = ref('') // what the list on screen was found with
// the definitions seen (a chosen one stays known when a search no longer lists it)
const known = new Map()
// (검토: 늦게 온 찾기 응답이 나중 것을 덮지 않게 — 마지막으로 보낸 것만 화면에)
let loadSeq = 0
async function load({ append = false } = {}) {
  const my = ++loadSeq
  const find = q.value.trim()
  const off = append ? more.value || 0 : 0
  busy.value = append ? 'more' : busy.value === 'plan' ? busy.value : 'list'
  try {
    const qs = new URLSearchParams({ ...(find ? { q: find } : {}), ...(off ? { offset: String(off) } : {}) }).toString()
    const r = await call(`/ontology/classic${qs ? `?${qs}` : ''}`)
    if (my !== loadSeq) return
    for (const d of r.defs || []) known.set(d.id, d)
    defs.value = append ? [...(defs.value || []), ...(r.defs || [])] : r.defs || []
    more.value = r.more ? r.next : null
    searched.value = find
  } catch (e) {
    if (my !== loadSeq) return
    err.value = e.status === 404 ? 'Classic 옮기기를 아직 쓸 수 없어요 — 서버가 이 기능을 아직 몰라요.' : e.message; if (!append) defs.value = []
  } finally { if (my === loadSeq && (busy.value === 'list' || busy.value === 'more')) busy.value = '' }
}
onMounted(() => load())
// (찾기는 서버에서: 치는 동안 조금 기다렸다가)
let findTimer = 0
watch(q, () => { clearTimeout(findTimer); findTimer = setTimeout(() => { if (q.value.trim() !== searched.value) load() }, 300) })
// 옮긴 정의(linked)는 다시 옮기지 않는다 — 정의가 바뀐 것(stale)만 다시(지금 정의대로)
const can = (d) => !d.linked || d.stale
function toggle(d) {
  if (!can(d)) return
  chosen.value = chosen.value.includes(d.id) ? chosen.value.filter((x) => x !== d.id) : chosen.value.length >= MAX ? chosen.value : [...chosen.value, d.id]
  plans.value = null
}
const nameOf = (id) => known.get(id)?.name || id
const isAgain = (id) => !!(known.get(id)?.linked && known.get(id)?.stale)
async function preview() {
  busy.value = 'plan'; err.value = ''
  try {
    const r = await call('/ontology/classic/plan', { method: 'POST', body: { ids: [...chosen.value] } })
    plans.value = r.plans || []
    canApply.value = typeof r.canApply === 'boolean' ? r.canApply : null
    const first = plans.value.find((p) => p.after?.tasks?.length)
    if (first) drawn(first)
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
function drawn(p) { shown1.value = p.id; emit('preview', p.after?.tasks?.length ? { after: p.after, name: p.name || nameOf(p.id) } : null) }
function back() { plans.value = null; shown1.value = ''; job.value = null; outcome.value = null; emit('preview', null) }
const mayApply = computed(() => (canApply.value == null ? props.admin : canApply.value))
const ok = computed(() => (plans.value || []).filter((p) => !p.missing))
// the result of this request's definitions (classicOutcome over the job's detail.results)
const outcome = ref(null)
const doneIds = ref([])
let timer = 0
async function apply() {
  busy.value = 'apply'; err.value = ''; outcome.value = null
  const ids = ok.value.map((p) => p.id)
  const again = ids.filter((id) => isAgain(id) || (plans.value || []).some((p) => p.id === id && p.linked && p.stale))
  const names = Object.fromEntries(ids.map((id) => [id, (plans.value || []).find((p) => p.id === id)?.name || nameOf(id)]))
  try {
    const r = await call('/ontology/classic/apply', { method: 'POST', body: { ids, ...(again.length ? { again } : {}) } })
    job.value = { id: r.job, status: 'running', queued: !!r.queued }
    doneIds.value = ids
    // (이 요청의 것만 — r.req: 같은 정의를 앞서 다른 요청이 옮긴 결과는 이 요청의 것이 아니다. 줄 · 손에 든 것에도 결과에도 없는 정의는
    // 결과가 밀려난 것: 기다리지 않는다. 예전 서버(req 없음)에서는 정의마다 마지막 결과)
    const opts = (d) => (r.req ? { req: r.req, queue: d?.queue || [], batch: d?.batch || [] } : {})
    const tick = async () => {
      const j = await call(`/ontology/jobs/${encodeURIComponent(r.job)}`).catch(() => null)
      if (j) {
        job.value = { id: r.job, status: j.status, error: j.error, queued: job.value?.queued, feed: j.detail?.feed || [] }
        outcome.value = classicOutcome(j.detail?.results || [], ids, names, opts(j.detail))
      }
      if (!j || (j.status === 'running' && !outcome.value?.done)) { timer = setTimeout(tick, 1200); return }
      busy.value = ''
      if (j.status === 'failed') err.value = j.error || '옮기지 못했어요.'
      // what the list knows now: moved · on the map already → 옮김, still changed → 정의가 바뀜
      for (const row of outcome.value?.rows || []) {
        const patch = ['made', 'reimported', 'linked'].includes(row.state) ? { linked: true, stale: false } : row.state === 'stale' ? { linked: true, stale: true } : null
        if (!patch) continue
        // (the list's own rows — reactive — and the ones a search no longer shows)
        const d = (defs.value || []).find((x) => x.id === row.id)
        if (d) Object.assign(d, patch)
        if (known.has(row.id)) Object.assign(known.get(row.id), patch)
      }
      chosen.value = chosen.value.filter((id) => !(outcome.value?.rows || []).some((x) => x.id === id && ['made', 'reimported', 'linked'].includes(x.state)))
      // (결과가 밀려난 정의: 옮겼는지는 목록이 안다 — 다시 읽어 둔다)
      if (outcome.value?.gone) load()
      if (outcome.value?.all && j.status !== 'failed') finish()
    }
    tick()
  } catch (e) { err.value = e.message; busy.value = '' }
}
function finish() {
  const o = outcome.value
  if (!o) return
  const moved = o.rows.filter((x) => x.state === 'made' || x.state === 'reimported')
  emit('applied', { job: job.value?.id, ids: moved.map((x) => x.id), names: moved.map((x) => x.name), procs: moved.map((x) => x.proc).filter(Boolean), outcome: o })
}
onBeforeUnmount(() => { clearTimeout(timer); clearTimeout(findTimer) })
const sums = computed(() => (plans.value || []).map((p) => ({ ...p, s: classicPlanSummary(p) })))
// (the results come under the previews: brought into view when they are in)
const resEl = ref(null)
watch(() => outcome.value?.done, (d) => { if (d) nextTick(() => resEl.value?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })) })
const RES_ICON = { made: 'check', reimported: 'check', linked: 'check', stale: 'alert', failed: 'alert', missing: 'alert', gone: 'alert', pending: 'clock' }
</script>

<template>
  <div class="ci" data-testid="onto-classic-import">
    <div class="hd">
      <b>Classic 정의에서 가져오기</b>
      <button class="x press" aria-label="닫기" @click="emit('preview', null); emit('close')"><Icon name="close" :size="14" /></button>
    </div>
    <p class="muted">Classic 에서 쓰던 프로세스 정의를 지도로 옮겨요. 원래 정의는 그대로 두고, 옮긴 뒤에는 지도가 기준이 돼요.</p>
    <p v-if="err" class="err" data-testid="onto-classic-error">{{ err }}</p>
    <p v-if="!defs" class="muted pulse">정의를 불러오는 중…</p>

    <!-- 고르기 -->
    <template v-else-if="!plans">
      <input v-if="defs.length > 6 || q || searched || more != null" v-model="q" class="find" placeholder="정의 이름으로 찾기" aria-label="정의 찾기" data-testid="onto-classic-find" />
      <p v-if="!defs.length && !err && !busy" class="muted">{{ searched ? `「${searched}」에 맞는 정의가 없어요.` : '이 회사에는 옮길 Classic 정의가 없어요.' }}</p>
      <button v-for="d in defs" :key="d.id" class="def press" :class="{ on: chosen.includes(d.id), off: !can(d) }" :disabled="!can(d)" data-testid="onto-classic-def" :data-def="d.id" :data-state="d.linked ? (d.stale ? 'stale' : 'linked') : 'new'" @click="toggle(d)">
        <span class="ck"><Icon v-if="chosen.includes(d.id)" name="check" :size="12" /></span>
        <span class="dn"><b>{{ d.name || d.id }}</b><small>단계 {{ d.steps || 0 }}개<template v-if="d.linked && d.stale"> · 고르면 지금 정의대로 다시 옮겨요</template></small></span>
        <span v-if="d.linked && d.stale" class="tag stale">정의가 바뀜</span>
        <span v-else-if="d.linked" class="tag moved">옮김</span>
      </button>
      <button v-if="more != null" class="ghost more press" :disabled="!!busy" data-testid="onto-classic-more" @click="load({ append: true })">{{ busy === 'more' ? '불러오는 중…' : '더 보기' }}</button>
      <div class="btns">
        <small class="muted">{{ chosen.length ? `${chosen.length}개 골랐어요` : '옮길 정의를 고르세요' }}{{ chosen.length >= MAX ? ` — 한 번에 ${MAX}개까지` : '' }}</small>
        <button class="go press" :disabled="!chosen.length || !!busy" data-testid="onto-classic-preview" @click="preview">{{ busy === 'plan' ? '미리 보는 중…' : '미리 보기' }}</button>
      </div>
    </template>

    <!-- 미리 보기 -->
    <template v-else>
      <div v-for="p in sums" :key="p.id" class="plan" :class="{ on: shown1 === p.id, miss: p.missing }" data-testid="onto-classic-plan" :data-def="p.id" @click="!p.missing && drawn(p)">
        <div class="ph"><b>{{ p.s.name || p.name || nameOf(p.id) }}<span v-if="p.linked && p.stale" class="tag stale">정의가 바뀜</span><span v-else-if="p.linked" class="tag moved">옮김</span></b>
          <small v-if="p.linked && p.stale" class="again" data-testid="onto-classic-again">지금 정의대로 다시 옮겨요 — 같은 프로세스가 이 흐름으로 바뀌고, 사람이 고친 것은 그 위에 남아요. 레인 · 일 정의는 정해 둔 것을 그대로 둬요.</small>
          <small v-if="p.missing" class="werr">{{ p.why || '정의를 찾지 못했어요.' }}</small>
          <small v-else>단계 {{ p.s.steps }} · 길 {{ p.s.ways }}<template v-if="p.s.roles.length"> · 역할 {{ p.s.roles.join(' · ') }}</template><template v-if="p.s.agents"> · 에이전트 단계 {{ p.s.agents }}</template></small></div>
        <ol v-if="!p.missing" class="steps"><li v-for="n in p.s.stepNames" :key="n" :class="{ start: n === p.s.start, known: (p.matched || []).some((m) => m.task === n) }">{{ n }}</li></ol>
        <small v-if="shown1 === p.id && p.after?.tasks?.length" class="drawn">지도에 이 흐름을 미리 그렸어요 — 아직 지도는 그대로예요</small>
        <div v-if="p.lanes?.length" class="box lane" data-testid="onto-classic-lanes">
          <h5>레인 초안 <small>Classic 의 에이전트 역할 — 옮기면 레인 설정으로 남아요</small></h5>
          <ul><li v-for="l in p.lanes" :key="l.role">「{{ l.role }}」 {{ modeKo(l.mode) }}<template v-if="l.agents?.length"> · {{ l.agents.map((a) => agentLabel(a)).join(' → ') }}</template></li></ul>
        </div>
        <div v-if="p.drafts?.length" class="box draft">
          <h5>일 정의 초안 {{ p.drafts.length }}개 <small>설명 · 지시 · 체크포인트를 옮겨요 — 정의가 이미 있는 일은 그대로 둬요</small></h5>
          <ul class="inl"><li v-for="d in p.drafts" :key="d.task" :class="{ kept: d.kept }">{{ d.task }}<template v-if="d.kept"> (그대로)</template></li></ul>
        </div>
        <div v-if="p.refused?.length" class="box lossy"><h5>옮기지 않는 것</h5><ul><li v-for="(x, i) in p.refused" :key="i">{{ x.why || x.label || x }}</li></ul></div>
        <div v-if="p.merges?.length" class="box same" data-testid="onto-classic-merges">
          <h5>같은 일로 봄 <small>이름이 같거나 거의 같은 일은 지도에서 하나로 합쳐요</small></h5>
          <ul><li v-for="(m, i) in p.merges" :key="i">{{ mergeText(m) }}</li></ul>
        </div>
        <div v-if="p.lossy?.length" class="box lossy" data-testid="onto-classic-lossy">
          <h5>옮기며 잃는 것 <small>지도에는 이런 것이 없어요 — 원래 정의에는 남아요</small></h5>
          <ul><li v-for="(x, i) in p.lossy" :key="i">{{ lossyText(x) }}</li></ul>
        </div>
        <p v-else-if="!p.missing" class="okline"><Icon name="check" :size="12" /> 잃는 것 없이 옮겨져요.</p>
      </div>
      <p v-if="job?.status === 'running' && !outcome?.done" class="muted pulse" data-testid="onto-classic-job">{{ job.queued ? '앞서 옮기던 작업이 있어 그 줄에 섰어요 — 끝나면 이어서 옮겨요…' : '지도로 옮기는 중…' }}</p>
      <!-- 정의마다의 결과(작업의 detail.results) — 실제로 옮긴 것만 센다 -->
      <div v-if="outcome && (outcome.done || job?.status !== 'running')" ref="resEl" class="box res" data-testid="onto-classic-results" :data-moved="outcome.moved" :data-failed="outcome.failed">
        <h5>{{ outcome.moved ? `${outcome.moved}개를 옮겼어요` : '옮긴 정의가 없어요' }}<small v-if="outcome.moved">새 프로세스는 「제안」 단계로 지도에 있어요 — 채택하기 전에는 저절로 시작하지 않아요.</small></h5>
        <ul>
          <li v-for="x in outcome.rows" :key="x.id" :class="x.state" data-testid="onto-classic-result" :data-def="x.id" :data-state="x.state">
            <Icon :name="RES_ICON[x.state] || 'alert'" :size="12" /> <b>{{ x.name }}</b> <span class="rt">{{ x.text }}</span><small v-if="x.why" class="rw">{{ x.why }}</small>
          </li>
        </ul>
        <small v-if="outcome.gone" class="trim" data-testid="onto-classic-trimmed">{{ CLASSIC_TRIMMED_KO }} — 옮겼는지는 「다시 고르기」의 목록에서 「옮김」 표시로 확인해 주세요.</small>
      </div>
      <div class="btns">
        <button class="ghost press" :disabled="busy === 'apply'" @click="back">다시 고르기</button>
        <button v-if="outcome?.done && outcome.moved && !outcome.all" class="go press" data-testid="onto-classic-show" @click="finish">지도에서 보기</button>
        <button v-else-if="mayApply" class="go press" :disabled="!!busy || !!outcome?.done || !ok.length" data-testid="onto-classic-apply" @click="apply">{{ busy === 'apply' ? '옮기는 중…' : '지도로 옮기기' }}</button>
        <small v-else class="muted">옮기기는 관리자가 해요.</small>
      </div>
    </template>
  </div>
</template>

<style scoped>
.ci { display: flex; flex-direction: column; gap: 8px; min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
.hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.hd b { font-size: 14.5px; font-weight: 600; }
.x { width: 28px; height: 28px; border-radius: 14px; display: grid; place-items: center; background: var(--button-bg); color: var(--text-secondary); }
.muted { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.err { margin: 0; font-size: 13px; color: var(--color-error); }
.ok { margin: 0; font-size: 12.5px; color: var(--color-success); }
.find { height: 34px; padding: 0 12px; border-radius: 12px; border: 0; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; }
.def { display: flex; align-items: center; gap: 10px; padding: 9px 11px; border-radius: 13px; background: var(--cell-bg); text-align: left; }
.def.on { box-shadow: inset 0 0 0 1.5px var(--color-info); }
.def.off { opacity: .55; cursor: default; }
.ck { flex: none; width: 18px; height: 18px; border-radius: 6px; display: grid; place-items: center; box-shadow: inset 0 0 0 1.5px var(--hairline); color: var(--color-info); }
.dn { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.dn b { font-size: 13.5px; font-weight: 600; }
.dn small { font-size: 12px; color: var(--text-secondary); }
.tag { flex: none; font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 9999px; }
.tag.moved { background: color-mix(in srgb, var(--color-success) 20%, transparent); }
.tag.stale { background: color-mix(in srgb, #e8590c 20%, transparent); }
.btns { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.btns small { margin-right: auto; }
.go { height: 34px; padding: 0 16px; border-radius: 9999px; font-size: 13.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.ghost { height: 34px; padding: 0 14px; border-radius: 9999px; font-size: 13px; color: var(--text-secondary); }
.go:disabled, .ghost:disabled { opacity: .45; cursor: default; }
.plan { padding: 12px; border-radius: 16px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 8px; }
.ph { display: flex; flex-direction: column; gap: 2px; }
.ph b { font-size: 14px; font-weight: 600; }
.ph small { font-size: 12px; color: var(--text-secondary); }
.steps { margin: 0; padding: 0; list-style: none; display: flex; flex-wrap: wrap; gap: 4px; counter-reset: s; }
.steps li { counter-increment: s; font-size: 12.5px; padding: 3px 9px; border-radius: 9999px; background: var(--field-bg); }
.steps li::before { content: counter(s) '. '; color: var(--text-tertiary); }
.steps li.start { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-success) 55%, transparent); }
.box { padding: 8px 10px; border-radius: 12px; }
.box.same { background: color-mix(in srgb, var(--color-info) 10%, transparent); }
.box.lossy { background: color-mix(in srgb, #e8590c 10%, transparent); }
.box.lane { background: color-mix(in srgb, #7c3aed 12%, transparent); }
.box.draft { background: var(--field-bg); }
.box ul.inl { list-style: none; padding: 0; flex-direction: row; flex-wrap: wrap; gap: 4px 10px; }
.box li.kept { color: var(--text-secondary); }
.plan { cursor: pointer; }
.plan.on { box-shadow: inset 0 0 0 1.5px var(--color-info); }
.plan.miss { cursor: default; opacity: .75; }
.ph b { display: inline-flex; align-items: center; gap: 6px; }
.werr { color: var(--color-error) !important; }
.drawn { font-size: 11.5px; color: var(--color-info); }
.steps li.known { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--color-info) 55%, transparent); }
h5 { margin: 0 0 4px; font-size: 12.5px; font-weight: 600; }
h5 small { display: block; font-weight: 400; color: var(--text-secondary); font-size: 11.5px; }
.box ul { margin: 0; padding-left: 16px; display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; line-height: 1.45; }
.okline { margin: 0; display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--color-success); }
.ghost.more { align-self: center; }
.again { color: #c2410c !important; line-height: 1.45; }
.box.res { background: var(--field-bg); }
.box.res ul { list-style: none; padding: 0; }
.box.res li { display: block; }
.box.res .rt::before { content: '— '; }
.box.res .rw { display: block; margin-left: 18px; font-size: 12px; }
.box.res li.made, .box.res li.reimported { color: var(--text-primary); }
.box.res li.linked, .box.res li.stale { color: var(--text-secondary); }
.box.res li.failed, .box.res li.missing { color: var(--color-error); }
.box.res li.gone { color: var(--text-secondary); }
.box.res .trim { display: block; margin-top: 6px; font-size: 12px; color: var(--text-secondary); line-height: 1.45; }
</style>
