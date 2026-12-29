<script setup>
// A Home card for one process-gpt notification addressed to me: a step that is mine to decide
// (its choices as buttons, like hark's Release/Remind actions), or a teammate's request.
import { ref, computed } from 'vue'
import { useApp } from '../stores/app.js'
import { useRouter } from 'vue-router'
import { useTeam } from '../stores/team.js'
import StepOutputs from './mining/StepOutputs.vue'
import AccessDecide from './context/AccessDecide.vue'
// 「자리 비운 동안 대신 답한 것」: each one, 열기 · 정정 보내기 (server lib/awayReply)
import AwayBack from './team/AwayBack.vue'
import { noticeText } from '../noticeText.js'
import { useSwipeAway } from '../swipeAway.js'
import { api } from '../api.js'
import { narrow } from '../viewport.js'
// 길 안내 on a 약속 · 출장 준비 notice: the plan it is about, when that is one plan of Home's list (src/navLink.js planOfNotice)
import PlaceButton from './PlaceButton.vue'
import { planOfNotice } from '../navLink.js'

const props = defineProps({ n: Object })
const app = useApp()
const placePlan = computed(() => (['agenda', 'agenda_trip'].includes(props.n?.type) ? planOfNotice(props.n, app.agenda?.items, app.agenda?.trips) : null))
// a step of this card's instance runs on someone's desktop now (server lib/localAgents): its state, live (stores/app.js localActive)
const instOf = (n) => n?.instId || (() => { const m = /^\/(?:routines|projects\/p)\/([^/?#]+)/.exec(String(n?.url || '')); return m ? decodeURIComponent(m[1]) : null })()
const localRun = computed(() => { const id = instOf(props.n); return id ? app.localActive[id] || null : null })
const router = useRouter()
const team = useTeam()
const busy = ref('')
// an earlier step's summary can carry a sandbox link ("[견적서.xlsx](/workspace/…)"): its chip below opens the file
const ctxText = computed(() => String(props.n.context || props.n.text || '').replace(/\[([^\]\n]+)\]\(<?(?:sandbox:)?\/workspace\/[^)>\n]*>?\)/g, '$1'))
// the card's words: an agent answer copied into a notice can end in a ```json block (noticeText.js)
const titleText = computed(() => noticeText(props.n.title, 160) || props.n.title)
// (a teammate's message names its room below the writer; a 1:1 room named after the writer adds nothing)
// (an invitation into a project says its text once, in its own line below — project-invite-says)
const ctxShown = computed(() => props.n.type === 'project_invite' || (props.n.type === 'chat' && ctxText.value.trim() === String(props.n.from || '').trim()) ? '' : noticeText(ctxText.value, 400))

// phone: a sideways swipe puts the card away (src/swipeAway.js)
const sw = useSwipeAway(() => app.dismissNotification(props.n))
const card = sw.el
const dx = sw.dx
const swipeStyle = sw.style
const { down, move, up } = sw

// a teammate's 'team' notice is a share or a mention; its title is in the recipient's language
// (lib/team/messenger.js notifyMembers: "…를 공유했어요" / "… shared …", "…나를 언급했어요" / "… mentioned you")
// (the server's own titles — lib/team/messenger.js notifyMembers; 「…님이 물어봤어요」 is a request the AI sent for someone, lib/askTeammate.js)
const teamVerb = (title) => (/나를 언급했어요|\bmentioned you\b/.test(title || '') ? '멘션' : /공유했어요|\sshared\s/.test(title || '') ? '공유' : /님이 물어봤어요|\basked you something\b/.test(title || '') ? '질문' : '멘션')
// the AI waiting on me (server lib/askPerson.js): what it waits for
const ASK_VERB = { question: '질문', approval: '승인', login: '로그인', hands: '확인' }
// 정기 작업 나누기(server lib/teamJobs): 구독한 작업의 새 결과 · 내 작업에 온 주기 변경 요청 · 함께 쓰는 작업의 바뀐 사정
const JOB_VERB = { job_result: '결과', job_ask: '요청', job_news: '소식' }
const verb = computed(() => JOB_VERB[props.n.type] ? JOB_VERB[props.n.type] : props.n.type === 'away_back' ? '자리 비움' : props.n.type === 'awareness' ? '상황' : props.n.type === 'alarm_strong' ? '강력 알람' : props.n.type === 'agenda' ? '약속' : props.n.type === 'agenda_trip' ? '준비' : props.n.type === 'ai_ask' ? ASK_VERB[props.n.kind] || '질문' : props.n.type === 'local_wait' ? '답 기다림' : props.n.type === 'project_invite' ? '초대' : props.n.type === 'project_fork' ? '작업본' : props.n.type === 'project_handover' ? '맡기기' : props.n.type === 'context_access' ? '참고 요청' : props.n.type === 'context_sensitive' ? '민감 제안' : String(props.n.type || '').startsWith('context_access') ? '공유' : props.n.type === 'agent_failed' || props.n.type === 'mission_failed' ? '실패' : props.n.type === 'mining' ? '추천' : props.n.type === 'improve' ? '제약' : props.n.type === 'meeting_action' ? '할 일' : props.n.type === 'ask_teammate' ? '팀원 답' : props.n.type === 'chat' ? '메시지' : (props.n.type === 'team' ? teamVerb(props.n.title) : props.n.type === 'mention' ? '요청' : props.n.type !== 'workitem' ? '알림' : props.n.choices ? '결정' : '입력'))
// process-gpt's own notification types share the table
const kinds = { away_back: '자리 비움 대신 답', awareness: '휴대폰 상황인식', alarm_strong: '받을 때까지 울리는 알람', agenda: '약속 알림', agenda_trip: '약속 알림', ai_ask: 'Process GPT', local_wait: '내 PC의 에이전트', context_access: '팀 맥락 공유', context_access_result: '팀 맥락 공유', context_access_digest: '팀 맥락 공유', context_sensitive: '팀 맥락 공유', agent_failed: '프로세스 에이전트 단계', mission_failed: '예약 실행 실패', mission: '예약 실행 결과', chat: 'process-gpt 채팅', handover: '업무 인계', merge_request: '변경 요청', mining: '프로세스 마이닝', improve: '프로세스 개선', folder_access: '지식 권한 요청', mail_access: '메일 본문 요청', ask_teammate: '팀원에게 묻기', project_invite: '프로젝트 초대', project_member: '프로젝트 참여', project_fork: '프로젝트 작업본', project_handover: '폴더 맡기기', skill_fork: '스킬 내 fork', job_result: '구독한 작업', job_ask: '함께 쓰는 작업', job_news: '함께 쓰는 작업' }
const when = computed(() => {
  const d = new Date(props.n.at)
  const mins = Math.round((Date.now() - d) / 60000)
  return mins < 1 ? '방금' : mins < 60 ? `${mins}분 전` : d.toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })
})

