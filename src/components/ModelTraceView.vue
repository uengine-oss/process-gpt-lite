<script setup>
// 모델 호출 기록 (change model-call-trace): the runs of the company, newest first; one run as a tree with time bars; one call's prompt, limit, tokens
// and — in the administrator's own runs, where they turned it on — its words; two runs side by side. Server routes/modelTrace.js; the document is
// docs/model-call-trace/format.md, the sums src/modelTrace.js.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { api } from '../api.js'
import { saveBlob } from '../download.js'
import { attr, compareRuns, limitUse, promptOf, treeRows } from '../modelTrace.js'
import Icon from './Icon.vue'

const emit = defineEmits(['close'])
const FEATURES = { chat: '채팅', browser: '브라우저', panel_app: '패널 앱', mission: '예약 작업', skill: '스킬', mail: '메일', meeting: '회의', speech: '받아쓰기', team: '팀', process: '프로세스', workroom: '업무방', knowledge: '지식', mining: '마이닝',
  improve: '프로세스 개선', office_doc: '문서', craft: '디자인', process_map: '프로세스 지도', context: '맥락', agenda: '일정', local_agent: '내 PC 에이전트', strategy: '전략', policy: '정책', other: '기타' }
const HOURS = { 1: '지난 1시간', 24: '지난 24시간', 168: '지난 7일', 0: '전체 기간' }
const RESULTS = { '': '모든 결과', failed: '오류·끊김 있음', cut: '답이 끊김', error: '오류' }
const STATUS = { ok: '정상', cut: '답이 끊김', error: '오류' }
const ERRORS = { refused: '모델 회사가 요청을 거절했어요', cut: '답 길이 한도에 닿아 답이 중간에 끊겼어요', unread: '답이 비었거나 형식에 맞지 않아 읽지 못했어요', timeout: '정한 시간 안에 답이 오지 않았어요', aborted: '사람이나 서버가 모델의 작업을 멈췄어요', network: '모델 서버에 연결하지 못했어요', error: '오류가 났어요' }
const BODY = { off: '당시에는 주고받은 글을 남기는 설정이 꺼져 있었어요.', excluded: '이 작업에서 주고받은 글은 설정을 켜도 남기지 않아요.', private: '다른 사람의 실행에서 주고받은 글은 관리자도 볼 수 없어요.', lost: '데이터베이스에 연결되지 않아 주고받은 글을 저장하지 못했어요.', expired: '보관 기한이 지나 주고받은 글을 지웠어요.', erased: '대화를 지웠거나 주고받은 글을 남기는 설정을 꺼서, 남겨 둔 글을 지웠어요.' }
const FIELDS = { version: '지시문 버전', model: '모델', limit: '답 길이 한도', effort: '생각 깊이', temperature: '온도', status: '결과' }
const ROLES = { system: '모델에 보낸 지시문', developer: '모델에 보낸 지시문', user: '모델에 보낸 내용', assistant: '모델', tool: '도구' }

const filter = ref({ feature: '', prompt: '', hours: 24, status: '' })
const names = ref([])
const runs = ref([]), next = ref(null), loading = ref(false), err = ref('')
const doc = ref(null), picked = ref(null), opening = ref('')
const pairing = ref(false), other = ref(null)
const box = ref(null)

let asked = 0
async function load(more = false) {
  const mine = ++asked
  loading.value = true; err.value = ''
  const f = filter.value, p = new URLSearchParams({ limit: '50' })
  if (f.feature) p.set('feature', f.feature)
  if (f.prompt) p.set('prompt', f.prompt)
  if (f.status) p.set('status', f.status)
  if (Number(f.hours)) p.set('from', new Date(Date.now() - f.hours * 3600_000).toISOString())
  if (more && next.value) p.set('before', next.value)
  try {
    const r = await api(`/admin/model-trace/runs?${p}`)
    if (mine !== asked) return
    runs.value = more ? [...runs.value, ...r.runs] : r.runs; next.value = r.next
  } catch (e) { if (mine === asked) err.value = e?.message || '기록을 불러오지 못했어요.' } finally { if (mine === asked) loading.value = false }
}
async function openRun(r) {
  opening.value = r.id; err.value = ''
  try {
    const d = await api(`/admin/model-trace/runs/${r.id}`)
    if (opening.value !== r.id) return
    if (pairing.value) { other.value = d; pairing.value = false } else {
      doc.value = d; other.value = null
      // (what went wrong first, so it is in view without looking for it)
      picked.value = (d.spans.find((s) => s.kind === 'call' && s.status !== 'ok' && !stopped(s)) || d.spans.find((s) => s.kind === 'call'))?.span_id || null
    }
  } catch (e) { err.value = e?.message || '기록을 불러오지 못했어요.' } finally { if (opening.value === r.id) opening.value = '' }
}
function back() { if (other.value) other.value = null; else if (pairing.value) pairing.value = false; else doc.value = null }
function save() { saveBlob(new Blob([JSON.stringify(doc.value, null, 2)], { type: 'application/json' }), `model-trace-${doc.value.run.id.slice(0, 12)}.json`) }

