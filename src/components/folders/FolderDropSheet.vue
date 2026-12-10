<script setup>
// 폴더 올리기 — 미리 보기 (spec openspec/specs/champion-folders 「컴퓨터의 폴더를 끌어다 놓아 올린다」): a folder of this computer,
// dropped on a folder's files (mode 'into' — its files go to that folder's main with the dropped folder's name first) or on the folder
// list (mode 'new' — a new folder by the dropped folder's name holds its contents), or picked with 「폴더 올리기」. Before anything goes
// up: how many files and how big, what stays here and why (the champion folders' rules — src/folderDrop.js), a git repository's remote,
// and — over one upload's limits — which limit and the biggest parts, which the person can leave out here. Then it goes up once, a
// request at a time (one commit each); nothing stays linked to the computer.
// In the desktop app with its folder bridge (0.2.5+), a new folder can instead be 「내 PC 폴더로 공유(계속 맞춤)」 — the champion folders'
// own flow (emit 'champion': the app's system dialog picks the folder, SourceSheet previews it). An app without the bridge says in one
// line that a newer one can.
// 스킬 (openspec/changes/folder-as-skill): a SKILL.md in what goes up is a skill (src/skillFind.js — the file's name and its front matter's
// shape). The sheet says so: the dropped folder's own one (a SKILL.md at its top) is checked 「스킬로 등록」 at first — a new folder made from
// it is then that skill alone (no plain folder beside it), one dropped into a folder goes up and is registered from there; others below it are
// asked about after they went up (server lib/folders/skillOffer.js), unless checked here. skill: the sheet of 설정 › 스킬 › ＋ 스킬 추가 —
// a folder or a ZIP of this computer as skills only. Which other skills one calls is the model's reading (SkillDeps.vue).
// 유형 (openspec/changes/knowledge-types — 스펙 knowledge-types 「끌어다 놓아 새 지식으로 올리면 미리 보기에 유형이 보이고, 사람이 바꿀 수
// 있다」): a new item (mode 'new') is judged by its files' structure (src/knowledgeType.js — the server's rules, the server's answer) and the
// person keeps or changes it — 지식 (it goes up as before; its sub-folders' skills are asked about after, unless checked), 스킬 (only with a
// SKILL.md at the top: that skill alone, no knowledge beside it — its front matter must do, or 「스킬로 등록」 stays off and says why) or
// 업무 키트 (it goes up as a work kit from the start; the skills in it stay unchecked and are never asked about — used where its work starts).
// Into an existing item nothing is judged (its files are added).
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import FIcon from './FIcon.vue'
import SkillDeps from '../SkillDeps.vue'
import TypePick from './TypePick.vue'
import { folders as F } from '../../foldersApi.js'
import { typeOf } from '../../knowledgeType.js'
import { planOf, leftCount, shapesIn, sendPlan } from '../../folderDrop.js'
import { GROUP, reasonText, fmtBytes } from '../../desktopFolders.js'
import { skillsIn, filesOf, problemText } from '../../skillFind.js'
import { useApp } from '../../stores/app.js'

const props = defineProps({
  scan: { type: Object, required: true },     // folderDrop.js walk() · fromPicked()
  rules: { type: Object, required: true },    // folderDrop.js compileRules()
  mode: { type: String, default: 'into' },    // 'into' | 'new'
  folder: { type: Object, default: null },    // into: {slug, name}
  name: { type: String, default: '' },        // new: what the name starts as
  description: { type: String, default: '' }, // new: what the description starts as (typed in 「새 폴더」 before the drop)
  pc: { type: String, default: '' },          // new, in the desktop app: 'ready' (the bridge, paired) · 'unpaired' · 'old' (no bridge) · ''
  skill: { type: Boolean, default: false },   // 설정 › 스킬 › ＋ 스킬 추가: the folder (or ZIP) as skills only — nothing else goes up
})
const emit = defineEmits(['close', 'done', 'champion', 'github', 'skills'])
const router = useRouter()
const app = useApp()
const isNew = computed(() => props.mode === 'new')
const base = computed(() => (props.scan.roots.length === 1 && props.scan.roots[0].dir ? props.scan.roots[0].name : ''))
const exclude = ref(new Set())
const hits = ref([])                 // keys of a sure shape found ({rel, line, reason})
const checked = new Set()            // files already looked at for them
const checking = ref(false)
const fname = ref(String(props.name || base.value || '').slice(0, 80))
const description = ref(String(props.description || '').slice(0, 200))
const way = ref('once')              // new, in the app with the bridge: 'once' | 'pc'
const busy = ref('')                 // 'upload'
const progress = ref({ done: 0, total: 0 })
const stopping = ref(false)          // 「그만두기」 pressed: the request on its way finishes, no next one
const err = ref('')
const open = ref(new Set())
// 「그만두기」 · the sheet closed · the page left: the look for keys and the upload stop where they are
let stopper = new AbortController()
onBeforeUnmount(() => stopper.abort())

