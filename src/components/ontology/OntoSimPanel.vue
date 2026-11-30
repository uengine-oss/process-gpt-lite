<script setup>
// 시뮬레이션(녹화 rec-1815 「이걸로 했을 때 일이 어떤 식으로 가는지 시뮬레이션 해볼 수 있는 기능」) — POST /ontology/processes/:proc/simulate
// (모델 없음 · 쓰기 없음): 시작 일 · 금액 · 꺼 둔 컴퓨터 · 단계 모드를 넣고 돌리면 단계마다 레인 · 맡을 사람 · 고른 에이전트와 건너뛴 까닭 ·
// 템플릿 폴더 · 양식 · 체크포인트(완료 기준 — 목록 하나) · 멈추는 곳과 까닭. 지도 · BPMN 어느 탭에서든 한 걸음씩 칠하고(emit paint — BPMN 요소의 칠, 지도 일의 칠), 옆에 표와 경고.
// mode 'adopt' = 「채택」 단추와 「운영 › 이 프로세스의 단계」의 올리기 단추(target: 누른 단계): 같은 점검을 자동으로 돌려 경고를 보이고 「제안으로 /
// 자동으로」(경고가 있어도 관리자는 확인하고 채택 — 까닭이 결정 기록에) → emit adopt({status, reason, warnings, ack}). warnings 는 화면에 보인
// 경고 모두(서버 경고 + 넘길 사람 없는 AI 레인 — 까닭 글의 수와 같다), ack 는 확인 체크(서버도 자동으로 올릴 때 같은 점검을 다시 걸어 본다).
// emits paint(markers, taskMarks) · adopt({status, reason, warnings, ack}) · task(key) · mode(m)
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Icon from '../Icon.vue'
import { api } from '../../api.js'
import { simMarkers, simTaskMarks, simSummary, groupWarnings, allWarnings, adoptCheck, agentLabel, whyKo, minutesKo, nameOf, simBody } from './formal.js'

const props = defineProps({
  proc: { type: Object, required: true },
  call: { type: Function, default: null },
  admin: Boolean,
  tasks: { type: Array, default: () => [] }, // the BPMN tab's [{key, elementId}]
  lanes: { type: Array, default: () => [] }, // the BPMN tab's lanes — their people (꺼 둘 컴퓨터: 그 사람의 데스크톱)
  mode: { type: String, default: 'sim' }, // 'sim' | 'adopt'
  target: { type: String, default: '' }, // adopt: the stage the person pressed (운영 › 단계) — that choice is marked
  busy: { type: String, default: '' }, // the map's busy ('adopt' while adopting)
  recheck: { type: Number, default: 0 }, // (검토 N8) the server refused the adoption (409 — its check differs): check again, ask again
  notice: { type: String, default: '' }, // what the server said then
})
const emit = defineEmits(['paint', 'adopt', 'task', 'mode'])
const call = (...a) => (props.call || api)(...a)

