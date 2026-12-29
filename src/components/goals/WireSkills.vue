<script setup>
// A skill for a wire that is short of its next level (stuck: the card opens by itself; to go: behind 「스킬 찾기」) — asked only when pressed.
//   1 the company's skills this person may run, each with why; 「써 보기」 puts a line into the room's composer, never sends it
//   2 「바깥에서도 찾기」: the exact words that would leave, in a field to change — nothing goes before 「이 말로 찾기」
//   3 what the outside directory has: words of strangers — shown as plain text, where it comes from, its licence; one without a licence is
//     only opened on GitHub
//   4 「가져오기」 → a confirmation → the app's own 「GitHub 주소로 폴더 만들기」 (POST /folders/github, one snapshot, its type decided by its
//     content — server lib/folders/gitImport.js): the files come in, nothing runs, its audience is its members (구성원), who are this person
//     alone until they add someone; the whole company is a separate step (「전사에 공유」)
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from '../Icon.vue'
import SheetShell from './SheetShell.vue'
import { folders as F } from '../../foldersApi.js'
import { useGoals } from './ctx.js'
import { trySkill, githubUrl, repoOf, daysStill, msDay } from '../../goals.js'

const props = defineProps({ row: { type: Object, required: true } })
const { app, router, id, en, s, canEdit, close, leave } = useGoals()
const stuck = computed(() => props.row.status === 'stuck')
const step = ref('ask')          // ask → company → words → results
const busy = ref('')
const err = ref('')
const got = ref(null)            // {need, query, company, outside}
const words = ref('')
const out = ref(null)            // {sent, source, candidates}
const wordsEl = ref(null)
const days = computed(() => daysStill(props.row.wire))
const why = computed(() => {
  const m = s.value?.next?.milestone
  const d = m ? msDay(m, { today: s.value.today, en }) : ''
  if (en) return [stuck.value && days.value != null && `Nothing new here for ${days.value} days`, m && `needed by ${d} ${m.title}`].filter(Boolean).join(' · ')
  return [stuck.value && days.value != null && `${days.value}일째 새로 확인한 것이 없어요`, m && `${d} ${m.title}까지 필요해요`].filter(Boolean).join(' · ')
})
async function find() {
  busy.value = 'company'; err.value = ''
  try { got.value = await app.goalSkills(id, props.row.id); words.value = got.value.query || ''; step.value = 'company' } catch (e) { err.value = e.message || '스킬을 찾지 못했어요. 잠시 뒤 다시 해 주세요.' } finally { busy.value = '' }
}
const use = (c) => leave(() => useNow(c))
async function useNow(c) {
  if (canEdit.value) app.goalPractice(id, props.row.id, { origin: 'company', skill: c.name })
  const text = trySkill(c, got.value?.need, en)
  close()
  const to = `/projects/${id}`
  if (router.currentRoute.value.path !== to) await router.push(to)
  app.prefill = text
}
function askOutside() { step.value = 'words'; err.value = ''; setTimeout(() => { wordsEl.value?.focus({ preventScroll: true }); wordsEl.value?.form?.scrollIntoView({ block: 'nearest' }) }, 0) }
const MAX = 80
async function findOutside() {
  const q = words.value.trim()
  if (!q || busy.value) return
  busy.value = 'outside'; err.value = ''
  try { out.value = await app.goalSkillsOutside(id, props.row.id, q); step.value = 'results' } catch (e) {
    err.value = e.message || '바깥에서 찾지 못했어요. 잠시 뒤 다시 해 주세요.'
    if (e.code === 'off') { got.value = { ...got.value, outside: false }; step.value = 'company' }
  } finally { busy.value = '' }
}
const BLOCKED = { no_license: '라이선스 표시가 없어서 가져올 수 없어요', not_github: 'GitHub에 없는 스킬이라 가져올 수 없어요', license_check: '가져와도 되는 라이선스인지 확인이 필요해요', no_skill_md: '스킬 설명 파일(SKILL.md)이 없어서 가져올 수 없어요' }
const blockedWhy = (c) => BLOCKED[c.blocked] || '지금은 가져올 수 없어요'

