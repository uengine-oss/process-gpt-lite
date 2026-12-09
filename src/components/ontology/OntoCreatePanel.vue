<script setup>
// 새 프로세스 패널(녹화 rec-1815 「새로운 프로세스를 만들 때는 거의 안 보이거든요 · 좀 더 활성화된 창으로 · 여러 가지 첨부 파일을 넣을 수도 ·
// 그림은 우측으로 밀려나든」): 지도 왼쪽의 넓은 패널(~420px, 휴대폰은 화면 전체 시트). 큰 입력 칸에 말로 쓰고, 재료를 넣는다 — 문서(끌어다
// 놓으면 POST /ontology/documents 로 읽어 그 절차를 재료로), 올려 둔 문서 절차, 마이닝 추천(관리자), 메일 스레드, Classic 정의(OntoClassicImport
// 로 미리 보고 옮기기 — 재료가 아니다: 옮기면 정의와 지도가 이어진다). 재료는 MATERIALS_MAX 개까지, 참조 {kind, id} 로만 보낸다 — 서버가 그
// 사람의 권한으로 다시 읽는다(POST /ontology/edit/material {materials}: 재료 하나에 말이 없으면 모델 없이 그 흐름을, 말이 있거나 여럿이면 모델이
// 모두 함께 읽음). 재료가 없으면 말로 고치기(POST /ontology/edit/plan) — 어느 쪽이든 같은 미리 보기(지도 화면이 formal.js materialRequest 로 정한다).
// emits update:modelValue · submit({words, materials}) · close · classic(applied)
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import Icon from '../Icon.vue'
import OntoClassicImport from './OntoClassicImport.vue'
import { api, freshToken } from '../../api.js'
import { BASE } from '../../base.js'
import { narrow } from '../../viewport.js'
import { MATERIAL_KO, MATERIALS_MAX, materialKey, toggleMaterial } from './formal.js'

const props = defineProps({
  modelValue: { type: String, default: '' },
  pending: Boolean, // 말을 지도로 옮기는 중
  error: { type: String, default: '' },
  admin: Boolean,
  call: { type: Function, default: null },
  // a material to start with — the miner's recommendation an old 「마이닝」 link or its notice named (/mining/<id> → /process-map?suggestion=<id>:
  // the 「마이닝」 screen is absorbed into the map, change mining-admin-project-cases · D-1209-03): {kind: 'suggestion', id}
  initial: { type: Object, default: null },
})
const emit = defineEmits(['update:modelValue', 'submit', 'close', 'classic', 'preview'])
const call = (...a) => (props.call || api)(...a)

const ta = ref(null)
const materials = ref([]) // [{kind, id, label, sub}]
const tab = ref('') // '' | 'procedure' | 'mining' | 'mail' | 'classic'
const lists = ref({ procedure: null, suggestion: null, mail: null })
const listErr = ref('')
const TABS = [
  { key: 'procedure', ko: '문서 절차', icon: 'doc' },
  { key: 'suggestion', ko: '마이닝 추천', icon: 'plan' },
  { key: 'mail', ko: '메일 스레드', icon: 'mail' },
  { key: 'classic', ko: 'Classic 정의', icon: 'list' },
]
async function openTab(k) {
  tab.value = tab.value === k ? '' : k
  listErr.value = ''
  if (!tab.value || tab.value === 'classic' || lists.value[k]) return
  try {
    if (k === 'procedure') lists.value.procedure = ((await call('/ontology/documents')).procedures || []).map((p) => ({ kind: 'procedure', id: p.key, label: p.name, sub: `${p.doc} · 단계 ${(p.steps || []).length}개` }))
    if (k === 'suggestion') lists.value.suggestion = (await call('/mining/suggestions') || []).map((s) => ({ kind: 'suggestion', id: s.id, label: s.name, sub: s.summary || `건 ${s.case_count || 0}개` }))
    if (k === 'mail') lists.value.mail = (await call('/mail/cards') || []).slice(0, 30).map((a) => ({ kind: 'mail', id: a.source?.mail_id || a.id, label: a.source?.subject || a.text || '(제목 없음)', sub: String(a.source?.from || '').replace(/\s*<[^>]*>/, '') }))
  } catch (e) { listErr.value = e.status === 403 ? '관리자만 볼 수 있어요.' : e.message; lists.value[k] = [] }
}
const chosenKeys = computed(() => new Set(materials.value.map(materialKey)))
const full = ref(false) // a material pressed when MATERIALS_MAX are in
const pick = (m) => {
  const next = toggleMaterial(materials.value, m)
  full.value = next.length === materials.value.length && !chosenKeys.value.has(materialKey(m))
  materials.value = next
}