const start = ref(props.proc.entries?.[0] || '')
const amountMan = ref('') // 만 원
// 꺼 둘 컴퓨터: 사람(id)마다, 또는 모두(true) — 그 사람의 데스크톱 CLI 를 못 쓰는 것으로 걸어 본다
const offline = ref([])
const allOff = ref(false)
const people = computed(() => {
  const out = new Map()
  for (const l of props.lanes || []) for (const p of l.people || []) { const id = typeof p === 'string' ? p : p.id || p.name; if (id && !out.has(id)) out.set(id, { id, name: nameOf(p) || id }) }
  return [...out.values()]
})
const stage = ref(props.proc.status === 'adopted' ? 'adopted' : 'suggested')
const r = ref(null)
const err = ref('')
const running = ref(false)
const cursor = ref(-1)
let seq = 0
async function run() {
  const my = ++seq
  running.value = true; err.value = ''; stop()
  try {
    // (채택 전 점검은 시뮬레이션의 입력을 쓰지 않고 서버가 자동으로 올릴 때 다시 거는 점검과 같은 것만 보낸다 — 화면과 서버의 경고 수가 같게:
    // formal.js simBody · ADOPT_SIM)
    const body = simBody(props.mode, { start: start.value, amountMan: amountMan.value, offline: offline.value, allOff: allOff.value, stage: stage.value })
    const x = await call(`/ontology/processes/${encodeURIComponent(props.proc.key)}/simulate`, { method: 'POST', body })
    if (my !== seq) return
    r.value = x
    cursor.value = props.mode === 'adopt' ? -1 : 0
  } catch (e) { if (my === seq) { err.value = e.status === 404 ? '시뮬레이션을 아직 돌릴 수 없어요 — 서버가 이 기능을 아직 몰라요.' : e.message; r.value = null } } finally { if (my === seq) running.value = false }
}
onMounted(run)
watch(() => props.proc.key, () => { start.value = props.proc.entries?.[0] || ''; run() })
// (from the stepper to the check, or back: the check walks as 자동 — again)
watch(() => props.mode, (m, was) => { if (m !== was && (m === 'adopt' || was === 'adopt')) { ack.value = false; run() } })
// (the server's check found more than this one showed: walk it again, the person ticks again for the new count)
watch(() => props.recheck, (n, was) => { if (n !== was) { ack.value = false; run() } })

const steps = computed(() => r.value?.steps || [])
const cur = computed(() => steps.value[cursor.value] || null)
// 서버 경고 + 넘길 사람 없는 AI 레인(서버는 경고하지 않는다)
const groups = computed(() => groupWarnings(allWarnings(r.value)))
const summary = computed(() => (r.value ? simSummary(r.value.summary || {}) : []))
const check = computed(() => adoptCheck(r.value))
watch([steps, cursor, () => props.tasks, () => props.mode], () => { const off = props.mode === 'adopt' || !steps.value.length; emit('paint', off ? null : simMarkers(steps.value, props.tasks, cursor.value), off ? null : simTaskMarks(steps.value, cursor.value)) }, { immediate: true })

// ---------- 한 걸음씩 ----------
let timer = 0
const playing = ref(false)
function stop() { clearInterval(timer); playing.value = false }
function play() {
  if (playing.value) { stop(); return }
  if (cursor.value >= steps.value.length - 1) cursor.value = 0
  playing.value = true
  timer = setInterval(() => { if (cursor.value >= steps.value.length - 1) stop(); else cursor.value += 1 }, 1100)
}
const go = (d) => { stop(); cursor.value = Math.max(0, Math.min(steps.value.length - 1, cursor.value + d)) }
onBeforeUnmount(() => { stop(); emit('paint', null, null) })
// (the table scrolls by itself — not the whole panel)
const rowEls = ref([])
const tblEl = ref(null)
watch(cursor, (i) => {
  const box = tblEl.value, row = rowEls.value[i]
  if (!box || !row) return
  const top = row.offsetTop
  if (top < box.scrollTop) box.scrollTo({ top, behavior: 'smooth' })
  else if (top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: top + row.offsetHeight - box.clientHeight, behavior: 'smooth' })
})

const toggleOff = (a) => { offline.value = offline.value.includes(a) ? offline.value.filter((x) => x !== a) : [...offline.value, a] }
const whoOf = (s) => (s.agent && s.kind !== 'person' ? agentLabel(s.agent) : nameOf(s.person) || '맡을 사람 없음')
const KIND_KO = { agent: 'AI', draft: '초안', person: '사람' }

// ---------- 채택 ----------
const ack = ref(false)
const LADDER = [
  { key: 'suggested', ko: '제안으로', tip: '이 일로 보이는 요청이 오면 진행할지 묻고, 단계마다 사람이 정해요.' },
  { key: 'adopted', ko: '자동으로', tip: '요청이 오면 저절로 시작하고 사람은 지켜봐요. 사람 단계는 에이전트가 초안을 먼저 만들어 둬요.' },
]
function adopt(st) {
  if (!props.admin || props.busy || (!check.value.ok && !ack.value)) return
  emit('adopt', { status: st, reason: check.value.reason, warnings: check.value.n, ack: check.value.ok || ack.value })
}
</script>

