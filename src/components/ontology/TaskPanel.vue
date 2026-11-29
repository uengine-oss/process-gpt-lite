<script setup>
// 일 하나: 이름 · 다른 이름 · 역할 · 건수 · 시작 비율 · 끝 비율, 앞뒤 일. 아래 actions 자리에 고정 · 은퇴 단추가 들어간다.
// v0.3: 역할을 누르면 역할 패널(emit role), 한 일이 여러 프로세스에 들 수 있어 속한 프로세스를 모두 보인다(emit proc).
// 녹화 rec-1815(「다음 일 · 앞 일 — 이건 여기 없어도 다 나오는 정보 · 열었다 펼쳤다 해도 · 중요한 건 얘에 대한 설정」): 역할 · 프로세스 한 줄
// 다음에 설정(actions 자리 — 일하는 방법 · 고정 · 양식 · 체크리스트 · 완료 기준)이 먼저 오고, 건수 · 비율 · 기간 · 출처 · 다음 일 · 앞 일은
// 접힌 「흐름 정보」로(기본 닫힘, 이 기기에 열림 상태 기억).
import { ref, computed, watch } from 'vue'
import { pct, dateKo, SOURCE_KO, taskName } from './fmt.js'
import { procsOf } from './mapView.js'
import { readOpen, writeOpen } from './formal.js'
import Icon from '../Icon.vue'

