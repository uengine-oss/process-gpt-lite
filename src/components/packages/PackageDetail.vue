<script setup>
// one process package (change company-process-examples): its flow, steps, skills and tables as the repository holds them, what installing would do here, and the press
// that installs it. GET /api/packages/:id?engine= · POST /api/packages/:id/install. What is written there already is never written over: a name in use gets another, a
// table another process keeps stays (「테이블 없이」), and a process the company changed becomes the new version only when the person says so.
import { ref, reactive, computed, watch } from 'vue'
import BpmnView from '../BpmnView.vue'
import { call } from '../board/boardApi.js'
import { narrow } from '../../viewport.js'
import { safeMarkdown } from '../../safeMarkdown.js'

const props = defineProps({ id: { type: String, required: true } })
const d = ref(null), err = ref(''), busy = ref(''), done = ref(null), noXml = ref(false), stopped = ref('')
const f = reactive({ engine: 'def', name: '', roles: {}, replace: false })
async function load({ keep = false } = {}) {
  busy.value ||= 'load'
  try {
    const r = await call(`/packages/${encodeURIComponent(props.id)}?engine=${f.engine}`)
    d.value = r
    // (each role starts with the one who holds it now, else the person installing: one press is enough, and the board's settings change it later)
    const me = r.people.some((p) => p.id === r.me) ? r.me : r.people[0]?.id || ''
    f.roles = Object.fromEntries([...r.roles, ...r.plan.with.flatMap((w) => w.roles)].map((x) => [x.name, (keep && f.roles[x.name]) || (x.holder && [...r.people, ...(x.agent ? r.agents : [])].some((p) => p.id === x.holder) ? x.holder : me)]))
    if (!keep) { f.name = r.plan.name; f.replace = false }
  } catch (e) { err.value = e.message } finally { if (busy.value === 'load') busy.value = '' }
}
watch(() => f.engine, () => { err.value = ''; load() }, { immediate: true })
const plan = computed(() => d.value?.plan), at = computed(() => d.value?.at[f.engine]), up = computed(() => plan.value?.do === 'update')
// a role of the same name in two processes of one press is asked for once
const roles = computed(() => [...(d.value?.roles || []), ...(plan.value?.with || []).flatMap((w) => w.roles)].filter((r, i, all) => all.findIndex((x) => x.name === r.name) === i))
const without = computed(() => !!plan.value?.tablesStop)
const ready = computed(() => plan.value && plan.value.do !== 'none' && !plan.value.stop && (f.engine === 'map' || up.value || f.name.trim()) && roles.value.every((r) => f.roles[r.name]) && (!plan.value.edited || f.replace))
async function install() {
  if (!ready.value || busy.value) return
  busy.value = 'on'; err.value = stopped.value = ''
  try {
    done.value = await call(`/packages/${encodeURIComponent(props.id)}/install`, { method: 'POST', body: { commit: d.value.repo.commit, engine: f.engine, name: f.engine === 'def' && !up.value ? f.name : '', roles: f.roles, withoutTables: without.value, replace: f.replace } })
    busy.value = ''; await load()
  } catch (e) {
    err.value = e.message; stopped.value = e.code || ''
    // (what the person looked at is no longer what is there: shown again, with what was chosen kept)
    if (['commit', 'busy', 'on', 'edited', 'tables', 'stop'].includes(e.code)) await load({ keep: true })
  } finally { busy.value = '' }
}
const md = (t) => safeMarkdown(String(t || ''), { html: 'text' })
const TABLE = { new: '새로 만들어요', there: '있는 테이블을 그대로 써요', columns: '있는 테이블에 칸을 더해요' }
const SKILL = { new: '새로 넣어요', same: '이미 있는 같은 스킬을 써요', update: '새 내용으로 바꿔요', kept: '회사에서 고친 것을 그대로 써요' }
// its tables, and the new ones of the packages put in along with it: what is kept and who sees it is said before installing
const own = computed(() => [...(d.value?.tableList || []).filter((t) => t.own), ...(plan.value?.tables || []).filter((t) => t.from && t.fields)])
</script>

