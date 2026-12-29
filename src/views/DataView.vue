<script setup>
// 회사 자료 (change process-system-of-record): 회사의 업무 자료가 있는 실제 테이블.
//   /data              테이블 그림(PC: 그림 + 옆에서 말로 고치고 묻기, 휴대폰: 목록) · 통계 · 확인할 것 · 바뀐 기록 (?tab=)
//                      맨 위의 묻는 칸(DataAsk)은 어느 탭에서나 있다. ?process= 그 프로세스의 통계만 (보드와 패키지의 링크 · 옛 주소). 설정은 저절로 뜨지 않는다
//   /data/view/:id     모아 보는 테이블(원본에서 바로 — change data-ask-anywhere)
//   /data/:table       그 테이블의 행        /data/:table/:row   행 하나와 이어진 자료        ?c= 바깥 자료의 연결
// 서버: routes/sor.js — 그림은 볼 때마다 DB 에서 읽는다. 누가 무엇을 보고 고치는지는 서버가 정하고, 화면은 받은 것으로 단추만 고른다.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import DataDiagram from '../components/data/DataDiagram.vue'
import DataAsk from '../components/data/DataAsk.vue'
import DataTalk from '../components/data/DataTalk.vue'
import DataRows from '../components/data/DataRows.vue'
import DataRow from '../components/data/DataRow.vue'
import DataStats from '../components/data/DataStats.vue'
import DataIssues from '../components/data/DataIssues.vue'
import DataChanges from '../components/data/DataChanges.vue'
import DataSource from '../components/data/DataSource.vue'
import DataGathered from '../components/data/DataGathered.vue'
import DataTable from '../components/data/DataTable.vue'
import DataMerge from '../components/data/DataMerge.vue'
import DataConnect from '../components/data/DataConnect.vue'
import { call, linkTo, SEE } from '../components/data/dataApi.js'
import { api } from '../api.js'
import { useApp } from '../stores/app.js'
import { isEnglish } from '../i18n/lang.js'
import '../components/data/data.css'

