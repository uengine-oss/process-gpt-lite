<script setup>
// Making (or changing) a process's board (server lib/boards/service.js draft · createBoard · updateBoard · setMembers): the stages start as a
// draft from the process's own steps — one column per step, its role, then 「완료」 and 「중단」 — or from a template (영업 관리 — a worked
// example of such a draft: approval before 계약, fields 견적 needs, a request form, a guide the AI answers from, fictional example cases).
// People rename, reorder, add and take out stages, say who holds each role, who sees the board and who may send it requests.
import { ref, computed, onMounted } from 'vue'
import { api } from '../../api.js'
import { call, stageColor } from './boardApi.js'

const props = defineProps({ process: { type: Object, default: null }, board: { type: Object, default: null }, members: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'saved'])
const creating = computed(() => !props.board)
const d = ref(null) // the draft (create)
const proc = ref(null)
const tpl = ref('')
const name = ref('')
const prefix = ref('')
const stages = ref([])
const roles = ref([])
const settings = ref({ visibility: 'members', requesters: 'team', title: '' })
const form = ref([])
const guide = ref('')
const examples = ref(true)
const holders = ref({}) // role key → [user ids]
const team = ref([])
const err = ref('')
const busy = ref(false)
const templates = ref([])

function take(x) {
  name.value = x.name; prefix.value = x.prefix || ''
  stages.value = JSON.parse(JSON.stringify(x.stages)); roles.value = JSON.parse(JSON.stringify(x.roles))
  settings.value = { ...x.settings }; form.value = x.form; guide.value = x.guide || ''
}
async function loadDraft() {
  err.value = ''
  try {
    const q = new URLSearchParams({ kind: props.process.kind, key: props.process.key, ...(tpl.value ? { template: tpl.value } : {}) })
    d.value = await call(`/boards/draft?${q}`)
    proc.value = d.value.process
    templates.value = d.value.templates || []
    take(d.value.board)
    holders.value = Object.fromEntries(Object.entries(d.value.holders || {}).map(([k, ps]) => [k, ps.map((p) => p.id)]))
  } catch (e) { err.value = e.message }
}
onMounted(async () => {
  team.value = await api('/team').catch(() => [])
  if (creating.value) await loadDraft()
  else {
    take(props.board)
    const h = {}
    for (const m of props.members) (h[m.role] ||= []).push(m.id)
    holders.value = h
  }
})
const pick = async (k) => { tpl.value = k; await loadDraft() }

// ---------- stages ----------
const KIND = { open: '진행', won: '완료', lost: '중단' }
const fresh = (list, p) => { let i = list.length + 1; while (list.some((x) => x.key === `${p}${i}`)) i++; return `${p}${i}` }
function addStage() {
  const at = stages.value.findIndex((s) => s.kind !== 'open')
  const s = { key: fresh(stages.value, 's'), name: '', hint: '', kind: 'open', role: null }
  if (at < 0) stages.value.push(s); else stages.value.splice(at, 0, s)
}
function moveStage(i, dir) {
  const j = i + dir
  if (j < 0 || j >= stages.value.length) return
  const a = stages.value
  ;[a[i], a[j]] = [a[j], a[i]]
}
const dropStage = (i) => stages.value.splice(i, 1)
// ---------- roles ----------
function addRole() { roles.value.push({ key: fresh(roles.value, 'r'), name: '', hint: '' }) }
function dropRole(i) {
  const k = roles.value[i].key
  roles.value.splice(i, 1)
  for (const s of stages.value) { if (s.role === k) s.role = null; if (s.approval?.role === k) delete s.approval }
  delete holders.value[k]
}
const toggle = (role, id) => {
  const list = holders.value[role] || (holders.value[role] = [])
  const i = list.indexOf(id)
  if (i >= 0) list.splice(i, 1); else list.push(id)
}
const setApproval = (s, role) => { if (role) s.approval = { role }; else delete s.approval }
const preview = computed(() => ({ stages: stages.value }))