const rows = computed(() => (doc.value ? treeRows(doc.value) : []))
const span = computed(() => doc.value?.spans.find((s) => s.span_id === picked.value) || null)
const template = computed(() => span.value && promptOf(doc.value, span.value))
const pairs = computed(() => (doc.value && other.value ? compareRuns(doc.value, other.value) : []))
const retried = computed(() => { const id = span.value?.links?.find((l) => l.rel === 'retry_of')?.span_id; return id ? doc.value.spans.find((s) => s.span_id === id) || null : null })
// (a call a person or the server stopped is not a failure)
const stopped = (s) => attr(s, 'error.type') === 'aborted'
const label = (s) => (stopped(s) ? '멈춤' : STATUS[s.status])
const cls = (s) => (stopped(s) ? 'halt' : s.status)
const secs = (ms) => (ms < 1000 ? `${Math.round(ms)}ms` : ms < 60_000 ? `${(ms / 1000).toFixed(1)}초` : `${Math.floor(ms / 60_000)}분 ${Math.round((ms % 60_000) / 1000)}초`)
const n = (v) => (v == null ? '–' : Number(v).toLocaleString())
const when = (t) => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
const textOf = (p) => p.content ?? p.arguments ?? p.response ?? ''
const value = (s, f) => (f === 'status' ? label(s) : attr(s, { version: 'gen_ai.prompt.version', model: 'gen_ai.request.model', limit: 'gen_ai.request.max_tokens', effort: 'gen_ai.request.reasoning.level', temperature: 'gen_ai.request.temperature' }[f]) ?? '–')
const media = (s) => (attr(s, 'pgpt.input.media') || []).map((m) => `${m.type} ${m.bytes >= 1048576 ? `${(m.bytes / 1048576).toFixed(1)}MB` : `${Math.max(1, Math.round(m.bytes / 1024))}KB`}`).join(' · ')

function esc(e) { if (e.key !== 'Escape') return; e.stopPropagation(); if (doc.value) back(); else emit('close') }
onMounted(() => { load(); box.value?.focus(); api('/admin/model-trace/prompts').then((r) => { names.value = r.names }).catch(() => {}) })
onBeforeUnmount(() => { asked++ })
</script>