const route = useRoute(), router = useRouter(), app = useApp()
const table = computed(() => (route.params.table ? String(route.params.table) : '')), row = computed(() => (route.params.row ? String(route.params.row) : '')), view = computed(() => (route.params.view ? String(route.params.view) : ''))
const TABS = ['map', 'stats', 'issues', 'changes'], tab = computed(() => (TABS.includes(route.query.tab) ? route.query.tab : route.query.process ? 'stats' : 'map')), only = computed(() => (tab.value === 'stats' && route.query.process ? String(route.query.process) : null)), go = (t) => router.replace({ query: t === 'map' ? {} : { tab: t } })
const m = ref(null), err = ref(''), after = ref(null), picked = ref(null), box = ref(null), menu = ref(false), talkOpen = ref(false), talk = ref(null), stats = ref(null), rows = ref(null), asks = ref(null), said = ref(''), views = ref({ list: [], away: [] }), old = ref(false)
const narrow = ref(false), media = window.matchMedia('(max-width: 900px)'), fit = () => { narrow.value = media.matches }
async function load() { gather(); try { m.value = await call('/data'); err.value = '' } catch (e) { err.value = e.message; if (e.status) m.value = null } }
const gather = () => call('/data/gathered').then((r) => { views.value = r }).catch(() => {})
async function bring(v) { try { await call(`/data/gathered/${v.id}/restore`, { method: 'POST' }); await gather() } catch (e) { err.value = e.message } }
const left = (v) => Math.max(1, 30 - Math.floor((Date.now() - new Date(v.put_away_at)) / 86400000))
let timer = null
// (the page as the app's first one: who I am, for the top bar — as BoardView does)
// (what changed in the database itself shows by looking again — nothing is told to the screen)
onMounted(() => { if (!app.me) api('/me').then((r) => { if (!app.me) app.me = r }).catch(() => {}); fit(); media.addEventListener('change', fit); load(); timer = setInterval(() => { if (document.visibilityState === 'visible' && !box.value) load() }, 10000) })
onBeforeUnmount(() => { clearInterval(timer); media.removeEventListener('change', fit) })
watch(table, () => { menu.value = false; talkOpen.value = false; after.value = null })
const homeOf = computed(() => m.value?.places.find((p) => p.kind !== 'outside') || null), home = computed(() => homeOf.value?.tables || [])
const node = computed(() => { for (const p of m.value?.places || []) { const t = p.tables.find((x) => x.id === picked.value); if (t) return { ...t, connection: p.connection, place: p } } return null })
const here = computed(() => home.value.find((t) => t.id === table.value) || null), any = computed(() => (m.value?.places || []).some((p) => p.tables.length))
const hints = computed(() => {
  const at = (ok) => home.value.flatMap((t) => t.columns.filter(ok).map((x) => ({ t, x })))[0], c = at((x) => x.ref), n = at((x) => x.kind === 'money' || x.kind === 'number'), m = home.value.find((t) => !t.columns.some((x) => x.label === '메모' || x.name === 'memo'))
  return (isEnglish ? [c && `${c.t.label} count by ${c.x.label}`, n && `Total ${n.x.label} of ${n.t.label}`, m && `Add a memo column to "${m.label}"`] : [c && `${c.x.label}별 ${c.t.label} 수`, n && `${n.t.label}의 ${n.x.label} 합계`, m && `「${m.label}」에 메모 열을 추가해 줘`]).filter(Boolean)
})
function choose(t) { picked.value = t.id; if (narrow.value) router.push(linkTo({ ...t, connection: t.place?.connection })) }
let quiet = null
const edited = (r) => { box.value = null; said.value = r?.suggested ? '제안을 보냈어요. 관리하는 사람이 정하면 바뀌어요.' : r?.applied ? '바꿨어요. 「바뀐 기록」에서 되돌릴 수 있어요.' : ''; clearTimeout(quiet); if (said.value) quiet = setTimeout(() => (said.value = ''), 7000); load(); rows.value?.load?.() }
const source = (id) => { box.value = { kind: 'source', table: id } }
// a process's table: where its columns come from is told there
const tableFor = (p) => home.value.find((t) => t.main?.kind === p.kind && t.main.key.toLowerCase() === p.key.toLowerCase()) || null
function say(t) { if (narrow.value) talkOpen.value = true; go('map'); setTimeout(() => talk.value?.write(t), 60) }
// the process that fills the table on the screen
const keeper = computed(() => { const o = here.value?.main; return o ? m.value.processes.find((p) => p.kind === o.kind && p.key.toLowerCase() === o.key.toLowerCase()) || null : null })
const other = computed(() => (m.value?.places || []).filter((p) => p.kind === 'outside'))
</script>

