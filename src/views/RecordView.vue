<script setup>
// 업무 기록 (change process-system-of-record): 끝난 단계에서 적은 값이 업무 대상(고객 · 계약 …)마다 쌓인 곳.
//   /records            켜 둔 업무 기록 목록. 관리자 · 프로세스 담당자는 여기서 새로 켠다: 프로세스 고르기 → 연결 제안 확인 → 켜기(?new=1)
//   /records/:id        기록 · 통계 · 확인할 것 (?tab=stats|issues), 관리자는 「연결 · 설정」(?tab=setup)
// 서버: routes/records.js. 누가 무엇을 보고 고치는지는 서버가 정한다 — 화면은 서버가 준 can 으로 단추만 고른다.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import RecordTable from '../components/records/RecordTable.vue'
import RecordStats from '../components/records/RecordStats.vue'
import RecordIssues from '../components/records/RecordIssues.vue'
import RecordSetup from '../components/records/RecordSetup.vue'
import RecordSheet from '../components/records/RecordSheet.vue'
import { call, when, dayOf } from '../components/records/recordsApi.js'

const route = useRoute(), router = useRouter()
const id = computed(() => (route.params.id ? String(route.params.id) : ''))
const tab = computed(() => (['stats', 'issues', 'setup'].includes(route.query.tab) ? String(route.query.tab) : 'rows'))
const go = (t) => router.replace({ query: t === 'rows' ? {} : { tab: t } })
const err = ref(''), list = ref(null), rec = ref(null), tick = ref(0), sheet = ref(null)

async function loadList() { try { list.value = await call('/records'); err.value = '' } catch (e) { err.value = e.message } }
async function load() {
  const at = id.value
  if (!at) return
  try {
    const r = await call(`/records/${at}`)
    if (at !== id.value) return
    // (something was added since: the open tab reads again)
    if (rec.value && (r.seq !== rec.value.seq || r.issues !== rec.value.issues)) tick.value++
    rec.value = r; err.value = ''
  } catch (e) { if (at === id.value) { err.value = e.message; if (e.status === 404) rec.value = null } }
}
function start() { rec.value = null; err.value = ''; sheet.value = null; if (id.value) load(); else { loadList(); if (route.query.new) begin() } }
watch(id, start)
let timer = null
onMounted(() => { start(); timer = setInterval(() => { if (document.visibilityState === 'visible' && id.value && !sheet.value) load() }, 10000) })
onBeforeUnmount(() => clearInterval(timer))
const changed = () => { tick.value++; load() }

// ---------- turning on ----------
const cands = ref(null), chosen = ref(null), prop = ref(null), map = ref(null), ready = ref(false), busy = ref(''), store = ref('db'), vis = ref('people'), backfill = ref(true), find = ref('')
const found = computed(() => (cands.value || []).filter((c) => !find.value.trim() || c.name.toLowerCase().includes(find.value.trim().toLowerCase())))
async function begin() { chosen.value = null; prop.value = null; try { cands.value = await call('/records/candidates') } catch (e) { err.value = e.message } }
watch(() => route.query.new, (v) => { if (v && !id.value) begin() })
async function pick(c) {
  chosen.value = c; prop.value = null; err.value = ''; busy.value = 'propose'
  try { const p = await call('/records/propose', { method: 'POST', body: { kind: c.kind, key: c.key } }); if (chosen.value !== c) return; map.value = p.mapping; store.value = p.store || 'db'; vis.value = p.visibility || 'people'; prop.value = p } catch (e) { err.value = e.message; chosen.value = null } finally { busy.value = '' }
}
watch(vis, (v) => { if (v !== 'team') store.value = 'db' })
async function enable() {
  busy.value = 'enable'; err.value = ''
  try { const r = await call('/records', { method: 'POST', body: { kind: chosen.value.kind, key: chosen.value.key, mapping: map.value, store: store.value, visibility: vis.value, backfill: backfill.value, source: prop.value.source } }); router.push(`/records/${r.id}`) } catch (e) { err.value = e.message } finally { busy.value = '' }
}

