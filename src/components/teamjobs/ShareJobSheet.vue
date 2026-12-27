<script setup>
// 내 정기 작업 공유하기 (change team-shared-jobs): 누구에게 · 어떤 이름으로 나눌지 정하고, 누르기 전에 무엇이 가는지 알린다.
//   <ShareJobSheet :schedule-id="id" @close @shared="(share) => …" /> — 예약 상세 · 채팅의 제안 카드 · 팀 보드가 함께 쓴다.
// 할 수 있는지와 그 까닭은 서버가 말한다(GET /team-jobs/schedules/:id 의 can · why). 공유를 누르면 서버가 개인 자료를 읽는 작업인지
// 모델로 확인하느라 몇 초 걸릴 수 있다.
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import { api } from '../../api.js'

const props = defineProps({ scheduleId: { type: String, required: true } })
const emit = defineEmits(['close', 'shared'])
const router = useRouter()
const REACHES = [{ id: 'team', label: '팀' }, { id: 'department', label: '부서' }, { id: 'company', label: '회사' }]
const TITLE = 80, ABOUT = 160   // 서버가 자르는 길이(lib/teamJobs/service.js)

const d = ref(null), err = ref(''), busy = ref(false), box = ref(null)
const reach = ref('team'), title = ref(''), about = ref('')
const canShare = computed(() => !!title.value.trim() && !busy.value)

async function load() {
  err.value = ''
  try {
    d.value = await api(`/team-jobs/schedules/${encodeURIComponent(props.scheduleId)}`)
    title.value = String(d.value.name || '').slice(0, TITLE)
  } catch (e) { err.value = e.message }
}
async function share() {
  if (!canShare.value) return
  busy.value = true; err.value = ''
  try {
    const r = await api('/team-jobs/shares', { method: 'POST', body: { scheduleId: props.scheduleId, reach: reach.value, title: title.value.trim(), about: about.value.trim() } })
    emit('shared', r); emit('close')
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
function openShare() { const id = d.value.share.id; emit('close'); router.push({ path: '/team-activity', query: { job: id } }) }

const from = typeof document !== 'undefined' ? document.activeElement : null
const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); emit('close') } }
onMounted(() => { load(); box.value?.focus({ preventScroll: true }); window.addEventListener('keydown', onKey, true) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey, true); if (from?.isConnected) from.focus?.({ preventScroll: true }) })
</script>

<template>
  <Teleport to="body">
    <div class="veil mid" @click.self="emit('close')">
      <form ref="box" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="정기 작업 공유하기" tabindex="-1" data-testid="share-sheet" @submit.prevent="share">
        <header>
          <div class="hd"><h2>정기 작업 공유하기</h2></div>
          <button type="button" class="x press" aria-label="닫기" data-testid="share-sheet-close" @click="emit('close')"><Icon name="close" :size="17" /></button>
        </header>

        <template v-if="d?.share">
          <p class="t">이미 공유하고 있는 작업이에요.</p>
          <div class="acts end"><button type="button" class="b main press" data-testid="share-open" @click="openShare">팀 화면에서 보기</button></div>
        </template>
        <template v-else-if="d && !d.can">
          <p class="t"><b data-no-i18n>{{ d.name }}</b></p>
          <p class="t" data-testid="share-why">{{ d.why }}</p>
          <div class="acts end"><button type="button" class="b press" @click="emit('close')">닫기</button></div>
        </template>
        <template v-else-if="d">
          <div class="fd"><span id="tj-reach">누구에게 공유할까요?</span>
            <div class="seg" role="radiogroup" aria-labelledby="tj-reach" data-testid="share-reach">
              <button v-for="r in REACHES" :key="r.id" type="button" role="radio" :aria-checked="reach === r.id" :class="{ on: reach === r.id }" :data-reach="r.id" :disabled="busy" @click="reach = r.id">{{ r.label }}</button>
            </div>
          </div>
          <label class="fd"><span>작업 이름</span>
            <input v-model="title" :maxlength="TITLE" autocomplete="off" data-no-i18n data-testid="share-title" :disabled="busy" />
          </label>
          <label class="fd"><span>한 줄 설명(선택)</span>
            <input v-model="about" :maxlength="ABOUT" autocomplete="off" placeholder="예: 아침마다 업계 소식을 모아요" data-testid="share-about" :disabled="busy" />
          </label>
          <div class="box" data-testid="share-notice">
            <p class="t"><b>공유되는 것</b><br />작업 이름과 설명, 결과 글, 결과 파일</p>
            <p class="t"><b>공유되지 않는 것</b><br />에이전트에게 시킨 글, 내 다른 대화, 내 로그인 정보</p>
            <p class="dim">작업은 지금처럼 내 에이전트가 실행하고, 내 크레딧을 써요. 공유는 언제든 그만둘 수 있어요.</p>
          </div>
          <p v-if="busy" class="dim" role="status" data-testid="share-checking"><span class="shimmer-text">내 메일·일정 같은 개인 자료를 읽는 작업인지 확인하고 있어요.</span></p>
          <div class="acts end">
            <button type="button" class="b press" @click="emit('close')">취소</button>
            <button type="submit" class="b main press" :disabled="!canShare" data-testid="share-submit">{{ busy ? '확인하는 중…' : '공유하기' }}</button>
          </div>
        </template>
        <p v-else-if="!err" class="dim">불러오는 중…</p>
        <p v-if="err" class="err" role="alert" data-testid="share-error">{{ err }}</p>
      </form>
    </div>
  </Teleport>
</template>

<style scoped src="./sheet.css"></style>
