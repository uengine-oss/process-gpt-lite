<script setup>
// 함께 쓰는 작업 하나 (change team-shared-jobs, GET /team-jobs/shares/:id): 최근 결과, 그리고
//   받는 사람 — 구독(원하면 내 작업 하나를 멈추면서) · 받은 결과 열기 · 주기 변경 요청 · 구독 끊기(멈춰 둔 내 작업 다시 켜기)
//   제공자   — 주기 변경 요청에 답하기 · 확인하고 다시 공유 · 이름 · 설명 · 범위 고치기 · 공유 끝내기
// 구독 · 내 작업 멈춤 · 다시 켜기는 모두 여기서 본인이 고를 때만 일어난다. PC 는 옆 서랍, 휴대폰은 아래 시트.
import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import PersonAvatar from '../PersonAvatar.vue'
import { api } from '../../api.js'
import { useApp } from '../../stores/app.js'
import { safeMarkdown } from '../../safeMarkdown.js'
import { stamp } from '../context/activity/fmt.js'
import { cronText, cronOf, presets, weekdays } from './cron.js'
import { REACH, stateOf, n } from './words.js'

const props = defineProps({ jobId: { type: String, required: true } })
const emit = defineEmits(['close', 'changed'])
const app = useApp()
const router = useRouter()

const d = ref(null), err = ref(''), aerr = ref(''), note = ref(''), busy = ref(''), box = ref(null)
const panel = ref('')            // 펼친 것 하나: 'ask' · 'leave' · 'edit' · 'end'
const pause = ref('')            // 구독하면서 멈출 내 작업('' = 그대로 둔다)
const resumeMine = ref(true)     // 끊을 때 멈춰 둔 내 작업 다시 켜기(화면에 보이는 선택)
const wish = reactive({ id: 'daily', time: '09:00', day: 1 })
const draft = reactive({ title: '', about: '', reach: 'team' })

const url = (tail = '') => `/team-jobs/shares/${encodeURIComponent(props.jobId)}${tail}`
let seq = 0
async function load() {
  const my = ++seq
  try { const r = await api(url()); if (my === seq) { d.value = r; err.value = '' } }
  catch (e) { if (my === seq) { if (e.status === 404 || !d.value) d.value = null; err.value = e.message } }
}
// 누른 일 하나. 답이 작업 자세히면 그대로 쓰고, 아니면 다시 읽는다
async function act(name, fn, done = '') {
  if (busy.value) return false
  busy.value = name; aerr.value = ''; note.value = ''
  try {
    const r = await fn()
    if (r?.id === props.jobId) { seq++; d.value = r } else if (name !== 'end') await load()
    panel.value = ''; note.value = done
    emit('changed')
    return true
  } catch (e) {
    aerr.value = e.message
    // (그사이 바뀐 것: 지금 모습을 다시 읽어 보인다)
    if (e.status === 409 || e.status === 404) load()
    return false
  } finally { busy.value = '' }
}
const post = (path, body, method = 'POST') => api(path, { method, body })

const st = computed(() => (d.value ? stateOf(d.value) : null))
const likes = computed(() => (d.value?.my_tasks || []).filter((t) => t.like))
const rest = computed(() => (d.value?.my_tasks || []).filter((t) => !t.like))
const kept = computed(() => !!d.value?.subscribed?.paused_schedule)
const myAsk = computed(() => (d.value?.asks || []).find((a) => a.mine))
const preset = computed(() => presets.find((p) => p.id === wish.id))
const wishCron = computed(() => cronOf(wish.id, wish))
const canEdit = computed(() => !!draft.title.trim() && (draft.title.trim() !== d.value.title || draft.about.trim() !== (d.value.about || '') || draft.reach !== d.value.reach))