<template>
  <div data-testid="package-detail" :data-id="id">
    <div class="head"><router-link class="back" to="/packages" aria-label="패키지 목록으로">‹</router-link>
      <div class="tt"><h1 v-if="d"><span aria-hidden="true">{{ d.icon }}</span> <span data-no-i18n>{{ d.name }}</span></h1><p v-if="d" class="sub" data-no-i18n>{{ d.description }}</p></div></div>
    <p v-if="!d && !err" class="sub shimmer-text">저장소에서 읽는 중</p>
    <p v-if="!d && err" class="say bad" role="alert" data-testid="package-error">{{ err }}</p>
    <div v-if="d" class="two" :class="{ nr: narrow }">
      <main>
        <section class="flow"><BpmnView v-if="!noXml" :xml="d.bpmn" :height="narrow ? 260 : 320" fill :label-size="13" :min-zoom="narrow ? 0 : 0.5" :wheel="false" @failed="noXml = true" /></section>
        <h2>단계 <small>{{ d.process.length }}</small></h2>
        <ol class="steps" data-testid="package-steps"><li v-for="s in d.process" :key="s.name">
          <details><summary><b data-no-i18n>{{ s.name }}</b><span class="who" data-no-i18n>{{ s.role }}</span></summary>
            <p class="tx" data-no-i18n>{{ s.text }}</p>
            <p v-if="s.ways.length" class="ln"><span>고르는 길</span><i v-for="w in s.ways" :key="w.label" class="tag"><span data-no-i18n>{{ w.label }}</span> → <span v-if="w.to" data-no-i18n>{{ w.to }}</span><span v-else>끝</span></i></p>
            <p v-if="s.doc" class="ln"><span>문서</span><i class="tag" data-no-i18n>{{ s.doc.name }}</i><small v-if="s.doc.auto">단계가 열리면 에이전트가 초안을 써요</small></p>
            <p v-if="s.skills.length" class="ln"><span>스킬</span><i v-for="k in s.skills" :key="k" class="tag" data-no-i18n>{{ k }}</i></p></details></li></ol>
        <template v-if="d.skillList.length"><h2>스킬 <small>{{ d.skillList.length }}</small></h2>
          <details v-for="k in d.skillList" :key="k.name" class="bx" data-testid="package-skill"><summary><b data-no-i18n>{{ k.name }}</b><span data-no-i18n>{{ k.description }}</span></summary>
            <p v-if="k.steps.length" class="ln"><span>쓰는 단계</span><i v-for="s in k.steps" :key="s" class="tag" data-no-i18n>{{ s }}</i></p>
            <div class="md" data-no-i18n v-html="md(k.text)" /></details></template>
        <template v-if="own.length"><h2>데이터 테이블 <small>{{ own.length }}</small></h2>
          <p class="note">단계에서 적은 값이 회사 자료의 이 테이블에 쌓여요. 패키지에는 테이블의 모양만 있고 자료는 없어요.</p>
          <details v-for="t in own" :key="t.label" class="bx" data-testid="package-table"><summary><b data-no-i18n>{{ t.label }}</b><span data-no-i18n>{{ t.desc }}</span></summary>
            <p v-if="t.from" class="ln" data-testid="package-table-from"><span>함께 설치하는 패키지</span><i class="tag" data-no-i18n>{{ t.from }}</i></p>
            <p class="ln"><i v-for="x in t.fields" :key="x.label" class="tag"><span data-no-i18n>{{ x.label }}</span><template v-if="x.to"><span class="mk">· 다른 테이블에서 골라요</span></template><template v-if="x.sensitive"><span class="mk">· 민감 항목</span></template></i></p>
            <p class="note"><span v-if="t.see === 'team'">팀 모두가 봐요. 민감 항목은 그 건에 함께한 사람과 관리자만 봐요.</span><span v-else>그 건에 함께한 사람과 관리자만 봐요.</span></p></details>
          <p v-if="d.stats.length" class="ln"><span>함께 오는 통계</span><i v-for="s in d.stats" :key="s" class="tag" data-no-i18n>{{ s }}</i></p></template>
      </main>

      <aside class="card" data-testid="package-panel">
        <div v-if="done" class="dn" role="status" data-testid="package-done"><b v-if="done.updated">새 버전으로 바꿨어요</b><b v-else>설치했어요</b>
          <p class="note"><span class="nms" data-no-i18n>{{ [done.name, ...done.also.map((x) => x.name)].map((n) => `「${n}」`).join(' · ') }}</span> <span v-if="done.engine === 'map'">회사 프로세스 지도에 「제안」으로 들어갔어요. 지도에서 채택하면 다음 단계가 저절로 열려요.</span><span v-else>보드에서 「＋ 신규」를 누르면 첫 건을 시작해요.</span></p></div>
        <template v-if="at.installed"><p v-if="!done" class="st" data-testid="package-installed"><b>설치됨</b> <span data-no-i18n>{{ at.installed.version }}</span></p>
          <div class="go"><router-link class="b press" :class="{ main: !up }" :to="at.installed.board" data-testid="package-board">보드 열기</router-link>
            <router-link class="b press" :to="at.installed.map" data-testid="package-map">{{ f.engine === 'map' ? '프로세스 지도 보기' : '흐름 그림 보기' }}</router-link>
            <router-link v-if="done?.data" class="b press" :to="done.data" data-testid="package-data">회사 자료 보기</router-link></div></template>

        <template v-if="plan.do !== 'none'">
          <p v-if="up" class="st" data-testid="package-newer"><b>새 버전</b> <span data-no-i18n>{{ plan.from }} → {{ d.version }}</span></p>
          <label v-if="f.engine === 'def' && !up" class="fld"><b>프로세스 이름</b><input v-model="f.name" maxlength="60" data-testid="package-name" data-no-i18n>
            <small v-if="plan.named" data-testid="package-named">같은 이름의 프로세스가 이미 있어서 다른 이름을 적어 두었어요. 있던 것은 그대로예요.</small></label>
          <fieldset v-if="roles.length"><legend>역할을 맡는 사람</legend>
            <label v-for="r in roles" :key="r.name" class="rl"><span><b data-no-i18n>{{ r.name }}</b><small data-no-i18n>{{ r.hint }}</small></span>
              <select v-model="f.roles[r.name]" :aria-label="r.name" data-testid="package-role" :data-role="r.name"><option v-for="p in d.people" :key="p.id" :value="p.id" data-no-i18n>{{ p.name }}</option>
                <optgroup v-if="r.agent && d.agents.length" label="에이전트"><option v-for="a in d.agents" :key="a.id" :value="a.id" data-no-i18n>{{ a.name }}</option></optgroup></select></label></fieldset>
          <p v-for="w in plan.with" :key="w.id" class="note bl" data-testid="package-with"><b data-no-i18n>{{ w.name }}</b> <span v-if="w.only">이 프로세스가 맡는 테이블도 함께 만들어요.</span><span v-else>이 프로세스가 맡는 테이블에서 고르는 칸이 있어 함께 설치해요.</span></p>
          <p v-if="plan.trashed || plan.with.some((w) => w.trashed)" class="note bl" data-testid="package-trashed">휴지통에 있던 프로세스를 다시 꺼내 이 패키지의 내용으로 바꿔요. 휴지통에 있던 내용은 이전 버전으로 남아요.</p>
          <details class="what"><summary>설치하면 생기는 것</summary>
            <b v-if="plan.tables.length" class="hd">데이터 테이블</b>
            <p v-for="t in plan.tables" :key="t.label" class="it" data-testid="package-plan-table" :data-state="t.state"><b data-no-i18n>{{ t.label }}</b><span v-if="t.state === 'owned'">「{{ t.by }}」 프로세스가 맡고 있어요</span><span v-else>{{ TABLE[t.state] }}</span></p>
            <p v-if="!plan.data" class="it"><span>회사 자료를 아직 쓸 수 없어 테이블은 만들지 않아요.</span></p>
            <b v-if="plan.skills.length" class="hd">스킬</b>
            <p v-for="s in plan.skills" :key="s.of + s.name" class="it" data-testid="package-plan-skill" :data-state="s.state"><b data-no-i18n>{{ s.as }}</b><span v-if="s.state === 'renamed'">같은 이름의 다른 스킬이 있어 이 이름으로 넣어요</span><span v-else>{{ SKILL[s.state] }}</span></p></details>
          <p v-if="without" class="say warn" data-testid="package-notables"><span data-no-i18n>{{ plan.tablesStop }}</span> <span>테이블 없이 설치하면 프로세스와 스킬만 들어가요.</span></p>
          <label v-if="plan.edited" class="ck" data-testid="package-replace"><input v-model="f.replace" type="checkbox"><span>설치한 뒤 회사에서 프로세스나 양식을 고쳤어요. 새 버전으로 바꾸고, 지금 것은 이전 버전으로 남겨요.</span></label>
        </template>
        <p v-if="plan.stop" class="say warn" data-testid="package-stop">{{ plan.stop }}</p>
        <p v-if="err" class="say bad" role="alert" data-testid="package-error">{{ err }}</p>
        <button v-if="plan.do !== 'none'" class="b main go1 press" :disabled="!ready || !!busy" data-testid="package-install" @click="install">{{ busy === 'on' ? '설치하는 중' : up ? '새 버전으로 바꾸기' : without ? '테이블 없이 설치' : '설치' }}</button>
        <details v-if="d.map" class="what"><summary>다른 곳에 설치</summary>
          <label class="ck"><input v-model="f.engine" type="radio" value="def" data-testid="package-engine-def" :disabled="!!busy"><span>등록된 프로세스<small>보통은 여기에 설치해요.</small></span></label>
          <label class="ck"><input v-model="f.engine" type="radio" value="map" data-testid="package-engine-map" :disabled="!!busy"><span>회사 프로세스 지도<small>지도에 「제안」으로 들어가요. 지도에서 채택하기 전에는 건을 시작한 사람이나 관리자가 단계마다 「단계 시작」을 눌러요.</small></span></label></details>
        <p class="src"><span>GitHub 저장소</span> <a :href="d.repo.web" target="_blank" rel="noopener noreferrer" data-no-i18n>{{ d.repo.name }}</a> <a :href="d.repo.commitUrl" target="_blank" rel="noopener noreferrer" data-no-i18n>{{ d.repo.commit.slice(0, 7) }}</a> <span data-no-i18n>· {{ d.version }}</span></p>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.two { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 28px; align-items: start; } .two.nr { display: flex; flex-direction: column; align-items: stretch; gap: 18px; } .nr aside { order: -1; }
