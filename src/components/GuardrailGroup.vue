<script setup>
// Settings › 정책·가드레일 › 브라우저 에이전트 (server routes/guardrails.js, lib/policy/guardrails.js — 2026-12-02, the person: 「조직설정에서
// 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」).
// What a browser task the agent started does without asking, does and records, asks first on its card, or never does — item by item, each
// with an optional site scope (on those sites as set, elsewhere the default). Administrators change an item here (or by words in the chat);
// everyone else reads it. Each item's change history: who, when, before → after, from the screen or the chat, the words of the instruction
// (administrators, and the one who said them) and the chat message it was said in (that person only). Payment and what cannot be undone go
// below 「묻기」 only after one more confirmation. focus: a policy id to open (?g= — an administrator's notice of a change asked for).
import { ref, computed, onMounted, nextTick, watch } from 'vue'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'
import GuardrailHistory from './GuardrailHistory.vue'

const props = defineProps({ focus: { type: String, default: '' } })
const pick = (pair) => (Array.isArray(pair) ? pair[isEnglish ? 1 : 0] : pair)

const DEC = { allow: '허용', allow_audit: '기록', require_approval: '묻기', deny: '차단' }
const DEC_HINT = { allow: '묻지 않고 해요', allow_audit: '묻지 않고 하고 결정 원장에 남겨요', require_approval: '작업 카드에서 먼저 물어요', deny: '하지 않아요' }
const ORDER = ['allow', 'allow_audit', 'require_approval', 'deny']
const rank = (d) => ORDER.indexOf(d)

const items = ref([])
const admin = ref(false)
const evidence = ref(true)
const loadErr = ref('')
const editing = ref('')
const form = ref({ decide: 'require_approval', sites: '', reason: '', confirm: false })
const busy = ref(false)
const err = ref('')
// the browser agent judges its own actions where the server has no judge model apart (server lib/browserSelfCheck.js — 2026-12-27): on by default
const self = ref(null) // {id, on, inUse}
const selfBusy = ref(false)
const selfErr = ref('')
async function flipSelf() {
  if (selfBusy.value || !self.value) return
  selfBusy.value = true; selfErr.value = ''
  try {
    await api('/guardrails/self-check', { method: 'PUT', body: { on: !self.value.on } })
    await load()
    if (history.value[self.value.id]) await openHistory(self.value, { force: true })
  } catch (e) { selfErr.value = e.message } finally { selfBusy.value = false }
}
const history = ref({}) // policy id → {evidence, changes} | 'loading' | {error}

