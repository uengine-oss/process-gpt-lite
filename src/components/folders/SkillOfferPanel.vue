<script setup>
// 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 (server lib/folders/skillOffer.js — openspec/changes/folder-as-skill): the skills of a
// plain shared folder — the ones a new SKILL.md brought (asked once: the folder screen's band, the chat card), or every one in main (the
// folder menu's 「스킬로 등록」, all). Each with its name · description · where it is · its files, scripts and programs said; checked to be
// registered — a skill folder of its own, 내 스킬(비공개) unless 「회사에 공유」 is checked too; the folder itself stays as it is.
// Which other skills one calls is the model's reading (SkillDeps.vue): one beside it is checked to go along, one already there says so,
// one missing says how to bring it. A name that is taken is never written over: another name, or — for whoever may merge that skill —
// 「새 내용으로 바꾸기」, a variation of it to look at and merge.
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import FIcon from './FIcon.vue'
import SkillDeps from '../SkillDeps.vue'
import { folders as F } from '../../foldersApi.js'
import { fmtSize } from './fileKind.js'
import { problemText } from '../../skillFind.js'

const props = defineProps({
  slug: { type: String, required: true },
  all: { type: Boolean, default: false },       // every SKILL.md in main (the folder menu), not only the ones being asked about
  place: { type: String, default: 'band' },      // 'band' (the folder screen) · 'card' (the chat)
})
const emit = defineEmits(['changed', 'closed', 'say'])
const router = useRouter()
const view = ref(null)
const err = ref('')
const checked = ref(new Set())
const names = ref({})          // dir → another name (a taken one, or one the front matter could not give)
const share = ref(false)
// 「회사에 공유」 needs one more check — the run's proposal card's rule (local-agents); the server refuses a share without it (409)
const companyOk = ref(false)
watch(share, (on) => { if (!on) companyOk.value = false })
const runsChecked = computed(() => (view.value?.skills || []).some((s) => checked.value.has(s.dir) && (s.runs?.length || 0) > 0))
const deps = ref({})           // dir → the skillDeps answer
const results = ref({})        // dir → {ok, out} | {error, code, canReplace}
const busy = ref('')
const left = computed(() => (view.value?.skills || []).filter((s) => !s.registered && !results.value[s.dir]?.ok))
const can = (s) => !s.registered && !results.value[s.dir]?.ok && (!s.problem || s.problem === 'bad_name')
const nameFor = (s) => String(names.value[s.dir] ?? s.name ?? '').trim()
const where = (s) => (s.dir ? `${s.dir}/` : '지식 맨 위')

async function load() {
  err.value = ''
  try {
    const v = await F.skillOffer(props.slug, props.all).catch((e) => {
      // (the folder went to the trash, or this person is no longer in it: the card says so instead of failing)
      if (e.status === 404 || e.status === 403) throw Object.assign(new Error('이 지식을 열 수 없어요 — 휴지통에 있거나 권한이 없어요.'), { gone: true })
      throw e
    })
    // (the item's own top is never copied into a second item — its type changes instead (openspec/changes/knowledge-types 결정 7): only one
    // registered so before that change is still listed, with its copy)
    view.value = { ...v, skills: (v.skills || []).filter((s) => s.dir !== '' || s.registered) }
    // (the ones that can go as they are, checked at first — a name already taken waits for the person's choice)
    checked.value = new Set(view.value.skills.filter((s) => can(s) && !s.taken && s.name).map((s) => s.dir))
  } catch (e) { err.value = e.message }
}
onMounted(load)
// the calls of each checked skill, read once (a 'here' one — beside it — is checked to go along)
watch(checked, async (set) => {
  for (const dir of set) {
    if (deps.value[dir] !== undefined) continue
    deps.value = { ...deps.value, [dir]: null }
    const d = await F.skillOfferDeps(props.slug, dir).catch(() => ({ state: 'unknown', calls: [] }))
    deps.value = { ...deps.value, [dir]: d }
    const byName = new Map((view.value?.skills || []).map((s) => [s.name, s]))
    const more = d.calls.filter((c) => c.state === 'here').map((c) => byName.get(c.name)).filter((s) => s && can(s) && !s.taken)
    if (more.length) checked.value = new Set([...checked.value, ...more.map((s) => s.dir)])
  }
}, { deep: true })
function toggle(s, on) { const x = new Set(checked.value); on ? x.add(s.dir) : x.delete(s.dir); checked.value = x }
function checkByName(name, on) { const s = (view.value?.skills || []).find((x) => x.name === name); if (s) toggle(s, on) }
const checkedNames = computed(() => new Set((view.value?.skills || []).filter((s) => checked.value.has(s.dir)).map((s) => s.name)))
const missingOf = (dir) => (deps.value[dir]?.calls || []).filter((c) => c.state === 'missing').map((c) => ({ name: c.name, why: c.why }))

