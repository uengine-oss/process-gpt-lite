<script setup>
// 설정 › 스킬 › 배운 방식 (change learn-from-raised-model, spec learned-ways — server routes/learned.js): the ways this person kept, how often
// each was used and did it, what a run cost with the higher model and since, its text and versions, and rest · turn on · remove · restore.
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'

const emit = defineEmits(['names'])
const route = useRoute()
const T = (ko, en) => (isEnglish ? en : ko)
const ENOUGH = 5 // fewer than this known runs: only the counts, no before and after
const data = ref(null)
const open = ref('')
const text = ref(null)
const seen = ref(0) // the version whose text is shown
const busy = ref(false)
const err = ref('')
const removed = ref(false)
const ways = computed(() => data.value?.ways || [])
const live = computed(() => ways.value.filter((w) => !w.removed))
const away = computed(() => ways.value.filter((w) => w.removed))
const usd = (v) => (v == null ? T('모름', 'unknown') : `$${v < 0.01 ? v.toFixed(4) : v.toFixed(2)}`)
const known = (w) => w.did + w.missed
const counts = (w) => (w.used ? [T(`${w.used}번 씀`, `used ${w.used}×`), T(`해냄 ${w.did}`, `done ${w.did}`), T(`못 함 ${w.missed}`, `missed ${w.missed}`), w.unknown ? T(`모름 ${w.unknown}`, `unknown ${w.unknown}`) : '', w.watching ? T(`하루 지켜보는 중 ${w.watching}`, `being watched ${w.watching}`) : ''].filter(Boolean).join(' · ') : T('아직 쓰지 않았어요', 'Not used yet'))
const status = (w) => (w.shared ? T('회사에 공유함', 'Shared with the company') : w.paused ? T('쉬는 중', 'Resting') : '')