<template>
  <div class="dataview"><TopBar />
    <div class="page scroll"><div class="in">
      <DataGathered v-if="view" :id="view" :small="narrow" @changed="load" />
      <DataRow v-else-if="row" :id="table" :key="`${table} ${row}`" :row="row" @changed="load" />
      <DataRows v-else-if="table" :id="table" ref="rows" :small="narrow" :info="here" :from="keeper" @source="source" @edit="box = { kind: 'table', table: here }" @changed="load" />
      <template v-else>
        <div class="head"><router-link class="back" to="/boards" aria-label="프로세스 보드로">‹</router-link><div class="tt"><h1>데이터</h1><p class="sub">프로세스의 단계가 끝날 때마다 쌓이는 회사의 자료예요.</p></div>
          <button v-if="narrow && m" class="b main press" data-testid="data-ask" @click="talkOpen = true">말로 하기</button>
          <div v-if="m?.admin" class="mm"><button class="b press" :class="{ main: !any }" aria-haspopup="menu" :aria-expanded="menu" data-testid="data-add" @click="menu = !menu">＋ 더하기</button><div v-if="menu" class="mn" role="menu" @click="menu = false"><button role="menuitem" data-testid="data-add-table" @click="box = { kind: 'table' }"><b>테이블 직접 만들기</b><small>열을 정해서 빈 테이블을 만들어요</small></button><button v-if="home.length > 1" role="menuitem" data-testid="data-add-merge" @click="box = { kind: 'merge' }"><b>글로 적은 이름 잇기</b><small>겹쳐 적은 고객 이름을 한 테이블로 이어요</small></button><button role="menuitem" data-testid="data-add-connect" @click="box = { kind: 'connect' }"><b>다른 데이터베이스 연결</b><small>ERP 같은 시스템의 자료를 읽어 와요</small></button></div></div></div>
        <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p><p v-if="said" class="say" role="status">{{ said }}</p>
        <DataAsk v-if="m || !err" ref="asks" :process="only" @saved="stats?.load?.()" />
        <nav v-if="m" class="tabs" role="tablist" aria-label="회사 자료"><button role="tab" :aria-selected="tab === 'map'" :class="{ on: tab === 'map' }" data-testid="data-tab-map" @click="go('map')">테이블</button><button role="tab" :aria-selected="tab === 'stats'" :class="{ on: tab === 'stats' }" data-testid="data-tab-stats" @click="go('stats')">통계</button><button role="tab" :aria-selected="tab === 'issues'" :class="{ on: tab === 'issues' }" data-testid="data-tab-issues" @click="go('issues')">확인할 것<i v-if="m.waiting" data-no-i18n>{{ m.waiting }}</i></button><button role="tab" :aria-selected="tab === 'changes'" :class="{ on: tab === 'changes' }" data-testid="data-tab-changes" @click="go('changes')">바뀐 기록<i v-if="m.asked" data-no-i18n>{{ m.asked }}</i></button></nav>
        <template v-if="m && tab === 'map'">
          <p v-for="p in m.processes.filter((x) => x.changed && x.manage)" :key="p.id" class="say warn">「<span data-no-i18n>{{ p.name }}</span>」의 단계가 바뀌어 값이 들어오지 않는 열이 있어요. <button v-if="tableFor(p)" class="lk" data-testid="data-changed-source" @click="source(tableFor(p).id)">자료가 온 곳 보기</button></p>
          <p v-for="p in m.processes.filter((x) => x.idle && !x.changed && x.manage)" :key="`idle ${p.id}`" class="say warn" data-testid="data-idle">「<span data-no-i18n>{{ p.name }}</span>」에서 끝난 단계의 값이 테이블에 들어오지 않고 있어요. <button v-if="tableFor(p)" class="lk" @click="source(tableFor(p).id)">자료가 온 곳 보기</button></p>
          <p v-for="p in m.places.filter((x) => x.problem)" :key="p.connection" class="say warn"><b data-no-i18n>{{ p.name }}</b> — <span data-no-i18n>{{ p.problem }}</span></p>
          <div v-if="!any && !after && !views.list.length" class="empty"><b>{{ m.keeps ? '아직 회사 테이블이 없어요' : '볼 수 있는 회사 테이블이 아직 없어요' }}</b>테이블이 없어도 위의 칸에서 무엇이든 물어볼 수 있어요. 여러 건을 한 테이블로 모아 보고 싶으면 말해 주세요. <button class="lk" data-testid="data-empty-say" @click="say('')">말로 하기</button></div>
          <div class="mp" :class="{ nr: narrow }">
            <div class="dg"><section v-if="views.list.length || views.away.length" class="gv" data-testid="data-gathered-list"><h2 v-if="views.list.length">모아 보는 테이블</h2><p v-if="views.list.length" class="note">원본에서 바로 모아 보여 드려요. 값을 따로 복사하지 않아 항상 최신 값이에요.</p>
                <div class="gs"><router-link v-for="v in views.list" :key="v.id" class="card press" :to="`/data/view/${v.id}`" data-testid="data-gathered-item" :data-name="v.name"><b data-no-i18n>{{ v.name }}</b><small v-if="v.problem" data-no-i18n>{{ v.problem }}</small><template v-else><small data-no-i18n>{{ (v.processes || []).join(' · ') }}</small><span class="tag">원본에서 바로 모아 보는 테이블</span><small v-if="v.taken">{{ `사람이 뺀 행 ${v.taken}개` }}</small></template></router-link></div>
                <template v-if="views.away.length"><button class="lk" :aria-expanded="old" data-testid="data-gathered-olds" @click="old = !old">{{ `치운 테이블 (${views.away.length})` }}</button><ul v-if="old" class="card ol"><li v-for="v in views.away" :key="v.id"><span data-no-i18n>{{ v.name }}</span><small>{{ `${left(v)}일 뒤 완전히 삭제` }}</small><button class="b sm press" data-testid="data-gathered-back" @click="bring(v)">되살리기</button></li></ul></template></section>
              <h2 v-if="any && views.list.length">회사 테이블</h2><p v-if="after" class="say" data-testid="data-preview">바꾸면 이런 모습이 돼요. <span class="lg new">더해짐</span> <span class="lg moved">바뀜</span> <span class="lg gone">없어짐</span></p>
              <DataDiagram v-if="any || after" :places="m.places" :after="after" :picked="picked" :small="narrow" @pick="choose" />
              <div v-if="m.processes.length || other.length" class="fo"><template v-if="m.processes.length"><span class="note">자료를 쌓는 프로세스</span><button v-for="p in m.processes" :key="p.id" class="b sm press" :disabled="!tableFor(p)" data-testid="data-process" @click="source(tableFor(p).id)"><span data-no-i18n>{{ p.name }}</span><template v-if="p.state === 'off'">&nbsp;· 멈춤</template></button></template><template v-if="other.length && m.admin"><span class="note">연결한 데이터베이스</span><button v-for="p in other" :key="p.connection" class="b sm press" data-testid="data-place" data-no-i18n @click="box = { kind: 'connect', place: p }">{{ p.name }}</button></template></div></div>
            <aside v-if="!narrow || talkOpen" :class="{ over: narrow }"><header v-if="narrow"><b>말로 하기</b><button class="x press" aria-label="닫기" @click="talkOpen = false; after = null">✕</button></header>
              <div v-if="node && !narrow" class="card pk" data-testid="data-picked"><div class="pt"><b data-no-i18n>{{ node.label }}</b><button class="x press" aria-label="고르지 않기" @click="picked = null">✕</button></div><p v-if="node.desc" class="sub" data-no-i18n>{{ node.desc }}</p><p class="sub"><span>보는 사람: </span><span>{{ SEE[node.see] }}</span></p><p v-if="node.main" class="sub"><span>관리: </span><span data-no-i18n>{{ node.main.name }}</span></p><p v-if="node.used_by?.length" class="sub"><span>골라 쓰는 곳: </span><span data-no-i18n>{{ node.used_by.map((u) => u.name).join(', ') }}</span></p><p v-if="node.waits" class="sub">{{ `${node.waits.n}건은 값이 비어 있어 아직 테이블에 들어오지 못했어요.` }}</p><div class="row"><button class="b sm main press" data-testid="data-picked-rows" @click="router.push(linkTo(node))">자료 보기</button><button v-if="node.main && !node.outside" class="b sm press" data-testid="data-picked-source" @click="source(node.id)">자료가 온 곳</button><button v-if="node.manage" class="b sm press" data-testid="data-picked-edit" @click="box = { kind: 'table', table: node }">고치기</button></div></div>
              <DataTalk ref="talk" class="t2" :focus="node" :connection="node?.outside ? node.connection : null" :hints="hints" @preview="after = $event" @changed="load" @where="source" @saved="stats?.load?.()" /></aside></div>
        </template>
        <DataStats v-else-if="m && tab === 'stats'" ref="stats" :process="only" :title="m.processes.find((p) => p.id === only)?.name || ''" @ask="asks?.focus()" @all="go('stats')" />
        <DataIssues v-else-if="m && tab === 'issues'" @changed="load" @source="source" />
        <DataChanges v-else-if="m" :admin="!!m.admin" @changed="load" />
      </template>
    </div></div>
    <DataSource v-if="box?.kind === 'source'" :key="box.table" :table="box.table" @close="box = null" @changed="load(); rows?.load?.()" />
    <DataTable v-if="box?.kind === 'table'" :table="box.table || null" :tables="home" :places="m?.places || []" :connection="m?.home || null" :admin="!!m?.admin" @close="box = null" @done="edited" />
    <DataMerge v-if="box?.kind === 'merge'" :tables="home" :connection="m?.home || null" @close="box = null" @done="edited" />
    <DataConnect v-if="box?.kind === 'connect'" :place="box.place || null" :empty="!home.length" @close="box = null" @done="edited()" />
  </div>
