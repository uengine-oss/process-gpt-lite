<script setup>
// 연결 확인: 단계의 항목이 어느 업무 대상의 어느 항목으로 쌓이는지. 제안(꾸러미 · 모델 · 단순안)을 사람이 보고 고쳐 확인한다 — 확인 전에는
// 아무것도 쌓이지 않는다. 새 항목 · 연결하지 않은 항목은 아래 「아직 정하지 않은 항목」에 모인다.
import { ref, computed, watch } from 'vue'
import { TYPE } from './recordsApi.js'

const props = defineProps({ steps: { type: Array, required: true }, modelValue: { type: Object, required: true }, confirmed: { type: Boolean, default: false } })
const emit = defineEmits(['update:modelValue', 'ready'])
const m = ref(null)
watch(() => props.modelValue, (v) => { if (v !== m.value) m.value = JSON.parse(JSON.stringify(v)) }, { immediate: true })
const push = () => emit('update:modelValue', m.value)

const stepOf = (id) => props.steps.find((s) => s.id === id)
const sourcesOf = (o, f) => m.value.links.filter((l) => l.object === o.type && l.field === f.key).map((l) => { const s = stepOf(l.step); return { ...l, text: `${s?.name || l.step} · ${s?.fields.find((x) => x.key === l.source)?.name || l.source}` } })
const taken = computed(() => new Set([...m.value.links, ...m.value.ignored].map((l) => `${l.step} ${l.source}`)))
const open = computed(() => props.steps.flatMap((s) => s.fields.filter((f) => !taken.value.has(`${s.id} ${f.key}`)).map((f) => ({ step: s, f }))))
const ignored = computed(() => m.value.ignored.map((l) => ({ ...l, text: `${stepOf(l.step)?.name || l.step} · ${stepOf(l.step)?.fields.find((x) => x.key === l.source)?.name || l.source}` })))
// fields of the same nature a source can go to
const fits = (f) => m.value.objects.flatMap((o) => o.fields.filter((x) => (x.type === 'file') === (f.type === 'file')).map((x) => ({ v: `${o.type} ${x.key}`, t: `${o.label} · ${x.label}` })))
const freeKey = (o, base) => { let k = /^[a-z][a-z0-9_]{0,24}$/.test(base) ? base : `f_${Math.random().toString(36).slice(2, 9)}`; while (o.fields.some((x) => x.key === k)) k = `${k}_`; return k }

function put(x, v) {
  if (!v) return
  if (v === '-') m.value.ignored.push({ step: x.step.id, source: x.f.key })
  else if (v.startsWith('+')) {
    const o = m.value.objects.find((y) => y.type === v.slice(1))
    const key = freeKey(o, x.f.key)
    o.fields.push({ key, label: x.f.name, type: x.f.type, ...(x.f.options ? { choices: x.f.options.map((y) => y.label) } : {}), sensitive: null })
    m.value.links.push({ step: x.step.id, source: x.f.key, object: o.type, field: key })
  } else { const [object, field] = v.split(' '); m.value.links.push({ step: x.step.id, source: x.f.key, object, field }) }
  push()
}
function unlink(l) { m.value.links = m.value.links.filter((x) => !(x.step === l.step && x.source === l.source)); m.value.ignored = m.value.ignored.filter((x) => !(x.step === l.step && x.source === l.source)); tidy(); push() }
// a field nothing goes to any more leaves (its values stay in the log)
function tidy() { for (const o of m.value.objects) { o.fields = o.fields.filter((f) => m.value.links.some((l) => l.object === o.type && l.field === f.key)); o.identity = o.identity.filter((k) => o.fields.some((f) => f.key === k)) } m.value.objects = m.value.objects.filter((o) => o.fields.length) }
function removeField(o, f) { for (const l of sourcesOf(o, f)) { m.value.links = m.value.links.filter((x) => !(x.step === l.step && x.source === l.source)); m.value.ignored.push({ step: l.step, source: l.source }) } tidy(); push() }
function sharedNow(o, v) { o.per = v; if (v === 'shared' && !o.identity.length) { const t = o.fields.find((f) => f.type === 'text') || o.fields[0]; o.identity = t ? [t.key] : [] } push() }
function identity(o, key, on) { o.identity = on ? [...o.identity, key].slice(-3) : o.identity.filter((k) => k !== key); push() }
const unsure = computed(() => m.value.objects.flatMap((o) => o.fields).filter((f) => f.sensitive === null).length)
const problems = computed(() => {
  const out = []
  if (open.value.length) out.push(`아직 정하지 않은 항목이 ${open.value.length}개 있어요.`)
  for (const o of m.value.objects) if (o.per === 'shared' && !o.identity.length) out.push(`「${o.label}」은(는) 무엇이 같으면 같은 대상인지 골라 주세요.`)
  return out
})
watch(problems, (p) => emit('ready', !p.length), { immediate: true })
</script>