const subscribe = () => act('subscribe', () => post(url('/subscription'), pause.value ? { pauseSchedule: pause.value } : {}), '구독했어요. 다음 결과부터 홈과 채팅에 와요.')
const unsubscribe = () => {
  const back = kept.value && resumeMine.value
  return act('unsubscribe', () => post(url('/subscription'), { resumeMine: back }, 'DELETE'), back ? '구독을 끊고 내 작업을 다시 시작했어요.' : '구독을 끊었어요. 받은 결과는 남아 있어요.')
}
const ask = () => act('ask', () => post(url('/asks'), { cron: wishCron.value }), '공유한 사람에게 실행 주기 변경을 요청했어요.')
const decide = (a, accept) => act(`ask:${a.id}`, () => post(`/team-jobs/asks/${encodeURIComponent(a.id)}`, { accept }), accept ? '요청을 수락해 실행 주기를 바꿨어요.' : '요청을 거절했어요.')
const resume = () => act('resume', () => post(url('/resume'), {}), '공유를 다시 시작했어요.')
const save = () => act('edit', () => post(url(), { title: draft.title.trim(), about: draft.about.trim(), reach: draft.reach }, 'PATCH'), '저장했어요.')
const end = async () => { if (await act('end', () => post(url(), {}, 'DELETE'))) emit('close') }

function toggle(p) {
  panel.value = panel.value === p ? '' : p
  aerr.value = ''; note.value = ''
  if (p === 'edit' && d.value) Object.assign(draft, { title: d.value.title, about: d.value.about || '', reach: d.value.reach })
  if (p === 'leave') resumeMine.value = true
}
const go = (to) => router.push(to)
const md = (t) => safeMarkdown(t, { html: 'text' })

watch(() => props.jobId, () => { d.value = null; panel.value = ''; pause.value = ''; note.value = ''; aerr.value = ''; load() })
watch(() => app.teamJobsTick, () => { if (!busy.value) load() })
const from = typeof document !== 'undefined' ? document.activeElement : null
const onKey = (e) => { if (e.key === 'Escape') emit('close') }
onMounted(() => { load(); box.value?.focus({ preventScroll: true }); window.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); if (from?.isConnected) from.focus?.({ preventScroll: true }) })
</script>