const props = defineProps({ task: { type: Object, required: true }, edges: { type: Array, default: () => [] }, processes: { type: Array, default: () => [] } })
const emit = defineEmits(['edge', 'role', 'proc'])
const t = computed(() => props.task)
const next = computed(() => props.edges.filter((e) => e.from === t.value.key).sort((a, b) => b.p - a.p))
const prev = computed(() => props.edges.filter((e) => e.to === t.value.key).sort((a, b) => b.n - a.n))
const sources = computed(() => Object.entries(t.value.sources || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]))
// a role routine's task (v0.3 kind habit): counted from habits, not cases
const habit = computed(() => t.value.kind === 'habit' && !t.value.n_cases)
const procs = computed(() => procsOf(t.value).map((k) => props.processes.find((p) => p.key === k)).filter(Boolean))
// the evidence list (OntoEvidence, in the actions slot below): which mails · chat messages this task was read from
function toEvidence(e) { e.currentTarget.closest('.tp')?.querySelector('[data-testid="onto-evidence"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
const flowOpen = ref(readOpen('onto.flowInfoOpen', false))
watch(flowOpen, (v) => writeOpen('onto.flowInfoOpen', v))
</script>

<template>
  <div class="tp">
    <p v-if="t.candidate" class="note">아직 후보인 일이에요. 이름을 확정하거나 다른 일과 합칠 수 있어요.</p>
    <p v-if="habit" class="note">역할 루틴의 일이에요. 같은 역할 사람들이 결과물 뒤에 혼자 이어서 해요(메일 · 인계 건이 아니라 습관에서 셈했어요).</p>
    <div v-if="t.aliases?.length" class="al">
      <span class="k">다른 이름</span>
      <span v-for="a in t.aliases" :key="a" class="chip">{{ a }}</span>
    </div>
    <dl class="kv top">
      <dt>역할</dt><dd><button v-if="t.role" class="lnk press" data-testid="onto-task-role" @click="emit('role', t.role)">{{ t.role }}</button><template v-else>–</template></dd>
      <template v-if="procs.length"><dt>프로세스</dt><dd class="procs"><button v-for="p in procs" :key="p.key" class="lnk press" @click="emit('proc', p.key)">{{ p.name }}<small v-if="p.kind === 'routine'"> · 루틴</small></button></dd></template>
    </dl>
    <div class="actions"><slot name="actions" /></div>
    <!-- 흐름 정보: 지도에서도 보이는 숫자와 앞뒤 일 — 접어 둔다 -->
    <div class="flow" :class="{ open: flowOpen }" data-testid="onto-task-flow-info">
      <button class="fh press" :aria-expanded="flowOpen" data-testid="onto-task-flow-toggle" @click="flowOpen = !flowOpen">
        <Icon name="chevron" :size="12" class="fchev" /><b>흐름 정보</b>
        <small>{{ habit ? `${t.n || 0}번` : `${t.n_cases || 0}건` }}<template v-if="next.length"> · 다음 일 {{ next.length }}</template><template v-if="prev.length"> · 앞 일 {{ prev.length }}</template></small>
      </button>
      <template v-if="flowOpen">
        <dl class="kv">
          <template v-if="habit"><dt>한 횟수</dt><dd><b>{{ t.n || 0 }}번</b></dd></template>
          <template v-else>
            <dt>건수</dt><dd><b>{{ t.n_cases }}건</b> <small>거친 횟수 {{ t.n }}번</small></dd>
            <dt>시작 비율</dt><dd>{{ pct(t.entry_share) }} <small>회사 전체 건 중 이 일로 시작한 건</small></dd>
            <dt>끝 비율</dt><dd>{{ pct(t.exit_share) }} <small>이 일에서 끝난 건</small></dd>
          </template>
          <template v-if="t.first_seen"><dt>본 기간</dt><dd>{{ dateKo(t.first_seen) }} ~ {{ dateKo(t.last_seen) }}</dd></template>
          <template v-if="sources.length"><dt>출처</dt><dd><template v-for="([k, n], i) in sources" :key="k"><i v-if="i" class="dot"> · </i><span>{{ SOURCE_KO[k] || k }}</span> {{ n }}</template>
            <button class="lnk ev press" data-testid="onto-task-evidence-link" @click="toEvidence">근거 보기</button></dd></template>
        </dl>
        <template v-if="next.length">
          <h4>다음 일</h4>
          <button v-for="e in next" :key="`n-${e.to}`" class="row press" @click="emit('edge', e)">
            <span>{{ taskName(e.to) }}</span><b>{{ pct(e.p) }}</b>
          </button>
        </template>
        <template v-if="prev.length">
          <h4>앞 일</h4>
          <button v-for="e in prev" :key="`p-${e.from}`" class="row press" @click="emit('edge', e)">
            <span>{{ taskName(e.from) }}</span><small>{{ e.n }}번</small>
          </button>
        </template>
      </template>
    </div>
  </div>
</template>

<style scoped>
.tp { display: flex; flex-direction: column; gap: 10px; }
.note { margin: 0; padding: 8px 12px; border-radius: 12px; font-size: 13px; background: var(--field-bg); color: var(--text-secondary); }
.al { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.al .k { font-size: 12.5px; color: var(--text-secondary); margin-right: 2px; }
.chip { font-size: 12.5px; padding: 2px 9px; border-radius: 9999px; background: var(--chip-bg); }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 7px 14px; margin: 0; font-size: 13.5px; align-items: baseline; }
.kv dt { color: var(--text-secondary); white-space: nowrap; }
.kv dd { margin: 0; font-variant-numeric: tabular-nums; }
.kv dd b { font-size: 17px; font-weight: 600; }
.kv small { font-size: 12px; color: var(--text-tertiary); }
.dot { font-style: normal; color: var(--text-tertiary); }
.lnk.ev { margin-left: 8px; font-size: 12.5px; color: var(--color-info); }
.lnk { text-align: left; text-decoration: underline; text-decoration-color: var(--hairline); text-underline-offset: 3px; }
.lnk:hover { text-decoration-color: currentColor; }
.procs { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
h4 { margin: 6px 0 -4px; font-size: 12.5px; font-weight: 500; color: var(--text-tertiary); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 10px; border-radius: 10px; background: var(--field-bg); font-size: 13.5px; text-align: left; }
.row b { font-weight: 600; font-variant-numeric: tabular-nums; }
.row small { color: var(--text-secondary); }
.actions:empty { display: none; }
.actions { display: flex; gap: 8px; flex-wrap: wrap; }
.actions > :deep(*) { flex: 1 1 100%; min-width: 0; }
.kv.top { gap: 5px 14px; }
.flow { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px; border-radius: 16px; background: var(--cell-bg); }
.fh { display: flex; align-items: baseline; gap: 7px; text-align: left; }
.fh b { font-size: 13px; font-weight: 600; color: var(--text-secondary); }
.fh small { font-size: 12px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }
.fchev { align-self: center; opacity: .55; transition: rotate .2s; }
.flow.open .fchev { rotate: 90deg; }
</style>