async function save() {
  busy.value = true; err.value = ''
  const members = Object.entries(holders.value).flatMap(([role, ids]) => ids.map((user_id) => ({ user_id, role })))
  const body = { name: name.value, prefix: prefix.value, stages: stages.value, roles: roles.value, form: form.value, settings: settings.value, guide: guide.value }
  try {
    if (creating.value) {
      const r = await call('/boards', { method: 'POST', body: { ...body, process: { kind: props.process.kind, key: props.process.key }, template: tpl.value || null, examples: !!(tpl.value && examples.value), members } })
      emit('saved', r.board)
    } else {
      const r = await call(`/boards/${props.board.id}`, { method: 'PUT', body })
      await call(`/boards/${props.board.id}/members`, { method: 'PUT', body: { members } })
      emit('saved', r.board)
    }
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div class="veil" @click.self="emit('close')">
    <section class="sheet" data-testid="board-setup" role="dialog" :aria-label="creating ? '보드 만들기' : '보드 설정'">
      <header>
        <div>
          <p class="over">{{ creating ? '이 프로세스의 보드 만들기' : '보드 설정' }}</p>
          <h2 data-no-i18n>{{ proc?.name || board?.name }}</h2>
        </div>
        <button class="x press" aria-label="닫기" @click="emit('close')">×</button>
      </header>

      <div class="body scroll">
        <template v-if="creating && proc">
          <p class="cap">프로세스의 단계 {{ proc.steps.length }}개</p>
          <p class="steps" data-testid="board-setup-steps"><span v-for="(s, i) in proc.steps" :key="i" class="step" data-no-i18n>{{ s.name }}<small v-if="s.role"> · {{ s.role }}</small></span></p>
          <div class="src" role="group" aria-label="단계 초안">
            <button class="press" :class="{ on: !tpl }" data-testid="board-setup-from-process" @click="pick('')">프로세스 단계에서</button>
            <button v-for="t in templates" :key="t.key" class="press" :class="{ on: tpl === t.key }" :data-testid="`board-setup-template-${t.key}`" @click="pick(t.key)">템플릿 · {{ t.name }}</button>
          </div>
          <p v-if="tpl" class="note">{{ d?.board?.description }}</p>
        </template>

        <div class="two">
          <label>보드 이름<input v-model="name" data-testid="board-setup-name"></label>
          <label class="pf">카드 번호 앞말<input v-model="prefix" maxlength="12"></label>
        </div>

        <p class="cap">단계(칸반의 열)</p>
        <ol class="stages" data-testid="board-setup-stages">
          <li v-for="(s, i) in stages" :key="s.key" :data-stage="s.key">
            <i class="dot" :style="{ background: stageColor(preview, s.key) }" />
            <input v-model="s.name" class="nm" :aria-label="`단계 ${i + 1} 이름`">
            <span class="kind">{{ KIND[s.kind] }}</span>
            <select v-model="s.role" class="rl" aria-label="책임 역할">
              <option :value="null">역할 없음</option>
              <option v-for="r in roles" :key="r.key" :value="r.key">{{ r.name || '(이름 없음)' }}</option>
            </select>
            <select v-if="s.kind === 'open'" class="rl" :value="s.approval?.role || ''" aria-label="들어갈 때 승인" @change="setApproval(s, $event.target.value)">
              <option value="">승인 없음</option>
              <option v-for="r in roles" :key="r.key" :value="r.key">승인 · {{ r.name }}</option>
            </select>
            <span class="ops">
              <button class="ic press" aria-label="위로" :disabled="i === 0" @click="moveStage(i, -1)">↑</button>
              <button class="ic press" aria-label="아래로" :disabled="i === stages.length - 1" @click="moveStage(i, 1)">↓</button>
              <button class="ic press" aria-label="빼기" :disabled="stages.length <= 2" @click="dropStage(i)">×</button>
            </span>
            <small v-if="s.step && s.step !== s.name" class="from">프로세스의 「{{ s.step }}」</small>
          </li>
        </ol>
        <button class="lnk press" data-testid="board-setup-add-stage" @click="addStage">＋ 단계</button>

        <p class="cap">역할과 사람</p>
        <div class="roles">
          <div v-for="(r, i) in roles" :key="r.key" class="role" :data-role="r.key">
            <div class="rh"><input v-model="r.name" placeholder="역할 이름" :aria-label="`역할 ${i + 1}`"><button class="ic press" aria-label="역할 빼기" @click="dropRole(i)">×</button></div>
            <small v-if="r.hint" class="hint">{{ r.hint }}</small>
            <div class="ppl">
              <button v-for="p in team" :key="p.id" class="pp press" :class="{ on: (holders[r.key] || []).includes(p.id) }" @click="toggle(r.key, p.id)">{{ p.name }}</button>
            </div>
          </div>
          <button class="lnk press" @click="addRole">＋ 역할</button>
        </div>

        <div class="two">
          <label>누가 카드를 보나
            <select v-model="settings.visibility" data-testid="board-setup-visibility"><option value="members">보드 참여자만(신청한 사람은 자기 건)</option><option value="team">팀 모두</option></select>
          </label>
          <label>누가 신청하나
            <select v-model="settings.requesters"><option value="team">팀 모두</option><option value="members">보드 참여자만</option></select>
          </label>
        </div>
        <p class="cap">신청 양식 · {{ form.length }}칸 <small>{{ form.map((f) => f.label).join(' · ') }}</small></p>
        <label v-if="creating && tpl && d?.board?.examples" class="chk"><input v-model="examples" type="checkbox" data-testid="board-setup-examples"> 예제 건 {{ d.board.examples }}개 넣기(모두 가상)</label>
      </div>
      <p v-if="err" class="err" data-testid="board-setup-error">{{ err }}</p>
      <footer>
        <button class="b ghost press" @click="emit('close')">닫기</button>
        <button class="b main press" :disabled="busy || (creating && !proc)" data-testid="board-setup-save" @click="save">{{ busy ? '저장하는 중…' : creating ? '보드 만들기' : '저장' }}</button>
      </footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .28); display: flex; justify-content: flex-end; }