<template>
  <Teleport to="body">
    <div class="veil" @click.self="emit('close')">
      <aside ref="box" class="dr scroll glass blur-in" role="dialog" aria-modal="true" aria-label="함께 쓰는 작업" tabindex="-1" data-testid="job-sheet" :data-job="jobId">
        <header>
          <div class="hd">
            <small>함께 쓰는 작업</small>
            <h2 v-if="d" data-no-i18n>{{ d.title }}</h2>
          </div>
          <button type="button" class="x press" aria-label="닫기" data-testid="job-close" @click="emit('close')"><Icon name="close" :size="18" /></button>
        </header>

        <template v-if="d">
          <div class="who">
            <PersonAvatar :id="d.provider.id" :name="d.provider.name" />
            <div>
              <b data-no-i18n>{{ d.provider.name }}<template v-if="d.provider.team"> · {{ d.provider.team }}</template></b>
              <small>{{ d.mine ? '내가 공유 중' : '공유한 사람' }}</small>
            </div>
          </div>
          <p v-if="d.about" class="t" data-no-i18n>{{ d.about }}</p>
          <div class="chips">
            <span v-if="d.cron" class="chip" data-testid="job-cron">{{ cronText(d.cron) }}</span>
            <span class="chip">{{ `구독자 ${n(d.give.subscribers)}명` }}</span>
            <span class="chip">{{ `${REACH[d.reach]}에 공유` }}</span>
            <span v-if="d.local" class="chip">로컬 에이전트</span>
            <span v-if="st" class="chip" :class="st.id" data-testid="job-state">{{ st.text }}</span>
          </div>
          <p v-if="d.next_run" class="dim">{{ `다음 실행 ${stamp(d.next_run)}` }}</p>

          <p v-if="note" class="ok" role="status" data-testid="job-note">{{ note }}</p>
          <p v-if="aerr" class="err" role="alert" data-testid="job-error">{{ aerr }}</p>

          <!-- 제공자 -->
          <template v-if="d.mine">
            <section v-if="d.state === 'held'" class="box warn" data-testid="held">
              <h3>확인이 필요해 공유를 일시정지했어요</h3>
              <p class="t">{{ d.reason === 'personal' ? '최근 실행에서 내 메일·일정 같은 개인 계정의 자료를 읽어 구독자에게 결과를 보내지 않았어요. 작업을 확인해 주세요.' : '공유한 뒤에 작업 내용이 바뀌었어요. 지금 내용으로 공유해도 되는지 확인해 주세요.' }}</p>
              <p v-if="busy === 'resume'" class="dim" role="status"><span class="shimmer-text">내 메일·일정 같은 개인 자료를 읽는 작업인지 확인하고 있어요.</span></p>
              <div class="acts"><button class="b main press" :disabled="!!busy" data-testid="resume-share" @click="resume">{{ busy === 'resume' ? '확인하는 중…' : '확인하고 다시 공유' }}</button></div>
            </section>
            <section v-for="a in d.asks" :key="a.id" class="box" data-testid="ask-row">
              <p class="t">{{ `${a.name}님이 실행 주기를 바꿔 달라고 요청했어요.` }}</p>
              <p class="t"><b>{{ cronText(a.cron) }}</b></p>
              <p v-if="d.cron" class="dim">{{ `현재 실행 주기: ${cronText(d.cron)}` }}</p>
              <p class="dim">수락하면 내 작업의 실행 주기가 바뀌고, 구독자 모두 새 주기로 결과를 받아요.</p>
              <div class="acts">
                <button class="b main press" :disabled="!!busy" data-testid="ask-accept" @click="decide(a, true)">수락</button>
                <button class="b press" :disabled="!!busy" data-testid="ask-decline" @click="decide(a, false)">거절</button>
              </div>
            </section>
            <section class="sec">
              <h3>구독자</h3>
              <div v-if="d.subscribers?.length" class="people" data-testid="job-subscribers">
                <span v-for="p in d.subscribers" :key="p.id" class="person"><PersonAvatar :id="p.id" :name="p.name" size="xs" /><span data-no-i18n>{{ p.name }}</span></span>
              </div>
              <p v-else class="dim">아직 구독한 사람이 없어요.</p>
            </section>
            <div class="acts">
              <button class="b press" :aria-expanded="panel === 'edit'" data-testid="edit-share" @click="toggle('edit')">공유 정보 고치기</button>
              <button class="b press" data-testid="open-schedule" @click="go({ path: '/settings/schedules', query: { open: d.schedule_id } })">내 작업 보기</button>
              <button class="b bad press" :aria-expanded="panel === 'end'" data-testid="end-share" @click="toggle('end')">공유 그만두기</button>
            </div>
            <form v-if="panel === 'edit'" class="box" data-testid="edit-form" @submit.prevent="save">
              <div class="seg" role="radiogroup" aria-label="공유 범위">
                <button v-for="(t, id) in REACH" :key="id" type="button" role="radio" :aria-checked="draft.reach === id" :class="{ on: draft.reach === id }" :data-reach="id" @click="draft.reach = id">{{ t }}</button>
              </div>
              <label class="fd"><span>작업 이름</span><input v-model="draft.title" maxlength="80" autocomplete="off" data-no-i18n data-testid="edit-title" /></label>
              <label class="fd"><span>한 줄 설명(선택)</span><input v-model="draft.about" maxlength="160" autocomplete="off" data-no-i18n data-testid="edit-about" /></label>
              <p class="dim">공개 범위를 좁히면 범위 밖에 있는 사람의 구독은 끝나요.</p>
              <div class="acts end">
                <button type="button" class="b press" @click="toggle('edit')">취소</button>
                <button type="submit" class="b main press" :disabled="!canEdit || !!busy" data-testid="edit-save">{{ busy === 'edit' ? '저장 중…' : '저장' }}</button>
              </div>
            </form>
            <section v-if="panel === 'end'" class="box" role="alertdialog" aria-label="공유 그만두기" data-testid="end-confirm">
              <p class="t"><b>공유를 그만둘까요? 되돌릴 수 없고, 다시 공유해도 구독은 새로 받아야 해요.</b></p>
              <p class="dim">{{ d.give.subscribers ? `구독자 ${n(d.give.subscribers)}명에게 더는 결과가 가지 않아요. 이미 받은 결과는 남고, 내 작업은 그대로 실행돼요.` : '팀 화면에서 사라져요. 내 작업은 그대로 실행돼요.' }}</p>
              <div class="acts end">
                <button class="b press" @click="toggle('end')">취소</button>
                <button class="b bad press" :disabled="!!busy" data-testid="end-yes" @click="end">끝내기</button>
              </div>
            </section>
          </template>

          <!-- 구독한 사람 -->
          <template v-else-if="d.subscribed">
            <p class="t" data-testid="job-subscribed"><b>구독 중</b> <span class="dim">{{ `${stamp(d.subscribed.since)}부터` }}</span></p>
            <p v-if="d.state === 'held'" class="dim">작업 내용이 바뀌어 공유한 사람의 확인이 필요해요. 확인할 때까지 새 결과가 오지 않아요.</p>
            <p v-else-if="d.paused" class="dim">공유한 사람이 작업을 일시정지했어요. 다시 시작할 때까지 새 결과가 오지 않아요.</p>
            <p v-if="myAsk" class="dim" data-testid="my-ask">{{ `요청한 실행 주기: ${cronText(myAsk.cron)}` }} · <span>공유한 사람의 답을 기다리고 있어요</span></p>
            <div class="acts">
              <button class="b main press" data-testid="open-results" @click="go(d.subscribed.url)">받은 결과 보기</button>
              <button class="b press" :aria-expanded="panel === 'ask'" data-testid="ask-interval" @click="toggle('ask')">실행 주기 변경 요청</button>
              <button class="b press" :aria-expanded="panel === 'leave'" data-testid="unsubscribe" @click="toggle('leave')">구독 끊기</button>
            </div>
            <form v-if="panel === 'ask'" class="box" data-testid="ask-form" @submit.prevent="ask">
              <label class="fd"><span>원하는 실행 주기</span>
                <select v-model="wish.id" data-testid="ask-preset"><option v-for="p in presets" :key="p.id" :value="p.id">{{ p.label }}</option></select>
              </label>
              <label v-if="preset.day" class="fd"><span>요일</span>
                <select v-model.number="wish.day" data-testid="ask-day"><option v-for="w in weekdays" :key="w.value" :value="w.value">{{ w.label }}</option></select>
              </label>
              <label v-if="preset.at" class="fd"><span>시각(한국 시간)</span><input v-model="wish.time" type="time" required data-testid="ask-time" /></label>
              <p v-if="wishCron" class="t" data-testid="ask-preview"><b>{{ cronText(wishCron) }}</b></p>
              <p v-if="wishCron && wishCron === d.cron" class="dim">현재와 같은 실행 주기예요. 다른 주기를 골라 주세요.</p>
              <p class="dim">공유한 사람이 수락하면 구독자 모두 새 주기로 결과를 받아요.</p>
              <div class="acts end">
                <button type="button" class="b press" @click="toggle('ask')">취소</button>
                <button type="submit" class="b main press" :disabled="!wishCron || wishCron === d.cron || !!busy" data-testid="ask-send">{{ busy === 'ask' ? '요청 중…' : '요청하기' }}</button>
              </div>
            </form>
            <section v-if="panel === 'leave'" class="box" role="alertdialog" aria-label="구독 끊기" data-testid="leave-confirm">
              <p class="t"><b>구독을 끊을까요?</b></p>
              <p class="dim">새 결과가 더는 오지 않아요. 받은 결과는 남아 있어요.</p>
              <label v-if="kept" class="ck"><input v-model="resumeMine" type="checkbox" data-testid="resume-mine" /><span>일시정지한 내 작업 다시 시작</span></label>
              <div class="acts end">
                <button class="b press" @click="toggle('leave')">취소</button>
                <button class="b bad press" :disabled="!!busy" data-testid="unsubscribe-yes" @click="unsubscribe">끊기</button>
              </div>
            </section>
          </template>

          <!-- 아직 구독하지 않은 사람 -->
          <section v-else class="box" data-testid="subscribe-box">
            <p v-if="d.state === 'held'" class="t">공유한 사람이 바뀐 내용을 확인해야 해요. 확인이 끝나면 구독할 수 있어요.</p>
            <template v-else>
              <p class="t">구독하면 다음 결과부터 내 홈과 채팅에도 와요.</p>
              <p v-if="d.paused" class="dim">지금은 공유한 사람이 작업을 일시정지해 두었어요. 구독은 할 수 있지만, 작업을 다시 시작해야 결과가 와요.</p>
              <label v-if="d.my_tasks?.length" class="fd"><span>일시정지할 내 작업(선택)</span>
                <select v-model="pause" data-testid="pause-mine">
                  <option value="">일시정지하지 않기</option>
                  <optgroup v-if="likes.length" label="비슷한 내 작업"><option v-for="t in likes" :key="t.id" :value="t.id" data-no-i18n>{{ t.name }} · {{ cronText(t.cron) }}</option></optgroup>
                  <optgroup v-if="rest.length" label="다른 내 작업"><option v-for="t in rest" :key="t.id" :value="t.id" data-no-i18n>{{ t.name }} · {{ cronText(t.cron) }}</option></optgroup>
                </select>
              </label>
              <p v-if="d.my_tasks?.length" class="dim">같은 일을 하는 내 작업이 있으면 함께 일시정지할 수 있어요. 구독을 끊을 때 다시 시작할 수 있어요.</p>
              <div class="acts end"><button class="b main press" :disabled="!!busy" data-testid="subscribe" @click="subscribe">{{ busy === 'subscribe' ? '구독하는 중…' : pause ? '구독하고 내 작업 일시정지' : '구독' }}</button></div>
            </template>
          </section>

          <section v-if="d.state === 'on'" class="sec" data-testid="job-results">
            <h3>최근 결과</h3>
            <details v-for="(r, i) in d.results" :key="r.id" class="res" :open="i === 0" data-testid="job-result">
              <summary>{{ stamp(r.at) }}</summary>
              <div class="md" data-no-i18n v-html="md(r.text)" />
            </details>
            <p v-if="!d.results?.length" class="dim">공유한 뒤로 아직 나온 결과가 없어요. 공유하기 전 결과는 여기에 보이지 않아요.</p>
          </section>
        </template>
        <p v-else-if="err" class="err" role="alert" data-testid="job-gone">{{ err }}</p>
        <p v-else class="dim">불러오는 중…</p>
      </aside>
    </div>
  </Teleport>