async function load() {
  loadErr.value = ''
  try {
    const r = await api('/guardrails')
    items.value = r.items || []
    self.value = r.selfCheck || null
    admin.value = !!r.admin
    evidence.value = r.evidence !== false
  } catch (e) { loadErr.value = e.message }
}
const siteList = (text) => String(text || '').split(/[\s,·]+/).map((s) => s.trim()).filter(Boolean)
// payment or irreversible set below 「묻기」: one more confirmation before it is saved (the server asks for it too)
const editItem = computed(() => items.value.find((i) => i.id === editing.value) || null)
const floorNeeded = computed(() => !!editItem.value?.floor && rank(form.value.decide) < rank('require_approval'))
const unchanged = computed(() => {
  const it = editItem.value
  if (!it) return true
  const s = siteList(form.value.sites)
  return it.decide === form.value.decide && it.sites.length === s.length && it.sites.every((h) => s.includes(h))
})
function edit(it) {
  if (editing.value === it.id) { editing.value = ''; return }
  editing.value = it.id
  form.value = { decide: it.decide, sites: (it.sites || []).join(', '), reason: '', confirm: false }
  err.value = ''
}
async function save(it) {
  busy.value = true; err.value = ''
  try {
    await api(`/guardrails/${it.id}`, { method: 'PUT', body: { decide: form.value.decide, sites: siteList(form.value.sites), reason: form.value.reason, confirmFloor: floorNeeded.value && form.value.confirm } })
    editing.value = ''
    await load()
    // (the history shows the change just made)
    await openHistory(it, { force: true })
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function openHistory(it, { force = false } = {}) {
  if (history.value[it.id] && !force) { delete history.value[it.id]; return }
  history.value[it.id] = 'loading'
  try { history.value[it.id] = await api(`/policies/${it.id}/changes`) } catch (e) { history.value[it.id] = { error: e.message } }
}

onMounted(async () => {
  await load()
  if (props.focus) await focusOn(props.focus)
})
async function focusOn(id) {
  const it = items.value.find((i) => i.id === id || i.key === id)
  if (!it) return
  await openHistory(it, { force: true })
  await nextTick()
  document.querySelector(`[data-guardrail="${it.key}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
watch(() => props.focus, (id) => { if (id) focusOn(id) })
</script>

<template>
  <section class="grd" data-testid="guardrails">
    <p class="cap">브라우저 에이전트</p>
    <p class="hint">에이전트가 시작한 브라우저 작업이 무엇을 묻지 않고 하고, 무엇을 작업 카드에서 먼저 묻는지 정해요. 사이트를 정하면 그 사이트(와 그 아래 주소)에서만 그 설정을 따르고, 다른 사이트는 기본값을 따라요. 관리자는 채팅으로도 바꿀 수 있어요. 바꾼 사람 · 시각 · 지시한 말은 변경 기록에 남아요.</p>
    <p v-if="loadErr" class="err">{{ loadErr }}</p>
    <p v-if="!evidence" class="warn" data-testid="guardrails-no-evidence">변경 기록 테이블이 아직 없어 가드레일을 바꿀 수 없어요. 바꾼 사람 · 시각 · 지시한 말을 증거로 남길 수 있을 때 바꿔요. 관리자가 server/sql/075_guardrail_changes.sql 을 실행하면 켜져요.</p>
    <p v-if="!admin && items.length" class="hint ro">가드레일은 회사 관리자만 바꿀 수 있어요. 바꿀 일이 있으면 관리자에게 알려 주세요.</p>
    <div v-if="self" class="list glass selfc" data-testid="self-check">
      <div class="gi">
        <div class="head">
          <b class="ttl grow">물어야 할지 에이전트가 스스로 판정</b>
          <button v-if="admin" class="switch" :class="{ on: self.on }" role="switch" :aria-checked="self.on" aria-label="물어야 할지 에이전트가 스스로 판정" :disabled="selfBusy || !evidence" data-testid="self-check-switch" @click="flipSelf"><i /></button>
          <span v-else class="chip" data-testid="self-check-state">{{ self.on ? '켜짐' : '꺼짐' }}</span>
        </div>
        <small class="ex">일하는 에이전트가 동작을 고르면서, 시킨 일이 맞는지와 먼저 물어야 하는지도 함께 판정해요. 따로 확인하느라 기다리지 않아 빨라요. 보내기 · 공유 · 공개만 한 번 더 확인해요.</small>
        <small class="ex">일하는 쪽이 스스로 판정하는 것이라, 따로 확인하는 것보다 약해요. 끄면 동작마다 한 번 더 따로 확인해요. 더 안전하지만 느리고 비용이 더 들어요.</small>
        <small class="ex">켜 두어도 결제 · 구매는 늘 먼저 물어요(장바구니에 담는 것은 시켰으면 묻지 않아요). 아래에서 「차단」을 하나라도 정한 사이트에서는 따로 확인하고, 막은 일은 하지 않아요.</small>
        <small v-if="!self.inUse" class="ex note" data-testid="self-check-unused">지금은 판정을 따로 맡는 모델이 정해져 있어 그 모델이 확인해요. 이 설정은 그 모델이 없을 때 쓰여요.</small>
        <p v-if="selfErr" class="err" data-testid="self-check-error">{{ selfErr }}</p>
        <div class="acts"><button class="lnk" data-testid="self-check-history" @click="openHistory(self)">변경 기록</button></div>
        <GuardrailHistory v-if="history[self.id]" :history="history[self.id]" />
      </div>
    </div>
    <div v-if="items.length" class="list glass">
      <div v-for="it in items" :key="it.id" class="gi" :class="{ open: editing === it.id }" :data-guardrail="it.key">
        <div class="head">
          <span class="chip" :class="it.decide" data-testid="guardrail-decision">{{ DEC[it.decide] }}</span>
          <b class="ttl">{{ pick(it.label) }}</b>
        </div>
        <small class="ex">{{ pick(it.explain) }}</small>
        <!-- (2026-12-10 D-1210-01 · the person's choice A: 「묻기」 asks a removal once; who approves it with 「다음부터 묻지 않기」 is not asked again) -->
        <small v-if="it.key === 'irreversible'" class="ex once" data-testid="guardrail-once">「묻기」는 처음 한 번만 물어요 — 사람이 「다음부터 묻지 않기」로 승인하면 그 범위는 다시 묻지 않아요. 매번 확인해야 한다면 「차단」을 골라 에이전트가 지우지 않게 하세요.</small>
        <div class="meta">
          <template v-if="it.sites.length">
            <span class="k">사이트</span>
            <span v-for="h in it.sites" :key="h" class="site" data-no-i18n data-testid="guardrail-site">{{ h }}</span>
            <span class="k">그 밖의 사이트</span> <span class="dv">{{ DEC[it.dflt] }}</span>
          </template>
          <span v-else class="k">모든 사이트</span>
          <template v-if="it.changed && !it.sites.length"><span class="k">기본값</span> <span class="dv">{{ DEC[it.dflt] }}</span></template>
          <span v-if="it.inherited" class="k" data-testid="guardrail-inherited">메시지 · 메일 보내기의 설정을 따라요</span>
          <span v-if="it.floor" class="k floor-tag">돈 · 되돌릴 수 없는 일 — 낮추려면 한 번 더 확인</span>
        </div>
        <div class="acts">
          <button v-if="admin" class="pill-btn sm" :disabled="!evidence" data-testid="guardrail-edit" @click="edit(it)">{{ editing === it.id ? '닫기' : '바꾸기' }}</button>
          <button class="lnk" data-testid="guardrail-history-toggle" @click="openHistory(it)">변경 기록</button>
        </div>

        <!-- the editor (administrators) -->
        <div v-if="editing === it.id" class="editor" data-testid="guardrail-editor">
          <div class="decs" role="radiogroup" :aria-label="pick(it.label)">
            <button v-for="d in ORDER" :key="d" role="radio" class="dec" :class="[d, { on: form.decide === d }]" :aria-checked="form.decide === d" :data-testid="`guardrail-decide-${d}`" @click="form.decide = d; form.confirm = false">
              <b>{{ DEC[d] }}</b><small>{{ DEC_HINT[d] }}</small>
            </button>
          </div>
          <label class="fld">
            <span>사이트 (선택)</span>
            <input v-model="form.sites" data-testid="guardrail-sites" placeholder="studio.youtube.com" autocapitalize="off" spellcheck="false" />
            <small>비워 두면 모든 사이트예요. 여러 곳은 쉼표로 나눠요. 정한 사이트 밖에서는 기본값을 따라요.</small>
          </label>
          <label class="fld">
            <span>까닭 (선택)</span>
            <input v-model="form.reason" data-testid="guardrail-reason" maxlength="300" placeholder="변경 기록에 남아요" />
          </label>
          <div v-if="floorNeeded" class="floor" data-testid="guardrail-floor">
            <b>한 번 더 확인해 주세요</b>
            <small>돈이 나가거나 되돌릴 수 없는 일이에요. 바꾸면 에이전트 작업이 이 동작을 묻지 않고 해요. 결제 · 주문 확정처럼 돈이 실제로 나가는 동작과 판정이 오지 않은 동작은 그래도 물어요.</small>
            <label class="chk"><input v-model="form.confirm" type="checkbox" data-testid="guardrail-floor-confirm" /> <span>알고 바꿉니다</span></label>
          </div>
          <p v-if="err" class="err" data-testid="guardrail-error">{{ err }}</p>
          <div class="row">
            <button class="pill-btn sm" @click="editing = ''">취소</button>
            <button class="dark-btn sm" :disabled="busy || unchanged || (floorNeeded && !form.confirm)" data-testid="guardrail-save" @click="save(it)">저장</button>
          </div>
        </div>

        <GuardrailHistory v-if="history[it.id]" :history="history[it.id]" />
      </div>
    </div>
  </section>
</template>

<style scoped>
.grd { display: flex; flex-direction: column; }
.cap { margin: 18px 4px 6px; color: var(--text-secondary); font-size: 14px; }
.hint { margin: 0 4px 10px; color: var(--text-tertiary); font-size: 13px; line-height: 1.5; }
.hint.ro { margin-top: -2px; }
.warn { margin: 0 4px 10px; padding: 10px 12px; border-radius: 12px; background: color-mix(in srgb, var(--color-error) 10%, transparent); color: var(--color-error); font-size: 13px; line-height: 1.5; }
.err { color: var(--color-error); font-size: 13px; margin: 4px 0; }
.muted { color: var(--text-tertiary); font-size: 12.5px; }
.list { border-radius: 20px; overflow: hidden; }
.selfc { flex: none; margin-bottom: 12px; }
.grow { flex: 1; }
.note { color: var(--text-tertiary); }
.switch { position: relative; flex: none; width: 52px; height: 30px; border: 0; border-radius: 9999px; background: var(--field-bg); transition: background-color .25s; cursor: pointer; }
.switch::after { content: ''; position: absolute; inset: -7px 0; }
.switch i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0 0 0 / .25); transition: left .25s var(--spring); }
.switch.on { background: var(--ink); } .switch.on i { left: 25px; }
.switch:disabled { opacity: .5; cursor: default; }
.gi { display: flex; flex-direction: column; gap: 4px; padding: 12px 14px; border-bottom: 1px solid var(--hairline); scroll-margin-top: 90px; min-width: 0; }
.gi:last-child { border-bottom: 0; }
.head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ttl { font-weight: 500; font-size: 14.5px; line-height: 1.35; min-width: 0; overflow-wrap: anywhere; }
.ex { color: var(--text-secondary); font-size: 12.5px; line-height: 1.45; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; font-size: 12px; color: var(--text-tertiary); }
.meta .k { color: var(--text-tertiary); }
.meta .dv { color: var(--text-secondary); margin-right: 6px; }
.meta .site { padding: 1px 8px; border-radius: 10px; background: var(--field-bg); color: var(--text-primary); font-size: 12px; overflow-wrap: anywhere; }
.meta .floor-tag { color: #d9822b; }
.acts { display: flex; align-items: center; gap: 14px; margin-top: 4px; }
.lnk { background: none; border: 0; padding: 0; color: var(--text-secondary); text-decoration: underline; font-size: 13px; cursor: pointer; }
.pill-btn.sm { height: 32px; padding: 0 14px; font-size: 13px; }
.dark-btn.sm { height: 36px; padding: 0 18px; font-size: 14px; }
.chip { flex: none; font-size: 11.5px; padding: 1px 8px; border-radius: 9px; background: var(--field-bg); color: var(--text-secondary); white-space: nowrap; }
.chip.allow { color: var(--color-success); background: color-mix(in srgb, var(--color-success) 14%, transparent); }
.chip.allow_audit { color: var(--color-info); background: color-mix(in srgb, var(--color-info) 14%, transparent); }
.chip.require_approval { color: #d9822b; background: rgba(230 126 34 / .15); }
.chip.deny { color: var(--color-error); background: color-mix(in srgb, var(--color-error) 14%, transparent); }

.editor { display: flex; flex-direction: column; gap: 10px; margin-top: 8px; padding: 12px; border-radius: 14px; background: var(--cell-bg, var(--field-bg)); }
.decs { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.dec { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 8px 10px; border-radius: 12px; background: var(--field-bg); border: 1px solid transparent; text-align: left; min-width: 0; }
.dec b { font-weight: 500; font-size: 13.5px; }
.dec small { font-size: 11.5px; color: var(--text-tertiary); line-height: 1.35; }
.dec.on { border-color: var(--ink); background: var(--ink); color: var(--ink-inverse); }
.dec.on small { color: color-mix(in srgb, var(--ink-inverse) 75%, transparent); }
.fld { display: flex; flex-direction: column; gap: 4px; font-size: 13px; }
.fld > span { color: var(--text-secondary); }
.fld input { width: 100%; height: 36px; border-radius: 10px; padding: 0 10px; border: 1px solid var(--hairline); background: var(--field-bg); font-size: 14px; color: var(--text-primary); }
.fld small { color: var(--text-tertiary); font-size: 12px; line-height: 1.4; }
.floor { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; background: rgba(230 126 34 / .12); }
.floor b { color: #d9822b; font-weight: 500; font-size: 13.5px; }
.floor small { color: var(--text-secondary); font-size: 12.5px; line-height: 1.45; }
.chk { display: flex; align-items: center; gap: 8px; font-size: 13.5px; margin-top: 2px; }
.chk input { width: 18px; height: 18px; }
.row { display: flex; justify-content: flex-end; gap: 8px; }

@media (max-width: 480px) {
  .decs { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