<template>
  <Teleport to="body">
    <div ref="box" class="mt" role="dialog" aria-modal="true" aria-label="모델 사용 기록" tabindex="-1" data-test="mt-view" @keydown="esc">
      <header>
        <button v-if="doc" class="ib press back" aria-label="뒤로" data-test="mt-back" @click="back"><Icon name="back" :size="18" /></button>
        <h2>모델 사용 기록</h2>
        <button class="ib press reload" aria-label="새로 고침" title="새로 고침" data-test="mt-reload" @click="load()"><Icon name="refresh" :size="17" /></button>
        <button class="ib press" aria-label="닫기" data-test="mt-close" @click="emit('close')"><Icon name="close" :size="18" /></button>
      </header>
      <div class="cols" :class="{ one: doc && !pairing }">
        <section class="runs" aria-label="실행 목록">
          <div class="filters">
            <select v-model="filter.feature" class="in" aria-label="기능" data-test="mt-feature" @change="load()"><option value="">모든 기능</option><option v-for="(t, k) in FEATURES" :key="k" :value="k">{{ t }}</option></select>
            <select v-if="names.length" v-model="filter.prompt" class="in" aria-label="지시문" data-test="mt-prompt" @change="load()"><option value="">모든 지시문</option><option v-for="t in names" :key="t" :value="t" data-no-i18n>{{ t }}</option></select>
            <select v-model="filter.hours" class="in" aria-label="기간" data-test="mt-hours" @change="load()"><option v-for="(t, k) in HOURS" :key="k" :value="Number(k)">{{ t }}</option></select>
            <select v-model="filter.status" class="in" aria-label="결과" data-test="mt-status" @change="load()"><option v-for="(t, k) in RESULTS" :key="k" :value="k">{{ t }}</option></select>
          </div>
          <p v-if="pairing" class="pairing" role="status" data-test="mt-pairing">비교할 실행을 골라 주세요. <button class="link" @click="pairing = false">고르기 취소</button></p>
          <p v-if="err" class="ferr" role="alert" data-test="mt-error">{{ err }}</p>
          <ul>
            <li v-for="r in runs" :key="r.id">
              <button class="run" :class="{ on: doc?.run.id === r.id, busy: opening === r.id }" :data-status="r.status" data-test="mt-run" @click="openRun(r)">
                <span class="top"><b>{{ FEATURES[r.feature] || r.feature }}</b><i v-if="r.mine" class="me">내 실행</i>
                  <em v-if="r.cuts" class="tag cut" data-test="mt-run-cut">답이 끊김</em><em v-if="r.errors" class="tag error">오류</em></span>
                <span v-if="r.prompts?.length" class="names" data-no-i18n>{{ r.prompts.join(' · ') }}</span>
                <span class="sub"><span>{{ when(r.start_time) }}</span><span>호출 {{ r.calls }}번</span><span>{{ secs(r.duration_ms) }}</span><span>{{ n(r.usage.input_tokens + r.usage.output_tokens) }} 토큰</span></span>
              </button>
            </li>
          </ul>
          <p v-if="!runs.length && !loading && !err" class="empty" data-test="mt-empty">고른 조건에 맞는 기록이 없어요. 조건을 바꿔 보세요.</p>
          <button v-if="next" class="more press" :disabled="loading" data-test="mt-more" @click="load(true)">더 보기</button>
          <p v-if="loading && !runs.length" class="empty">불러오는 중…</p>
        </section>

        <section v-if="doc && other" class="detail" aria-label="두 실행 비교" data-test="mt-compare">
          <div class="sum"><b>두 실행 비교</b><span class="grow" /><button class="sbtn press" data-test="mt-compare-end" @click="other = null">비교 끝내기</button></div>
          <table class="cmp">
            <thead><tr><th>호출</th><th v-for="d in [doc, other]" :key="d.run.id">{{ when(d.run.start_time) }}<small>호출 {{ d.run.calls }}번 · {{ secs(d.run.duration_ms) }}</small></th></tr></thead>
            <tbody>
              <tr v-for="(p, i) in pairs" :key="i" data-test="mt-pair" :data-diff="p.diff.join(' ')">
                <th><span data-no-i18n>{{ p.name }}</span><small v-if="p.diff.length" class="dif">다른 항목: <template v-for="(f, j) in p.diff" :key="f">{{ j ? ', ' : '' }}<span>{{ FIELDS[f] }}</span></template></small></th>
                <td v-for="(s, k) in [p.a, p.b]" :key="k">
                  <template v-if="s">
                    <em class="tag" :class="cls(s)">{{ label(s) }}</em>
                    <span class="line">{{ secs(s.duration_ms) }} · {{ n(attr(s, 'gen_ai.usage.output_tokens')) }} / {{ attr(s, 'gen_ai.request.max_tokens') ? n(attr(s, 'gen_ai.request.max_tokens')) : '한도 미설정' }}</span>
                    <span v-for="f in p.diff.filter((x) => x !== 'status')" :key="f" class="line on"><span>{{ FIELDS[f] }}</span> <span data-no-i18n>{{ value(s, f) }}</span></span>
                  </template>
                  <span v-else class="none">이 실행에는 없어요</span>
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section v-else-if="doc" class="detail" aria-label="실행" data-test="mt-run-detail">
          <div class="sum">
            <b>{{ FEATURES[doc.run.feature] || doc.run.feature }}</b><span>{{ when(doc.run.start_time) }}</span><span>호출 {{ doc.run.calls }}번</span><span>{{ secs(doc.run.duration_ms) }}</span>
            <span class="grow" />
            <button class="sbtn press" data-test="mt-pair-start" @click="pairing = true">다른 실행과 비교</button>
            <button class="sbtn press" data-test="mt-download" @click="save"><Icon name="down" :size="14" /> JSON 내려받기</button>
          </div>
          <p v-if="doc.run.cuts" class="alert" role="status" data-test="mt-cut-note"><Icon name="alert" :size="15" /><span>이 실행에서 답 길이 한도에 닿아 답이 중간에 끊긴 기록이 {{ doc.run.cuts }}개 있어요.</span></p>
          <p v-if="doc.truncated" class="hint">한 실행에서 모델을 쓴 횟수가 1,000번을 넘어 앞의 일부 기록만 보여요.</p>
          <ol class="tree" data-test="mt-tree">
            <li v-for="r in rows" :key="r.span.span_id">
              <button class="row" :class="[cls(r.span), r.span.kind, { on: picked === r.span.span_id }]" :data-kind="r.span.kind" :data-status="r.span.status" :data-depth="r.depth" data-test="mt-span" @click="picked = r.span.span_id">
                <span class="nm" :style="{ paddingLeft: `${Math.min(r.depth, 6) * 16}px` }"><Icon v-if="r.span.kind !== 'call'" :name="r.span.kind === 'agent' ? 'team' : 'branch'" :size="13" /><span v-if="r.span.name === 'deepagents'">에이전트에 맡긴 일</span><span v-else data-no-i18n>{{ r.span.name }}</span>
                  <em v-if="r.span.status !== 'ok'" class="tag" :class="cls(r.span)">{{ label(r.span) }}</em><em v-if="r.span.links?.length" class="tag">다시 시도한 기록</em></span>
                <span class="bar" aria-hidden="true"><i :style="{ left: `${r.left}%`, width: `${r.width}%` }" /></span>
                <span class="ms">{{ secs(r.span.duration_ms) }}</span>
              </button>
            </li>
          </ol>

          <div v-if="span" class="info" data-test="mt-call">
            <h3><span v-if="span.name === 'deepagents'">에이전트에 맡긴 일</span><span v-else data-no-i18n>{{ span.name }}</span><em v-if="span.status !== 'ok'" class="tag" :class="cls(span)">{{ label(span) }}</em></h3>
            <p v-if="attr(span, 'error.type') || span.status === 'cut'" class="why" :class="span.status" data-test="mt-why">{{ ERRORS[attr(span, 'error.type')] || ERRORS.cut }}<template v-if="attr(span, 'pgpt.error.status')"> ({{ attr(span, 'pgpt.error.status') }})</template></p>
            <p v-if="retried" class="hint">앞의 <button class="link" @click="picked = retried.span_id">끊기거나 실패한 호출</button>을 다시 시도한 기록이에요. 누르면 그 기록으로 이동해요.</p>
            <p v-if="span.kind === 'agent'" class="hint">에이전트가 일하면서 쓴 모델은 이 기록에 남지 않아요.</p>
            <template v-if="span.kind === 'call'">
              <div v-if="limitUse(span)" class="limit" :class="span.status" data-test="mt-limit">
                <span><span>답 길이 한도</span> <b>{{ n(limitUse(span).used) }}</b> / {{ n(limitUse(span).max) }} 토큰</span>
                <span class="meter" aria-hidden="true"><i :style="{ width: `${(limitUse(span).share || 0) * 100}%` }" /></span>
              </div>
              <dl>
                <div><dt>모델</dt><dd data-no-i18n>{{ attr(span, 'gen_ai.request.model') }}</dd></div>
                <div><dt>입력</dt><dd>{{ n(attr(span, 'gen_ai.usage.input_tokens')) }} 토큰</dd></div>
                <div><dt>출력</dt><dd>{{ n(attr(span, 'gen_ai.usage.output_tokens')) }} 토큰</dd></div>
                <div v-if="attr(span, 'gen_ai.usage.reasoning.output_tokens')"><dt>답변에 쓴 토큰 중 생각에 쓴 양</dt><dd>{{ n(attr(span, 'gen_ai.usage.reasoning.output_tokens')) }} 토큰</dd></div>
                <div v-if="!limitUse(span)"><dt>답 길이 한도</dt><dd>한도 미설정</dd></div>
                <div v-if="attr(span, 'gen_ai.request.reasoning.level')"><dt>생각 깊이</dt><dd data-no-i18n>{{ attr(span, 'gen_ai.request.reasoning.level') }}</dd></div>
                <div v-if="attr(span, 'pgpt.schema.name')"><dt>답 형식</dt><dd data-no-i18n>{{ attr(span, 'pgpt.schema.name') }}</dd></div>
                <div v-if="attr(span, 'pgpt.http.attempts')"><dt>요청 횟수</dt><dd>{{ attr(span, 'pgpt.http.attempts') }}번</dd></div>
                <div v-if="media(span)"><dt>그림 · 파일</dt><dd data-no-i18n>{{ media(span) }}</dd></div>
                <div v-if="attr(span, 'gen_ai.prompt.version')"><dt>지시문 버전</dt><dd data-no-i18n>{{ attr(span, 'gen_ai.prompt.version') }}</dd></div>
              </dl>
              <details v-if="template" data-test="mt-template"><summary>값을 넣기 전 지시문<small v-if="template.source === 'company'">회사가 바꾼 지시문</small></summary><pre>{{ template.template }}</pre></details>
              <p v-else class="hint">모델에 보낸 지시문에 이름이 없어 어떤 지시문인지 알 수 없어요.</p>
              <p v-if="!span.body" class="hint" data-test="mt-no-body" :data-why="attr(span, 'pgpt.body')">{{ BODY[attr(span, 'pgpt.body')] || BODY.excluded }}</p>
              <template v-else>
                <details v-if="span.body['gen_ai.prompt.variables']"><summary>지시문에 넣은 값</summary><pre>{{ JSON.stringify(span.body['gen_ai.prompt.variables'], null, 2) }}</pre></details>
                <details v-for="(m, i) in span.body['gen_ai.input.messages']" :key="`i${i}`" :open="m.role === 'user'"><summary>{{ ROLES[m.role] || m.role }}</summary><pre>{{ m.parts.map(textOf).join('\n') }}</pre></details>
                <details v-for="(m, i) in span.body['gen_ai.output.messages']" :key="`o${i}`" open data-test="mt-answer"><summary>답</summary><pre>{{ m.parts.map(textOf).join('\n') }}</pre></details>
                <p v-if="span.body.truncated" class="hint">글이 길어 가운데를 빼고 남겼어요.</p>
              </template>
            </template>
          </div>
        </section>
        <section v-else class="detail blank"><p>왼쪽 목록에서 실행을 골라 주세요. 모델을 쓴 차례와 걸린 시간이 여기에 보여요.</p></section>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mt { position: fixed; inset: 0; z-index: 210; background: var(--surface-secondary); color: var(--text-primary); display: flex; flex-direction: column; outline: none; padding: env(safe-area-inset-top, 0) env(safe-area-inset-right, 0) env(safe-area-inset-bottom, 0) env(safe-area-inset-left, 0); }
