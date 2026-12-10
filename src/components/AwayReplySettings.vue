<script setup>
// 자리 비움 대신 답 in 설정 › 계정 (server routes/away.js · lib/awayReply, spec away-auto-reply). Off by default. To turn it on: the days, the
// projects it may answer about (mine, or ones I joined), what it may and may not talk about (my own words — the model reads them, no word lists),
// a note it may use (back on …, who covers), and 「이렇게 답해요」 — the material it would use and a sample answer, before turning it on.
// Only teammates in those projects are answered, one-to-one; my company turns the whole thing on in Settings › 정책.
import { computed, onMounted, ref } from 'vue'
import { api } from '../api.js'

const st = ref(null) // GET /away
const open = ref(false)
const busy = ref('')
const err = ref('')
const form = ref({ start: '', end: '', projects: [], allowTopics: '', neverTopics: '', note: '' })
const question = ref('')
const pv = ref(null)

const mode = computed(() => st.value?.mode || null)
const on = computed(() => !!mode.value?.on)
const companyOn = computed(() => st.value?.company?.on !== false)
const titleOf = (id) => st.value?.candidates?.find((c) => c.id === id)?.title || mode.value?.projects?.find((p) => p.id === id)?.title || ''
const span = computed(() => (mode.value?.start && mode.value?.end ? `${mode.value.start.slice(5).replace('-', '/')} ~ ${mode.value.end.slice(5).replace('-', '/')}` : ''))

function fill() {
  const m = mode.value || {}
  form.value = { start: m.start || st.value?.today || '', end: m.end || '', projects: (m.projects || []).filter((p) => !p.gone).map((p) => p.id),
    allowTopics: m.allowTopics || '', neverTopics: m.neverTopics || '', note: m.note || '' }
  pv.value = null
}
async function load() {
  try { st.value = await api('/away'); fill() } catch { st.value = null }
}
onMounted(load)

async function save(next) {
  busy.value = next ? 'on' : 'off'
  err.value = ''
  try {
    st.value = await api('/away', { method: 'PUT', body: { ...form.value, on: next } })
    fill()
    if (next || !on.value) open.value = false
  } catch (e) { err.value = e.message || '저장하지 못했어요.' } finally { busy.value = '' }
}
async function preview() {
  busy.value = 'preview'
  err.value = ''
  try { pv.value = await api('/away/preview', { method: 'POST', body: { ...form.value, question: question.value } }) } catch (e) { err.value = e.message || '미리 보지 못했어요.' } finally { busy.value = '' }
}
function toggle() {
  if (on.value) return save(false)
  open.value = !open.value
}
const DECISION = { answer: '대신 답함', partial: '일부만 대신 답함', handoff: '넘김 — 돌아오면 직접 답함', none: '답할 말이 아니라 아무것도 쓰지 않음' }
</script>