async function register(replaceDir = null) {
  // (replaceDir: one skill's dir — '' is the folder's top, so it is told from null, never by truthiness)
  const list = (view.value?.skills || []).filter((s) => (replaceDir !== null ? s.dir === replaceDir : checked.value.has(s.dir)) && can(s))
  if (!list.length || busy.value) return
  busy.value = 'register'
  const out = { ...results.value }
  for (const s of list) {
    try {
      const r = await F.skillOfferRegister(props.slug, { dir: s.dir, name: names.value[s.dir] ?? null, share: share.value, companyOk: share.value && companyOk.value, replace: replaceDir === s.dir, needs: missingOf(s.dir) })
      out[s.dir] = { ok: true, out: r }
    } catch (e) { out[s.dir] = { error: e.message, code: e.code, canReplace: !!e.canReplace } }
    results.value = { ...out }
  }
  busy.value = ''
  checked.value = new Set([...checked.value].filter((d) => !out[d]?.ok))
  const done = Object.values(out).filter((x) => x.ok && !x.out.replaced).map((x) => x.out.name)
  if (done.length) emit('say', `스킬로 등록했어요 — ${done.join(', ')}`)
  emit('changed')
}
async function dismiss(never) {
  busy.value = never ? 'never' : 'later'
  try { await F.skillOfferDismiss(props.slug, never); emit('closed', never ? 'never' : 'later') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const openVariation = (r) => router.push(`/folders/${r.slug}/v/${r.variation}`)
const openSkill = (r) => router.push(`/folders/${r.slug}`)
defineExpose({ load })
</script>

<template>
  <div class="sop" :class="place" data-test="skill-offer" :data-all="all ? '1' : '0'">
    <div class="hd">
      <FIcon name="kit" :size="18" />
      <b class="q">{{ all ? '이 지식의 스킬을 등록할까요?' : '스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?' }}</b>
    </div>
    <p v-if="err" class="bad" role="alert">{{ err }}</p>
    <p v-else-if="!view" class="fine">살피는 중…</p>
    <template v-else>
      <p v-if="!view.skills.length && view.typeOffer" class="fine" data-test="skill-offer-top">맨 위의 SKILL.md 는 따로 등록하지 않아요 — 이 지식의 유형을 스킬로 바꿔 주세요(소유자).</p>
      <p v-else-if="!view.skills.length" class="fine" data-test="skill-offer-none">이 지식에는 SKILL.md 가 없어요 — SKILL.md 가 있어야 스킬이 돼요. 채팅에서 「○○ 스킬 만들어줘」라고 하면 만들 수 있어요.</p>
      <p v-else class="fine">고른 폴더만 스킬이 돼요 · 처음에는 나만 쓰는 「내 스킬」로 등록되고, 원래 지식은 그대로예요</p>
      <div v-for="s in view.skills" :key="s.dir" class="sk" :class="{ off: !can(s) }" data-test="skill-offer-item" :data-dir="s.dir" :data-name="s.name">
        <label class="top">
          <input type="checkbox" :checked="checked.has(s.dir)" :disabled="!can(s) || !!busy || !view.canRegister" data-test="skill-offer-check" @change="toggle(s, $event.target.checked)" />
          <span class="nm" data-no-i18n>{{ nameFor(s) || s.dir || '—' }}</span>
          <span v-if="s.registered || results[s.dir]?.ok" class="done" data-test="skill-offer-done">{{ results[s.dir]?.out?.replaced ? '새 내용을 변형으로 만들었어요' : results[s.dir]?.out?.visibility === 'tenant' ? '등록 · 회사에 공유함' : '등록함' }}</span>
        </label>
        <p v-if="s.description" class="desc" data-no-i18n>{{ s.description }}</p>
        <small class="meta"><span>위치 <span data-no-i18n>{{ where(s) }}</span></span><span>파일 {{ s.files }}개 · {{ fmtSize(s.bytes) }}</span></small>
        <small v-if="s.scripts?.length" class="warn" data-test="skill-offer-scripts">스크립트 · 실행 파일 {{ s.scripts.length }}개 — <span data-no-i18n>{{ s.scripts.slice(0, 4).join(', ') }}</span>{{ s.scripts.length > 4 ? ' …' : '' }} · 이 스킬을 쓰는 에이전트가 실행할 수 있어요</small>
        <small v-if="s.runs?.length" class="warn" data-test="skill-offer-runs">자동으로 실행하는 설정(front matter) — <span data-no-i18n>{{ s.runs.join(', ') }}</span></small>
        <small v-if="s.problem" class="bad" data-test="skill-offer-problem" :data-problem="s.problem">{{ problemText(s.problem, view.limits) }}</small>
        <!-- a name that is taken (or one only the person can give): another name, or the new content into that skill -->
        <div v-if="!s.registered && !results[s.dir]?.ok && (s.taken || s.problem === 'bad_name' || results[s.dir]?.code === 'name_taken')" class="taken" data-test="skill-offer-taken">
          <small v-if="s.taken || results[s.dir]?.code === 'name_taken'">같은 이름의 스킬이 이미 있어요 — 덮어쓰지 않아요</small>
          <input v-model="names[s.dir]" class="fld" maxlength="64" :placeholder="'다른 이름 (예: ' + (s.name || 'my-skill') + '-2)'" data-test="skill-offer-rename" @input="toggle(s, !!String(names[s.dir] || '').trim())" />
          <button v-if="s.taken?.canReplace || results[s.dir]?.canReplace" type="button" class="tb press" data-test="skill-offer-replace" :disabled="!!busy" @click="register(s.dir)">새 내용으로 바꾸기(변형 → 반영)</button>
        </div>
        <small v-if="results[s.dir]?.error && results[s.dir]?.code !== 'name_taken'" class="bad" data-test="skill-offer-error">{{ results[s.dir].error }}</small>
        <small v-if="results[s.dir]?.out?.shareCode === 'agent_too_big'" class="bad" data-test="skill-offer-share-error">{{ results[s.dir].out.shareError }}</small>
        <small v-else-if="results[s.dir]?.out?.shareError" class="bad" data-test="skill-offer-share-error">회사에 공유하지 못했어요 — {{ results[s.dir].out.shareError }} · 스킬 화면에서 다시 공유할 수 있어요</small>
        <span v-if="results[s.dir]?.ok" class="go">
          <button v-if="results[s.dir].out.replaced" type="button" class="link" data-test="skill-offer-variation" @click="openVariation(results[s.dir].out)">변형에서 보고 반영하기 →</button>
          <button v-else type="button" class="link" @click="openSkill(results[s.dir].out)">스킬 열기 →</button>
        </span>
        <SkillDeps v-if="checked.has(s.dir) && can(s)" :deps="deps[s.dir] || null" :checked="checkedNames" @check="checkByName" />
      </div>
      <div v-if="view.canRegister && left.length" class="ft">
        <label class="share" data-test="skill-offer-share"><input v-model="share" type="checkbox" :disabled="!!busy" /> <span><b>회사에 공유</b><small>체크하면 회사의 모든 에이전트가 이 스킬을 써요 · 변경 사항은 작성자와 담당자만 반영해요</small></span></label>
        <label v-if="share" class="again" data-test="skill-offer-company-ok" :data-runs="runsChecked ? 'yes' : 'no'"><input v-model="companyOk" type="checkbox" :disabled="!!busy" /> {{ runsChecked ? '실행 설정이 회사 사람들의 PC에 적용된다는 점을 이해하고 등록해요' : '회사 사람들의 에이전트가 이 스킬을 사용하게 된다는 점을 확인했어요' }}</label>
        <span class="sp" />
        <template v-if="!all">
          <button type="button" class="pill-btn" data-test="skill-offer-never" :disabled="!!busy" @click="dismiss(true)">이 지식은 묻지 않기</button>
          <button type="button" class="pill-btn" data-test="skill-offer-later" :disabled="!!busy" @click="dismiss(false)">나중에</button>
        </template>
        <button v-else type="button" class="pill-btn" data-test="skill-offer-close" :disabled="!!busy" @click="emit('closed', 'close')">닫기</button>
        <button type="button" class="dark-btn" data-test="skill-offer-register" :disabled="!!busy || !checked.size || (share && !companyOk)" @click="register()">{{ busy === 'register' ? '등록하는 중…' : checked.size > 1 ? `${checked.size}개 등록` : '등록' }}</button>
      </div>
      <div v-else-if="!left.length && view.skills.length" class="ft">
        <small class="fine">모두 등록했어요</small><span class="sp" />
        <button type="button" class="pill-btn" data-test="skill-offer-close" @click="emit('closed', 'done')">닫기</button>
      </div>
      <p v-else-if="!view.canRegister" class="fine">스킬로 등록하려면 이 지식의 편집 권한이 필요해요</p>
    </template>
  </div>
</template>

<style scoped>
.sop { display: flex; flex-direction: column; gap: 8px; }
.hd { display: flex; align-items: center; gap: 8px; }
.q { font-size: 15px; font-weight: 600; line-height: 1.4; word-break: keep-all; }
.fine { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.55; word-break: keep-all; overflow-wrap: anywhere; }
.bad { margin: 0; font-size: 12.5px; color: var(--color-error); overflow-wrap: anywhere; }
.sk { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--hairline); background: var(--cell-bg); }
.sk.off { opacity: .85; }
.top { display: flex; align-items: center; gap: 8px; cursor: pointer; min-width: 0; }
.nm { font-weight: 600; font-size: 14.5px; min-width: 0; overflow-wrap: anywhere; flex: 1; }
.done { font-size: 12px; padding: 2px 9px; border-radius: 9999px; background: rgba(40, 160, 90, .12); color: #1f8a4c; white-space: nowrap; }
.desc { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; overflow-wrap: anywhere; }
.meta { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12px; color: var(--text-tertiary); }
.warn { font-size: 12.5px; color: #b4530b; line-height: 1.5; overflow-wrap: anywhere; }
.taken { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 2px; }
.taken small { flex-basis: 100%; font-size: 12.5px; color: #b4530b; }
.fld { flex: 1; min-width: 160px; height: 34px; border-radius: 10px; border: 1px solid var(--hairline); background: var(--field-bg); padding: 0 10px; font-size: 13.5px; color: var(--text-primary); outline: 0; }
.tb { height: 34px; padding: 0 12px; border-radius: 17px; background: var(--button-bg); font-size: 12.5px; white-space: nowrap; }
.go { display: flex; }
.link { font-size: 13px; color: var(--color-info); }
.ft { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 2px; }
.share { display: flex; align-items: flex-start; gap: 8px; cursor: pointer; min-width: 0; flex: 1 1 260px; }
.share input { margin-top: 3px; }
.share span { display: flex; flex-direction: column; gap: 1px; }
.share b { font-size: 13.5px; font-weight: 600; }
.share small { font-size: 12px; color: var(--text-secondary); line-height: 1.45; word-break: keep-all; }
.sp { flex: 1; }
.ft > button { height: 38px; padding: 0 14px; white-space: nowrap; }
/* (a chat card is narrower: 「회사에 공유」 on its own line, the buttons together under it) */
.sop.card .share { flex-basis: 100%; }
.again { flex-basis: 100%; display: flex; gap: 8px; align-items: flex-start; font-size: 13px; color: #c2410c; line-height: 1.5; cursor: pointer; }
.again input { margin-top: 3px; }
:root[data-theme="dark"] .again { color: #ffb870; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
.dark-btn:disabled { opacity: .45; }
:root[data-theme="dark"] .warn, :root[data-theme="dark"] .taken small { color: #ffb870; }
:root[data-theme="dark"] .done { color: #7fd8a3; }
@media (max-width: 760px) {
  .ft { flex-direction: column; align-items: stretch; }
  .share { flex: none; }
  .ft .sp { display: none; }
  .ft > button { width: 100%; }
}
</style>