// ---- 가져오기 ----
const ask = ref(null)            // the candidate in the confirmation
const importErr = ref('')
const imports = ref({})          // url → {state: 'going' | 'done' | 'failed', slug, error}
const importOf = (c) => imports.value[c.url] || null
const setImport = (url, v) => { imports.value = { ...imports.value, [url]: { ...(imports.value[url] || {}), ...v } } }
const timers = new Set()
onBeforeUnmount(() => { for (const t of timers) clearTimeout(t) })
// (the skill the owner brought in for this wire: said when it starts, and again when its commit is known)
const tell = (slug, license) => app.goalPractice(id, props.row.id, { origin: 'outside', slug, license: license || '' })
function follow(url, slug, tries = 0) {
  const t = setTimeout(async () => {
    timers.delete(t)
    const f = await F.get(slug).catch(() => null)
    if (f?.origin?.state === 'failed') return setImport(url, { state: 'failed', error: f.origin.error || '' })
    if (f?.origin && !f.origin.running) { tell(slug); return setImport(url, { state: 'done' }) }
    if (tries < 400) follow(url, slug, tries + 1)
  }, 1500)
  timers.add(t)
}
async function take() {
  const c = ask.value
  if (!c || busy.value) return
  busy.value = 'import'; importErr.value = ''
  try {
    // (subfolder: most skills are one folder of a repository — only that folder comes, with the repository's licence file)
    const f = await F.githubImport({ url: c.import?.url || c.url, name: c.name, description: c.description || '', mode: 'snapshot', type: 'auto', subfolder: !!c.import?.subfolder })
    setImport(c.url, { state: 'going', slug: f.slug, error: '' })
    tell(f.slug, c.license)
    follow(c.url, f.slug)
    ask.value = null
  } catch (e) { importErr.value = e.message || '가져오지 못했어요' } finally { busy.value = '' }
}
const openSkill = (slug) => leave(() => { close(); router.push(`/folders/${slug}`) })
</script>

