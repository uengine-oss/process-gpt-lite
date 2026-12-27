<script setup>
// 팀 보드 (change team-shared-jobs, GET /team-jobs?scope=): 위에는 함께 쓰는 작업을 누가 제공하는지와 그 기여, 아래에는 최근 결과물 카드가
// 가로로 늘어선다(좁은 화면에서는 옆으로 밀어 본다). 그 위에 내가 할 일 — 비슷한 작업 제안, 꺼져 있는 내 작업.
// 기여는 순위가 아니라 고마운 일의 기록이다: 이름 순서로 두고, 차례나 막대를 그리지 않는다.
import { ref, computed, watch, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import PersonAvatar from '../PersonAvatar.vue'
import ShareJobSheet from './ShareJobSheet.vue'
import { api } from '../../api.js'
import { useApp } from '../../stores/app.js'
import { ago } from '../context/activity/fmt.js'
import { cronText } from './cron.js'
import { stateOf, preview, n } from './words.js'

const props = defineProps({ scope: { type: String, default: 'team' } })
const emit = defineEmits(['open', 'loaded'])   // open: 작업 하나 자세히(id) · loaded: 읽은 보드(사람 카드의 「제공 N개」)
const app = useApp()
const router = useRouter()

const d = ref(null), err = ref(''), aerr = ref(''), busy = ref(''), how = ref(false), more = ref(false), sharing = ref('')
let seq = 0
async function load() {
  const my = ++seq
  try {
    const r = await api(`/team-jobs?scope=${encodeURIComponent(props.scope)}`)
    if (my !== seq) return
    d.value = r; err.value = ''
    emit('loaded', r)
  } catch (e) { if (my === seq) err.value = e.message }
}
defineExpose({ load })
onMounted(load)
watch(() => props.scope, load)
watch(() => app.teamJobsTick, load)

const jobs = computed(() => d.value?.jobs || [])
const givers = computed(() => [...(d.value?.givers || [])].sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko')))
const jobsOf = (g) => jobs.value.filter((j) => j.provider.id === g.id)
// (제안은 하나만 먼저 보인다 — 결과물 카드가 아래로 밀리지 않게)
const offers = computed(() => (more.value ? d.value.offers : (d.value?.offers || []).slice(0, 1)))
const empty = computed(() => !!d.value && !jobs.value.length && !d.value.offers.length && !d.value.waiting.length)
// 꺼져 있는 내 작업을 켜면 끝나는 구독이 아직 살아 있나(제공자가 멈췄거나 확인하는 중)
const stillSubscribed = (w) => jobs.value.some((j) => j.id === w.share_id && j.subscribed)

async function act(name, fn) {
  if (busy.value) return
  busy.value = name; aerr.value = ''
  try { await fn(); await load() } catch (e) { aerr.value = e.message } finally { busy.value = '' }
}
const dismiss = (o) => act(`offer:${o.id}`, () => api(`/team-jobs/offers/${encodeURIComponent(o.id)}`, { method: 'DELETE' }))
const turnOn = (w) => act(`wait:${w.schedule_id}`, () => api(`/team-jobs/shares/${encodeURIComponent(w.share_id)}/resume-mine`, { method: 'POST', body: {} }))
const toSchedules = () => router.push('/settings/schedules')
</script>

<template>
  <section v-if="d?.in_org" class="tb glass" aria-label="함께 쓰는 작업" data-testid="team-board" :data-scope="scope">
    <header>
      <h2>함께 쓰는 작업</h2>
      <span class="sp" />
      <button v-if="!empty" class="b press" data-testid="share-mine" @click="toSchedules">내 정기 작업 공유하기</button>
    </header>

    <div v-for="w in d.waiting" :key="w.schedule_id" class="ask" data-testid="waiting">
      <div class="tx">
        <b data-no-i18n>{{ w.name }}</b>
        <small>{{ stillSubscribed(w) ? '구독한 작업이 일시정지돼 지금은 결과가 오지 않아요. 일시정지해 둔 내 작업을 다시 시작해도 구독은 유지돼요.' : '구독한 작업의 공유가 끝났어요. 일시정지해 둔 내 작업은 자동으로 시작되지 않아요. 직접 다시 시작해 주세요.' }}</small>
      </div>
      <button class="b main press" :disabled="!!busy" data-testid="waiting-resume" @click="turnOn(w)">{{ busy === `wait:${w.schedule_id}` ? '다시 시작하는 중…' : '내 작업 다시 시작' }}</button>
    </div>

    <div v-for="o in offers" :key="o.id" class="ask" data-testid="offer" :data-kind="o.kind">
      <div class="tx">
        <b>내 작업과 같은 일을 하는 팀원이 있어요</b>
        <small>내 작업: <span data-no-i18n>{{ o.schedule?.name }}</span></small>
        <small v-if="o.other"><span data-no-i18n>{{ o.other.name }}: {{ o.other.title }}</span><template v-if="o.other.cron"> · {{ cronText(o.other.cron) }}</template></small>
        <small v-if="o.kind === 'share'" class="q">팀원도 결과를 받아 볼 수 있게 내 작업을 공유할까요?</small>
      </div>
      <div class="acts">
        <button v-if="o.kind === 'subscribe'" class="b main press" data-testid="offer-subscribe" @click="emit('open', o.share)">구독하기</button>
        <button v-else class="b main press" data-testid="offer-share" @click="sharing = o.schedule.id">공유하기</button>
        <button class="b press" :disabled="!!busy" data-testid="offer-dismiss" @click="dismiss(o)">다시 묻지 않기</button>
      </div>
    </div>
    <button v-if="d.offers.length > offers.length" class="lk" data-testid="offers-more" @click="more = true">{{ `제안 ${d.offers.length - offers.length}개 더 보기` }}</button>
    <p v-if="aerr" class="err" role="alert">{{ aerr }}</p>

    <div v-if="empty" class="empty" data-testid="board-empty">
      <p>팀원이 공유한 정기 작업의 결과가 여기에 모여요. 구독하면 내 홈과 채팅에서도 받아 볼 수 있어요.</p>
      <button class="b main press" data-testid="share-mine" @click="toSchedules">내 정기 작업 공유하기</button>
    </div>
    <p v-else-if="!jobs.length" class="dim">선택한 범위에는 아직 공유한 작업이 없어요. 다른 범위를 선택해 보세요.</p>

    <template v-if="jobs.length">
      <div class="givers row" data-testid="givers" tabindex="0" role="group" aria-label="공유한 사람">
        <div v-for="g in givers" :key="g.id" class="give" data-testid="give" :data-user="g.id">
          <div class="who">
            <PersonAvatar :id="g.id" :name="g.name" size="sm" />
            <b data-no-i18n>{{ g.name }}</b><small v-if="g.team" data-no-i18n>{{ g.team }}</small>
          </div>
          <div class="ts"><button v-for="j in jobsOf(g)" :key="j.id" class="tt press" data-no-i18n @click="emit('open', j.id)">{{ j.title }}</button></div>
          <dl>
            <div><dt>구독자</dt><dd>{{ `${n(g.subscribers)}명` }}</dd></div>
            <div><dt>대신 실행한 횟수</dt><dd data-testid="give-saved">{{ `${n(g.saved_runs)}회` }}</dd></div>
            <div><dt>아낀 크레딧(추정)</dt><dd data-testid="give-credits">{{ g.saved_runs && g.unmeasured === g.saved_runs ? '–' : n(g.saved_credits) }}</dd></div>
          </dl>
          <small v-if="g.unmeasured" class="un" data-testid="give-unmeasured">{{ `${n(g.unmeasured)}회는 비용을 아직 알 수 없어 아낀 크레딧에서 뺐어요.` }}</small>
        </div>
      </div>
      <button class="lk" :aria-expanded="how" data-testid="give-how" @click="how = !how">계산 방법</button>
      <div v-if="how" class="how" data-testid="give-how-text">
        <p>구독하면서 자기 작업을 일시정지한 사람만 세요. 그 작업을 멈추지 않았다면 실행됐을 때마다 대신 실행한 횟수를 1회씩 더해요.</p>
        <p>아낀 크레딧은 대신 실행한 횟수에 공유한 사람이 작업을 한 번 실행하는 데 쓴 크레딧을 곱해 추정해요.</p>
        <p>자기 작업을 일시정지하지 않고 구독만 한 사람은 세지 않아요.</p>
      </div>

      <h3>최근 결과</h3>
      <div class="cards row" data-testid="job-cards" tabindex="0" role="group" aria-label="최근 결과">
        <button v-for="j in jobs" :key="j.id" class="card press" data-testid="job-card" :data-job="j.id" @click="emit('open', j.id)">
          <span class="top"><b data-no-i18n>{{ j.title }}</b><i v-if="j.subscribed" class="tag on" data-testid="card-subscribed">구독 중</i><i v-else-if="j.mine" class="tag">내가 공유 중</i><i v-else-if="j.state === 'on'" class="tag go">구독</i></span>
          <span class="by"><PersonAvatar :id="j.provider.id" :name="j.provider.name" size="xs" /><span data-no-i18n>{{ j.provider.name }}<template v-if="j.provider.team"> · {{ j.provider.team }}</template></span><i v-if="j.local" class="tag">로컬 에이전트</i></span>
          <span v-if="j.last" class="pv" data-no-i18n>{{ preview(j.last.text) }}</span>
          <span v-else class="pv none">공유한 뒤 아직 실행되지 않아 결과가 없어요.</span>
          <span class="ft">
            <span v-if="j.cron">{{ cronText(j.cron) }}</span>
            <span v-if="j.last">{{ ago(j.last.at) }}</span>
            <span>{{ `구독자 ${n(j.give.subscribers)}명` }}</span>
          </span>
          <span v-if="stateOf(j) || (j.mine && j.asks.length)" class="sts">
            <i v-if="stateOf(j)" class="tag st" :class="stateOf(j).id" data-testid="card-state">{{ stateOf(j).text }}</i>
            <i v-if="j.mine && j.asks.length" class="tag st held" data-testid="card-asks">{{ `주기 요청 ${n(j.asks.length)}건 대기` }}</i>
          </span>
        </button>
      </div>
    </template>
    <p v-if="err" class="err" role="alert">{{ err }}</p>
    <ShareJobSheet v-if="sharing" :key="sharing" :schedule-id="sharing" @close="sharing = ''" @shared="load" />
  </section>
  <p v-else-if="err" class="tb glass err" role="alert" data-testid="board-error">{{ err }}</p>
</template>

<style scoped>
.tb { border-radius: 22px; padding: 14px 16px 16px; margin: 0 0 16px; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
h2 { margin: 0; font-size: 17px; font-weight: 600; letter-spacing: -0.01em; }
h3 { margin: 2px 0 0; font-size: 13.5px; font-weight: 600; color: var(--text-secondary); }
.sp { flex: 1; }
.b { min-height: 34px; padding: 0 14px; border-radius: 17px; font-size: 13.5px; font-weight: 500; background: var(--button-bg); white-space: nowrap; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .45; cursor: default; }
.ask { display: flex; align-items: center; gap: 10px 14px; flex-wrap: wrap; padding: 11px 14px; border-radius: 16px; background: color-mix(in srgb, var(--color-info) 12%, transparent); }
.tx { flex: 1 1 240px; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.tx b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.tx small { font-size: 13px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
.tx .q { color: var(--text-primary); }
.acts { display: flex; flex-wrap: wrap; gap: 8px; }
.empty { display: flex; flex-direction: column; align-items: flex-start; gap: 10px; }
.empty p { margin: 0; font-size: 14px; line-height: 1.55; color: var(--text-secondary); }
.dim { margin: 0; font-size: 13.5px; color: var(--text-secondary); }
.err { margin: 0; font-size: 13.5px; color: var(--color-error); }
.tb.err { margin: 0 0 16px; }

/* 가로로 늘어서는 줄: 넘치면 옆으로 민다(PC 는 얇은 막대가 보인다) */
.row { display: flex; gap: 10px; min-width: 0; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; padding-bottom: 4px; }
.row > * { flex: none; }
.give { width: min(300px, 80vw); display: flex; flex-direction: column; gap: 8px; padding: 11px 13px; border-radius: 16px; background: var(--cell-bg); }
.who { display: flex; align-items: center; gap: 7px; min-width: 0; }
.who b { font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.who small { font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ts { display: flex; flex-wrap: wrap; gap: 5px; max-height: 60px; overflow-y: auto; scrollbar-width: thin; }
.tt { max-width: 100%; font-size: 13px; line-height: 1.4; padding: 3px 10px; border-radius: 10px; background: var(--field-bg); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
dl { margin: auto 0 0; display: flex; flex-wrap: wrap; gap: 4px 14px; }
dl div { display: flex; flex-direction: column; }
dt { font-size: 12px; color: var(--text-secondary); }
dd { margin: 0; font-size: 14px; font-weight: 600; }
.un { font-size: 12px; color: var(--text-secondary); }
.lk { align-self: flex-start; font-size: 13px; color: var(--link); text-decoration: underline; text-underline-offset: 3px; }
.how { padding: 11px 14px; border-radius: 14px; background: var(--field-bg); display: flex; flex-direction: column; gap: 4px; }
.how p { margin: 0; font-size: 13.5px; line-height: 1.55; }

.card { width: min(272px, 78vw); min-height: 178px; text-align: left; display: flex; flex-direction: column; gap: 8px; padding: 13px 14px; border-radius: 18px; background: var(--cell-bg); }
.card:hover { background: var(--button-bg); }
.top { display: flex; align-items: flex-start; gap: 8px; }
.top b { flex: 1; min-width: 0; font-size: 15px; font-weight: 600; line-height: 1.35; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.by { display: flex; align-items: center; gap: 6px; min-width: 0; font-size: 12.5px; color: var(--text-secondary); }
.by > span:nth-child(2) { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pv { font-size: 13.5px; line-height: 1.5; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.pv.none { color: var(--text-secondary); }
.ft { margin-top: auto; display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 12.5px; color: var(--text-secondary); }
.sts { display: flex; flex-wrap: wrap; gap: 5px; }
.tag { font-style: normal; font-size: 11.5px; line-height: 1.5; padding: 2px 8px; border-radius: 9px; background: var(--field-bg); color: var(--text-secondary); flex: none; white-space: nowrap; }
.tag.on { background: color-mix(in srgb, var(--color-success) 18%, transparent); color: var(--color-success); }
.tag.go { background: var(--ink); color: var(--ink-inverse); }
.tag:is(.held, .paused) { background: color-mix(in srgb, var(--color-attention) 14%, transparent); color: var(--text-primary); }
.tag.failed { color: var(--color-error); }
:is(.b, .tt, .lk, .card, .row):focus-visible { outline: 2px solid var(--color-info); outline-offset: 2px; }
@media (max-width: 760px) { .tb { padding: 13px 13px 14px; } }
</style>