main { min-width: 0; } aside { position: sticky; top: 0; display: flex; flex-direction: column; gap: 14px; } .nr aside { position: static; }
h2 small { font-size: 13px; font-weight: 400; color: var(--text-secondary); }
.flow { min-width: 0; }
.steps { list-style: none; margin: 0; padding: 0; counter-reset: s; } .steps li { counter-increment: s; border-top: 1px solid var(--hairline); } .steps li:last-child { border-bottom: 1px solid var(--hairline); }
summary { cursor: pointer; list-style: none; } summary::-webkit-details-marker { display: none; }
.steps summary { display: flex; align-items: baseline; gap: 10px; padding: 11px 0; } .steps summary::before { content: counter(s); width: 20px; flex: none; font-size: 13px; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.steps b { font-weight: 500; font-size: 15px; flex: 1; min-width: 0; overflow-wrap: anywhere; } .who { flex: none; font-size: 13px; color: var(--text-secondary); }
.steps details > p { margin: 0 0 10px 30px; } .tx { font-size: 14px; line-height: 1.6; color: var(--text-secondary); white-space: pre-line; }
.ln { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 13px; color: var(--text-secondary); margin: 8px 0; } .ln i { font-style: normal; white-space: normal; } .ln > span:first-child { margin-right: 4px; }
.bx { border-top: 1px solid var(--hairline); } .bx summary { padding: 11px 0; display: flex; flex-direction: column; gap: 2px; } .bx summary b { font-weight: 500; font-size: 15px; overflow-wrap: anywhere; } .bx summary span { font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.md { font-size: 14px; line-height: 1.65; padding: 4px 16px 10px; margin: 0 0 12px; border-radius: 14px; background: var(--cell-bg); overflow-wrap: anywhere; } .md :deep(h1), .md :deep(h2), .md :deep(h3) { font-size: 15px; font-weight: 600; margin: 14px 0 6px; } .md :deep(ul), .md :deep(ol) { padding-left: 20px; margin: 6px 0; } .md :deep(p) { margin: 8px 0; } .md :deep(table) { display: block; overflow-x: auto; }
aside p, aside .note { margin: 0; } .st { font-size: 14px; } .st b { font-weight: 600; } .dn > b { font-size: 17px; font-weight: 600; } .dn .note { margin-top: 4px; }
.go { display: flex; flex-wrap: wrap; gap: 8px; } .go1 { justify-content: center; width: 100%; min-height: 44px; font-size: 15px; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; } legend { font-size: 13.5px; font-weight: 500; padding: 0; margin-bottom: 8px; }
.rl { display: grid; grid-template-columns: minmax(0, 1fr) 132px; gap: 10px; align-items: center; padding: 6px 0; } .rl b { display: block; font-size: 14px; font-weight: 500; } .rl small { display: block; font-size: 12px; line-height: 1.4; color: var(--text-secondary); }
.fld small { font-size: 12.5px; line-height: 1.45; } .bl b { font-weight: 500; color: var(--text-primary); }
.what { font-size: 13.5px; color: var(--text-secondary); } .what > summary { text-decoration: underline; text-underline-offset: 3px; } .what .ck { display: flex; align-items: flex-start; margin-top: 10px; color: var(--text-primary); } .what .ck small { display: block; font-size: 12.5px; line-height: 1.45; color: var(--text-secondary); }
.it { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 10px; padding: 5px 0 0; line-height: 1.45; font-size: 13px; } .it b { font-weight: 500; color: var(--text-primary); overflow-wrap: anywhere; } .hd { display: block; margin-top: 12px; font-size: 12.5px; font-weight: 600; } .mk { margin-left: 4px; } .nms { display: block; color: var(--text-primary); }
.ck { line-height: 1.5; } aside .ck { align-items: flex-start; font-size: 13.5px; } .ck input { margin-top: 2px; } aside .say { margin: 0; }
.src { font-size: 12.5px; color: var(--text-secondary); overflow-wrap: anywhere; } .src a { color: inherit; }
</style>