header { display: flex; align-items: center; gap: 6px; padding: 10px 14px 10px 22px; border-bottom: 1px solid var(--hairline); }
h2 { flex: 1; margin: 0; font-size: 18px; font-weight: 550; }
.ib { width: 44px; height: 44px; flex: none; display: grid; place-items: center; border-radius: 50%; color: var(--text-secondary); }
.back { display: none; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(300px, 380px) minmax(0, 1fr); }
.runs, .detail { min-height: 0; overflow-y: auto; padding: 14px 18px 40px; }
.runs { border-right: 1px solid var(--hairline); }
.filters { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 10px; }
.in { flex: 1 1 calc(50% - 3px); min-width: 0; height: 40px; border-radius: 12px; border: 1px solid var(--hairline); outline: 0; padding: 0 6px; background: var(--cell-bg); font-size: 14px; color: inherit; appearance: auto; }
ul, ol { list-style: none; margin: 0; padding: 0; }
.run { width: 100%; text-align: left; display: flex; flex-direction: column; gap: 4px; padding: 11px 12px; border-radius: 14px; border: 1px solid transparent; }
.run:hover { background: var(--button-bg); } .run.on { background: var(--cell-bg); border-color: var(--hairline); } .run.busy { opacity: .6; }
.top { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; } .top b { font-weight: 550; font-size: 15px; }
.me { font-style: normal; font-size: 12px; color: var(--text-secondary); }
.names { font-size: 13px; color: var(--text-secondary); overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.sub { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 13px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.tag { font-style: normal; font-size: 12px; line-height: 1; padding: 4px 7px; border-radius: 8px; background: var(--field-bg); color: var(--text-secondary); white-space: nowrap; }
.tag.cut { background: var(--color-attention); color: #fff; font-weight: 600; } .tag.error { background: var(--color-error); color: #fff; font-weight: 600; }
.sum { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; font-size: 14px; color: var(--text-secondary); margin-bottom: 12px; } .sum b { color: var(--text-primary); font-size: 17px; font-weight: 550; }
.grow { flex: 1; }
.sbtn { height: 40px; padding: 0 14px; display: inline-flex; align-items: center; gap: 6px; border-radius: 20px; background: var(--button-bg); border: 1px solid var(--hairline); font-size: 14px; color: var(--text-primary); white-space: nowrap; }
.alert { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; padding: 11px 14px; border-radius: 14px; border: 1px solid var(--color-attention); font-size: 14px; } .alert :deep(svg) { color: var(--color-attention); flex: none; }
.row { width: 100%; display: grid; grid-template-columns: minmax(150px, 2fr) minmax(90px, 3fr) 64px; align-items: center; gap: 12px; min-height: 36px; padding: 5px 8px; border-radius: 10px; text-align: left; font-size: 14px; }
.row:hover { background: var(--button-bg); } .row.on { background: var(--cell-bg); box-shadow: inset 0 0 0 1px var(--hairline); }
.nm { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; min-width: 0; overflow-wrap: anywhere; } .row.step .nm, .row.agent .nm { color: var(--text-secondary); }
.bar { position: relative; height: 10px; border-radius: 5px; background: var(--field-bg); overflow: hidden; } .bar i { position: absolute; top: 0; bottom: 0; border-radius: 5px; background: var(--color-info); }
.row.step .bar i { background: var(--text-tertiary); } .row.agent .bar i { background: var(--text-secondary); } .row.cut .bar i { background: var(--color-attention); } .row.halt .bar i { background: var(--text-tertiary); } .row.error .bar i { background: var(--color-error); }
.ms { text-align: right; font-size: 13px; color: var(--text-secondary); font-variant-numeric: tabular-nums; white-space: nowrap; }
.info { margin-top: 18px; padding-top: 16px; border-top: 1px solid var(--hairline); }
h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 16px; font-weight: 550; overflow-wrap: anywhere; }
.why { margin: 0 0 10px; font-size: 14px; } .why.cut, .why.error { font-weight: 550; }
.limit { font-size: 14px; margin: 0 0 12px; max-width: 460px; } .limit b { font-weight: 600; } .meter { display: block; height: 8px; margin-top: 6px; border-radius: 4px; background: var(--field-bg); overflow: hidden; } .meter i { display: block; height: 100%; background: var(--color-info); } .limit.cut .meter i { background: var(--color-attention); }
dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px 18px; margin: 0 0 14px; } dl div { min-width: 0; } dt { font-size: 13px; color: var(--text-secondary); } dd { margin: 2px 0 0; font-size: 14px; overflow-wrap: anywhere; }
details { border-radius: 14px; background: var(--cell-bg); margin-bottom: 8px; } summary { cursor: pointer; padding: 11px 14px; font-size: 14px; } summary small { margin-left: 8px; color: var(--text-secondary); }
pre { margin: 0; padding: 0 14px 14px; white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.55 var(--font-sans); max-height: 340px; overflow-y: auto; }
.hint, .empty, .blank p { color: var(--text-secondary); font-size: 14px; line-height: 1.5; word-break: keep-all; } .empty { text-align: center; padding: 30px 0; } .blank { display: grid; place-items: center; }
.pairing { margin: 0 0 10px; font-size: 14px; } .link { text-decoration: underline; color: inherit; font: inherit; }
.ferr { color: var(--color-error); font-size: 14px; }
.more { width: 100%; height: 44px; border-radius: 22px; background: var(--button-bg); font-size: 14px; margin-top: 8px; }
.cmp { width: 100%; border-collapse: collapse; font-size: 14px; table-layout: fixed; } .cmp th, .cmp td { text-align: left; vertical-align: top; padding: 10px 8px; border-bottom: 1px solid var(--hairline); font-weight: 400; overflow-wrap: anywhere; } .cmp thead th { font-weight: 550; } .cmp small { display: block; color: var(--text-secondary); font-weight: 400; font-size: 13px; margin-top: 3px; }
.line { display: block; margin-top: 5px; color: var(--text-secondary); } .line.on { color: var(--text-primary); font-weight: 550; } .none { color: var(--text-secondary); }
@media (max-width: 760px) {
  header { padding-left: 14px; } .back { display: grid; }
  .cols { grid-template-columns: minmax(0, 1fr); } .runs { border-right: 0; } .cols.one .runs, .cols:not(.one) .detail { display: none; }
  .runs, .detail { padding: 12px 14px 40px; }
  .row { grid-template-columns: minmax(0, 1fr) 60px; min-height: 48px; } .row .bar { grid-column: 1 / -1; grid-row: 2; height: 6px; }
  .in { height: 44px; } .sbtn { height: 44px; }
}
</style>