.sheet { width: min(640px, 100vw); height: 100%; box-sizing: border-box; background: var(--regular-solid-bg); color: var(--text-primary); box-shadow: var(--shadow-card);
  display: flex; flex-direction: column; }
header { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 20px 22px 10px; }
.over { margin: 0; font-size: 13px; color: var(--text-tertiary); }
h2 { margin: 2px 0 0; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
.x { width: 36px; height: 36px; border-radius: 18px; font-size: 22px; background: var(--button-bg); color: var(--text-primary); }
.body { flex: 1; overflow-y: auto; padding: 4px 22px 16px; display: flex; flex-direction: column; gap: 10px; }
.cap { margin: 10px 0 0; font-size: 13px; color: var(--text-secondary); font-weight: 500; }
.cap small { font-weight: 400; color: var(--text-tertiary); margin-left: 6px; }
.steps { margin: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.step { font-size: 13px; padding: 4px 10px; border-radius: 12px; background: var(--field-bg); }
.step small { color: var(--text-tertiary); }
.src { display: inline-flex; flex-wrap: wrap; gap: 6px; }
.src button { height: 34px; padding: 0 14px; border-radius: 17px; font-size: 14px; background: var(--button-bg); color: var(--text-secondary); }
.src button.on { background: var(--ink); color: var(--ink-inverse); }
.note { margin: 0; font-size: 13px; color: var(--text-tertiary); line-height: 1.45; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.two .pf { max-width: 200px; }
label { display: flex; flex-direction: column; gap: 5px; font-size: 13px; color: var(--text-secondary); }
input, select { border: 1px solid var(--hairline); border-radius: 10px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 8px 10px; min-width: 0; }
.stages { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.stages li { display: grid; grid-template-columns: 10px minmax(0, 1fr) 34px minmax(0, 120px) minmax(0, 130px) auto; gap: 6px; align-items: center; }
.stages .dot { width: 10px; height: 10px; border-radius: 5px; }
.stages .kind { font-size: 12px; color: var(--text-tertiary); text-align: center; }
.stages .from { grid-column: 2 / -1; font-size: 11.5px; color: var(--text-tertiary); margin-top: -4px; }
.ops { display: inline-flex; gap: 2px; }
.ic { width: 28px; height: 28px; border-radius: 14px; background: var(--button-bg); color: var(--text-primary); font-size: 14px; }
.ic:disabled { opacity: .35; }
.lnk { align-self: flex-start; font-size: 13.5px; color: var(--color-info, #4c8df6); padding: 4px 0; }
.roles { display: flex; flex-direction: column; gap: 10px; }
.role { border: 1px solid var(--hairline); border-radius: 14px; padding: 10px; display: flex; flex-direction: column; gap: 6px; }
.rh { display: flex; gap: 6px; }
.rh input { flex: 1; }
.hint { font-size: 12px; color: var(--text-tertiary); }
.ppl { display: flex; flex-wrap: wrap; gap: 5px; }
.pp { height: 28px; padding: 0 10px; border-radius: 14px; font-size: 13px; background: var(--field-bg); color: var(--text-secondary); }
.pp.on { background: var(--ink); color: var(--ink-inverse); }
.chk { flex-direction: row; align-items: center; gap: 8px; font-size: 14px; color: var(--text-primary); margin-top: 6px; }
.err { margin: 0 22px 6px; color: var(--color-error, #e5484d); font-size: 13.5px; }
footer { padding: 12px 22px 18px; display: flex; gap: 8px; justify-content: flex-end; border-top: 1px solid var(--hairline); }
.b { height: 42px; padding: 0 18px; border-radius: 21px; font-size: 15px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
@media (max-width: 640px) {
  .sheet { width: 100vw; }
  header { padding: 16px 14px 8px; } .body { padding: 4px 14px 12px; } footer { padding: 10px 14px 14px; }
  .two { grid-template-columns: 1fr; }
  .stages li { grid-template-columns: 10px minmax(0, 1fr) auto; }
  .stages .kind { display: none; }
  .stages .ops { order: 1; }
  .stages .rl { grid-column: 2 / -1; order: 2; }
  .stages .from { order: 3; }
}
</style>
