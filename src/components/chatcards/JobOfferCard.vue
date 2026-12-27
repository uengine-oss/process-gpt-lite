<script setup>
// 비슷한 작업의 제안 (change team-shared-jobs, server lib/teamJobs/offers.js): 내 정기 작업과 같은 일을 하는 팀원이 있을 때 그 작업의 대화에
// 놓이는 카드. 메시지에는 제안의 id 만 있고, 상대의 이름 · 제목은 카드가 보일 때 지금 권한으로 읽는다(GET /team-jobs/offers/:id).
//   share — 내 것을 공유할까요?   subscribe — 상대가 이미 제공한다: 구독하러 간다(구독은 팀 화면의 그 작업에서 누른다)
// 끝난 제안(done · dismissed · gone)은 한 줄만 남기고 상대를 말하지 않는다.
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import ShareJobSheet from '../teamjobs/ShareJobSheet.vue'
import { cronText } from '../teamjobs/cron.js'
import { api } from '../../api.js'
import { useApp } from '../../stores/app.js'

const props = defineProps({ msg: Object })
const app = useApp()
const router = useRouter()
const o = ref(null), err = ref(''), busy = ref(false), sharing = ref(false)
const url = computed(() => `/team-jobs/offers/${encodeURIComponent(props.msg.content?.offer || '')}`)
// (상대를 읽지 못했으면 열린 제안으로 그리지 않는다)
const state = computed(() => (!o.value ? '' : o.value.state === 'shown' && !o.value.other ? 'gone' : o.value.state))
const over = computed(() => ({ done: '이미 공유하거나 구독한 제안이에요.', dismissed: '이 제안은 다시 묻지 않을게요.' }[state.value] || '더는 볼 수 없는 제안이에요.'))

let seq = 0
async function load() {
  const my = ++seq
  err.value = ''
  try {
    const r = await api(url.value)
    if (my === seq) o.value = r
  } catch (e) {
    if (my !== seq) return
    // (읽지 못한 동안에는 전에 읽은 상대도 보이지 않는다)
    o.value = e.status === 404 ? { state: 'gone' } : null
    err.value = e.status === 404 ? '' : e.message
  }
}
onMounted(load)
// 나누는 작업이 바뀌면(공유 · 구독 · 끝남) 아직 열려 있는 제안만 다시 읽는다
watch(() => app.teamJobsTick, () => { if (!o.value || state.value === 'shown') load() })

async function dismiss() {
  busy.value = true; err.value = ''
  try { const r = await api(url.value, { method: 'DELETE' }); seq++; o.value = r } catch (e) { err.value = e.message } finally { busy.value = false }
}
const toJob = () => router.push({ path: '/team-activity', query: { job: o.value.share } })
</script>

<template>
  <div class="jo" data-testid="job-offer" :data-kind="o?.kind" :data-state="state || (err ? 'error' : 'loading')">
    <span class="badge">비슷한 작업</span>
    <p v-if="!o && !err" class="dim">불러오는 중…</p>
    <template v-else-if="state === 'shown'">
      <p v-if="o.kind === 'subscribe'" class="txt">{{ `${o.other.name}님이 같은 일을 하는 정기 작업을 공유하고 있어요. 구독하면 결과를 받아 볼 수 있어요.` }}</p>
      <p v-else class="txt">내 작업과 같은 일을 하는 팀원이 있어요. 팀원도 결과를 받아 볼 수 있게 내 작업을 공유할까요?</p>
      <div class="box">
        <small v-if="o.schedule">내 작업: <span data-no-i18n>{{ o.schedule.name }}</span></small>
        <b data-no-i18n>{{ o.kind === 'subscribe' ? o.other.title : `${o.other.name}: ${o.other.title}` }}</b>
        <small v-if="o.other.cron" data-no-i18n>{{ cronText(o.other.cron) }}</small>
      </div>
      <div class="btns">
        <button v-if="o.kind === 'subscribe'" class="pill yes press" :disabled="busy" data-testid="job-offer-subscribe" @click="toJob">구독하기</button>
        <button v-else class="pill yes press" :disabled="busy" data-testid="job-offer-share" @click="sharing = true">공유하기</button>
        <button class="pill press" :disabled="busy" data-testid="job-offer-dismiss" @click="dismiss">다시 묻지 않기</button>
      </div>
    </template>
    <p v-else-if="o" class="dim" data-testid="job-offer-over">{{ over }}</p>
    <p v-if="err" class="err" role="alert" data-testid="job-offer-error">{{ err }}</p>
    <div v-if="err && !o" class="btns"><button class="pill press" data-testid="job-offer-retry" @click="load">다시 시도</button></div>
    <ShareJobSheet v-if="sharing && o?.schedule" :schedule-id="String(o.schedule.id)" @close="sharing = false" @shared="load" />
  </div>
</template>

<style scoped>
.jo { word-break: keep-all; overflow-wrap: anywhere; width: 424px; max-width: 100%; display: flex; flex-direction: column; gap: 10px; padding: 16px 16px 14px; border-radius: 24px; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); box-shadow: var(--shadow-card); color: var(--text-primary); }
.badge { font-size: 12px; color: var(--text-secondary); letter-spacing: .04em; }
.txt { margin: 0; font-size: 15.5px; line-height: 1.6; }
.dim { margin: 0; font-size: 14px; line-height: 1.5; color: var(--text-secondary); }
.box { display: flex; flex-direction: column; gap: 2px; padding: 10px 14px; border-radius: 14px; background: var(--field-bg); }
.box small { font-size: 12.5px; line-height: 1.5; color: var(--text-secondary); }
.box b { font-size: 14.5px; font-weight: 500; line-height: 1.5; }
.btns { display: flex; flex-wrap: wrap; gap: 6px; }
.pill { height: 36px; padding: 0 16px; border-radius: 9999px; background: var(--regular-solid-bg); color: var(--text-primary); font-size: 14px; font-weight: 500; box-shadow: 0 2px 10px rgba(0 0 0 / .06); }
.pill.yes { background: var(--ink); color: var(--ink-inverse); }
.pill:disabled { opacity: .55; }
.pill:focus-visible { outline: 2px solid var(--color-info); outline-offset: 2px; }
.err { margin: 0; font-size: 12.5px; color: var(--color-error); }
</style>
