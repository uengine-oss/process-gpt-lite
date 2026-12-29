<script setup>
// 패키지 가져오기 (change company-process-examples): what the company's process package repository on GitHub holds — a package is a process definition with the
// skills its steps use and the definitions of its data tables.
//   /packages        the packages, which are installed here and at what version       /packages/:id   one of them, and installing it (PackageDetail)
// Server: routes/packages.js (administrators only). Nothing of a package is in this app: list and contents are read from the repository.
import { ref, computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import TopBar from '../components/TopBar.vue'
import PackageDetail from '../components/packages/PackageDetail.vue'
import { call } from '../components/board/boardApi.js'
import { api } from '../api.js'
import { useApp } from '../stores/app.js'
import '../components/data/data.css'

const app = useApp(), route = useRoute(), id = computed(() => (route.params.id ? String(route.params.id) : ''))
const d = ref(null), err = ref(''), busy = ref(false), word = ref('')
if (!app.me) api('/me').then((m) => { if (!app.me) app.me = m }).catch(() => {}) // (opened straight from an address: the bar needs who is signed in)
async function load(fresh = false) {
  busy.value = true
  try { d.value = await call(`/packages${fresh ? '?fresh=1' : ''}`); err.value = '' } catch (e) { err.value = e.message } finally { busy.value = false }
}
watch(id, (v) => { if (!v) load() }, { immediate: true })
const stateOf = (x) => { const on = [x.at.def, x.at.map]; return on.some((a) => a.busy) ? 'busy' : x.at.def.newer ? 'newer' : on.some((a) => a.installed) ? 'on' : '' }
const shown = computed(() => { const w = word.value.trim().toLowerCase(); return (d.value?.packages || []).filter((x) => !w || [x.name, x.description, x.category, ...x.tags].join(' ').toLowerCase().includes(w)) })
</script>

<template>
  <div class="dataview"><TopBar />
    <div class="page scroll"><div class="in pk">
      <PackageDetail v-if="id" :id="id" :key="id" />
      <template v-else>
        <div class="head"><router-link class="back" to="/boards" aria-label="프로세스 보드로">‹</router-link>
          <div class="tt"><h1>패키지 가져오기</h1><p class="sub">프로세스와 단계에서 쓰는 스킬, 데이터 테이블의 정의가 한 묶음으로 들어 있어요. 설치하면 이 회사의 프로세스가 되어 단계와 양식을 고칠 수 있어요.</p></div></div>
        <p v-if="d" class="from" data-testid="packages-repo"><span>GitHub 저장소</span> <a :href="d.repo.web" target="_blank" rel="noopener noreferrer" data-no-i18n>{{ d.repo.name }}</a>
          <a class="cm" :href="d.repo.commitUrl" target="_blank" rel="noopener noreferrer" title="이 커밋의 내용이에요" data-no-i18n>{{ d.repo.commit.slice(0, 7) }}</a>
          <button class="lk press" :disabled="busy" data-testid="packages-fresh" @click="load(true)">{{ busy ? '확인하는 중' : '다시 확인' }}</button></p>
        <p v-if="err" class="say bad" role="alert" data-testid="packages-error"><span>{{ err }}</span> <button v-if="!d" class="lk press" :disabled="busy" @click="load(true)">다시 확인</button></p>
        <p v-if="!d && !err" class="sub shimmer-text">저장소에서 읽는 중</p>
        <input v-if="d && d.packages.length > 6" v-model="word" class="find" type="search" placeholder="패키지 이름으로 찾기" aria-label="패키지 이름으로 찾기">
        <div v-if="d" class="list">
          <router-link v-for="x in shown" :key="x.id" class="card one press" :to="`/packages/${x.id}`" data-testid="package-item" :data-id="x.id" :data-state="stateOf(x)">
            <span class="ic" aria-hidden="true">{{ x.icon }}</span>
            <span class="tx"><span class="nm"><b data-no-i18n>{{ x.name }}</b>
              <i v-if="stateOf(x) === 'on'" class="tag ok">설치됨</i><i v-else-if="stateOf(x) === 'newer'" class="tag new">새 버전</i><i v-else-if="stateOf(x) === 'busy'" class="tag">설치하는 중</i></span>
              <span class="ds" data-no-i18n>{{ x.description }}</span>
              <small class="dots"><i>단계 {{ x.steps }}개</i><i v-if="x.skills">스킬 {{ x.skills }}개</i><i v-if="x.tables">테이블 {{ x.tables }}개</i><i data-no-i18n>{{ x.version }}</i></small></span>
          </router-link>
        </div>
        <p v-if="d && !d.packages.length" class="empty">저장소에 받을 수 있는 패키지가 없어요.</p>
        <p v-else-if="d && !shown.length" class="empty">찾는 이름의 패키지가 없어요.</p>
        <details v-if="d?.broken.length" class="bad" data-testid="packages-broken"><summary>형식이 맞지 않아 받을 수 없는 패키지 {{ d.broken.length }}개</summary>
          <div v-for="b in d.broken" :key="b.id"><b data-no-i18n>{{ b.id }}</b><ul><li v-for="w in b.why" :key="w" data-no-i18n>{{ w }}</li></ul></div></details>
      </template>
    </div></div>
  </div>
</template>

<style scoped>
.pk { max-width: 1080px; }
.from { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin: 0 0 16px; font-size: 13.5px; color: var(--text-secondary); }
.from a { color: var(--text-primary); overflow-wrap: anywhere; }
.from .cm { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; color: var(--text-secondary); }
.find { margin-bottom: 14px; max-width: 420px; }
.list { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); gap: 12px; }
.one { display: flex; gap: 14px; align-items: flex-start; text-decoration: none; }
.ic { font-size: 26px; line-height: 1.2; }
.tx { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 5px; }
.nm { display: flex; align-items: center; gap: 8px; } .nm b { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; overflow-wrap: anywhere; } .nm .tag { font-style: normal; flex: none; }
.tag.ok { background: var(--ok); color: var(--text-primary); } .tag.new { background: var(--ink); color: var(--ink-inverse); }
.ds { font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); }
.dots { font-size: 12.5px; color: var(--text-secondary); } .dots i { font-style: normal; } .dots i + i::before { content: ' · '; }
.bad { margin-top: 20px; font-size: 13.5px; color: var(--text-secondary); line-height: 1.55; } .bad summary { cursor: pointer; } .bad b { display: block; margin-top: 8px; color: var(--text-primary); } .bad ul { margin: 4px 0 0; padding-left: 18px; } .bad li { overflow-wrap: anywhere; }
.say.bad { margin-top: 0; }
</style>