<template>
  <section class="hp" :class="{ stuck }" aria-label="도움이 될 스킬" data-test="goal-skills" :data-step="step">
    <div class="hh"><Icon :name="stuck ? 'alert' : 'search'" :size="16" />
      <p><b v-if="got?.need" data-no-i18n data-test="goal-need">{{ got.need }}</b><b v-else>{{ stuck ? '여기서 멈춰 있어요' : '다음 단계로 가는 데 도움이 될 스킬' }}</b><small v-if="why" data-no-i18n>{{ why }}</small></p></div>
    <button v-if="step === 'ask'" class="b press wide" :class="{ go: stuck }" :disabled="!!busy" data-test="goal-skills-find" @click="find"><span v-if="busy" class="spin" /><Icon v-else name="search" :size="14" /><span>{{ busy ? '맞는 스킬을 찾고 있어요…' : '스킬 찾기' }}</span></button>
    <template v-else>
      <h5>우리 회사 스킬</h5>
      <p v-if="got.failed" class="note warn" role="alert" data-no-i18n data-test="goal-skills-failed">{{ got.failed }}</p>
      <p v-else-if="!got.company?.length" class="note" data-test="goal-skills-none">여기에 맞는 회사 스킬은 아직 없어요.</p>
      <div v-for="c in got.company" :key="c.name" class="sk" data-test="goal-skill" :data-name="c.name">
        <span class="si"><Icon name="doc" :size="16" /></span><div class="sm"><b data-no-i18n>{{ c.label || c.name }}</b><small data-no-i18n>{{ c.why || c.description }}</small></div>
        <button class="b go press" data-test="goal-skill-use" @click="use(c)">써 보기</button></div>

      <button v-if="step === 'company' && got.outside && canEdit" class="b wide press" data-test="goal-outside" @click="askOutside"><Icon name="search" :size="14" />바깥에서도 찾기</button>

      <form v-if="step === 'words'" class="stp" data-test="goal-words" @submit.prevent="findOutside">
        <h5>바깥에서 찾기 전에 확인해 주세요</h5>
        <label class="fl"><span>바깥 스킬 목록에 보낼 말</span><input ref="wordsEl" v-model="words" :maxlength="MAX" autocomplete="off" data-test="goal-words-input" /></label>
        <p class="note"><Icon name="lock" :size="13" />이 말만 보내요. 회사 · 프로젝트 · 사람 이름과 대화 내용은 보내지 않아요.</p>
        <p v-if="err" class="bad" role="alert" data-test="goal-skills-error">{{ err }}</p>
        <div class="acts"><button type="button" class="b press" :disabled="!!busy" @click="step = out ? 'results' : 'company'; err = ''">취소</button>
          <button type="submit" class="b go press" :disabled="!!busy || !words.trim()" data-test="goal-words-send"><span v-if="busy" class="spin" />{{ busy ? '찾고 있어요…' : '이 말로 찾기' }}</button></div>
      </form>

      <template v-if="step === 'results'">
        <h5>바깥에서 찾은 스킬</h5>
        <p class="note"><span>보낸 말: <b data-no-i18n data-test="goal-sent">{{ out.sent }}</b></span></p>
        <p v-if="out.candidates?.length" class="note warn" data-test="goal-outside-warn"><Icon name="alert" :size="13" />확인되지 않은 바깥 자료예요. 가져오기 전에 출처를 살펴보세요.</p>
        <p v-if="out.failed" class="note warn" role="alert" data-no-i18n data-test="goal-outside-failed">{{ out.failed.message }}</p>
        <p v-else-if="!out.candidates?.length" class="note" data-test="goal-outside-none">맞는 것을 찾지 못했어요. 말을 바꿔 다시 찾아 보세요.</p>
        <!-- (a stranger's words: text only, never markup; a link only to github.com) -->
        <div v-for="c in out.candidates" :key="c.url || c.name" class="sk ex" data-test="goal-outside-skill" :data-importable="c.importable ? '1' : '0'">
          <div class="sm"><b data-no-i18n>{{ c.name }}</b><small v-if="c.why || c.description" data-no-i18n>{{ c.why || c.description }}</small>
            <small class="meta"><a v-if="githubUrl(c.url)" :href="githubUrl(c.url)" target="_blank" rel="noopener noreferrer" data-no-i18n data-test="goal-outside-source">{{ repoOf(c.url) }}</a><span v-else data-no-i18n>{{ c.owner }}</span>
              <span v-if="c.license"><span>라이선스</span> <span data-no-i18n>{{ c.license }}</span></span><span v-else class="nolic">라이선스 표시 없음</span>
              <span v-if="c.trusted" class="tr">알려진 곳</span></small>
            <small v-if="!c.importable" class="nolic" data-test="goal-outside-blocked">{{ blockedWhy(c) }}</small>
            <small v-if="importOf(c)?.state === 'failed'" class="bad" role="alert"><span>가져오지 못했어요</span> <span data-no-i18n>{{ importOf(c).error }}</span></small></div>
          <span v-if="importOf(c)?.state === 'going'" class="st" role="status" data-test="goal-import-going"><span class="spin" />가져오는 중…</span>
          <button v-else-if="importOf(c)?.state === 'done'" class="b press" data-test="goal-import-done" @click="openSkill(importOf(c).slug)"><Icon name="check" :size="13" />가져왔어요 · 보기</button>
          <button v-else-if="c.importable && canEdit" class="b press" aria-haspopup="dialog" data-test="goal-import" @click="importErr = ''; ask = c">가져오기</button>
          <a v-else-if="githubUrl(c.url)" class="b press" :href="githubUrl(c.url)" target="_blank" rel="noopener noreferrer" data-test="goal-open-github">GitHub에서 열기</a>
        </div>
        <button class="b wide press" data-test="goal-outside-again" @click="askOutside">다른 말로 찾기</button>
      </template>
    </template>
    <p v-if="err && step !== 'words'" class="bad" role="alert" data-test="goal-skills-error">{{ err }}</p>

    <SheetShell v-if="ask" top :w="480" title="이 스킬을 가져올까요?" test="goal-import-sheet" :locked="busy === 'import'" @close="ask = null">
      <dl class="im">
        <dt>이름</dt><dd data-no-i18n>{{ ask.name }}</dd>
        <dt>출처</dt><dd><a :href="githubUrl(ask.url)" target="_blank" rel="noopener noreferrer" data-no-i18n>github.com/{{ repoOf(ask.url) }}</a></dd>
        <dt>라이선스</dt><dd data-no-i18n>{{ ask.license }}</dd>
      </dl>
      <p class="note warn"><Icon name="alert" :size="13" />회사에서 확인하지 않은 바깥 자료예요.</p>
      <p class="note"><Icon name="lock" :size="13" />스크립트는 실행하지 않고 파일만 가져와요. 공개 범위는 「구성원」이고, 처음 구성원은 나뿐이에요. 내가 구성원을 더하면 그 사람도 보고, 권한에 따라 쓸 수 있어요. 회사 전체 공유는 따로 해요.</p>
      <p v-if="importErr" class="bad" role="alert" data-test="goal-import-error">{{ importErr }}</p>
      <template #foot><span class="fsp" /><button class="b lg press" :disabled="!!busy" data-test="goal-import-cancel" @click="ask = null">취소</button><button class="b lg go press" :disabled="!!busy" data-test="goal-import-ok" @click="take"><span v-if="busy" class="spin" />{{ busy ? '보내는 중…' : '가져오기' }}</button></template>
    </SheetShell>
  </section>
</template>

<style scoped>
.hp { margin-top: 14px; padding: 12px; border-radius: 18px; border: 1px solid var(--hairline); background: var(--field-bg); display: flex; flex-direction: column; gap: 8px; }
.hp.stuck { border-color: color-mix(in srgb, var(--g-stuck-bead) 42%, transparent); background: color-mix(in srgb, var(--g-stuck-bead) 8%, var(--g-paper)); }
.hh { display: flex; gap: 8px; }
.hh svg { flex: none; margin-top: 2px; }
.hh p { margin: 0; min-width: 0; }
.hh b { display: block; font-size: 14px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; }
.hh small { font-size: 12.5px; color: var(--g-soft); }
.stuck .hh svg, .stuck .hh b { color: var(--g-stuck); }
h5 { margin: 4px 0 0; font-size: 12.5px; font-weight: 600; color: var(--g-soft); }
.sk { display: flex; align-items: center; gap: 10px; padding: 10px; border-radius: 14px; background: var(--g-paper); border: 1px solid var(--hairline); }
.si { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--ink); color: var(--ink-inverse); }
.sm { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.sm b { font-size: 13.5px; font-weight: 600; overflow-wrap: anywhere; }
.sm small { font-size: 12.5px; line-height: 1.45; color: var(--g-soft); overflow-wrap: anywhere; }
.meta { display: flex; flex-wrap: wrap; gap: 0 10px; }
.sm small.nolic, .meta .nolic { color: var(--g-stuck); }
.meta .tr { color: var(--g-ok); }
.sm small.bad { color: var(--color-error); }
.st { flex: none; display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--g-soft); }
.stp { display: flex; flex-direction: column; gap: 9px; padding: 11px 12px 12px; border-radius: 14px; background: var(--g-paper); border: 1px solid var(--hairline); }
.stp h5 { margin: 0; font-size: 13.5px; color: var(--text-primary); }
.note b { font-weight: 600; color: var(--text-primary); }
.im { margin: 0 0 12px; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 5px 14px; font-size: 14px; }
.im dt { color: var(--g-soft); }
.im dd { margin: 0; overflow-wrap: anywhere; }
.note + .note { margin-top: 6px; }
.fsp { flex: 1; }
@media (max-width: 420px) { .sk.ex { flex-wrap: wrap; } .sk.ex .sm { flex-basis: 100%; } .sk.ex > .b, .sk.ex > .st { margin-left: auto; } }
</style>