// ---------- mapping and settings ----------
const setup = ref(null), said = ref('')
async function loadSetup() { said.value = ''; try { setup.value = await call(`/records/${id.value}/mapping`); map.value = setup.value.mapping } catch (e) { err.value = e.message } }
// (two sources, not one array: the record read again every few seconds must not throw away a mapping being changed)
watch([tab, () => rec.value?.id], ([t, r]) => { if (t === 'setup' && r) loadSetup() }, { immediate: true })
async function confirmMap() {
  busy.value = 'map'; err.value = ''
  try { await call(`/records/${id.value}/mapping`, { method: 'PUT', body: { mapping: map.value, version: setup.value.version } }); await loadSetup(); said.value = '연결을 바꿨어요. 이미 끝난 단계의 값도 새 연결로 다시 읽어 와요.'; changed() } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function put(body) {
  busy.value = 'set'; err.value = ''; said.value = ''
  try { rec.value = await call(`/records/${id.value}/settings`, { method: 'PUT', body }); said.value = '바꿨어요.' } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function rebuild() { busy.value = 'set'; err.value = ''; try { await call(`/records/${id.value}/rebuild`, { method: 'POST' }); said.value = '이벤트를 처음부터 다시 읽어 표와 엑셀을 만들었어요.'; changed() } catch (e) { err.value = e.message } finally { busy.value = '' } }
const SOURCE = { pack: '산업 꾸러미에 들어 있던 연결이에요.', model: '모델이 단계의 항목을 보고 제안한 연결이에요.', plain: '단계의 항목을 그대로 옮긴 기본 연결이에요. 업무 대상이 여럿이면 직접 나눠 주세요.' }
const chg = computed(() => { const c = rec.value?.def_change; if (!c) return null; if (c.missing) return ['이 프로세스의 정의를 찾을 수 없어요. 쌓인 기록은 그대로 있어요.']; const n = (l) => l.map((x) => `「${x.stepName} · ${x.name}」`).join(', '); return ['프로세스가 바뀌었어요.', c.added.length ? `새 항목: ${n(c.added)}.` : '', c.gone.length ? `없어진 항목: ${n(c.gone)}.` : '', c.retyped.length ? `종류가 바뀐 항목: ${n(c.retyped)}.` : '', '연결을 다시 확인할 때까지 전에 확인한 연결로 계속 쌓아요.'].filter(Boolean) })
const visText = (r) => (r.visibility === 'team' ? '팀 전체가 봄' : '함께한 사람만 봄')
const storeText = (r) => (r.store === 'sheet' ? '엑셀에 둠' : '데이터베이스에 둠')
</script>

<template>
  <div class="rv">
    <TopBar />
    <div class="page scroll">
      <!-- the list, and turning one on -->
      <div v-if="!id" class="in">
        <div class="head"><router-link v-if="route.query.new" class="back" to="/records" aria-label="목록으로">‹</router-link><div class="tt"><h1>{{ route.query.new ? '업무 기록 켜기' : '업무 기록' }}</h1><p class="sub">끝난 단계에서 적은 값이 업무 대상마다 저절로 쌓여요.</p></div><span class="sp" /><router-link v-if="!route.query.new" class="b main press" to="/records?new=1" data-testid="record-new">＋ 켜기</router-link></div>
        <p v-if="err" class="bad" role="alert">{{ err }}</p>
        <template v-if="!route.query.new">
          <div v-if="list && !list.length" class="empty"><b>아직 켜 둔 업무 기록이 없어요</b><p>프로세스를 하나 골라 켜면, 단계마다 적은 고객 · 계약 · 금액 같은 값이 표로 쌓이고 엑셀로도 고칠 수 있어요. 관리자나 그 프로세스의 담당자가 켤 수 있어요.</p></div>
          <div class="cards"><router-link v-for="r in list || []" :key="r.id" class="card press" :to="`/records/${r.id}`" data-testid="record-card">
            <b data-no-i18n>{{ r.title }}</b><span class="ob" data-no-i18n>{{ r.objects.map((o) => `${o.icon} ${o.label}`).join('  ') }}</span>
            <span class="mt"><span>{{ `${r.cases}건` }}</span> · <span>{{ visText(r) }}</span><template v-if="r.state === 'paused'"> · <span>멈춤</span></template></span>
            <span v-if="r.waiting || r.def_change" class="tag">{{ r.waiting ? `확인할 것 ${r.waiting}` : '프로세스가 바뀜' }}</span></router-link></div>
        </template>
        <template v-else>
          <template v-if="!chosen">
            <p class="step">1. 어느 프로세스의 기록을 쌓을까요?</p>
            <input v-if="(cands || []).length > 8" v-model="find" class="q" type="search" placeholder="프로세스 찾기" aria-label="프로세스 찾기" />
            <p v-if="cands && !cands.length" class="empty">켤 수 있는 프로세스가 없어요. 이미 모두 켰거나, 관리자 · 프로세스 담당자가 아니에요.</p>
            <div class="cards"><button v-for="c in found" :key="c.kind + c.key" class="card press" data-testid="record-candidate" @click="pick(c)"><b data-no-i18n>{{ c.name }}</b><span class="mt">{{ c.kind === 'map' ? '회사 프로세스 지도' : '등록한 프로세스' }}</span></button></div>
          </template>
          <template v-else>
            <p v-if="busy === 'propose'" class="empty">단계의 항목을 읽고 어떻게 쌓을지 제안을 만드는 중…</p>
            <template v-else-if="prop">
              <p class="step">2. 어떻게 쌓을지 확인해 주세요 <span data-no-i18n>· {{ prop.name }}</span></p>
              <p class="note"><span>{{ SOURCE[prop.source] }}</span> <span>확인하기 전에는 아무것도 쌓이지 않아요.</span></p>
              <RecordSetup :steps="prop.steps" v-model="map" @ready="ready = $event" />
              <p class="step">3. 누가 보고 어디에 둘까요?</p>
              <fieldset class="opts"><legend>누가 보나</legend>
                <label><input v-model="vis" type="radio" value="people" /><span><b>그 건에 함께한 사람만</b><small>기록 관리자는 모두 봐요</small></span></label>
                <label><input v-model="vis" type="radio" value="team" /><span><b>팀 전체</b><small>민감한 항목은 그래도 함께한 사람과 기록 관리자만 봐요</small></span></label></fieldset>
              <fieldset class="opts"><legend>어디에 두나</legend>
                <label><input v-model="store" type="radio" value="db" /><span><b>데이터베이스</b><small>줄마다 볼 사람을 가릴 수 있어요. 엑셀로 열어 고칠 수도 있어요</small></span></label>
                <label :class="{ off: vis !== 'team' }"><input v-model="store" type="radio" value="sheet" :disabled="vis !== 'team'" /><span><b>지식의 엑셀 파일</b><small>「팀 전체」일 때만 고를 수 있어요. 파일은 줄을 사람마다 가릴 수 없고, 민감한 항목은 파일에 넣지 않아요</small></span></label></fieldset>
              <label class="ck"><input v-model="backfill" type="checkbox" /><span>이미 끝난 단계의 값도 가져오기</span></label>
              <div class="row"><button class="b main press" :disabled="!ready || !!busy" data-testid="record-enable" @click="enable">{{ busy === 'enable' ? '켜는 중…' : '확인하고 켜기' }}</button><button class="b press" @click="chosen = null">다른 프로세스</button></div>
              <p v-if="!ready" class="note">위에 표시한 것을 마저 정하면 켤 수 있어요.</p>
            </template>
          </template>
        </template>
      </div>

      <!-- one record -->
      <div v-else class="in wide">
        <template v-if="rec">
          <div class="head"><router-link class="back" to="/records" aria-label="업무 기록 목록으로">‹</router-link>
            <div class="tt"><h1 data-no-i18n>{{ rec.title }}</h1><p class="sub"><span>업무 기록</span> · <span>{{ visText(rec) }}</span> · <span>{{ storeText(rec) }}</span><template v-if="rec.synced_at"> · <span>{{ `${when(rec.synced_at)}까지 읽음` }}</span></template></p></div></div>
          <nav class="tabs" role="tablist" aria-label="업무 기록">
            <button role="tab" :aria-selected="tab === 'rows'" :class="{ on: tab === 'rows' }" class="press" data-testid="tab-rows" @click="go('rows')">기록</button>
            <button role="tab" :aria-selected="tab === 'stats'" :class="{ on: tab === 'stats' }" class="press" data-testid="tab-stats" @click="go('stats')">통계</button>
            <button role="tab" :aria-selected="tab === 'issues'" :class="{ on: tab === 'issues' }" class="press" data-testid="tab-issues" @click="go('issues')"><span>확인할 것</span><i v-if="rec.issues" data-testid="record-waiting">{{ rec.issues }}</i></button>
            <span class="sp" /><button v-if="rec.can.setUp" role="tab" :aria-selected="tab === 'setup'" :class="{ on: tab === 'setup' }" class="press" data-testid="tab-setup" @click="go('setup')">연결 · 설정</button>
          </nav>
          <p v-if="chg && tab !== 'setup'" class="warn" data-testid="record-def-change"><span v-for="c in chg" :key="c">{{ c }}{{ ' ' }}</span><button v-if="rec.can.setUp" class="lk" @click="go('setup')">연결 확인하기</button></p>
          <p v-if="rec.state === 'paused'" class="warn">쌓기를 멈춰 두었어요. 다시 켜면 그동안 끝난 단계도 읽어 와요.</p>
          <p v-if="rec.error" class="warn">{{ rec.can.setUp && rec.error !== 'yes' ? `새 값을 읽는 데 문제가 있어 다시 시도하고 있어요: ${rec.error}` : '새 값을 읽는 데 문제가 있어 다시 시도하고 있어요. 보이는 기록은 그대로예요.' }}</p>
          <p v-if="err" class="bad" role="alert">{{ err }}</p>
          <RecordTable v-if="tab === 'rows'" :key="rec.id + rec.version" :rec="rec" :tick="tick" @changed="load" @sheet="sheet = $event" />
          <RecordStats v-else-if="tab === 'stats'" :rec="rec" :tick="tick" />
          <RecordIssues v-else-if="tab === 'issues'" :rec="rec" :tick="tick" @changed="load" @mapping="go('setup')" />
          <template v-else-if="rec.can.setUp">
            <p v-if="said" class="ok" role="status">{{ said }}</p>
            <p v-if="chg" class="warn"><span v-for="c in chg" :key="c">{{ c }}{{ ' ' }}</span></p>
            <template v-if="setup">
              <p class="note"><span>{{ `${setup.version}번째 연결` }}</span><template v-if="setup.confirmed_by"> · <span>{{ `${setup.confirmed_by}님이 확인` }}</span></template><template v-if="setup.confirmed_at"> · <span data-no-i18n>{{ dayOf(setup.confirmed_at) }}</span></template></p>
              <RecordSetup :key="setup.version" confirmed :steps="setup.steps" v-model="map" @ready="ready = $event" />
              <div class="row"><button class="b main press" :disabled="!ready || !!busy" data-testid="record-confirm" @click="confirmMap">{{ busy === 'map' ? '바꾸는 중…' : '이 연결로 확인' }}</button></div>
            </template>
            <p class="step">설정</p>
            <fieldset class="opts" :disabled="!!busy"><legend>누가 보나</legend>
              <label><input type="radio" name="v" :checked="rec.visibility === 'people'" :disabled="rec.store === 'sheet'" @change="put({ visibility: 'people' })" /><span><b>그 건에 함께한 사람만</b><small>{{ rec.store === 'sheet' ? '엑셀에 두는 동안에는 고를 수 없어요' : '기록 관리자는 모두 봐요' }}</small></span></label>
              <label><input type="radio" name="v" :checked="rec.visibility === 'team'" :disabled="!rec.can.widen" @change="put({ visibility: 'team' })" /><span><b>팀 전체</b><small>민감한 항목은 그래도 함께한 사람과 기록 관리자만 봐요</small></span></label></fieldset>
            <fieldset class="opts" :disabled="!!busy"><legend>어디에 두나</legend>
              <label><input type="radio" name="s" :checked="rec.store === 'db'" @change="put({ store: 'db' })" /><span><b>데이터베이스</b><small>지금 엑셀에 있다면 파일을 지식에서 빼요. 파일의 예전 판은 지식의 이력에 남아요</small></span></label>
              <label :class="{ off: rec.visibility !== 'team' }"><input type="radio" name="s" :checked="rec.store === 'sheet'" :disabled="rec.visibility !== 'team'" @change="put({ store: 'sheet' })" /><span><b>지식의 엑셀 파일</b><small>「팀 전체」일 때만 고를 수 있어요. 민감한 항목은 파일에 넣지 않아요</small></span></label></fieldset>
            <p v-if="rec.folder && rec.store === 'sheet'" class="note"><span>파일이 있는 지식:</span> <router-link :to="`/folders/${rec.folder.slug}`" data-no-i18n>{{ rec.folder.name }}</router-link></p>
            <div class="row"><button class="b press" :disabled="!!busy" @click="put({ state: rec.state === 'on' ? 'paused' : 'on' })">{{ rec.state === 'on' ? '쌓기 멈추기' : '다시 쌓기' }}</button><button class="b press" :disabled="!!busy" title="표나 엑셀이 이상해 보일 때, 쌓아 둔 이벤트로 처음부터 다시 만들어요" @click="rebuild">표와 엑셀 다시 만들기</button></div>
          </template>
        </template>
        <div v-else-if="err" class="empty"><b>{{ err }}</b><p><router-link to="/records">업무 기록 목록으로</router-link></p></div>
      </div>
    </div>
    <RecordSheet v-if="sheet && rec" :rec="rec" :object="sheet" @close="sheet = null; changed()" @changed="changed" @issues="sheet = null; go('issues')" />
  </div>
</template>

<style scoped>
.rv { position: absolute; inset: 0; }
/* (the words here also stand on the sky, not only on cards: a little stronger than the app's second ink) */
.page { position: absolute; top: 76px; left: 0; right: 0; bottom: 0; overflow-y: auto; --text-secondary: color-mix(in srgb, var(--text-primary) 70%, transparent); }
.in { max-width: 860px; margin: 0 auto; padding: 8px 24px 60px; }
.in.wide { max-width: 1160px; }
.head { display: flex; align-items: center; gap: 12px; margin: 4px 0 14px; }
.tt { min-width: 0; }
h1 { margin: 0; font-size: 26px; font-weight: 500; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.sub { margin: 2px 0 0; color: var(--text-secondary); font-size: 13.5px; line-height: 1.45; }
.sp { flex: 1; }
.back { flex: none; font-size: 22px; color: var(--text-secondary); width: 36px; height: 36px; display: inline-flex; align-items: center; justify-content: center; border-radius: 18px; background: var(--button-bg); text-decoration: none; }
.b { min-height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; display: inline-flex; align-items: center; text-decoration: none; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 10px; }
.card { display: flex; flex-direction: column; gap: 5px; align-items: flex-start; text-align: left; border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); padding: 15px 17px; color: var(--text-primary); text-decoration: none; }
.card b { font-size: 16px; font-weight: 600; }
.ob { font-size: 13.5px; } .mt { font-size: 13px; color: var(--text-secondary); }
.tag { font-size: 12.5px; padding: 3px 10px; border-radius: 10px; background: color-mix(in srgb, #e0a030 24%, transparent); }
.tabs { display: flex; gap: 4px; align-items: center; border-bottom: 1px solid var(--hairline); margin-bottom: 14px; overflow-x: auto; }
.tabs button { padding: 10px 14px; font-size: 15px; color: var(--text-secondary); white-space: nowrap; border-bottom: 2px solid transparent; flex: none; }
.tabs button.on { color: var(--text-primary); border-bottom-color: var(--ink); font-weight: 600; }
.tabs i { font-style: normal; font-size: 12px; margin-left: 6px; padding: 1px 7px; border-radius: 9px; background: #f0b440; color: #1d1d1f; }
.empty { padding: 30px 20px; text-align: center; color: var(--text-secondary); font-size: 14.5px; }
.empty b { color: var(--text-primary); font-size: 17px; font-weight: 600; }
.empty p { max-width: 480px; margin: 8px auto 0; line-height: 1.6; }
.step { font-size: 17px; font-weight: 600; margin: 22px 0 8px; }
.note { font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); margin: 4px 0 12px; }
.q { width: 100%; max-width: 320px; height: 38px; margin-bottom: 10px; border: 1px solid var(--hairline); border-radius: 19px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 0 14px; }
.opts { border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); padding: 6px 16px 10px; margin: 0 0 12px; }
.opts legend { font-size: 13px; color: var(--text-secondary); padding: 0 6px; }
.opts label { display: flex; gap: 10px; padding: 8px 0; align-items: flex-start; }
.opts label.off { opacity: .6; }
.opts input { margin-top: 3px; width: 17px; height: 17px; flex: none; }
.opts b { font-weight: 500; font-size: 14.5px; display: block; } .opts small { font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
.ck { display: inline-flex; gap: 8px; align-items: center; font-size: 14px; }
.ck input { width: 17px; height: 17px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; margin: 14px 0; }
.warn, .ok { margin: 0 0 12px; padding: 10px 14px; border-radius: 13px; font-size: 13.5px; line-height: 1.55; background: color-mix(in srgb, #e0a030 22%, var(--regular-solid-bg)); overflow-wrap: anywhere; }
.ok { background: color-mix(in srgb, #0F9D58 16%, var(--regular-solid-bg)); }
.lk { text-decoration: underline; font-size: 13.5px; color: var(--text-primary); }
.bad { color: var(--color-error); font-size: 14px; }
.note a, .empty a { color: var(--color-info); }
@media (max-width: 640px) { .page { top: 68px; } .in { padding: 4px 16px 48px; } h1 { font-size: 22px; } .tabs button { padding: 10px; font-size: 14.5px; } }
</style>