<template>
  <div v-if="st && st.available" class="awr" data-test="away-settings" :data-on="on ? '1' : '0'">
    <div class="line">
      <div class="main">
        <b>{{ on ? '자리 비움 대신 답 · 켜짐' : '자리 비움 대신 답 · 꺼짐' }}</b>
        <small v-if="on" data-test="away-summary">{{ span }} · {{ mode.projects.filter((p) => !p.gone).map((p) => p.title).join(', ') }}</small>
        <small v-else>자리를 비운 동안 1:1 로 물어 온 동료에게, 허락한 프로젝트의 원칙 · 마일스톤과 메모 안에서 에이전트가 대신 짧게 답해요</small>
        <small v-if="on" class="cnt" data-test="away-counts">지금까지 대신 답한 것 {{ st.counts.answered }}건 · 넘긴 것 {{ st.counts.handedOff }}건</small>
      </div>
      <button class="switch" :class="{ on }" role="switch" :aria-checked="on" aria-label="자리 비움 대신 답" :disabled="!!busy || (!on && !companyOn)" data-test="away-switch" @click="toggle"><i /></button>
    </div>
    <p v-if="!companyOn" class="note warn" data-test="away-company-off">회사 정책으로 꺼져 있어요 — 관리자가 설정 › 정책에서 「자리 비움 대신 답 허용」을 켜야 해요.</p>
    <button v-if="on && !open" class="pill-btn sm edit" data-test="away-edit" @click="open = true">고치기</button>

    <div v-if="open" class="form" data-test="away-form">
      <label class="row"><span>기간</span>
        <span class="days"><input v-model="form.start" type="date" aria-label="시작하는 날" data-test="away-start" /> ~ <input v-model="form.end" type="date" aria-label="끝나는 날" data-test="away-end" /></span>
      </label>
      <div class="row col"><span>대신 답할 프로젝트 <small>(그 프로젝트의 구성원에게만 답해요)</small></span>
        <label v-for="c in st.candidates" :key="c.id" class="chk"><input v-model="form.projects" type="checkbox" :value="c.id" data-test="away-project" :data-title="c.title" /><span data-no-i18n>{{ c.title }}</span><small v-if="!c.mine">참여</small></label>
        <small v-if="!st.candidates.length" class="hint">내가 주인이거나 참여한 프로젝트가 없어요.</small>
      </div>
      <label class="row col"><span>답해도 되는 것</span>
        <textarea v-model="form.allowTopics" rows="2" :maxlength="st.limits.topicChars" placeholder="예: 공식 진행 상황, 정해진 일정, 문서 위치, 대리 담당자" data-test="away-allow" /></label>
      <label class="row col"><span>답하지 않을 것</span>
        <textarea v-model="form.neverTopics" rows="2" :maxlength="st.limits.topicChars" placeholder="예: 사람에 관한 것(평가 · 급여 · 건강), 계약 단가, 검토 중인 안" data-test="away-never" /></label>
      <label class="row col"><span>자리 비움 메모 <small>(대신 답에 써도 되는 것만)</small></span>
        <textarea v-model="form.note" rows="2" :maxlength="st.limits.noteChars" placeholder="예: 12/15(월) 오전 복귀 · 급한 장애는 송지후에게" data-test="away-note" /></label>

      <div class="pv">
        <p class="pvh">이렇게 답해요</p>
        <div class="ask"><input v-model="question" type="text" placeholder="시험 질문 (예: 배포 언제예요?)" aria-label="시험 질문" data-test="away-question" @keydown.enter.prevent="preview" />
          <button class="pill-btn sm" :disabled="busy === 'preview' || !form.projects.length" data-test="away-preview" @click="preview">{{ busy === 'preview' ? '보는 중…' : '미리 보기' }}</button></div>
        <div v-if="pv" class="pvr" data-test="away-preview-result">
          <p v-if="pv.sample" class="sample" data-test="away-sample" :data-decision="pv.sample.decision"><b>{{ DECISION[pv.sample.decision] }}</b><span v-if="pv.sample.reply">{{ pv.sample.reply }}</span></p>
          <p class="mh">쓸 수 있는 자료 {{ pv.material.length }}개</p>
          <ul class="mat">
            <li v-for="(f, i) in pv.material" :key="i" data-test="away-material"><small>{{ f.from }} · {{ f.kind }}</small><span data-no-i18n>{{ f.text }}</span></li>
          </ul>
          <p class="mh">넘길 때</p>
          <p class="ho" data-test="away-handoff">{{ pv.handoff }}</p>
        </div>
      </div>
      <div class="btns">
        <button class="pill-btn main" :disabled="!!busy || !companyOn" data-test="away-save" @click="save(true)">{{ busy === 'on' ? '저장 중…' : on ? '저장' : '켜기' }}</button>
        <button class="pill-btn" :disabled="!!busy" @click="open = false; fill()">닫기</button>
      </div>
    </div>
    <small v-if="err" class="err" role="status" data-test="away-error">{{ err }}</small>
  </div>
</template>