<template>
  <div class="rs" data-testid="record-setup">
    <section v-for="o in m.objects" :key="o.type" class="obj" data-testid="record-setup-object">
      <header>
        <input v-model="o.icon" class="ic" maxlength="4" aria-label="그림 글자" @input="push" />
        <input v-model="o.label" class="lb" maxlength="40" aria-label="업무 대상 이름" @input="push" />
        <select v-if="!confirmed" :value="o.per" aria-label="언제 하나가 생기나" data-testid="record-setup-per" @change="sharedNow(o, $event.target.value)">
          <option value="case">건마다 하나</option>
          <option value="shared">여러 건이 함께 씀</option>
        </select>
        <span v-else class="per">{{ o.per === 'case' ? '건마다 하나' : '여러 건이 함께 씀' }}</span>
      </header>
      <p v-if="o.per === 'shared'" class="why">표시한 항목이 똑같으면 같은 대상으로 이어요. 비슷하기만 하면 잇지 않고 「확인할 것」에서 물어봐요.</p>
      <ul>
        <li v-for="f in o.fields" :key="f.key" data-testid="record-setup-field" :data-field="f.key">
          <div class="fl">
            <input v-model="f.label" class="fn" maxlength="40" aria-label="항목 이름" @input="push" />
            <span class="ty">{{ TYPE[f.type] }}</span>
            <span class="sp" />
            <label v-if="o.per === 'shared' && f.type !== 'file'" class="ck"><input type="checkbox" :checked="o.identity.includes(f.key)" @change="identity(o, f.key, $event.target.checked)" /><span>같으면 같은 대상</span></label>
            <select class="sn" :class="{ on: f.sensitive !== false }" :value="f.sensitive === null ? '?' : f.sensitive ? 'y' : 'n'" aria-label="민감한 항목인가" data-testid="record-setup-sensitive" @change="f.sensitive = $event.target.value === 'y'; push()">
              <option v-if="f.sensitive === null" value="?">민감? 확인해 주세요</option>
              <option value="n">민감하지 않음</option>
              <option value="y">민감함</option>
            </select>
            <button class="x press" aria-label="이 항목은 쓰지 않음" @click="removeField(o, f)">✕</button>
          </div>
          <p class="src">
            <button v-for="l in sourcesOf(o, f)" :key="l.step + l.source" class="chip press" :title="'잇지 않기'" @click="unlink(l)"><span data-no-i18n>{{ l.text }}</span> ✕</button>
          </p>
        </li>
      </ul>
    </section>
    <section v-if="open.length" class="obj todo" data-testid="record-setup-open">
      <header><b>아직 정하지 않은 항목</b></header>
      <p class="why">단계에서 적지만 어디에 쌓을지 정하지 않은 항목이에요. 쌓을 곳을 고르거나 「쓰지 않음」을 골라 주세요.</p>
      <ul>
        <li v-for="x in open" :key="x.step.id + x.f.key" class="orow">
          <span class="oname" data-no-i18n>{{ `${x.step.name} · ${x.f.name}` }}</span><span class="ty">{{ TYPE[x.f.type] }}</span>
          <select aria-label="쌓을 곳" data-testid="record-setup-place" @change="put(x, $event.target.value)">
            <option value="">고르기…</option>
            <option v-for="o in m.objects" :key="o.type" :value="`+${o.type}`">{{ `「${o.label}」에 새 항목으로` }}</option>
            <option v-for="t in fits(x.f)" :key="t.v" :value="t.v" data-no-i18n>{{ t.t }}</option>
            <option value="-">쓰지 않음</option>
          </select>
        </li>
      </ul>
    </section>
    <p v-if="ignored.length" class="ign"><span>쓰지 않는 항목:</span> <button v-for="l in ignored" :key="l.step + l.source" class="chip press" @click="unlink(l)"><span data-no-i18n>{{ l.text }}</span> ↺</button></p>
    <section v-if="m.stats.length" class="obj">
      <header><b>이 프로세스의 통계</b></header>
      <p class="why">항목의 종류를 보고 제안했어요. 필요 없는 것은 빼 주세요. 걸린 시간 · 건 수 같은 공통 통계는 늘 나와요.</p>
      <p class="src"><button v-for="s in m.stats" :key="s.id" class="chip press" @click="m.stats = m.stats.filter((x) => x !== s); push()"><span data-no-i18n>{{ s.label }}</span> ✕</button></p>
    </section>
    <p v-if="unsure" class="note">{{ `민감한지 확인하지 않은 항목 ${unsure}개는 민감한 것으로 다뤄요 — 그 건에 함께한 사람과 기록 관리자만 보고, 엑셀에는 들어가지 않아요.` }}</p>
    <p v-for="p in problems" :key="p" class="note bad">{{ p }}</p>
  </div>