<template>
  <div class="sp" data-testid="onto-sim-panel" :data-mode="mode">
    <!-- 입력 -->
    <div v-if="mode === 'sim'" class="sec inp">
      <label class="row"><span>시작 일</span>
        <select v-model="start" data-testid="onto-sim-start"><option v-for="t in proc.tasks || []" :key="t" :value="t">{{ t }}</option></select>
      </label>
      <label class="row"><span>금액</span>
        <span class="amt"><input v-model="amountMan" type="number" min="0" step="100" inputmode="numeric" placeholder="예: 1200" data-testid="onto-sim-amount" /><i>만 원</i></span>
      </label>
      <div class="row top"><span>꺼 둘 컴퓨터</span>
        <span class="chips">
          <button class="tg press" :class="{ on: allOff }" :aria-pressed="allOff" data-testid="onto-sim-offline-all" @click="allOff = !allOff">모두{{ allOff ? ' 꺼짐' : '' }}</button>
          <template v-if="!allOff">
            <button v-for="p in people" :key="p.id" class="tg press" :class="{ on: offline.includes(p.id) }" :aria-pressed="offline.includes(p.id)" data-testid="onto-sim-offline" :data-person="p.id" @click="toggleOff(p.id)">{{ p.name }}{{ offline.includes(p.id) ? ' 꺼짐' : '' }}</button>
          </template>
        </span>
      </div>
      <div class="row"><span>단계</span>
        <span class="seg2" role="radiogroup" aria-label="단계">
          <button role="radio" class="press" :aria-checked="stage === 'suggested'" :class="{ on: stage === 'suggested' }" @click="stage = 'suggested'">제안</button>
          <button role="radio" class="press" :aria-checked="stage === 'adopted'" :class="{ on: stage === 'adopted' }" @click="stage = 'adopted'">자동</button>
        </span>
      </div>
      <button class="go press" :disabled="running" data-testid="onto-sim-run" @click="run">{{ running ? '걸어 보는 중…' : r ? '다시 돌려 보기' : '돌려 보기' }}</button>
      <small class="muted">모델을 부르지 않고, 아무것도 저장하지 않아요. 지금 지도 · 레인 · 단계 설정으로 걸어 봐요.</small>
    </div>
    <p v-if="mode === 'adopt'" class="muted">채택하기 전에 지금 설정으로 한 건을 걸어 봤어요. 경고가 있으면 까닭을 보고 정하세요.</p>

    <p v-if="err" class="err" data-testid="onto-sim-error">{{ err }}</p>
    <p v-else-if="running && !r" class="muted pulse">걸어 보는 중…</p>

    <template v-if="r">
      <!-- 요약 -->
      <div class="sum" data-testid="onto-sim-summary"><span v-for="(x, i) in summary" :key="i" class="pill">{{ x }}</span></div>

      <!-- 경고 -->
      <div v-if="groups.length" class="warns" data-testid="onto-sim-warnings">
        <details v-for="g in groups" :key="g.kind" class="wg" :open="g.items.length <= 2">
          <summary><i class="dot" /><b>{{ g.title || g.items[0].text }}</b><small v-if="g.items.length > 1">{{ g.items.length }}</small></summary>
          <ul><li v-for="(w, i) in g.items" :key="i">{{ w.text }}</li></ul>
        </details>
      </div>
      <p v-else class="okline" data-testid="onto-sim-ok"><Icon name="check" :size="13" /> 경고 없이 끝까지 갔어요.</p>

      <!-- 채택 -->
      <div v-if="mode === 'adopt'" class="sec adopt" data-testid="onto-adopt">
        <template v-if="admin">
          <p v-if="notice" class="err" data-testid="onto-adopt-recheck">{{ notice }} 점검을 다시 걸었어요 — 지금 경고 {{ check.n }}개를 보고 다시 확인해 주세요.</p>
          <label v-if="!check.ok" class="ack"><input v-model="ack" type="checkbox" data-testid="onto-adopt-ack" /> 경고 {{ check.n }}개를 봤고, 그래도 채택해요 — 까닭이 결정 기록에 남아요</label>
          <div class="choices">
            <button v-for="c in LADDER" :key="c.key" class="choice press" :class="{ cur: proc.status === c.key, want: target === c.key }" :disabled="!!busy || (!check.ok && !ack) || proc.status === c.key" :data-testid="`onto-adopt-${c.key}`" @click="adopt(c.key)">
              <b>{{ busy === 'adopt' ? '바꾸는 중…' : c.ko }}<small v-if="proc.status === c.key"> · 지금</small></b><small>{{ c.tip }}</small>
            </button>
          </div>
          <small class="muted">새로 들어오는 건부터 적용돼요. 진행 중인 건은 시작할 때 방식 그대로 가요.</small>
        </template>
        <p v-else class="muted">채택은 관리자가 해요. 점검 결과는 누구나 볼 수 있어요.</p>
        <button class="lnk press" data-testid="onto-adopt-steps" @click="emit('mode', 'sim')">한 걸음씩 보기 ›</button>
      </div>

      <!-- 한 걸음씩 -->
      <template v-if="mode === 'sim' && steps.length">
        <div class="stepper" data-testid="onto-sim-stepper">
          <button class="ib press" :disabled="cursor <= 0" aria-label="앞 단계" @click="go(-1)"><Icon name="back" :size="14" /></button>
          <button class="ib play press" :aria-label="playing ? '멈추기' : '처음부터 차례로'" data-testid="onto-sim-play" @click="play">{{ playing ? '멈추기' : '차례로' }}</button>
          <button class="ib press" :disabled="cursor >= steps.length - 1" aria-label="다음 단계" data-testid="onto-sim-next" @click="go(1)"><Icon name="chevron" :size="14" /></button>
          <small class="pos">{{ cursor + 1 }} / {{ steps.length }} 단계</small>
        </div>
        <ol ref="tblEl" class="tbl" data-testid="onto-sim-steps">
          <li v-for="(s, i) in steps" :key="i" :ref="(el) => (rowEls[i] = el)" class="tr press" :class="{ cur: i === cursor, past: i < cursor, stop: s.stop }" data-testid="onto-sim-step" :data-task="s.task" @click="stop(); cursor = i">
            <span class="no">{{ i + 1 }}</span>
            <span class="tn"><b>{{ s.task }}</b><small>{{ s.lane || '–' }} · {{ whoOf(s) }}</small></span>
            <span v-if="s.parallel" class="st par">나란히</span>
            <span v-if="s.stop" class="st">멈춤</span>
            <span v-else-if="KIND_KO[s.kind] || s.agent" class="st" :class="s.kind === 'person' ? 'pp' : 'ai'">{{ KIND_KO[s.kind] || 'AI' }}</span>
          </li>
        </ol>
        <!-- 지금 단계 -->
        <div v-if="cur" class="sec det" data-testid="onto-sim-detail">
          <div class="dh"><b>{{ cur.task }}</b><button class="lnk press" @click="emit('task', cur.task)">단계 설정 ›</button></div>
          <dl class="kv">
            <dt>레인</dt><dd>{{ cur.lane || '–' }}</dd>
            <dt>맡을 사람</dt><dd :class="{ wtxt: !cur.person && cur.kind !== 'agent' }">{{ nameOf(cur.person) || (cur.kind === 'agent' ? '없음 — AI 가 끝까지' : '없음') }}</dd>
            <dt>에이전트</dt><dd>
              <template v-if="cur.agent">{{ agentLabel(cur.agent) }}</template><template v-else>부르지 않음</template>
              <ul v-if="cur.tried?.length" class="tried"><li v-for="t in cur.tried" :key="t.agent">{{ agentLabel(t.agent) }} 건너뜀 — {{ whyKo(t.why) }}</li></ul>
            </dd>
            <template v-if="cur.folders?.length"><dt>템플릿 폴더</dt><dd><span v-for="(f, i) in cur.folders" :key="f.folderId || f" :class="{ wtxt: f.readable === false }" :title="f.readable === false ? '읽을 수 없어요' : ''">{{ i ? ' · ' : '' }}{{ f.label || f }}<template v-if="f.readable === false"> (읽을 수 없음)</template></span></dd></template>
            <template v-if="cur.form"><dt>양식</dt><dd>{{ cur.form.name || cur.form }}</dd></template>
            <dt>체크포인트</dt><dd data-testid="onto-sim-checkpoints"><ul v-if="cur.checkpoints?.length" class="lst done"><li v-for="c in cur.checkpoints" :key="c">{{ c }}</li></ul><span v-else class="wtxt">없음</span></dd>
            <template v-if="cur.stop || cur.why"><dt>멈추는 곳</dt><dd class="why">{{ cur.why || '여기서 멈춰요' }}</dd></template>
            <template v-if="cur.pinned"><dt>고정</dt><dd>무조건 하는 일</dd></template>
            <template v-if="cur.typicalMin"><dt>보통 시간</dt><dd>{{ minutesKo(cur.typicalMin) }}</dd></template>
            <template v-if="cur.next?.to"><dt>다음</dt><dd>{{ cur.next.to }}<small v-if="cur.next.why" class="nwhy"> — {{ cur.next.why }}</small></dd></template>
          </dl>
        </div>
      </template>
      <p v-else-if="mode === 'sim'" class="muted">걸어 볼 단계가 없어요.</p>
    </template>
  </div>