<style scoped>
.awr { display: flex; flex-direction: column; gap: 10px; padding: 18px 0; border-top: 1px solid var(--hairline); color: var(--text-primary); min-width: 0; }
.line { display: flex; align-items: center; gap: 14px; min-width: 0; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.main b { font-weight: 450; font-size: 16px; overflow-wrap: anywhere; }
.main small { color: var(--text-secondary); font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.main .cnt { color: #6b4fe0; }
:root[data-theme="dark"] .main .cnt { color: #b6a6ff; }
.switch { width: 52px; height: 30px; border-radius: 9999px; background: var(--field-bg); position: relative; transition: background-color .25s; flex: none; }
.switch i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0 0 0 / .25); transition: left .25s var(--spring); }
.switch.on { background: var(--ink); }
.switch.on i { left: 25px; }
.switch:disabled { opacity: .5; }
.note { margin: 0; font-size: 13.5px; line-height: 1.5; }
.note.warn { color: #b45309; }
:root[data-theme="dark"] .note.warn { color: #fbbf24; }
.edit { align-self: flex-start; }
.form { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.row { display: flex; align-items: center; gap: 10px; font-size: 14px; min-width: 0; flex-wrap: wrap; }
.row.col { flex-direction: column; align-items: stretch; gap: 6px; }
.row > span:first-child { color: var(--text-secondary); }
.row small, .hint { color: var(--text-secondary); font-size: 12.5px; }
.days { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; }
input[type="date"], input[type="text"], textarea { border: 1px solid var(--hairline); border-radius: 10px; background: var(--cell-bg, transparent); color: var(--text-primary); font: inherit; font-size: 14px; padding: 7px 10px; min-width: 0; }
textarea { resize: vertical; width: 100%; box-sizing: border-box; line-height: 1.5; }
.chk { display: flex; align-items: center; gap: 8px; font-size: 14.5px; min-width: 0; }
.chk span { min-width: 0; overflow-wrap: anywhere; }
.chk small { flex: none; padding: 1px 7px; border-radius: 8px; background: rgba(127, 127, 127, .14); }
.pv { display: flex; flex-direction: column; gap: 8px; padding: 12px; border-radius: 14px; background: rgba(127, 127, 127, .08); min-width: 0; }
.pvh { margin: 0; font-size: 14px; font-weight: 500; }
.ask { display: flex; gap: 8px; min-width: 0; }
.ask input { flex: 1; }
.pvr { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.sample { margin: 0; display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; border: 1px dashed rgba(122, 90, 245, .6); font-size: 14px; line-height: 1.5; white-space: pre-wrap; overflow-wrap: anywhere; }
.sample b { font-size: 12.5px; font-weight: 500; color: #6b4fe0; }
:root[data-theme="dark"] .sample b { color: #b6a6ff; }
.mh { margin: 4px 0 0; font-size: 12.5px; color: var(--text-secondary); }
.mat { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 4px; max-height: 220px; overflow: auto; }
.mat li { display: flex; flex-direction: column; gap: 1px; font-size: 13.5px; line-height: 1.45; min-width: 0; overflow-wrap: anywhere; }
.mat small { color: var(--text-secondary); font-size: 12px; }
.ho { margin: 0; font-size: 13.5px; line-height: 1.5; overflow-wrap: anywhere; }
.btns { display: flex; gap: 8px; flex-wrap: wrap; }
.pill-btn { height: 40px; padding: 0 18px; font-size: 14.5px; display: inline-flex; align-items: center; justify-content: center; flex: none; line-height: 1; }
.pill-btn.sm { height: 34px; padding: 0 14px; font-size: 14px; flex: none; }
.pill-btn.main { background: var(--ink, #1d1d1f); color: #fff; }
:root[data-theme="dark"] .pill-btn.main { background: #f5f5f7; color: #1d1d1f; }
.pill-btn:disabled { opacity: .5; }
.err { color: var(--color-error); font-size: 13px; }
</style>