// ---------- 문서 끌어다 놓기 ----------
const over = ref(false)
const uploads = ref([]) // [{name, status, error}]
let timers = []
async function uploadOne(f) {
  const u = { name: f.name, status: 'running', error: '' }
  uploads.value = [...uploads.value, u]
  const set = (x) => { Object.assign(u, x); uploads.value = [...uploads.value] }
  try {
    let r
    // (개발용 가짜 응답은 파일 몸통을 받지 않는다 — 이름만)
    if (props.call) r = await call('/ontology/documents', { method: 'POST', body: { name: f.name, size: f.size } })
    else {
      const res = await fetch(`${BASE}/api/ontology/documents`, { method: 'POST', body: f,
        headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(f.name), Authorization: `Bearer ${await freshToken()}` } })
      r = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(r.error || '올리지 못했어요.')
    }
    const tick = async () => {
      const j = await call(`/ontology/jobs/${encodeURIComponent(r.job)}`).catch(() => null)
      if (!j || j.status === 'running') { timers.push(setTimeout(tick, 1500)); return }
      if (j.status === 'failed') { set({ status: 'failed', error: j.error || '문서를 읽지 못했어요.' }); return }
      set({ status: 'done' })
      // the procedures read from it become materials (none: the document itself)
      const d = await call('/ontology/documents').catch(() => ({ procedures: [] }))
      lists.value.procedure = null
      const procs = (d.procedures || []).filter((p) => p.doc === f.name)
      if (procs.length) for (const p of procs) { if (!chosenKeys.value.has(`procedure:${p.key}`)) pick({ kind: 'procedure', id: p.key, label: p.name, sub: `${p.doc} · 단계 ${(p.steps || []).length}개` }) }
      else pick({ kind: 'document', id: f.name, label: f.name, sub: '올린 문서' })
    }
    tick()
  } catch (e) { set({ status: 'failed', error: e.message }) }
}
function onDrop(e) {
  over.value = false
  for (const f of [...(e.dataTransfer?.files || [])].slice(0, 5)) uploadOne(f)
}
function onFiles(e) { for (const f of [...(e.target.files || [])].slice(0, 5)) uploadOne(f); e.target.value = '' }
onBeforeUnmount(() => timers.forEach(clearTimeout))

// ---------- 보내기 ----------
const canSend = computed(() => !props.pending && (props.modelValue.trim() || materials.value.length))
function send() {
  if (!canSend.value) return
  emit('submit', { words: props.modelValue.trim(), materials: materials.value.map(({ kind, id, label }) => ({ kind, id, label })) })
}
function onKey(e) {
  if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  send()
}
function onClassic(x) { tab.value = ''; emit('preview', null); emit('classic', x) }
const onEsc = (e) => { if (e.key === 'Escape' && narrow.value) emit('close') }
onMounted(() => { window.addEventListener('keydown', onEsc); nextTick(() => ta.value?.focus()); startWith(props.initial) })
// the recommendation an old 「마이닝」 link named: its tab open, it chosen (one the list does not have — decided or gone — is left out)
async function startWith(m) {
  if (m?.kind !== 'suggestion' || !m.id) return
  await openTab('suggestion')
  const hit = (lists.value.suggestion || []).find((x) => String(x.id) === String(m.id))
  if (hit && !chosenKeys.value.has(materialKey(hit))) pick(hit)
}
onBeforeUnmount(() => window.removeEventListener('keydown', onEsc))
defineExpose({ focus: () => nextTick(() => ta.value?.focus()) })
const PH = '어떤 일인지 말로 써 주세요.\n예: 견적 요청 메일이 오면 영업이 견적서를 만들고, 1천만 원 이상이면 재무가 검토한 뒤 대표가 승인해요. 승인되면 영업이 고객에게 회신해요.'
</script>