</template>

<style scoped src="./sheet.css"></style>
<style scoped src="../answerBody.css"></style>
<style scoped>
.who { display: flex; align-items: center; gap: 10px; }
.who > div { display: flex; flex-direction: column; min-width: 0; }
.who b { font-size: 15px; font-weight: 600; }
.who small { font-size: 12.5px; color: var(--text-secondary); }
.chips, .people { display: flex; flex-wrap: wrap; gap: 6px; }
.chip { font-size: 12.5px; padding: 3px 10px; border-radius: 10px; background: var(--field-bg); }
.chip:is(.held, .paused), .box.warn { background: color-mix(in srgb, var(--color-attention) 14%, transparent); }
.chip.failed { color: var(--color-error); }
.person { display: inline-flex; align-items: center; gap: 6px; font-size: 13.5px; padding: 3px 10px 3px 4px; border-radius: 13px; background: var(--field-bg); }
.sec { display: flex; flex-direction: column; gap: 8px; }
.ok { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--color-success); }
.ck { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; }
.ck input { width: 18px; height: 18px; margin: 0; accent-color: var(--color-info); flex: none; }
.res { border-radius: 14px; background: var(--field-bg); }
.res summary { padding: 10px 14px; font-size: 13px; color: var(--text-secondary); cursor: pointer; }
.res .md { padding: 0 14px 12px; font-size: 14.5px; line-height: 1.6; overflow-wrap: anywhere; }
</style>