</template>

<style scoped>
.rs { display: flex; flex-direction: column; gap: 14px; }
.obj { border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); padding: 14px 16px; }
.obj header { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
.obj header b { font-size: 15px; font-weight: 600; }
input:not([type]), select { height: 34px; border: 1px solid var(--hairline); border-radius: 10px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13.5px; padding: 0 10px; min-width: 0; }
.ic { width: 44px; text-align: center; padding: 0 !important; }
.lb { flex: 1; font-size: 16px !important; font-weight: 600; }
.per { font-size: 13px; color: var(--text-secondary); }
ul { list-style: none; margin: 0; padding: 0; }
li { padding: 9px 0; border-top: 1px solid var(--hairline); }
.fl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fn { flex: 0 1 220px; }
.ty { font-size: 12px; color: var(--text-secondary); padding: 2px 8px; border-radius: 8px; background: var(--field-bg); white-space: nowrap; }
.sp { flex: 1; }
.ck { display: inline-flex; gap: 6px; align-items: center; font-size: 12.5px; color: var(--text-secondary); }
.ck input { width: 17px; height: 17px; }
.sn { width: 176px; }
.sn.on { border-color: #c2410c; }
.rs select { color-scheme: inherit; }
.x { width: 32px; height: 32px; border-radius: 16px; color: var(--text-secondary); font-size: 12px; }
.src { margin: 6px 0 0; display: flex; gap: 6px; flex-wrap: wrap; }
.chip { font-size: 12px; padding: 5px 10px; border-radius: 12px; background: var(--field-bg); color: var(--text-secondary); text-align: left; }
.why { margin: 0 0 8px; font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
.orow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.oname { font-size: 14px; flex: 1 1 180px; }
.todo { border-color: #e0a030; }
.ign, .note { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.7; }
.note.bad { color: var(--color-error); }
@media (max-width: 640px) {
  .fn { flex: 1 1 60%; }
  .fl .sp { display: none; }
  .fl .x { order: 1; }
  .fl .ck, .fl .sn { order: 2; }
  .obj { padding: 12px; }
}
</style>