</template>

<style scoped>
.sp { display: flex; flex-direction: column; gap: 10px; word-break: keep-all; overflow-wrap: anywhere; min-width: 0; }
.muted { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.err { margin: 0; font-size: 13px; color: var(--color-error); }
.sec { padding: 12px; border-radius: 16px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.row { display: flex; align-items: center; gap: 10px; font-size: 13px; }
.row.top { align-items: flex-start; }
.row > span:first-child { flex: none; width: 76px; color: var(--text-secondary); }
.row select { flex: 1; min-width: 0; height: 32px; padding: 0 8px; border-radius: 10px; border: 0; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; }
.amt { flex: 1; display: inline-flex; align-items: center; gap: 6px; }
.amt input { width: 100%; min-width: 0; height: 32px; padding: 0 10px; border-radius: 10px; border: 0; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; }
.amt i { font-style: normal; color: var(--text-secondary); white-space: nowrap; }
.chips { display: flex; flex-wrap: wrap; gap: 5px; }
.tg { height: 28px; padding: 0 11px; border-radius: 14px; font-size: 12.5px; background: var(--field-bg); color: var(--text-secondary); }
.tg.on { background: color-mix(in srgb, #e8590c 20%, transparent); color: var(--text-primary); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 50%, transparent); }
.seg2 { display: inline-flex; padding: 2px; border-radius: 9999px; background: var(--field-bg); }
.seg2 button { height: 28px; padding: 0 14px; border-radius: 9999px; font-size: 12.5px; color: var(--text-secondary); }
.seg2 button.on { background: var(--ink); color: var(--ink-inverse); font-weight: 600; }
.go { height: 36px; padding: 0 16px; border-radius: 9999px; font-size: 13.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.go:disabled { opacity: .5; cursor: default; }
.sum { display: flex; flex-wrap: wrap; gap: 5px; }
.pill { font-size: 12.5px; padding: 3px 10px; border-radius: 9999px; background: var(--field-bg); font-variant-numeric: tabular-nums; }
.warns { display: flex; flex-direction: column; gap: 5px; }
.wg { border-radius: 12px; background: color-mix(in srgb, #e8590c 10%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 32%, transparent); padding: 7px 10px; }
.wg summary { display: flex; align-items: center; gap: 7px; cursor: pointer; font-size: 13px; list-style: none; }
.wg summary::-webkit-details-marker { display: none; }
.wg summary small { margin-left: auto; font-size: 11.5px; font-weight: 700; min-width: 20px; height: 20px; border-radius: 10px; display: grid; place-items: center; background: #e8590c; color: #fff; }
.wg .dot { flex: none; width: 8px; height: 8px; border-radius: 4px; background: #e8590c; }
.wg ul { margin: 6px 0 0; padding-left: 16px; display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; line-height: 1.45; color: var(--text-secondary); }
.okline { margin: 0; display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--color-success); }
.adopt { gap: 10px; }
.ack { display: flex; align-items: flex-start; gap: 8px; font-size: 12.5px; line-height: 1.45; }
.ack input { margin-top: 2px; }
.choices { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.choice { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; padding: 10px 12px; border-radius: 14px; text-align: left; background: var(--ink); color: var(--ink-inverse); }
.choice b { font-size: 14px; font-weight: 600; }
.choice small { font-size: 11.5px; line-height: 1.4; opacity: .75; }
.choice:disabled { opacity: .4; cursor: default; }
.choice.want { box-shadow: 0 0 0 2px var(--color-info); }
.choice.cur { background: var(--field-bg); color: var(--text-primary); }
.lnk { align-self: flex-start; font-size: 12.5px; color: var(--color-info); }
.stepper { display: flex; align-items: center; gap: 6px; }
.ib { height: 30px; min-width: 30px; padding: 0 8px; border-radius: 15px; display: inline-grid; place-items: center; background: var(--field-bg); font-size: 12.5px; }
.ib:disabled { opacity: .35; cursor: default; }
.ib .icon, .ib svg { display: block; }
.stepper .ib:first-child :deep(svg) { rotate: 0deg; }
.ib.play { padding: 0 13px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.pos { margin-left: auto; font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tbl { position: relative; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; max-height: 260px; overflow-y: auto; scrollbar-width: thin; }
.tr { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 10px; cursor: pointer; text-align: left; }
.tr:hover { background: var(--field-bg); }
.tr.cur { background: color-mix(in srgb, var(--color-info) 16%, transparent); box-shadow: inset 0 0 0 1.5px var(--color-info); }
.tr.past { opacity: .62; }
.tr .no { flex: none; width: 20px; height: 20px; border-radius: 10px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: var(--field-bg); }
.tr.past .no { background: color-mix(in srgb, var(--color-success) 30%, transparent); }
.tn { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.tn b { font-size: 13px; font-weight: 600; }
.tn small { font-size: 11.5px; color: var(--text-secondary); }
.st { flex: none; font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 9999px; background: color-mix(in srgb, var(--color-warning, #b26a00) 22%, transparent); }
.st.ai { background: color-mix(in srgb, #7c3aed 22%, transparent); }
.st.pp { background: var(--field-bg); }
.st.par { background: color-mix(in srgb, var(--color-info) 18%, transparent); }
.nwhy { color: var(--text-secondary); }
.det .dh { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.det .dh b { font-size: 14.5px; }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0; font-size: 13px; }
.kv dt { color: var(--text-secondary); white-space: nowrap; }
.kv dd { margin: 0; min-width: 0; }
.tried, .lst { margin: 4px 0 0; padding-left: 16px; display: flex; flex-direction: column; gap: 2px; font-size: 12px; color: var(--text-secondary); line-height: 1.4; }
.lst { margin-top: 0; color: var(--text-primary); font-size: 12.5px; }
.lst.done { list-style: '✓ '; }
.why { color: var(--text-primary); }
.wtxt { color: #e8590c; }
</style>