<template>
  <Teleport to="body" :disabled="!narrow">
  <aside class="cp glass ontomap" :class="{ sheet: narrow }" data-testid="onto-create-panel" role="dialog" aria-label="새 프로세스">
    <header>
      <div class="tt"><small>말과 재료로 그려요</small><b>새 프로세스</b></div>
      <button class="x press" aria-label="닫기" data-testid="onto-create-close" @click="emit('close')"><Icon name="close" :size="16" /></button>
    </header>
    <div class="body scroll">
      <div class="field" :class="{ pending }">
        <textarea ref="ta" :value="modelValue" rows="6" maxlength="1000" :placeholder="PH" :disabled="pending" data-testid="onto-create-input"
          @input="emit('update:modelValue', $event.target.value)" @keydown="onKey" />
        <p v-if="pending" class="pend pulse" data-testid="onto-create-pending">말과 재료를 지도로 옮기는 중…</p>
      </div>

      <!-- 재료 -->
      <div class="mats">
        <h4>재료 <small>참고할 것을 넣으면 그 순서 · 역할을 읽어 그려요</small></h4>
        <label class="drop press" :class="{ over }" data-testid="onto-create-drop" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="onDrop">
          <input type="file" multiple accept=".pdf,.docx,.hwpx,.pptx,.xlsx,.txt,.md,.csv" hidden data-testid="onto-create-file" @change="onFiles" />
          <Icon name="clip" :size="18" />
          <span><b>문서를 여기로 끌어다 놓거나 눌러서 고르세요</b><small>규정 · 업무 정의서 · 매뉴얼 — PDF · 한글 · 워드 · 파워포인트 · 엑셀 · 텍스트</small></span>
        </label>
        <ul v-if="uploads.length" class="ups">
          <li v-for="u in uploads" :key="u.name" :class="u.status" data-testid="onto-create-upload" :data-status="u.status">
            <Icon :name="u.status === 'done' ? 'check' : u.status === 'failed' ? 'alert' : 'doc'" :size="13" />
            <span>{{ u.name }}</span><small>{{ u.status === 'running' ? '읽는 중…' : u.status === 'done' ? '절차를 재료로 넣었어요' : u.error }}</small>
          </li>
        </ul>
        <div class="tabs" role="tablist">
          <button v-for="t in TABS" :key="t.key" role="tab" class="tab press" :aria-selected="tab === t.key" :class="{ on: tab === t.key }" :data-testid="`onto-create-tab-${t.key}`" @click="openTab(t.key)">
            <Icon :name="t.icon" :size="13" /> {{ t.ko }}
          </button>
        </div>
        <OntoClassicImport v-if="tab === 'classic'" class="inner" :admin="admin" :call="props.call" @applied="onClassic" @preview="(x) => emit('preview', x)" @close="tab = ''; emit('preview', null)" />
        <div v-else-if="tab" class="list" data-testid="onto-create-list" :data-kind="tab">
          <p v-if="listErr" class="err">{{ listErr }}</p>
          <p v-else-if="!lists[tab]" class="muted pulse">불러오는 중…</p>
          <p v-else-if="!lists[tab].length" class="muted">{{ tab === 'procedure' ? '올려 둔 문서 절차가 없어요 — 위에 문서를 끌어다 놓으세요.' : tab === 'suggestion' ? '마이닝 추천이 아직 없어요.' : '메일에서 만든 카드가 아직 없어요.' }}</p>
          <button v-for="m in lists[tab] || []" :key="m.id" class="opt press" :class="{ on: chosenKeys.has(materialKey(m)) }" data-testid="onto-create-opt" :data-kind="m.kind" :data-id="m.id" @click="pick(m)">
            <span class="ck"><Icon v-if="chosenKeys.has(materialKey(m))" name="check" :size="12" /></span>
            <span class="on2"><b>{{ m.label }}</b><small v-if="m.sub">{{ m.sub }}</small></span>
          </button>
        </div>
        <div v-if="materials.length" class="chosen" data-testid="onto-create-materials">
          <span v-for="m in materials" :key="materialKey(m)" class="mchip" :data-kind="m.kind"><i>{{ MATERIAL_KO[m.kind] }}</i>{{ m.label }}
            <button class="mx press" :aria-label="`${m.label} 빼기`" @click="pick(m)"><Icon name="close" :size="10" /></button></span>
        </div>
        <small v-if="full" class="muted" data-testid="onto-create-full">재료는 {{ MATERIALS_MAX }}개까지 넣어요 — 하나를 빼고 넣어 주세요.</small>
      </div>
    </div>
    <footer>
      <small v-if="error" class="err" data-testid="onto-create-error">{{ error }}</small>
      <small v-else class="muted">{{ materials.length ? `재료 ${materials.length}개와 함께` : '재료 없이 말만으로도 돼요' }} · 그리기 전에 미리 보여 줘요</small>
      <button class="go press" :disabled="!canSend" data-testid="onto-create-send" title="지도에 그려 보기 (⌘ Enter)" @click="send">{{ pending ? '그리는 중…' : '지도에 그려 보기' }}</button>
    </footer>
  </aside>
  </Teleport>
</template>

<style scoped>
.cp { position: absolute; z-index: 5; top: 10px; left: 10px; bottom: 10px; width: 420px; border-radius: 20px; display: flex; flex-direction: column; box-shadow: var(--shadow-card);
  background: linear-gradient(var(--regular-solid-bg), var(--regular-solid-bg)), var(--surface-secondary); animation: blur-in .35s var(--spring) both; word-break: keep-all; overflow-wrap: anywhere; }