</template>

<style scoped>
.mp { display: grid; grid-template-columns: minmax(0, 1fr) 380px; gap: 20px; align-items: start; } .mp.nr { grid-template-columns: minmax(0, 1fr); } .dg { min-width: 0; }
aside { position: sticky; top: 0; height: calc(100vh - 330px); min-height: 380px; display: flex; flex-direction: column; gap: 10px; border-left: 1px solid var(--hairline); padding-left: 20px; } .t2 { flex: 1; }
aside.over { position: fixed; inset: 0; z-index: 60; height: auto; background: var(--solid, var(--regular-solid-bg)); padding: calc(12px + env(safe-area-inset-top)) 16px calc(12px + env(safe-area-inset-bottom)); border: 0; } aside.over header { display: flex; align-items: center; } aside.over header b { flex: 1; font-size: 18px; font-weight: 600; }
.pk .pt { display: flex; align-items: center; } .pk .pt b { flex: 1; font-size: 16px; font-weight: 600; overflow-wrap: anywhere; } .pk .row { margin: 10px 0 0; }
.lg { padding: 1px 9px; border-radius: 9px; font-size: 12.5px; outline: 1px solid var(--hairline); } .lg.new { background: color-mix(in srgb, #0F9D58 30%, transparent); } .lg.moved { background: color-mix(in srgb, #e0a030 34%, transparent); } .lg.gone { background: color-mix(in srgb, #d23c3c 26%, transparent); text-decoration: line-through; }
.gv { margin-bottom: 18px; } .gv h2, .gv + h2 { margin-top: 0; } .gs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 10px; } .gs .card { display: flex; flex-direction: column; gap: 4px; align-items: flex-start; text-decoration: none; } .gs b { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; } .gs small, .ol small { color: var(--text-secondary); font-size: 12.5px; } .gs .tag { white-space: normal; padding: 0; background: none; } .ol { list-style: none; margin: 6px 0 0; } .ol li { display: flex; align-items: center; gap: 10px; padding: 6px 0; font-size: 14.5px; } .ol span { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.fo { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 14px; } .fo .note { margin: 0; } .fo .b:disabled { opacity: .8; }
.mm { position: relative; } .mn { position: absolute; right: 0; top: 44px; z-index: 20; width: 270px; border: 1px solid var(--hairline); border-radius: 19px; background: var(--solid, var(--regular-solid-bg)); padding: 6px; box-shadow: 0 8px 28px rgba(0,0,0,.16); } .mn button { display: block; width: 100%; text-align: left; padding: 10px 13px; border-radius: 13px; color: var(--text-primary); } .mn button:hover { background: var(--cell-bg); } .mn b { display: block; font-size: 14.5px; font-weight: 500; } .mn small { color: var(--text-secondary); font-size: 12.5px; }
@media (max-width: 900px) { .mn { right: auto; left: 0; width: 262px; } }
</style>