// 프로젝트 초대(server lib/projectMembers.js): 「수락」 opens the project, now in my list; 「거절」 tells its owner. An invitation answered meanwhile
// (another device, or taken back) says so here and goes.
const inviteErr = ref('')
const actErr = ref('')
async function answerInvite(choice) {
  busy.value = choice; inviteErr.value = ''
  try {
    // (asked here, not through actNotification: the card stays — with why — when the answer could not be kept)
    const r = await api(`/notifications/${props.n.id}/act`, { method: 'POST', body: { choice } })
    if (r?.error && !r.done) { inviteErr.value = r.error; return }
    app.loadNotifications()
    if (r?.project?.id) {
      await app.loadProjects().catch(() => {})
      router.push(`/projects/${r.project.id}`)
    }
  } catch (e) { inviteErr.value = e.message } finally { busy.value = '' }
}

async function act(choice) {
  // the AI's question, approval or sign-in: where it asks (the card stays until it is answered there). A phone's Home is a tab over the
  // chat: it steps aside, as for the same notice clicked on the device (MainView.vue openNotification) — 2026-12-23 recording: on a phone
  // 「답하러 가기」 changed the address to /chat and Home stayed, so the task card that answers the question never came
  if (!choice && props.n.type === 'ai_ask' && props.n.place) { if (narrow.value) app.dockOpen = false; return router.push(props.n.place) }
  // a clue the phone noticed (server lib/awareness.js): the chat, with the clue in the composer — the person says what to do with it
  if (!choice && props.n.type === 'awareness') {
    app.dismissNotification(props.n)
    const draft = `${props.n.title}\n${String(props.n.text || '').trim()}\n\n`
    return router.push('/chat').then(() => { app.prefill = draft })
  }
  // a teammate's share or mention (components/team): opens our thread at that message
  const m = /^\/pro\/team\/([0-9a-f-]{36})\/([0-9a-f-]{36})$/.exec(String(props.n.url || ''))
  if (!choice && m) { app.dismissNotification(props.n); return team.openMessenger(m[1], m[2]) }
  // a 출장 준비 notice (server lib/agenda/fire.js): its card on Home comes into view
  const trip = /^\/pro\/agenda\/([0-9a-f-]{36})\/trip$/.exec(String(props.n.url || ''))
  if (!choice && trip) { app.dismissNotification(props.n); app.tripFocus = trip[1]; return }
  // a plan's reminder from a mail (server lib/agenda/store.js sourceUrl): that mail's sheet
  const mail = /^\/pro\/mail\/(.+)$/.exec(String(props.n.url || ''))
  if (!choice && mail) { app.dismissNotification(props.n); return app.openMailCard({ mailId: decodeURIComponent(mail[1]) }, 'home').catch(() => {}) }
  // a local agent waits for my answer (server lib/localAgents/needs.js): where its card is — the notice goes when the wait is
  // over, not when it is opened (so before the branches below that put a notice away)
  if (!choice && props.n.type === 'local_wait') { if (narrow.value) app.dockOpen = false; return router.push(props.n.url || '/chat') }
  // a message in a 1:1 or group room (process-gpt's chat trigger: '/chats?id=<room>') opens that room
  const room = /^\/chats\?id=([\w.:-]+)/.exec(String(props.n.url || ''))
  if (!choice && room) { app.dismissNotification(props.n); return team.openMessenger(room[1]) }
  // a shared-folder notice (반영 요청, 인계) opens the variation to review
  if (!choice && String(props.n.url || '').startsWith('/folders/')) { app.dismissNotification(props.n); return router.push(props.n.url) }
  // a process-mining recommendation opens the company map's 「새 프로세스」 with it as material (the 「마이닝」 screen is absorbed into the map —
  // change mining-admin-project-cases · D-1209-03; an older notice's /mining/<id> is sent there too, main.js)
  if (!choice && /^\/(mining\/|process-map\?suggestion=)/.test(String(props.n.url || ''))) { app.dismissNotification(props.n); return router.push(props.n.url) }
  // a new constraint in a process (lib/improve/service.js checkConstraint) opens its 개선 view
  if (!choice && String(props.n.url || '').startsWith('/improve/')) return router.push(props.n.url)
  // a failed agent step (lib/stepRetry.js) opens its instance, where 「다시 시도」 is; a failed scheduled
  // run opens its task's run history (lib/missions.js)
  if (!choice && /^\/(projects|routines|settings)\//.test(String(props.n.url || ''))) { app.dismissNotification(props.n); return router.push(props.n.url) }
  // a scheduled run's result opens the task's own conversation in the chat (server lib/missions.js chatUrl)
  if (!choice && /^\/chat\/c\/[^/?#]+$/.test(String(props.n.url || ''))) { app.dismissNotification(props.n); return router.push(props.n.url) }
  // a shared periodic task's request or news (server lib/teamJobs/service.js): the team page, at that task when it names one. Putting the card
  // away — here or with ✕ — only checks the notice: the subscription and an open request stay on the team page
  if (!choice && /^\/team-activity(\?|$)/.test(String(props.n.url || ''))) { app.dismissNotification(props.n); return router.push(props.n.url) }
  // a teammate the AI asked for me answered, or has not yet (server lib/askTeammate.js): the chat where I asked
  if (!choice && props.n.type === 'ask_teammate' && props.n.url === '/chat') { app.dismissNotification(props.n); return router.push('/chat') }
  // a work item opens its instance page, where its form is (InstanceHeader 「내 입력이 필요해요」); the
  // card stays until the step is done
  const inst = (id) => router.push(`/routines/${encodeURIComponent(id)}`)
  if (!choice && props.n.type === 'workitem' && props.n.instId) return inst(props.n.instId)
  busy.value = choice || 'open'
  actErr.value = ''
  // (a choice the server did not take: why, on the card — it came back with the list)
  try { const r = await app.actNotification(props.n, choice); if (r?.error && !r.done) actErr.value = r.error; else if (r?.instId) inst(r.instId) } finally { busy.value = '' }
}
</script>

<template>
  <div ref="card" class="nc glass" :class="[n.type, n.level ? `lv-${n.level}` : null, { swiping: !!dx }]" :style="swipeStyle" data-test="notice-card"
    @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up">
    <div class="head">
      <span class="verb">{{ verb }}</span><span v-if="n.level === 'urgent' && n.type !== 'alarm_strong'" class="lvl urgent" data-test="notice-level">아주 긴급</span><span v-else-if="n.level === 'info'" class="lvl info" data-test="notice-level">참고</span>
      <span class="title" :title="n.title">{{ titleText }}</span>
      <button class="x press" title="닫기" aria-label="닫기" data-test="notice-close" @click="app.dismissNotification(n)">×</button>
    </div>
    <p v-if="n.type === 'team'" class="who">{{ n.from }}님 · {{ when }}</p>
    <p v-else-if="n.type === 'mention'" class="who">{{ n.from }}님 · {{ when }}</p>
    <!-- a teammate's message: who wrote it (the server finds the writer when the notice names no one) -->
    <p v-else-if="n.type === 'chat' && n.from" class="who" data-test="notice-from">{{ n.from }}님 · {{ when }}</p>
    <p v-else-if="n.type !== 'workitem'" class="who">{{ kinds[n.type] || 'process-gpt' }} · {{ when }}</p>
    <p v-else class="who">{{ n.process }}<template v-if="n.role"> · {{ n.role }}</template> · {{ when }}</p>
    <p v-if="ctxShown" class="ctx">{{ ctxShown }}</p>
    <p v-if="localRun" class="lrun" :class="[localRun.state, { need: localRun.need }]" data-test="notice-local-run"><span class="dot" />{{ localRun.label }} · {{ localRun.state === 'queued' ? 'PC 앱이 켜지면 시작' : localRun.state === 'running' ? `${localRun.need ? '답 기다림' : '실행 중'}${localRun.device ? ` (${localRun.device})` : ''}` : '보냄' }}<template v-if="localRun.need"> — {{ localRun.need.text }}</template><template v-else-if="localRun.lines?.length"> — {{ localRun.lines.at(-1).text }}</template></p>
    <!-- an invitation into a project: what accepting means — the room's earlier conversation and outputs are shown too (server lib/projectMembers.js invite) -->
    <p v-if="n.type === 'project_invite' && n.text" class="ctx" data-test="project-invite-says">{{ n.text }}</p>
    <!-- …and, before anyone accepts, what sharing the room means: what the AI brings in — whoever asked, from their own mail or drive too — everyone sees -->
    <p v-if="n.type === 'project_invite'" class="ctx shared" data-test="project-invite-shared">함께하면 누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.</p>
    <!-- a step to decide: the earlier steps' outputs open right here (IeumOffice · ArtCraft) -->
    <StepOutputs v-if="n.type === 'workitem' && n.todoId" :todo-id="n.todoId" />
    <!-- 길 안내 adds to the card's buttons: it stays above — never between — the one chain below (AccessDecide → 초대 → AwayBack → the rest),
         or 「열기」 · 「받음」 go missing (notice-card-open-button) -->
    <PlaceButton v-if="placePlan" :plan="placePlan" class="nplace" />
    <!-- 팀 맥락 공유: 팀원의 참고 요청은 이 카드에서 바로 허락·거절(깊이·기간·뺄 턴) -->
    <AccessDecide v-if="n.type === 'context_access'" :n="n" />
    <div v-else-if="n.type === 'project_invite'" class="btns" data-test="project-invite-card">
      <button class="b main press" :disabled="!!busy" data-test="project-invite-accept" @click="answerInvite('accept')">{{ busy === 'accept' ? '처리 중…' : '수락' }}</button>
      <button class="b press" :disabled="!!busy" data-test="project-invite-decline" @click="answerInvite('decline')">{{ busy === 'decline' ? '처리 중…' : '거절' }}</button>
      <p v-if="inviteErr" class="ierr" data-test="project-invite-error">{{ inviteErr }}</p>
    </div>
    <!-- 자리 비움 대신 답: what the agent said for me while I was away — each one opens, or gets my correction -->
    <AwayBack v-else-if="n.type === 'away_back'" :n="n" />
    <div v-else class="btns">
      <template v-if="n.choices">
        <button v-for="o in n.choices.options" :key="o.key" class="b press" :class="{ main: o === n.choices.options[0] }"
          :disabled="!!busy" :title="o.label" @click="act(o.key)">{{ busy === o.key ? '처리 중…' : o.key }}</button>
      </template>
      <!-- a routine's strong alarm (server lib/alarms.js): 「받음」 puts it away here and on every device — the Android app stops ringing -->
      <button v-if="n.type === 'alarm_strong' || (n.level === 'urgent' && n.type !== 'awareness')" class="b main press" data-test="notice-alarm-ack" @click="app.dismissNotification(n)">받음</button>
      <button class="b ghost press" :disabled="!!busy" @click="act()">{{ n.type === 'mention' ? '채팅에서 보기' : ['ai_ask', 'local_wait'].includes(n.type) ? '답하러 가기' : n.choices ? '자세히' : n.type === 'merge_request' || n.type === 'mining' ? '검토하기' : n.type === 'improve' ? '개선 보기' : n.type === 'agent_failed' ? '인스턴스 보기' : n.type === 'mission_failed' ? '실행 기록 보기' : n.type === 'project_fork' ? '작업본 열기' : n.type === 'project_handover' ? '프로젝트 열기' : n.type === 'skill_fork' ? '개선 후보 보기' : n.type === 'awareness' ? '대화로 이어 가기' : n.type === 'job_result' ? '결과 보기' : n.type === 'job_ask' ? '요청 보기' : n.type === 'job_news' ? '팀 화면에서 보기' : '열기' }}</button>
      <p v-if="actErr" class="ierr" data-test="notice-act-error">{{ actErr }}</p>
    </div>
  </div>
</template>

<style scoped>
.nc { border-radius: 24px; padding: 16px 16px 14px 20px; color: var(--text-primary); min-width: 0; max-width: 100%; overflow: hidden;
  touch-action: pan-y; }
.nc.swiping { user-select: none; }
.nplace { margin-top: 8px; }
.head { display: flex; align-items: flex-start; gap: 8px; }
.verb { flex: none; height: 30px; line-height: 30px; padding: 0 9px; border-radius: 8px; background: var(--color-attention); color: #fff; font-size: 15px; font-weight: 500; }
.mention .verb, .team .verb { background: #2a78d6; }
.ai_ask .verb { background: #7a5af5; }
.context_access .verb { background: #7a5af5; }
.away_back .verb { background: #6b4fe0; }
.context_sensitive .verb { background: #c2410c; }
.context_access_result .verb, .context_access_digest .verb { background: #2a78d6; }
.mission .verb, .job_result .verb { background: #3d3d3a; }
.job_ask .verb { background: #7a5af5; }
.job_news .verb { background: #2a78d6; }
.agenda .verb { background: #0f8a7e; }
.awareness .verb { background: #5b6b7f; }
.agenda_trip .verb { background: #c2570c; }
.project_invite .verb, .project_member .verb { background: #2a78d6; }
.ierr { flex-basis: 100%; margin: 0; font-size: 13px; color: var(--color-error, #c62828); overflow-wrap: anywhere; }
.agent_failed .verb, .mission_failed .verb { background: var(--color-error); }
.alarm_strong .verb, .alarm_strong .b.main { background: var(--color-error); }
.nc.alarm_strong { box-shadow: inset 0 0 0 2px var(--color-error); }
.title { flex: 1; min-width: 0; font-size: 16px; line-height: 1.45; padding-top: 3px; font-weight: 500; overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.x { flex: none; width: 28px; height: 28px; border-radius: 14px; color: var(--text-tertiary); font-size: 20px; line-height: 26px; }
.who { margin: 4px 0 0; color: var(--text-secondary); font-size: 13px; overflow-wrap: anywhere; }
.ctx { margin: 8px 0 0; font-size: 14px; line-height: 1.55; color: var(--text-primary); overflow-wrap: anywhere;
  display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
/* an invitation's line on what sharing the room means: never cut short */
.ctx.shared { display: block; -webkit-line-clamp: unset; overflow: visible; margin-top: 6px; font-size: 13px; line-height: 1.5; color: var(--text-secondary); word-break: keep-all; }
.lrun { margin: 8px 0 0; font-size: 13px; color: var(--text-secondary); display: flex; align-items: baseline; gap: 6px; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.lrun .dot { width: 8px; height: 8px; border-radius: 4px; background: var(--color-attention); flex: none; align-self: center; }
.lrun.running:not(.need) .dot { background: #34c759; animation: pulse 1.6s ease-in-out infinite; }
.btns { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
.b { height: 36px; padding: 0 16px; border-radius: 18px; font-size: 15px; background: rgba(0, 0, 0, .06); color: var(--text-primary); }
.b.main { background: var(--color-attention); color: #fff; }
.b.ghost { background: transparent; color: var(--text-secondary); }
.b:disabled { opacity: .55; }
/* 알림 급함 등급 (change notification-urgency-levels): 아주 긴급 — red, like the strong alarm; 참고 — quiet */
.lvl { margin-left: 6px; padding: 1px 8px; border-radius: 9999px; font-size: 11.5px; font-weight: 600; line-height: 18px; flex: none; }
.lvl.urgent { background: var(--color-error); color: #fff; }
.lvl.info { background: var(--chip-bg); color: var(--text-secondary); }
.nc.lv-urgent { box-shadow: inset 0 0 0 2px var(--color-error); }
.nc.lv-info { opacity: .86; }
</style>