.cp.sheet { position: fixed; z-index: 60; inset: 0; width: auto; border-radius: 0; padding-top: env(safe-area-inset-top); }
header { display: flex; align-items: flex-start; gap: 10px; padding: 16px 14px 8px 20px; }
.tt { flex: 1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tt small { font-size: 12px; color: var(--text-tertiary); }
.tt b { font-size: 19px; font-weight: 600; letter-spacing: -0.01em; }
.x { width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; color: var(--text-secondary); background: var(--button-bg); flex: none; }
.body { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 20px 12px; display: flex; flex-direction: column; gap: 14px; }
.field { position: relative; }
textarea { display: block; width: 100%; min-height: 150px; max-height: 40vh; resize: vertical; padding: 12px 14px; border-radius: 16px; border: 0; outline: 0; background: var(--field-bg);
  box-shadow: inset 0 0 0 1px var(--hairline); color: var(--text-primary); font: inherit; font-size: 15px; line-height: 1.55; }
textarea:focus { box-shadow: inset 0 0 0 1.5px var(--color-info); }
textarea::placeholder { color: var(--text-tertiary); }
.field.pending textarea { opacity: .4; }
.pend { position: absolute; left: 14px; bottom: 10px; margin: 0; font-size: 13px; color: var(--text-secondary); }
.mats { display: flex; flex-direction: column; gap: 8px; }
h4 { margin: 0; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
h4 small { display: block; margin-top: 2px; font-weight: 400; font-size: 12px; color: var(--text-tertiary); }
.drop { display: flex; align-items: center; gap: 12px; padding: 14px; border-radius: 16px; border: 1.5px dashed color-mix(in srgb, var(--text-primary) 22%, transparent); cursor: pointer; color: var(--text-secondary); transition: background .15s, border-color .15s; }
.drop span { display: flex; flex-direction: column; gap: 2px; }
.drop b { font-size: 13.5px; font-weight: 600; color: var(--text-primary); }
.drop small { font-size: 11.5px; line-height: 1.4; }
.drop.over { border-color: var(--color-info); background: color-mix(in srgb, var(--color-info) 10%, transparent); }
.ups { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.ups li { display: flex; align-items: center; gap: 7px; font-size: 12.5px; }
.ups li span { font-weight: 500; }
.ups li small { color: var(--text-secondary); }
.ups li.done small { color: var(--color-success); }
.ups li.failed small { color: var(--color-error); }
.tabs { display: flex; flex-wrap: wrap; gap: 5px; }
.tab { height: 30px; padding: 0 11px; border-radius: 15px; display: inline-flex; align-items: center; gap: 5px; font-size: 12.5px; background: var(--field-bg); color: var(--text-secondary); }
.tab.on { background: var(--ink); color: var(--ink-inverse); }
.list, .inner { padding: 8px; border-radius: 14px; background: var(--cell-bg); box-shadow: inset 0 0 0 1px var(--hairline); display: flex; flex-direction: column; gap: 4px; max-height: 300px; overflow-y: auto; }
.inner { max-height: none; padding: 10px; }
.opt { display: flex; align-items: flex-start; gap: 8px; padding: 7px 9px; border-radius: 10px; text-align: left; }
.opt:hover { background: var(--field-bg); }
.opt.on { background: color-mix(in srgb, var(--color-info) 12%, transparent); }
.ck { flex: none; width: 17px; height: 17px; margin-top: 1px; border-radius: 5px; display: grid; place-items: center; box-shadow: inset 0 0 0 1.5px var(--hairline); color: var(--color-info); }
.on2 { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.on2 b { font-size: 13px; font-weight: 600; }
.on2 small { font-size: 11.5px; color: var(--text-secondary); }
.chosen { display: flex; flex-wrap: wrap; gap: 5px; }
.mchip { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 3px 6px 3px 4px; border-radius: 14px; font-size: 12.5px; background: color-mix(in srgb, #5468ff 12%, var(--field-bg)); box-shadow: inset 0 0 0 1px color-mix(in srgb, #5468ff 35%, transparent); }
.mchip i { font-style: normal; font-size: 11px; font-weight: 600; padding: 2px 7px; border-radius: 10px; background: var(--regular-solid-bg); color: var(--text-secondary); }
.mx { width: 18px; height: 18px; border-radius: 9px; display: grid; place-items: center; color: var(--text-secondary); }
footer { display: flex; align-items: center; gap: 10px; padding: 12px 16px 16px 20px; border-top: 1px solid var(--hairline); }
footer small { flex: 1; min-width: 0; font-size: 12px; line-height: 1.4; }
.muted { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.err { margin: 0; font-size: 12.5px; color: var(--color-error); }
.go { flex: none; height: 40px; padding: 0 18px; border-radius: 20px; font-size: 14px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.go:disabled { opacity: .4; cursor: default; }
.cp.sheet footer { padding-bottom: calc(16px + env(safe-area-inset-bottom)); }
</style>