const plan = computed(() => planOf(props.scan, props.rules, { strip: isNew.value || props.skill, exclude: exclude.value, shapes: hits.value }))
const leftN = computed(() => leftCount(plan.value))
const over = computed(() => plan.value.over)
const shownTops = computed(() => plan.value.tops.slice(0, 200))
// a folder's git: its remote (the address only), or a work tree of a repository elsewhere
const gitLine = computed(() => {
  const g = props.scan.git
  if (!g) return ''
  if (g.worktree) return 'git 작업 트리예요 — .git 은 빼고, 지금 있는 파일만 올려요'
  return `git 저장소예요${g.remote ? `(원격 ${g.remote})` : ''} — .git 과 지난 이력은 빼고, 지금 있는 파일만 올려요`
})
// a new folder from a clone of a GitHub repository: it can come from that address instead (the list's 「새 폴더」 with it filled in —
// server lib/folders/gitImport.js), only a plain github.com/<owner>/<repo>
const githubOf = computed(() => (isNew.value && /^github\.com\/[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/.test(props.scan.git?.remote || '') ? `https://${props.scan.git.remote}` : ''))
const WORDS = {
  git: 'git 저장소 자료(.git)',
  secret: GROUP.secret,
  personal: GROUP.personal,
  rebuildable: GROUP.rebuildable,
  gitignore: GROUP.gitignore,
  structure: 'git 제어 파일(.gitmodules · .lfsconfig · .gitattributes · .gitignore)',
  large: `큰 파일 — ${fmtBytes(props.rules.limits.largeFileBytes)} 넘는 파일은 올리지 않아요`,
  shape: '열쇠 · 토큰처럼 생긴 글이 든 파일',
  long: '경로가 너무 긴 파일',
  // (a ZIP opened in the page — src/skillZip.js)
  unsafe: 'ZIP 밖을 가리키는 경로(.. · 절대 경로) — 풀지 않아요',
  bomb: '풀면 지나치게 커지는 파일 — 풀지 않아요',
}
const groups = computed(() => Object.keys(WORDS).map((g) => {
  const files = plan.value.left[g] || []
  const places = plan.value.places[g] || []
  return { g, files, places, label: WORDS[g], n: files.length + places.length }
}).filter((x) => x.n))
const shapeOf = computed(() => new Map(hits.value.map((h) => [h.rel, h])))
const overLines = computed(() => over.value.map((o) => (o.kind === 'files'
  ? `파일이 ${o.value.toLocaleString()}개${o.more ? '가 넘어요' : '예요'} — 한 번에 ${o.max.toLocaleString()}개까지 올릴 수 있어요`
  : `한 번에 올릴 수 있는 크기(${fmtBytes(o.max)})를 넘어요 — ${fmtBytes(o.value)}`)))
const dest = computed(() => (isNew.value ? '' : `‘${props.folder?.name || ''}’ main 에 ${base.value ? `${base.value}/ ` : ''}그대로 올라가요 · 올린 사람과 시각이 이력에 남아요`))
const canGo = computed(() => !busy.value && !checking.value && !(shareSkill.value && pick.value.size && !companyOk.value) && (props.skill ? !!pick.value.size && !over.value.length
  // (a new item as a skill: its own top checked and able to go — a SKILL.md whose front matter does not do keeps it off)
  : skillOnly.value ? !!topSkill.value && pick.value.has(topSkill.value.dir) && canSkill(topSkill.value) && !over.value.length
    : way.value === 'pc' || (plan.value.files > 0 && !over.value.length && (!isNew.value || fname.value.trim()))))

// ---------- 유형 (a new item only) ----------
const typing = computed(() => isNew.value && !props.skill)
const typeRules = ref(null)          // upload-rules' types (server lib/folders/knowledge-types.json)
onMounted(async () => { typeRules.value = await F.typeRules() })
const judged = computed(() => typeOf(plan.value.up.map((u) => u.path), typeRules.value))
const kind = ref('knowledge')        // the person's choice — the judged type until they pick one
let kindPicked = false
watch(() => [judged.value.type, !!judged.value.skillMd], () => {
  if (!kindPicked || (kind.value === 'skill' && !judged.value.skillMd)) kind.value = judged.value.type
}, { immediate: true })
function pickKind(k) { kindPicked = true; kind.value = k }

// ---------- 스킬 ----------
const found = ref([])               // the skills in what goes up (skillFind.js skillsIn) — dir in the folder's terms
const pick = ref(new Set())         // the dirs checked 「스킬로 등록」
const shareSkill = ref(false)       // 「회사에 공유」 for the ones checked
const companyOk = ref(false)        // …and its one more check (the server refuses a share without it — 409)
watch(shareSkill, (on) => { if (!on) companyOk.value = false })
const runsPicked = computed(() => found.value.some((s) => pick.value.has(s.dir) && s.runs.length > 0))
const skillNames = ref({})          // dir → another name (a taken one)
const deps = ref({})                // dir → which other skills it calls (server skillDeps.js)
const results = ref({})             // dir → {ok, out} | {error, code, canReplace}
const known = ref(new Set())        // the skills this person can see already (a name taken shows before 「등록」)
// the dropped folder's own top (its SKILL.md is 「맨 위」): '' when its contents are what goes up (a new folder · the skill sheet)
const topDir = computed(() => (isNew.value || props.skill ? '' : base.value))
const topSkill = computed(() => found.value.find((s) => s.dir === topDir.value) || null)
// a new item of the type 스킬: its own top alone — no knowledge is made beside it
const skillOnly = computed(() => typing.value && kind.value === 'skill')
// (the top's front matter does not do — not a name only another can fix: 「스킬로 등록」 stays off, and it can go up as 지식 · 업무 키트)
const topBlocked = computed(() => skillOnly.value && !!topSkill.value?.problem && topSkill.value.problem !== 'bad_name')
// the skills listed: a new item that is not a skill lists the ones under its top only (its own top is the type's — never a copy)
const shownSkills = computed(() => (typing.value && kind.value !== 'skill' ? found.value.filter((s) => s.dir !== topDir.value) : found.value))
const topOk = (s) => !!s && !s.problem && !known.value.has(s.name)
const canSkill = (s) => !results.value[s.dir]?.ok && (!s.problem || (s.problem === 'bad_name' && String(skillNames.value[s.dir] || '').trim()))
const skillName = (s) => String(skillNames.value[s.dir] ?? s.name ?? '').trim()
const isTaken = (s) => known.value.has(skillName(s)) || results.value[s.dir]?.code === 'name_taken'
let firstLook = true
watch(() => plan.value.up, async (up) => {
  const list = await skillsIn(up, props.rules.limits)
  found.value = list
  if (firstLook) {
    firstLook = false
    known.value = new Set((await F.skills().catch(() => [])).map((x) => x.name))
    // (the skill sheet: every one that can go as it is · dropped into an item: its own top only — the rest are asked about after they went
    // up · a new item: its top when its type is 스킬, else none — a kit's skills stay unchecked, a knowledge's are asked about after)
    pick.value = new Set(list.filter((s) => !s.problem && !known.value.has(s.name) && (props.skill || (s.dir === topDir.value && (!typing.value || kind.value === 'skill')))).map((s) => s.dir))
  } else pick.value = new Set([...pick.value].filter((d) => list.some((s) => s.dir === d)))
}, { immediate: true })
function togglePick(s, on) { const x = new Set(pick.value); on ? x.add(s.dir) : x.delete(s.dir); pick.value = x }
// the type changed: 스킬 checks its top · 지식 leaves its top out (it becomes the knowledge's own — offered as a type change later) · 업무
// 키트 starts with none checked
watch(kind, (k, was) => {
  if (k === was || firstLook) return
  const top = topSkill.value
  if (k === 'kit') pick.value = new Set()
  else if (k === 'skill') { if (topOk(top)) pick.value = new Set([...pick.value, top.dir]) } else if (top) pick.value = new Set([...pick.value].filter((d) => d !== top.dir))
})
const pickedNames = computed(() => new Set(found.value.filter((s) => pick.value.has(s.dir)).map((s) => skillName(s))))
function pickByName(name, on) { const s = found.value.find((x) => skillName(x) === name); if (s) togglePick(s, on) }
// the calls of each checked skill, read once (one beside it is checked to go along)
watch(pick, async (set) => {
  for (const dir of set) {
    if (deps.value[dir] !== undefined) continue
    const s = found.value.find((x) => x.dir === dir)
    if (!s) continue
    deps.value = { ...deps.value, [dir]: null }
    const d = await F.skillDeps({ md: s.md, name: skillName(s), here: found.value.map((x) => x.name).filter(Boolean) }).catch(() => ({ state: 'unknown', calls: [] }))
    deps.value = { ...deps.value, [dir]: d }
    const more = d.calls.filter((c) => c.state === 'here').map((c) => found.value.find((x) => x.name === c.name)).filter((x) => x && !x.problem && !known.value.has(x.name))
    if (more.length) pick.value = new Set([...pick.value, ...more.map((x) => x.dir)])
  }
}, { deep: true })
const missingOf = (dir) => (deps.value[dir]?.calls || []).filter((c) => c.state === 'missing').map((c) => ({ name: c.name, why: c.why }))
const otherSkills = computed(() => shownSkills.value.filter((s) => !pick.value.has(s.dir)).length)
// 「채팅으로 만들기」 (no SKILL.md here)
function toChat() { emit('close'); router.push('/chat').then(() => { app.prefill = '스킬 만들어줘 — 하는 일: ' }) }
// the checked skills straight to the server (the skill sheet · a new folder that is the skill itself): one request each
async function registerPicked(only = null, replace = false) {
  const out = { ...results.value }
  // (only: one skill's dir — '' is the top's, so it is told from null, never by truthiness)
  for (const s of found.value.filter((x) => (only !== null ? x.dir === only : pick.value.has(x.dir)) && canSkill(x))) {
    const files = filesOf(plan.value.up, s.dir)
    try {
      const r = await F.skillImport(files, { name: skillNames.value[s.dir] ?? null, share: shareSkill.value, companyOk: shareSkill.value && companyOk.value, replace, needs: missingOf(s.dir) }, { limits: props.rules.limits })
      out[s.dir] = { ok: true, out: r }
    } catch (e) { out[s.dir] = { error: e.message, code: e.code, canReplace: !!e.canReplace } }
    results.value = { ...out }
  }
  pick.value = new Set([...pick.value].filter((d) => !out[d]?.ok))
  return out
}
// the checked ones of a folder that went up: registered from there (its sub-folders — server skillOffer.registerFrom)
async function registerFrom(slug) {
  const out = { ...results.value }
  for (const s of found.value.filter((x) => pick.value.has(x.dir) && canSkill(x))) {
    try { out[s.dir] = { ok: true, out: await F.skillOfferRegister(slug, { dir: s.dir, name: skillNames.value[s.dir] ?? null, share: shareSkill.value, companyOk: shareSkill.value && companyOk.value, needs: missingOf(s.dir) }) } } catch (e) {
      out[s.dir] = { error: e.message, code: e.code, canReplace: !!e.canReplace }
    }
  }
  results.value = out
  return out
}
const skillWords = (out) => Object.values(out).filter((x) => x.ok).map((x) => (x.out.replaced ? `${x.out.name}(새 내용 → 변형)` : x.out.name))
async function goSkills(replaceDir = null) {
  err.value = ''
  busy.value = 'skill'
  try {
    const out = await registerPicked(replaceDir, replaceDir !== null)
    const failed = Object.values(out).filter((x) => !x.ok)
    // (all registered: the sheet's work is done · a refusal, new content made a variation to look at, or a share the agent server did not
    // take: it stays to say so)
    if (!failed.length && !Object.values(out).some((x) => x.out?.replaced || x.out?.shareError)) emit('skills', { results: out, names: skillWords(out) })
  } finally { busy.value = '' }
}

function toggleTop(t) { const s = new Set(exclude.value); s.has(t) ? s.delete(t) : s.add(t); exclude.value = s }
function toggleOpen(g) { const s = new Set(open.value); s.has(g) ? s.delete(g) : s.add(g); open.value = s }

// keys of a sure shape in what would go up — looked for once a plan is within the limits (a folder over them is not read)
async function check() {
  if (checking.value || over.value.length) return
  const todo = plan.value.up.filter((u) => !checked.has(u.rel))
  if (!todo.length) return
  checking.value = true
  try {
    const found = await shapesIn(todo, props.rules, { signal: stopper.signal })
    for (const u of todo) checked.add(u.rel)
    if (found.length) hits.value = [...hits.value, ...found]
  } catch { return } finally { checking.value = false }
  check()
}
onMounted(check)
watch(() => over.value.length, (n) => { if (!n) check() })
watch(exclude, () => check())

async function go() {
  if (!canGo.value) return
  if (props.skill || skillOnly.value) return goSkills()
  if (way.value === 'pc') { emit('champion'); return }
  err.value = ''
  busy.value = 'upload'
  stopping.value = false
  stopper = new AbortController()
  let slug = props.folder?.slug || ''
  let made = null
  progress.value = { done: 0, total: plan.value.files }
  try {
    // (its type as kept or chosen: a work kit is made one from the start — server folders/knowledgeType.js settingsFor)
    if (isNew.value) { made = await F.create({ name: fname.value.trim(), description: description.value.trim(), ...(typing.value ? { type: kind.value === 'kit' ? 'kit' : 'knowledge' } : {}) }); slug = made.slug }
    // (the ones checked here are registered right after they go up: not asked about)
    if (pick.value.size) await F.skillOfferExpect(slug, [...pick.value]).catch(() => {})
    const label = isNew.value ? made.name : base.value || `${plan.value.files}개`
    const r = await sendPlan(plan.value, { label, signal: stopper.signal, stopAfter: () => stopping.value, limits: props.rules.limits,
      send: (batch, meta, signal) => F.uploadBatch(slug, batch, meta, signal), onProgress: (done, total) => { progress.value = { done, total } } })
    const skills = pick.value.size ? await registerFrom(slug) : null
    emit('done', { slug, folder: made, written: r.written, refused: r.refused, left: leftN.value, ...(skills ? { skills: skillWords(skills), skillErrors: Object.values(skills).filter((x) => !x.ok).map((x) => x.error) } : {}) })
  } catch (e) {
    // stopped, or failed part way: what went up stays and is said; nothing went up yet — said here
    const stopped = e.name === 'AbortError'
    const partial = stopped ? '그만뒀어요' : e.message
    if (made || e.written) emit('done', { slug, folder: made, written: e.written || 0, refused: e.refused || [], left: leftN.value, partial, stopped })
    else err.value = stopped ? '그만뒀어요 — 올라간 것은 없어요.' : e.message
  } finally { busy.value = '' }
}
// 「그만두기」 while uploading: the request on its way finishes (and is counted), no next one goes
function stop() { stopping.value = true }
function close() { if (busy.value) return stop(); emit('close') }
</script>

<template>
  <div class="veil" data-test="drop-sheet" :data-mode="mode" @click.self="!busy && close()">
    <div class="box glass" role="dialog" :aria-label="skill ? '스킬로 등록' : isNew ? '새 지식으로 올리기' : '폴더 올리기'">
      <header class="hd">
        <FIcon :name="skill ? 'kit' : 'upload'" :size="19" />
        <b class="ttl">{{ skill ? '스킬로 등록' : isNew ? '새 지식으로 올리기' : '폴더 올리기' }}<template v-if="base"> — <span data-no-i18n>{{ base }}</span></template></b>
        <span class="sp" />
        <button class="ic press" title="닫기" :disabled="!!busy" @click="close()"><Icon name="close" :size="16" /></button>
      </header>
      <div class="body scroll">
        <div class="sum">
          <div class="big" data-test="drop-total" :data-files="plan.files"><b>파일 {{ plan.files.toLocaleString() }}개</b><span>{{ fmtBytes(plan.bytes) }}</span></div>
          <small>{{ checking ? '열쇠 · 토큰처럼 생긴 글을 찾는 중…' : `자동으로 빠지는 것 ${leftN.toLocaleString()}개${exclude.size ? ` · 직접 뺀 것 ${exclude.size}개` : ''}` }}</small>
        </div>
        <p v-if="gitLine" class="note git" data-test="drop-git"><FIcon name="branch" :size="15" /> <span>{{ gitLine }}<button v-if="githubOf" type="button" class="ghb press" data-test="drop-github" @click="emit('github', githubOf)">GitHub 주소로 가져오기</button></span></p>
        <div v-if="over.length" class="over" data-test="drop-over" role="alert">
          <p v-for="l in overLines" :key="l"><Icon name="alert" :size="14" /> {{ l }}</p>
          <small v-if="plan.biggest.length">가장 큰 것: <template v-for="(t, i) in plan.biggest" :key="t.top">{{ i ? ', ' : '' }}<span data-no-i18n>{{ t.top }}</span> {{ fmtBytes(t.bytes) }} · 파일 {{ t.files.toLocaleString() }}개</template> — 아래 「올릴 것」에서 체크를 풀어 빼 주세요</small>
        </div>
        <p v-if="dest && !skill" class="fine dest" data-test="drop-dest">{{ dest }}</p>

        <!-- 유형: what it is by its structure, and the person's choice -->
        <template v-if="typing">
          <div class="sec">유형</div>
          <TypePick :model-value="kind" :judged="judged" :skill-name="topSkill?.name || base || fname" :files="plan.files" :disabled="!!busy" @update:model-value="pickKind" />
          <p v-if="topBlocked" class="fine warnc" data-test="drop-skill-fix">SKILL.md 를 고친 뒤 다시 놓거나, 지식으로 올릴 수 있어요</p>
        </template>

        <!-- 스킬: the SKILL.md files in what goes up -->
        <template v-if="skill || shownSkills.length">
          <div v-if="typing && kind === 'kit'" class="sec" data-test="drop-kit-skills">키트 안의 스킬 {{ shownSkills.length }}개 — 이 키트로 일할 때 쓰여요</div>
          <div v-else class="sec">스킬 <span v-if="shownSkills.length" class="cnt">{{ shownSkills.length }}</span></div>
          <div v-if="skill && !found.length" class="noskill" data-test="drop-skill-none" role="status">
            <p><b>SKILL.md 가 있어야 스킬이 돼요</b> — 이 폴더에는 SKILL.md 가 없어요. 스킬 폴더의 맨 위(또는 하위 폴더마다)에 front matter(name · description)가 있는 SKILL.md 를 두세요.</p>
            <button type="button" class="tb press" data-test="drop-skill-chat" @click="toChat">채팅으로 만들기</button>
          </div>
          <p v-else-if="!skill && skillOnly" class="fine" data-test="drop-skill-note">이 폴더 자체가 스킬이에요 — 「스킬로 등록」하면 스킬만 만들고, 지식은 따로 만들지 않아요</p>
          <p v-else-if="typing && kind === 'kit'" class="fine" data-test="drop-skill-note">체크한 스킬만 키트와 따로 스킬로 등록해요 — 올린 뒤에도 등록할지 묻지 않아요</p>
          <p v-else-if="!skill" class="fine" data-test="drop-skill-note">이 폴더에 스킬 {{ shownSkills.length }}개가 있어요 — 체크한 스킬은 올린 뒤 바로 등록해요{{ otherSkills ? ` · 체크하지 않은 ${otherSkills}개는 올린 뒤 등록할지 물어볼게요` : '' }}</p>
          <div v-for="s in shownSkills" :key="s.dir" class="skl" data-test="drop-skill" :data-dir="s.dir" :data-name="s.name">
            <label class="skt">
              <input type="checkbox" :checked="pick.has(s.dir)" :disabled="!!busy || !!results[s.dir]?.ok || (!!s.problem && s.problem !== 'bad_name')" data-test="drop-skill-check" @change="togglePick(s, $event.target.checked)" />
              <span class="skn"><b data-no-i18n>{{ skillName(s) || s.dir || '—' }}</b><small>스킬로 등록 · <span data-no-i18n>{{ s.dir ? `${s.dir}/` : '맨 위' }}</span> · 파일 {{ s.files }}개 · {{ fmtBytes(s.bytes) }}</small></span>
              <span v-if="results[s.dir]?.ok" class="skdone" data-test="drop-skill-done">{{ results[s.dir].out.replaced ? '변형으로 만듦' : results[s.dir].out.visibility === 'tenant' ? '등록 · 회사에 공유' : '등록함' }}</span>
            </label>
            <p v-if="s.description" class="skd" data-no-i18n>{{ s.description }}</p>
            <small v-if="s.scripts.length" class="skw" data-test="drop-skill-scripts">스크립트 · 실행 파일 {{ s.scripts.length }}개 — <span data-no-i18n>{{ s.scripts.slice(0, 4).join(', ') }}</span>{{ s.scripts.length > 4 ? ' …' : '' }} · 이 스킬을 쓰는 에이전트가 실행할 수 있어요</small>
            <small v-if="s.runs.length" class="skw" data-test="drop-skill-runs">자동으로 실행하는 설정(front matter) — <span data-no-i18n>{{ s.runs.join(', ') }}</span></small>
            <small v-if="s.problem" class="skb" data-test="drop-skill-problem" :data-problem="s.problem">{{ problemText(s.problem, rules.limits) }}</small>
            <div v-if="!results[s.dir]?.ok && (isTaken(s) || s.problem === 'bad_name')" class="sktk" data-test="drop-skill-taken">
              <small v-if="isTaken(s)">같은 이름의 스킬이 이미 있어요 — 덮어쓰지 않아요</small>
              <input v-model="skillNames[s.dir]" class="fld sm" maxlength="64" :placeholder="'다른 이름 (예: ' + (s.name || 'my-skill') + '-2)'" data-test="drop-skill-rename" @input="togglePick(s, !!String(skillNames[s.dir] || '').trim())" />
              <button v-if="results[s.dir]?.canReplace && (skill || skillOnly)" type="button" class="tb press" data-test="drop-skill-replace" :disabled="!!busy" @click="goSkills(s.dir)">새 내용으로 바꾸기(변형 → 반영)</button>
            </div>
            <small v-if="results[s.dir]?.error && results[s.dir]?.code !== 'name_taken'" class="skb" data-test="drop-skill-error">{{ results[s.dir].error }}</small>
            <small v-if="results[s.dir]?.out?.shareError" class="skb" data-test="drop-skill-share-error">{{ results[s.dir].out.shareError }}</small>
            <button v-if="results[s.dir]?.ok && results[s.dir].out.replaced" type="button" class="link" data-test="drop-skill-variation" @click="emit('close'); router.push(`/folders/${results[s.dir].out.slug}/v/${results[s.dir].out.variation}`)">변형에서 보고 반영하기 →</button>
            <SkillDeps v-if="pick.has(s.dir) && !results[s.dir]?.ok" :deps="deps[s.dir] || null" :checked="pickedNames" @check="pickByName" @away="emit('close')" />
          </div>
          <label v-if="shownSkills.length && pick.size" class="way share" :class="{ on: shareSkill }" data-test="drop-skill-share">
            <input v-model="shareSkill" type="checkbox" :disabled="!!busy" />
            <span><b>회사에 공유</b><small>체크하지 않으면 「내 스킬」(나와 내 에이전트만)로 등록해요. 체크하면 회사 모든 사람의 에이전트가 써요 — 변경 사항은 작성자와 담당자만 반영해요.</small></span>
          </label>
          <label v-if="shownSkills.length && pick.size && shareSkill" class="again" data-test="drop-skill-company-ok" :data-runs="runsPicked ? 'yes' : 'no'"><input v-model="companyOk" type="checkbox" :disabled="!!busy" /> {{ runsPicked ? '실행 설정이 회사 사람들의 PC에 적용된다는 점을 이해하고 등록해요' : '회사 사람들의 에이전트가 이 스킬을 사용하게 된다는 점을 확인했어요' }}</label>
        </template>

        <div class="sec">올릴 것</div>
        <div class="tops">
          <label v-for="t in shownTops" :key="t.top" class="top" :class="{ off: t.out }" data-test="drop-top" :data-top="t.top">
            <input type="checkbox" :checked="!t.out" :disabled="!!busy" @change="toggleTop(t.top)" />
            <span class="tn" data-no-i18n>{{ t.top }}</span>
            <small>{{ t.out ? '직접 뺀 것' : `파일 ${t.files.toLocaleString()}개 · ${fmtBytes(t.bytes)}` }}</small>
          </label>
          <small v-if="plan.tops.length > shownTops.length" class="more">외 {{ (plan.tops.length - shownTops.length).toLocaleString() }}개</small>
          <p v-if="!plan.tops.length" class="none">올릴 파일이 없어요.</p>
        </div>

        <template v-if="groups.length">
          <div class="sec">빠지는 것 <span class="cnt">{{ leftN.toLocaleString() }}</span></div>
          <div v-for="x in groups" :key="x.g" class="grp" data-test="drop-left" :data-group="x.g">
            <button class="gh press" @click="toggleOpen(x.g)">
              <span class="tw">{{ open.has(x.g) ? '▾' : '▸' }}</span><span class="gn">{{ x.label }}</span>
              <span class="cnt">{{ x.places.length ? `폴더 ${x.places.length}곳${x.files.length ? ` · 파일 ${x.files.length}개` : ''}` : x.files.length.toLocaleString() }}</span>
            </button>
            <div v-if="open.has(x.g)" class="samples">
              <div v-for="p in [...x.places, ...x.files].slice(0, 12)" :key="p" class="smp">
                <span class="sn" data-no-i18n>{{ p }}</span>
                <small v-if="shapeOf.get(p)">{{ shapeOf.get(p).line }}째 줄 · {{ reasonText(shapeOf.get(p).reason) }}</small>
              </div>
              <small v-if="x.n > 12" class="more">외 {{ (x.n - 12).toLocaleString() }}개</small>
            </div>
          </div>
          <p class="fine">비밀 파일 · 내 PC 에만 두는 설정 · 다시 만들 수 있는 것은 「내 PC 폴더 올리기」와 같은 규칙으로 빼요. 열쇠 값은 숨기고 몇 번째 줄에 있는지만 보여 드려요.</p>
        </template>
        <p v-if="scan.unreadable.length" class="fine warnc" data-test="drop-unreadable">읽지 못한 것 {{ scan.unreadable.length }}개 — 올리지 않아요</p>

        <template v-if="isNew && !skill && !skillOnly">
          <div class="sec">이름</div>
          <input v-model="fname" class="fld" maxlength="80" data-test="drop-name" placeholder="예: 11월 고객 세미나" :disabled="!!busy" />
          <input v-model="description" class="fld" maxlength="200" placeholder="설명(선택)" data-test="drop-description" :disabled="!!busy" />
          <!-- the desktop app with its folder bridge: once, or kept in step with this computer's folder (champion folders) -->
          <div v-if="pc === 'ready'" class="ways" role="radiogroup" data-test="drop-ways">
            <label class="way" :class="{ on: way === 'once' }" data-test="drop-way-once">
              <input v-model="way" type="radio" value="once" :disabled="!!busy" />
              <span><b>한 번 올리기</b><small>지금 있는 파일을 새 지식에 올려요. 내 PC 의 폴더와는 연결하지 않아요.</small></span>
            </label>
            <label class="way" :class="{ on: way === 'pc' }" data-test="drop-way-pc">
              <input v-model="way" type="radio" value="pc" :disabled="!!busy" />
              <span><b>내 PC 폴더로 공유(계속 맞춤)</b><small>이 PC 의 폴더를 연결해 두고, 바뀐 내용은 「지금 올리기」로 올려요. 시스템 창에서 이 폴더를 한 번 더 골라 주세요.</small></span>
            </label>
          </div>
          <p v-else-if="pc === 'old'" class="fine pcline" data-test="drop-pc-old"><FIcon name="pc" :size="14" /> 데스크톱 앱을 새 판으로 바꾸면 내 PC 폴더를 그대로 공유할 수 있어요</p>
          <p v-else-if="pc === 'unpaired'" class="fine pcline" data-test="drop-pc-unpaired"><FIcon name="pc" :size="14" /> 이 PC 를 이 서버에 연결하면 내 PC 폴더를 그대로 공유할 수 있어요</p>
        </template>
        <div v-if="err" class="bad" data-test="drop-error" role="alert">{{ err }}</div>
      </div>
      <footer class="ft">
        <small v-if="busy === 'skill'" data-test="drop-progress">스킬을 등록하는 중…</small>
        <small v-else-if="busy" data-test="drop-progress">올리는 중… {{ progress.done.toLocaleString() }} / {{ progress.total.toLocaleString() }}</small>
        <small v-else-if="skill || skillOnly">고른 스킬만 올라가요 — 내 PC의 폴더는 그대로예요</small>
        <small v-else-if="way === 'pc'">이어서 「내 PC 폴더 올리기」와 같은 미리 보기를 확인해요</small>
        <small v-else>한 번 올리고 끝나요 — 내 PC 의 폴더는 그대로예요</small>
        <span class="sp" />
        <button class="pill-btn" data-test="drop-cancel" :disabled="stopping && !!busy" @click="close()">{{ busy ? (stopping ? '그만두는 중…' : '그만두기') : '취소' }}</button>
        <button class="dark-btn" data-test="drop-go" :disabled="!canGo" @click="go">{{ busy === 'skill' ? '등록하는 중…' : busy ? '올리는 중…' : skill || skillOnly ? (pick.size > 1 ? `스킬 ${pick.size}개 등록` : '스킬로 등록') : way === 'pc' ? '시스템 창에서 고르기' : isNew ? '만들고 올리기' : '올리기' }}</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 47; background: rgba(20, 24, 32, .3); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.box { width: min(660px, 100%); max-height: calc(100vh - 48px); border-radius: 24px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .4s var(--spring) both; --regular-bg: var(--regular-solid-bg); }
.hd { display: flex; align-items: center; gap: 10px; height: 58px; padding: 0 14px 0 20px; border-bottom: 1px solid var(--hairline); font-size: 16px; flex: none; }
.ttl { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-weight: 500; }
.sp { flex: 1; }
.ic { width: 30px; height: 30px; border-radius: 15px; display: grid; place-items: center; background: var(--button-bg); flex: none; }
.body { padding: 12px 20px 16px; overflow-y: auto; min-height: 0; }
.sum { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 14px 16px; border-radius: 16px; background: var(--cell-bg); }
.big { display: flex; align-items: baseline; gap: 10px; } .big b { font-size: 22px; font-weight: 600; letter-spacing: -0.01em; } .big span { color: var(--text-secondary); font-size: 15px; }
.sum small { color: var(--text-secondary); font-size: 13px; }
.note { display: flex; align-items: flex-start; gap: 6px; margin: 10px 2px 0; font-size: 13px; line-height: 1.5; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.note.git { color: #2a78d6; } .note svg { flex: none; margin-top: 2px; }
.ghb { margin-left: 8px; padding: 1px 10px; border-radius: 10px; font-size: 12.5px; font-weight: 600; color: #fff; background: #2a78d6; }
.over { margin: 10px 0 0; padding: 10px 12px; border-radius: 14px; background: rgba(255 160 60 / .12); color: #b4530b; font-size: 13px; line-height: 1.5; }
.over p { display: flex; align-items: center; gap: 6px; margin: 0; font-weight: 500; }
.over small { display: block; margin-top: 4px; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.dest { margin-top: 10px; }
.sec { font-size: 12.5px; color: var(--text-tertiary); margin: 18px 2px 8px; display: flex; align-items: center; gap: 6px; }
.cnt { height: 20px; min-width: 20px; padding: 0 7px; border-radius: 10px; background: var(--button-bg); font-size: 11.5px; display: inline-grid; place-items: center; color: var(--text-secondary); white-space: nowrap; }
.tops { display: flex; flex-direction: column; border: 1px solid var(--hairline); border-radius: 14px; overflow: hidden; max-height: 280px; overflow-y: auto; }
.top { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 10px; padding: 9px 12px; font-size: 14px; border-bottom: 1px solid var(--hairline); cursor: pointer; }
.top:last-child { border-bottom: 0; }
.top.off .tn { color: var(--text-tertiary); text-decoration: line-through; }
.tn { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.top small { color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; }
.grp { border: 1px solid var(--hairline); border-radius: 12px; margin-bottom: 6px; overflow: hidden; }
.gh { width: 100%; display: flex; align-items: center; gap: 8px; padding: 9px 12px; font-size: 13.5px; text-align: left; }
.gn { flex: 1; min-width: 0; }
.tw { width: 14px; color: var(--text-tertiary); font-size: 12px; }
.samples { padding: 0 12px 8px 34px; display: flex; flex-direction: column; gap: 2px; }
.smp { display: flex; align-items: center; gap: 8px; min-height: 28px; font-size: 13px; flex-wrap: wrap; }
.sn { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--text-secondary); font-family: "SF Mono", Menlo, monospace; font-size: 12px; }
.smp small, .more { font-size: 12px; color: var(--text-tertiary); }
.more { padding: 6px 12px; }
.fld { width: 100%; height: 42px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); padding: 0 12px; font-size: 14px; outline: 0; margin-bottom: 8px; color: var(--text-primary); }
.fine { font-size: 12.5px; color: var(--text-secondary); line-height: 1.6; margin: 6px 2px 0; word-break: keep-all; overflow-wrap: anywhere; }
.fine.warnc { color: #c2570c; }
.pcline { display: flex; align-items: center; gap: 6px; }
.none { font-size: 13px; color: var(--text-secondary); padding: 10px 12px; margin: 0; }
.ways { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; }
.way { display: flex; align-items: flex-start; gap: 10px; padding: 10px 12px; border-radius: 14px; border: 1.5px solid var(--hairline); cursor: pointer; }
.way.on { border-color: #2a78d6; background: rgba(42, 120, 214, .07); }
.way input { margin-top: 3px; }
.way span { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.way b { font-size: 14px; font-weight: 600; } .way small { font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; word-break: keep-all; }
.bad { font-size: 13px; color: var(--color-error); margin: 10px 2px 0; overflow-wrap: anywhere; }
.skl { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 14px; border: 1px solid var(--hairline); margin-bottom: 6px; }
.skt { display: flex; align-items: center; gap: 10px; cursor: pointer; min-width: 0; }
.skn { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1; }
.skn b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.skn small { font-size: 12px; color: var(--text-secondary); overflow-wrap: anywhere; }
.skdone { font-size: 12px; padding: 2px 9px; border-radius: 9999px; background: rgba(40, 160, 90, .12); color: #1f8a4c; white-space: nowrap; }
.skd { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; overflow-wrap: anywhere; }
.skw { font-size: 12.5px; color: #b4530b; line-height: 1.5; overflow-wrap: anywhere; }
.skb { font-size: 12.5px; color: var(--color-error); overflow-wrap: anywhere; }
.sktk { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.sktk small { flex-basis: 100%; font-size: 12.5px; color: #b4530b; }
.fld.sm { height: 34px; margin: 0; flex: 1; min-width: 160px; font-size: 13.5px; }
.tb { height: 34px; padding: 0 12px; border-radius: 17px; background: var(--button-bg); font-size: 12.5px; white-space: nowrap; }
.link { align-self: flex-start; font-size: 13px; color: var(--color-info); }
.noskill { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; padding: 12px 14px; border-radius: 14px; background: rgba(255 160 60 / .1); }
.noskill p { margin: 0; font-size: 13px; line-height: 1.55; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.noskill b { color: var(--text-primary); }
.way.share { margin-top: 2px; }
.again { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; color: #c2410c; line-height: 1.5; margin: 6px 2px 0; cursor: pointer; }
.again input { margin-top: 3px; }
:root[data-theme="dark"] .again { color: #ffb870; }
.ft { display: flex; align-items: center; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--hairline); flex: none; }
.ft small { color: var(--text-secondary); font-size: 12.5px; min-width: 0; }
.ft > button { height: 42px; padding: 0 18px; white-space: nowrap; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
.dark-btn:disabled { opacity: .45; }
:root[data-theme="dark"] .over { color: #ffb870; }
:root[data-theme="dark"] .note.git { color: #8cc1ff; }
:root[data-theme="dark"] .way.on { border-color: #8cc1ff; background: rgba(140, 193, 255, .1); }
:root[data-theme="dark"] .fine.warnc { color: #ffb870; }
:root[data-theme="dark"] .skw, :root[data-theme="dark"] .sktk small { color: #ffb870; }
:root[data-theme="dark"] .skdone { color: #7fd8a3; }

@media (max-width: 760px) {
  .veil { padding: 0; place-items: end stretch; }
  .box { width: 100%; max-height: 92vh; border-radius: 22px 22px 0 0; }
  .body { padding: 10px 14px 14px; }
  .ft { flex-wrap: wrap; padding: 10px 14px calc(10px + env(safe-area-inset-bottom)); }
  .ft small { flex-basis: 100%; }
  .ft .sp { display: none; }
  .ft > button { flex: 1; }
  .top small { white-space: normal; text-align: right; }
}
</style>
