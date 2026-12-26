<script setup>
// 예제 프로세스 켜기 (change company-process-examples D3) — the ready-made company processes: what each does, who holds each role, whether to put
// sample cases in and whether to keep what the steps leave in the company's own tables, then one press. GET /api/examples · POST /api/examples/:id/install (administrators; the server checks).
// What is on is this company's own from then on: turning it on again never writes over it.
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { call } from './boardApi.js'

const emit = defineEmits(['close', 'changed'])
const router = useRouter()
const d = ref(null), err = ref(''), said = ref(''), busy = ref('')
const pick = ref(null)
const f = reactive({ engine: 'def', roles: {}, samples: false, data: true })
async function load() { try { d.value = await call('/examples') } catch (e) { err.value = e.message } }
onMounted(load)
const boardOf = (x, kind) => (kind === 'map' ? `/boards/map/${encodeURIComponent(x.mapKey)}` : `/boards/${encodeURIComponent(x.pid)}`)
const engines = computed(() => [['def', '등록된 프로세스'], ['map', '회사 프로세스 지도']].map(([key, label]) => ({ key, label, on: !!pick.value?.on[key], off: key === 'map' && !d.value?.map })))
function choose(x) {
  pick.value = x
  err.value = said.value = ''
  f.engine = x.on.def && d.value.map && !x.on.map ? 'map' : 'def'
  f.roles = Object.fromEntries([...x.roles, ...x.with.flatMap((n) => n.roles)].map((r) => [r.name, '']))
  f.samples = false
  f.data = d.value.data
}
// (one that is turned on with it asks for its own roles here: a role of the same name is asked for once)
const along = computed(() => (f.data && pick.value ? pick.value.with : []))
const roles = computed(() => [...new Map([...(pick.value?.roles || []), ...along.value.flatMap((n) => n.roles.map((r) => ({ ...r, by: n.name }))).filter((r) => !pick.value.roles.some((x) => x.name === r.name))].map((r) => [r.name, r])).values()])
const missing = computed(() => roles.value.filter((r) => !f.roles[r.name]).map((r) => r.name))
const ready = computed(() => pick.value && !pick.value.on[f.engine] && !missing.value.length)
// what is kept: this example's tables and those of the one turned on with it
const tables = computed(() => [...(pick.value?.record.tables || []), ...along.value.flatMap((n) => n.tables)])
const secret = computed(() => tables.value.flatMap((o) => o.fields.filter((x) => x.sensitive).map((x) => x.label)))
async function turnOn() {
  if (!ready.value || busy.value) return
  busy.value = 'on'; err.value = ''
  try {
    const r = await call(`/examples/${pick.value.id}/install`, { method: 'POST', body: { engine: f.engine, roles: f.roles, samples: f.engine === 'def' && f.samples, data: f.data } })
    emit('changed')
    if (r.dataWhy) { err.value = `프로세스는 켰어요. ${r.dataWhy}`; await load(); pick.value = d.value.examples.find((x) => x.id === pick.value.id) } else { emit('close'); router.push(r.board) }
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function clear() {
  if (busy.value) return
  busy.value = 'clear'; err.value = said.value = ''
  try { const r = await call(`/examples/${pick.value.id}/samples`, { method: 'DELETE' }); await load(); pick.value = d.value.examples.find((x) => x.id === pick.value.id); if (r.left) said.value = `다른 자료가 가리키는 ${r.left}개는 남겨 뒀어요. 그 자료를 치운 뒤에 다시 치울 수 있어요.`; emit('changed') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const back = () => { pick.value = null; err.value = said.value = '' }
</script>

<template>
  <div class="veil" @click.self="emit('close')" @keydown.esc="emit('close')">
    <section class="sheet" data-testid="example-sheet" role="dialog" aria-modal="true" aria-label="예제 프로세스">
      <header>
        <button v-if="pick" class="bk press" data-testid="example-back" @click="back">‹ 예제 목록</button>
        <h2 v-else>예제 프로세스</h2>
        <button class="x press" aria-label="닫기" @click="emit('close')">×</button>
      </header>
      <p v-if="!d && !err" class="sub shimmer-text">불러오는 중</p>

      <template v-if="d && !pick">
        <p class="sub">바로 쓸 수 있게 만든 프로세스예요. 켜고 나면 이 회사의 프로세스가 되어 단계와 양식을 고칠 수 있어요.</p>
        <button v-for="x in d.examples" :key="x.id" class="ex press" data-testid="example-item" :data-id="x.id" @click="choose(x)">
          <span class="ic" aria-hidden="true">{{ x.icon }}</span>
          <span class="tx"><b>{{ x.name }}</b><span>{{ x.description }}</span>
            <small>단계 {{ x.steps.length }}개 · 역할 {{ x.roles.length }}개<template v-if="x.on.def || x.on.map"> · <em>켜져 있어요</em></template></small></span>
        </button>
      </template>

      <template v-if="pick">
        <h2 class="nm"><span aria-hidden="true">{{ pick.icon }}</span> <span>{{ pick.name }}</span></h2>
        <p class="sub">{{ pick.description }}</p>
        <p v-if="pick.on.def || pick.on.map" class="on" data-testid="example-on">
          <router-link v-if="pick.on.def" :to="boardOf(pick, 'def')" @click="emit('close')">등록된 프로세스의 보드 열기 →</router-link>
          <router-link v-if="pick.on.map" :to="boardOf(pick, 'map')" @click="emit('close')">프로세스 지도의 보드 열기 →</router-link>
          <button v-if="pick.sampleCases" class="lkb press" :disabled="!!busy" data-testid="example-clear" @click="clear">{{ busy === 'clear' ? '치우는 중' : `보기용 건 ${pick.sampleCases}개 치우기` }}</button>
        </p>
        <details class="st"><summary>단계 {{ pick.steps.length }}개 보기</summary>
          <ol><li v-for="s in pick.steps" :key="s.name"><b>{{ s.name }}</b><span>{{ s.role }}</span>
            <small v-if="s.ways.length" class="dots"><i v-for="w in s.ways" :key="w">{{ w }}</i></small><small v-if="s.doc"><i>{{ s.doc.name }}</i><i v-if="s.doc.auto">: 단계가 열리면 에이전트가 초안을 써요</i></small></li></ol></details>

        <template v-if="!pick.on[f.engine] || engines.some((e) => !e.on && !e.off)">
          <fieldset v-if="d.map"><legend>어디에서 돌릴까요</legend>
            <label v-for="e in engines" :key="e.key" class="op" :class="{ dim: e.on }"><input v-model="f.engine" type="radio" :value="e.key" :disabled="e.on" :data-testid="`example-engine-${e.key}`"><span>{{ e.label }}<small v-if="e.on">이미 켜져 있어요</small></span></label>
            <p v-if="f.engine === 'map'" class="note">지도에는 「제안」으로 들어가요. 다음 단계가 열리기 전에 건을 시작한 사람이나 관리자가 「단계 시작」을 눌러요. 지도에서 채택하면 바로 열려요. 단추에는 「진행」 · 「돌려보내기」 · 「거부」와 다음 단계의 이름이 보이고, 끝내면서 적은 까닭은 그 건에만 남아요. 회사 자료에는 들어가지 않아요.</p>
          </fieldset>
          <fieldset><legend>역할마다 누가 맡나요</legend>
            <label v-for="r in roles" :key="r.name" class="rl"><span class="rn"><b>{{ r.name }}</b><small>{{ r.hint }}</small></span>
              <select v-model="f.roles[r.name]" :aria-label="r.name" data-testid="example-role" :data-role="r.name">
                <option value="">골라 주세요</option>
                <option v-for="p in d.people" :key="p.id" :value="p.id" data-no-i18n>{{ p.name }}</option>
                <optgroup v-if="r.agent && f.engine === 'def' && d.agents.length" label="에이전트"><option v-for="a in d.agents" :key="a.id" :value="a.id" data-no-i18n>{{ a.name }}</option></optgroup>
              </select></label>
          </fieldset>
          <fieldset><legend>함께 넣을 것</legend>
            <label v-if="f.engine === 'def'" class="op"><input v-model="f.samples" type="checkbox" data-testid="example-samples"><span>보기용 건 {{ pick.samples }}개<small>지어낸 회사와 금액이에요. 이름이 「(예시)」로 시작하고 나중에 한꺼번에 치울 수 있어요.</small></span></label>
            <label class="op"><input v-model="f.data" type="checkbox" :disabled="!d.data" data-testid="example-data"><span>회사 자료와 통계<small v-if="!d.data">데이터베이스 준비가 끝나면 켤 수 있어요.</small><small v-else-if="pick.record.tables.some((t) => t.see === 'team')">단계마다 적은 값이 회사의 테이블에 쌓여요. 팀 모두가 보고 고를 수 있고, 민감한 칸은 그 건에 함께한 사람과 관리자만 봐요.</small><small v-else>단계마다 적은 값이 회사의 테이블에 쌓여요. 그 건에 함께한 사람과 관리자만 봐요.</small></span></label>
            <p v-for="n in along" :key="n.id" class="note in" data-testid="example-with">고객 칸은 고객 목록에서 골라요. 그 목록을 맡는 <b>{{ n.name }}</b> 프로세스도 함께 켜요. <span>고객 목록은 팀 모두가 보고 고를 수 있고, 민감한 칸은 그 건에 함께한 사람과 관리자만 봐요.</span></p>
            <p v-if="f.data && pick.picks.length && !along.length" class="note in" data-testid="example-picks">고객 칸은 이미 있는 고객 목록에서 골라요.</p>
            <details v-if="f.data && d.data" class="st"><summary>무엇이 쌓이나요</summary>
              <p v-for="o in tables" :key="o.label" class="dots" data-testid="example-table"><b>{{ o.label }}</b> <small v-if="o.rows === 'step'">할 때마다 한 줄</small><small v-if="o.see === 'team'">팀 모두가 봐요</small> <i v-for="x in o.fields" :key="x.label">{{ x.label }}</i></p>
              <p v-if="secret.length" class="dots"><b>민감한 칸</b> <i v-for="x in secret" :key="x">{{ x }}</i></p>
              <p class="dots"><b>통계</b> <i v-for="x in pick.record.stats" :key="x">{{ x }}</i></p></details>
          </fieldset>
          <p v-if="missing.length" class="note dots" data-testid="example-missing"><span>아직 고르지 않은 역할</span> <i v-for="x in missing" :key="x">{{ x }}</i></p>
        </template>
      </template>
      <p v-if="said" class="note" data-testid="example-said">{{ said }}</p>
      <p v-if="err" class="err" role="alert" data-testid="example-error">{{ err }}</p>
      <footer v-if="pick && !pick.on[f.engine]"><button class="b main press" :disabled="!ready || !!busy" data-testid="example-install" @click="turnOn">{{ busy === 'on' ? '켜는 중' : '이 프로세스 켜기' }}</button></footer>
    </section>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .28); display: flex; justify-content: flex-end; }
.sheet { --sheet: #fff; width: min(520px, 100vw); height: 100%; box-sizing: border-box; background: var(--sheet); color: var(--text-primary); box-shadow: var(--shadow-card); display: flex; flex-direction: column; padding: 22px 22px 0; overflow-y: auto; }
header { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 36px; }
h2 { margin: 0; font-size: 22px; font-weight: 500; letter-spacing: -0.02em; }
.nm { margin-top: 10px; }
.bk { background: none; color: var(--text-secondary); font-size: 14px; padding: 6px 0; }
.x { width: 36px; height: 36px; border-radius: 18px; font-size: 22px; background: var(--button-bg); color: var(--text-primary); }
.sub { margin: 8px 0 14px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
.ex { display: flex; gap: 14px; align-items: flex-start; width: 100%; text-align: left; padding: 16px 0; background: none; color: inherit; border-top: 1px solid var(--hairline); }
.ex .ic { font-size: 24px; line-height: 1.2; }
.tx { display: flex; flex-direction: column; gap: 4px; min-width: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.tx b { font-size: 16px; font-weight: 500; color: var(--text-primary); }
small { font-size: 12.5px; color: var(--text-tertiary); line-height: 1.5; font-weight: 400; }
em { font-style: normal; color: var(--text-primary); }
fieldset { border: 0; margin: 0; padding: 16px 0; border-top: 1px solid var(--hairline); min-width: 0; }
legend { float: left; width: 100%; padding: 0 0 8px; font-size: 14px; font-weight: 500; }
legend + * { clear: both; }
.rl { display: grid; grid-template-columns: minmax(0, 1fr) minmax(130px, 42%); gap: 12px; align-items: center; padding: 8px 0; }
.rn { display: flex; flex-direction: column; gap: 2px; font-size: 14px; }
.rn b { font-weight: 500; }
select { height: 38px; width: 100%; min-width: 0; padding: 0 10px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); font-size: 14px; }
.op { display: flex; gap: 10px; align-items: flex-start; padding: 8px 0; font-size: 14px; }
.op input { margin: 3px 0 0; width: 16px; height: 16px; flex: none; accent-color: var(--ink); }
.op span { display: flex; flex-direction: column; gap: 2px; }
.dim { opacity: .55; }
.note { margin: 6px 0 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
.in { padding: 2px 0 6px 26px; margin: 0; }
.in b { font-weight: 500; color: var(--text-primary); }
.st { padding: 4px 0 14px; font-size: 13.5px; }
fieldset .st { padding: 4px 0 0 26px; }
summary { cursor: pointer; color: var(--text-secondary); }
.st p { margin: 8px 0 0; line-height: 1.55; color: var(--text-secondary); }
.st p b { color: var(--text-primary); font-weight: 500; }
ol { margin: 8px 0 0; padding: 0 0 0 20px; }
li { padding: 5px 0; line-height: 1.5; }
li b { font-weight: 500; margin-right: 8px; }
li span { color: var(--text-secondary); }
li small { display: block; }
.on { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0 0 14px; font-size: 14px; }
.on a, .lkb { color: var(--text-primary); text-decoration: underline; text-underline-offset: 3px; background: none; padding: 0; font-size: 14px; }
i { font-style: normal; }
.dots i + i::before { content: ' · '; white-space: pre; }
.err { margin: 10px 0; color: var(--color-error, #e5484d); font-size: 13.5px; }
footer { position: sticky; bottom: 0; margin: auto -22px 0; padding: 14px 22px 18px; background: var(--sheet); border-top: 1px solid var(--hairline); display: flex; }
.b { flex: 1; height: 44px; border-radius: 22px; font-size: 15px; background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .4; }
@media (max-width: 640px) { .sheet { padding: 18px 16px 0; } footer { margin: auto -16px 0; padding: 12px 16px 16px; } }
[data-theme="dark"] .sheet { --sheet: #1d1d1f; }
</style>