async function load() {
  try { data.value = await api('/learned/ways') } catch { data.value = null }
  emit('names', ways.value.map((w) => w.skill))
}
async function show(w, v = null) {
  err.value = ''
  if (!v && open.value === w.skill) { open.value = ''; return }
  open.value = w.skill; seen.value = v || w.version; text.value = null
  try { text.value = await api(`/learned/ways/${encodeURIComponent(w.skill)}${v ? `?v=${v}` : ''}`) } catch (e) { err.value = e.message }
}
async function act(w, what, v = null) {
  if (busy.value) return
  busy.value = true; err.value = ''
  try {
    await api(`/learned/ways/${encodeURIComponent(w.skill)}`, { method: 'POST', body: { do: what, ...(v ? { v } : {}) } })
    await load()
    if (what === 'version') { open.value = ''; await show(ways.value.find((x) => x.skill === w.skill)) }
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function follow() {
  const w = ways.value.find((x) => x.skill === route.query.way)
  if (!w) return
  if (w.removed) removed.value = true
  if (open.value !== w.skill) show(w)
  await nextTick()
  document.querySelector(`[data-way="${CSS.escape(w.skill)}"]`)?.scrollIntoView({ block: 'center' })
}
onMounted(async () => { await load(); follow() })
watch(() => route.query.way, follow)
</script>

<template>
  <section v-if="ways.length" class="ways" data-no-i18n data-testid="learned-ways">
    <h3>{{ T('배운 방식', 'Learned ways') }} <small>{{ live.length }}</small></h3>
    <p class="cap">{{ T(`높은 모델이 해낸 일에서 적어 둔 순서예요. 나만 써요. 아래 횟수는 지난 ${data.days}일이에요.`, `Steps kept from work a higher model finished. Only you use them. Counts are for the last ${data.days} days.`) }}</p>
    <p v-if="!data.on" class="cap" data-testid="ways-off">{{ T('회사에서 배우기를 꺼 두어 지금은 쓰지 않아요.', 'Your company has turned learning off, so they are not used now.') }}</p>
    <div class="list glass">
      <article v-for="w in [...live, ...(removed ? away : [])]" :key="w.skill" :data-way="w.skill" :data-paused="w.paused" :data-removed="w.removed" data-testid="way">
        <button class="top press" :aria-expanded="open === w.skill" @click="show(w)">
          <span class="main"><b>{{ w.skill }}<i v-if="w.removed" class="tag">{{ T('거둠', 'Removed') }}</i><i v-else-if="status(w)" class="tag" data-testid="way-status">{{ status(w) }}</i></b><small>{{ w.description }}</small><small class="n" data-testid="way-counts">{{ counts(w) }}</small></span>
          <Icon name="chevron" :size="16" :class="{ down: open === w.skill }" />
        </button>
        <div v-if="open === w.skill" class="body" data-testid="way-body">
          <div class="effect" data-testid="way-effect">
            <template v-if="known(w) >= ENOUGH">
              <p><b>{{ T(`결과를 아는 ${known(w)}번 가운데 ${w.did}번 해냈어요`, `Done in ${w.did} of ${known(w)} runs with a known result`) }}</b></p>
              <dl><div><dt>{{ T('배우기 전 · 높은 모델 1번', 'Before · one run, higher model') }}</dt><dd>{{ usd(w.before) }}</dd></div><div><dt>{{ T('배운 뒤 · 1번 평균', 'Since · average run') }}</dt><dd>{{ usd(w.after) }}</dd></div></dl>
              <p class="fine">{{ T('배우기 전 비용은 배운 그 한 번의 비용이에요. 그 앞에서 평소 모델이 쓴 비용은 빠져 있어, 아낀 비용은 실제보다 적게 보일 수 있어요. 일마다 크기도 달라요.', 'The cost before is of the one run it was learned from. What the usual model spent before it is left out, so the saving may look smaller than it is. Jobs differ in size, too.') }}</p>
            </template>
            <p v-else class="fine">{{ T(`결과를 아는 일이 ${ENOUGH}번이 되면 앞뒤를 견줘 보여 드려요. 지금은 ${known(w)}번이에요.`, `Before and after are compared once ${ENOUGH} results are known. Now: ${known(w)}.`) }}</p>
          </div>
          <div v-if="w.versions.length > 1" class="vers" role="group" :aria-label="T('판', 'Versions')">
            <button v-for="v in w.versions" :key="v.v" class="chip press" :aria-pressed="seen === v.v" :data-testid="`way-v${v.v}`" @click="show(w, v.v)">{{ T(`${v.v}판`, `v${v.v}`) }}{{ v.v === w.version ? T(' · 쓰는 중', ' · in use') : '' }}</button>
          </div>
          <pre v-if="text" data-testid="way-text">{{ text.body }}</pre>
          <div v-if="!w.shared" class="acts">
            <template v-if="w.removed"><button class="act main press" :disabled="busy" data-testid="way-restore" @click="act(w, 'restore')">{{ T('되살리기', 'Restore') }}</button></template>
            <template v-else>
              <button v-if="seen !== w.version" class="act main press" :disabled="busy" data-testid="way-use" @click="act(w, 'version', seen)">{{ T(`${seen}판으로 되돌리기`, `Go back to v${seen}`) }}</button>
              <button v-if="w.paused" class="act main press" :disabled="busy" data-testid="way-resume" @click="act(w, 'resume')">{{ T('다시 켜기', 'Turn on') }}</button>
              <button v-else class="act press" :disabled="busy" data-testid="way-rest" @click="act(w, 'rest')">{{ T('쉬게 하기', 'Let it rest') }}</button>
              <button class="act press" :disabled="busy" data-testid="way-remove" @click="act(w, 'remove')">{{ T('거두기', 'Remove') }}</button>
            </template>
          </div>
          <p v-if="err" class="err" role="alert">{{ err }}</p>
        </div>
      </article>
      <p v-if="!live.length && !removed" class="none">{{ T('쓰는 방식이 없어요.', 'No ways in use.') }}</p>
    </div>
    <button v-if="away.length" class="more press" :aria-expanded="removed" data-testid="ways-removed" @click="removed = !removed">{{ removed ? T('거둔 방식 접기', 'Hide removed') : T(`거둔 방식 ${away.length}개 보기`, `Show ${away.length} removed`) }}</button>
  </section>
</template>

<style scoped>
.ways { margin: 0 0 24px; word-break: keep-all; overflow-wrap: anywhere; }
h3 { margin: 0 0 4px; font-size: 17px; font-weight: 600; } h3 small { font-weight: 400; color: var(--text-secondary); }
.cap { margin: 0 0 10px; font-size: 14px; line-height: 1.5; color: var(--text-secondary); }
.list { border-radius: 24px; padding: 4px 22px; }
article { border-bottom: 1px solid var(--hairline); } article:last-child { border-bottom: 0; }
article[data-removed="true"] .main, article[data-paused="true"] .main { opacity: .75; }
.top { width: 100%; min-height: 44px; padding: 16px 0; display: flex; align-items: center; gap: 14px; text-align: left; color: inherit; }
.main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.main b { font-size: 16px; font-weight: 450; } .main small { font-size: 14px; line-height: 1.45; color: var(--text-secondary); }
.tag { display: inline-block; margin-left: 8px; padding: 1px 8px; border-radius: 99px; background: var(--field-bg); font-size: 12px; font-style: normal; color: var(--text-primary); }
.down { rotate: 90deg; }
.body { padding: 0 0 18px; font-size: 14px; line-height: 1.5; } .body p { margin: 0; }
.effect dl { margin: 8px 0; display: flex; flex-wrap: wrap; gap: 8px; }
.effect dl div { flex: 1 1 180px; padding: 10px 14px; border-radius: 14px; background: var(--cell-bg); }
dt { font-size: 12.5px; color: var(--text-secondary); } dd { margin: 0; font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
.fine { font-size: 13px; color: var(--text-secondary); }
.vers { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.chip { min-height: 44px; padding: 0 16px; border-radius: 22px; background: var(--field-bg); color: var(--text-primary); font-size: 13.5px; } .chip[aria-pressed="true"] { box-shadow: inset 0 0 0 2px var(--ink); }
pre { margin: 12px 0 0; padding: 14px; max-height: 320px; overflow: auto; border-radius: 14px; background: var(--cell-bg); font: inherit; font-size: 13.5px; white-space: pre-wrap; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.act { min-height: 44px; padding: 8px 16px; border-radius: 22px; font-size: 14px; color: var(--text-primary); background: var(--button-bg); border: 1px solid var(--hairline); }
.act.main { background: var(--ink); color: var(--ink-inverse); border-color: transparent; } .act:disabled { opacity: .45; }
.more { min-height: 44px; padding: 0 4px; font-size: 14px; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.none { padding: 16px 0; margin: 0; color: var(--text-secondary); } .err { color: var(--color-error); margin-top: 8px !important; }
button:focus-visible { outline: 2px solid var(--color-info); outline-offset: 1px; }
@media (max-width: 480px) { .list { padding: 4px 16px; } }
</style>
