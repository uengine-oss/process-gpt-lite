<script setup>
import { computed, ref, onMounted, markRaw } from 'vue'
import { safeMarkdown } from '../safeMarkdown.js'
import { googleSheetUrl, openOnGoogle } from '../sheetLink.js'
import { connectWithCare } from '../googleConnect.js'
import { api } from '../api.js'
// (sandbox and host paths in an answer read as file names: src/paths.js)
import { hidePaths } from '../paths.js'
import ModelRetryReply from './ModelRetryReply.vue'
import SkillShareCard from './SkillShareCard.vue'
// 스킬의 「내 fork」 카드 · 「내 fork 에 담을까요?」 (change skill-fork-lifecycle)
import SkillForkCard from './skills/SkillForkCard.vue'
import SkillForkAskCard from './skills/SkillForkAskCard.vue'
import Icon from './Icon.vue'
import TaskCard from './TaskCard.vue'
import RunJournal from './RunJournal.vue'
// 「더 높은 모델로」 under the last answer of a conversation (change raise-model-and-learn)
import RaiseButton from './RaiseButton.vue'
// 배워 두기 · 「배운 방식으로 했어요」 (change learn-from-raised-model)
import LearnCard from './LearnCard.vue'
import VaultCard from './VaultCard.vue'
import PolicyCard from './PolicyCard.vue'
import BriefCard from './BriefCard.vue'
import OptimizeCard from './OptimizeCard.vue'
import TelegramConnect from './TelegramConnect.vue'
import ProcessCard from './ProcessCard.vue'
import TodoCard from './TodoCard.vue'
import ProcessDraftCard from './ProcessDraftCard.vue'
import SkillDraftCard from './SkillDraftCard.vue'
import ChoiceCard from './ChoiceCard.vue'
import MailOutCard from './MailOutCard.vue'
import PcProposalCard from './PcProposalCard.vue'
import PcHandoffCard from './PcHandoffCard.vue'
// 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 — a new SKILL.md in a plain shared folder (server lib/folders/skillOffer.js)
import SkillOfferCard from './SkillOfferCard.vue'
// 팀원에게 물어 채우기: 「○○님께 메신저로 물어볼까요?」 and what came back (server lib/askTeammate.js)
import AskTeamCard from './AskTeamCard.vue'
// 「가드레일 바꾸기: …」 — an administrator's words in the chat, confirmed on the card (server lib/guardrailChat.js)
import GuardrailCard from './GuardrailCard.vue'
import BoardSayCard from './goals/BoardSayCard.vue'
// 프로젝트를 여럿이(server lib/projectMembers.js): someone else's message in a project shared with others — their face and name over it
import PersonAvatar from './PersonAvatar.vue'
// 폴더에 정리 (server lib/folders/filing.js): a file card's — offered in its menu, a dot on the card while a suggestion waits
import { useFiling } from './folders/useFiling.js'
import FileCardMenu from './FileCardMenu.vue'
// 파일 여러 개 고르기(change file-multi-select): while files are picked, the card presses to pick, holds to the picked files' menu
import PickMark from './PickMark.vue'
import { pick, pressFile, holdFile, moreFile, isPicked, pressedAttr, pressWords, togglePick } from '../fileSelect.js'
// 글도 고른다(change multi-select-messages): an AI answer and a person's words are picked as the files are
import { isWords } from '../fileSelectRules.js'
import HoldHint from './HoldHint.vue'
import ImproveCard from './improve/ImproveCard.vue'
import ReferChips from './context/ReferChips.vue'
import RepeatCard from './context/RepeatCard.vue'
// 팀원의 비슷한 정기 작업: 내 것을 공유할까요 · 구독할까요 (server lib/teamJobs/offers.js)
import JobOfferCard from './chatcards/JobOfferCard.vue'
import FollowupCard from './FollowupCard.vue'
import HandoverIntentCard from './HandoverIntentCard.vue'
import OntoSummaryCard from './ontology/OntoSummaryCard.vue'
import OntoEntryCard from './ontology/OntoEntryCard.vue'
import OntoHabitCard from './ontology/OntoHabitCard.vue'
import OntoStepCard from './ontology/OntoStepCard.vue'
import OntoHabitShareCard from './ontology/OntoHabitShareCard.vue'
import OntoTimerAskCard from './ontology/OntoTimerAskCard.vue'
import OntoEditCard from './ontology/OntoEditCard.vue'
import MailChips from './MailChips.vue'
import LinkPreviews from './LinkPreviews.vue'
// 회사 자료의 답: 건으로 가는 길과 이어서 할 것(change data-ask-anywhere)
import DataChatAnswer from './data/DataChatAnswer.vue'
// the evidence under an answer a browser task researched — cards and references (server lib/webEvidence.js, change web-answer-evidence)
import EvidenceCards from './EvidenceCards.vue'
import LocalRunCard from './LocalRunCard.vue'
import MediaPreview from './MediaPreview.vue'
import { nameParts } from '../downloadPlan.js'
// 대화를 프로젝트로: 「프로젝트로 시작할까요?」 (server lib/chatProject.js)
import ProjectOfferCard from './ProjectOfferCard.vue'
import ConvMoveCard from './ConvMoveCard.vue'
// 답을 공유 · 프로젝트로 시작 · 폴더에 정리 … — in the message's menu: held on a phone, right-clicked or its ⋯ on a computer (2026-11-28 「화면이
// 정신없으니 하단의 공유, 프로젝트로 등록, 폴더 정리 등 모든 것들 콘텍스트 메뉴로. 모바일에선 길게 누를때」 — nothing under an answer or a file
// card but what it did and how)
import { hold } from './holdMenu.js'
import { showsActions, isAnswer } from '../answerActions.js'
import { holdHint, claimHint, closeHint, touchOnly } from '../holdHint.js'
import { useRouter } from 'vue-router'
import { useApp } from '../stores/app.js'
import { isEnglish } from '../i18n/lang.js'
import { useTeam } from '../stores/team.js'
import { topicPath } from '../projectTopics.js'
import { officeEditorFor, craftMissing } from '../officeEditor.js'
import { kindOf, kindLabel, cardKind, openArtifact, openHint, viewHint, mediaKindOf, sawShare } from '../artifacts.js'
import { parseReplies } from '../replies.js'
import { BASE } from '../base.js'
// a file card is dragged like any file of the app (src/fileDrag.js): a messenger conversation (a link or a share), a folder, the composer
import { startDrag, cardItem, wordsWho } from '../fileDrag.js'
// a mail's attachment this message was about: opened again where it belongs (src/mailAttach.js)
import { openMailAttachment } from '../mailAttach.js'
import PlanFold from './PlanFold.vue'
import ProjectChangeChip from './ProjectChangeChip.vue'

// narrowed: the chat shows one conversation (or a project one sub-topic) — the bar over the list already names it
// pin: this is the running browser task card that stays in view (ChatColumn: the newest running one only)
// raisable: the person may give this answer's work to a higher model (src/raise.js raisable — ChatColumn)
const props = defineProps({ msg: Object, narrowed: Boolean, pin: Boolean, raisable: Boolean })
const emit = defineEmits(['connect'])
const openFile = () => openArtifact(app, router, props.msg)
const dragCard = (e) => startDrag(e, [cardItem(props.msg)])
// a mail this message was about (a chip of the composer, a follow-up action of the mail sheet): its sheet
const openMail = (r) => app.openMailCard({ actionId: r.actionId }, app.instance ? 'instance' : 'chat').catch(() => {})
// a message this one pointed at (its menu's 「언급하기」 — change tablet-longpress-menus): brought into view where it is on this page, else its
// project's room opened (a room of mine elsewhere — the main chat — stays as it is: the chip says what it was)
function openWords(r) {
  const row = document.querySelector(`.row[data-id="${CSS.escape(String(r.id || ''))}"]`)
  if (row) { row.scrollIntoView({ block: 'center', behavior: 'smooth' }); return }
  if (r.threadId && app.projects.some((p) => p.id === r.threadId)) router.push(`/projects/${r.threadId}`)
}
const attNote = ref('')
async function openAtt(r) {
  attNote.value = ''
  try {
    const x = await openMailAttachment(app, { actionId: r.actionId, i: r.i, name: r.name })
    if (x.how === 'download' && x.url) attNote.value = x.url
  } catch (e) { window.alert(e.message || '첨부를 열지 못했어요') }
}
const expanded = ref(false)
const router = useRouter()
const app = useApp()
// a person's message in a project shared with others, written by someone else (content.by — server lib/store.js); one written before others
// joined has none: in a project I am a member of, it is its owner's
const byOther = computed(() => {
  if (props.msg.role !== 'user') return null
  const me = app.me?.user?.id || null
  const b = c.value?.by
  if (b?.id) return me && b.id !== me ? b : null
  const p = app.projects.find((x) => x.id === props.msg.thread_id)
  return p?.member && p.owner?.id ? p.owner : null
})
const team = useTeam()
const instStatus = { RUNNING: '진행 중', COMPLETED: '완료', NEW: '시작 전' }
const c = computed(() => props.msg.content || {})
// a link into the agent's sandbox ("[견적서.xlsx](</workspace/…/견적서.xlsx>)") opens nothing here — its file card does
const SANDBOX_LINK = /\[([^\]\n]+)\]\(<?(?:sandbox:)?\/workspace\/[^)>\n]*>?\)/g
// model output is rendered as markdown, never as raw HTML (it reads as text; only plain document elements reach the page — src/safeMarkdown.js)
// (then any other sandbox or host path reads as its file name: src/paths.js)
const md = (t) => safeMarkdown(hidePaths(String(t || '').replace(SANDBOX_LINK, '$1')), { html: 'text' })
const doc = computed(() => {
  if (props.msg.kind !== 'doc') return null
  const [first, ...rest] = c.value.text.split('\n')
  return { title: first.replace(/^#\s*/, ''), body: md(rest.join('\n')) }
})
const time = computed(() => new Date(props.msg.created_at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }))
const panelReq = computed(() => (/^새 패널 만들기:\s*/.test(c.value.text || '') ? c.value.text.replace(/^새 패널 만들기:\s*/, '') : null))
// "- 네, 이대로 진행 (설명)" style options closing an agent question become tappable replies
// (src/replies.js: only a real choice list — a report's bullet lines stay text)
// (a turn the plan guard stopped to ask — server lib/planGuard.js: its options are buttons whatever their wording — review #132-6)
const guardReplies = () => {
  const o = c.value.guard?.stopped && Array.isArray(c.value.ask?.options) ? c.value.ask.options.filter(Boolean) : []
  return o.length ? { body: [c.value.guard.what, c.value.ask.question].filter(Boolean).join('\n\n'), options: o.map((label) => ({ label })) } : null
}
// (a question the person already answered — its run went on with the answer, server lib/hitlResume.js — offers no buttons any more)
// (a question another person's turn asked, in a project several people share: only that person answers it — server lib/hitlResume.js
// content.ask.by — so it offers no buttons to anyone else)
const othersAsk = computed(() => { const by = c.value.ask?.by, me = app.me?.user?.id; return !!by && !!me && String(by) !== String(me) })
const replies = computed(() => (props.msg.role === 'agent' && props.msg.kind === 'text' && !c.value.stopped && !c.value.ask?.answered && !othersAsk.value ? guardReplies() || parseReplies(c.value.text) : null))
// a reply button of the agent's own question says which card it answers: the server resumes the run that asked (server lib/hitlResume.js);
// the plan guard's question has no run waiting and goes as before
const reply = (label) => app.send(label, props.msg.thread_id, undefined, undefined, c.value.ask && !c.value.guard ? { answers: props.msg.id } : {})
// 「더 깊게 조사할까요?」 under an answer written here (server lib/quickAnswer.js — change router-quick-knowledge-answers): pressed once, 「더 깊게
// 조사해 줘」 goes as the person's message and the server hands the question and this answer to the agent; the server claims the button (one
// press, on any screen) and the answer then says it was handed over
const deeperBusy = ref(false)
const goDeeper = () => {
  if (deeperBusy.value) return
  deeperBusy.value = true
  app.send(isEnglish ? 'Look into it more deeply' : '더 깊게 조사해 줘', props.msg.thread_id, undefined, undefined, { deeper: props.msg.id })
}
const chipIcon = { clock: 'clock', panel: 'panel', check: 'check', bell: 'bell', refresh: 'refresh', folder: 'folder', send: 'up', branch: 'branch', trash: 'trash', warn: 'alert', undo: 'undo', leave: 'leave' }
const sheetChip = computed(() => (props.msg.kind === 'chip' ? googleSheetUrl(c.value.source) : null))
// a 병합 요청 card that is over: withdrawn · sent back · merged (server lib/projectForks.js rewrites the card)
const forkReqDone = computed(() => { const r = c.value.forkRequest; return !!r && !!(r.withdrawn || r.returned || r.merged) })
// 하위 폴더 맡기기(server lib/projectHandovers.js — change project-folder-view-handover): the handover's card in the project's room. While it waits:
// 받기 · 거절 for the one it was handed to, 거두기 for the one who handed it or the project's owner (the server decides again); taken: the way to
// its sub-room (the one who took it goes there at once)
const ho = computed(() => (props.msg.kind === 'chip' && c.value.handover?.id ? c.value.handover : null))
// 넘겨받은 일의 「이렇게 할까요?」(server lib/handoverIntent.js): the card as HandoverIntentCard reads it (아니요 — it goes)
const intentCard = computed(() => (props.msg.kind === 'intent' ? { id: props.msg.id, ...c.value, canStart: c.value.state === 'open' } : null))
const meId = computed(() => app.me?.user?.id || null)
const hoTo = computed(() => !!ho.value && !!meId.value && String(ho.value.to?.id) === String(meId.value))
const hoFrom = computed(() => !!ho.value && !!meId.value && (String(ho.value.from?.id) === String(meId.value) || !!app.handoverCan?.owner))
// where it is now (the project's handovers as the screen last read them): 「<받은 사람> · <단계>」 — 맡김 · 받음 · 진행 · 돌려줌 · 반영 · 되돌림
const hoNow = computed(() => (ho.value ? (app.handovers?.[props.msg.thread_id]?.handovers || []).find((h) => String(h.id) === String(ho.value.id)) || null : null))
const hoBusy = ref(false)
const hoErr = ref('')
async function answerHo(action) {
  if (hoBusy.value || !ho.value) return
  hoBusy.value = true; hoErr.value = ''
  try {
    const r = await app.answerHandover(props.msg.thread_id, ho.value.id, action)
    if (action === 'accept' && r?.fork?.conv) router.push(topicPath(props.msg.thread_id, r.fork.conv))
  } catch (e) { hoErr.value = e?.message || '처리하지 못했어요. 잠시 뒤 다시 해 주세요.' } finally { hoBusy.value = false }
}
// 「Google 연결(로그인한 계정으로)」 · 「로그인 계정으로 다시 연결」 chip: this browser goes to Google's consent screen
// (「Drive 에 올리기 허용」 — the chip of a Drive upload the connection may not make yet, server lib/driveWrite.js: scopes ['drive_upload'],
// the connected account offered and only that permission added)
const gcBusy = ref(false)
const gcErr = ref('')
// 「다시 시도」 under a failed restore (server lib/driveSync.js requestRestore {again}): the project's people may ask again
const drBusy = ref(false)
const drErr = ref('')
async function retryRestore() {
  drBusy.value = true; drErr.value = ''
  try { await api(`/threads/${props.msg.thread_id}/drive-sync/restore`, { method: 'POST', body: { again: props.msg.id } }) } catch (e) { drErr.value = e.message; drBusy.value = false }
}
async function connectGoogle() {
  gcBusy.value = true
  gcErr.value = ''
  const scopes = Array.isArray(c.value.scopes) ? c.value.scopes.filter((s) => s === 'drive_upload') : []
  try { if (!(await connectWithCare({ scopes }))) gcBusy.value = false } catch (e) { gcErr.value = e.message || 'Google 연결을 시작하지 못했어요.'; gcBusy.value = false }
}
// the mails a message is about (모닝 브리프: its Home cards; a line about one mail): chips that open them (MailChips, server lib/mailFlow.js)
const mailRefs = computed(() => (Array.isArray(c.value.mails) ? c.value.mails : c.value.mail && (c.value.mail.actionId || c.value.mail.mailId) ? [c.value.mail] : []))
// what the answer did on the way (server lib/workTrail.js): folded to one line of the sites it read
const workOpen = ref(false)
const work = computed(() => (Array.isArray(c.value.work) ? c.value.work : []))
const workHosts = computed(() => [...new Set(work.value.flatMap((w) => w.hosts || []))])
const workLine = computed(() => {
  if (!work.value.length) return ''
  const steps = work.value.reduce((n, w) => n + (w.n || 1), 0)
  const where = workHosts.value.length ? ` · 조회한 곳 ${workHosts.value.slice(0, 2).join(', ')}${workHosts.value.length > 2 ? ` 외 ${workHosts.value.length - 2}곳` : ''}` : ''
  return `어떻게 했나요 · ${steps}단계${where}`
})
// who raised it, and which level did it (「높은 모델이 했어요 · 윤가람 님이 올렸어요」)
const raisedLine = computed(() => {
  const r = c.value.raise
  if (!r?.up && !r?.fellBack) return ''
  if (r.fellBack) return isEnglish ? "The raise didn't work — the earlier model finished it" : '올리지 못해 하던 모델이 끝냈어요'
  const name = (app.raise?.rungs || []).find((x) => x.key === r.rung)?.name || (isEnglish ? 'A higher model' : '더 높은 모델')
  return isEnglish ? `Done by ${name}${r.who ? ` · raised by ${r.who}` : ''}` : `「${name}」 등급이 했어요${r.who ? ` · ${r.who} 님이 올렸어요` : ''}`
})
// (only the person whose work it is sees what was learned from it, or that their own way did it)
const learns = computed(() => props.msg.role === 'agent' && !!(c.value.learn || c.value.way || c.value.wayNotice) && !!app.me?.user?.id && String(c.value.way?.by || c.value.raise?.by) === String(app.me.user.id))
const raiseEl = ref(null)
const workWhere = (w) => [w.hosts?.join(', '), w.query && `「${w.query}」`, w.file].filter(Boolean).join(' · ')
// the plan this answer worked to (server lib/turnPlan.js saved) and the interim notes: over the answer (components/PlanFold.vue)
const planNotes = computed(() => (Array.isArray(c.value.notes) ? c.value.notes : []))
const showPlan = computed(() => props.msg.role === 'agent' && (props.msg.kind === 'text' || props.msg.kind === 'doc') && !!c.value.plan)
// a browser task's result (server lib/agent.js postBrowserResult): the message is the result in a line or two; what it did step by step
// and its whole account fold under 「자세히 · N단계」 (2026-11-25: 「불필요하게 뭐 아주 길게 … 보고싶으면 볼 수 있겠으나」)
const didOpen = ref(false)
const did = computed(() => (Array.isArray(c.value.did) ? c.value.did : []))
const hasDetail = computed(() => props.msg.kind === 'text' && props.msg.role === 'agent' && (did.value.length > 0 || !!c.value.detail))
// 「규칙을 바꿀까요?」 (server lib/roomRules.js settleRuleConfirm): 「바꾸기」 · 「이번 작업에만 적용」 while it waits for the person
const ruleBusy = ref(false)
const ruleErr = ref('')
async function ruleChoose(choice) {
  ruleBusy.value = true
  ruleErr.value = ''
  try { await api(`/threads/${props.msg.thread_id}/rule/confirm`, { method: 'POST', body: { messageId: props.msg.id, choice } }) } catch (e) { ruleErr.value = e.message } finally { ruleBusy.value = false }
}
// 「되돌리기」 on a change of the project's plan (server lib/projectNote.js undoChange): the plan goes back to the one before it
const planBusy = ref(false)
const planErr = ref('')
async function replacePlan(index) {
  planBusy.value = true
  planErr.value = ''
  try { await api(`/threads/${props.msg.thread_id}/note/replace`, { method: 'POST', body: { messageId: props.msg.id, index } }) } catch (e) { planErr.value = e.message } finally { planBusy.value = false }
}
// a conversation moved in from the chat (server lib/conversationMove.js): 「채팅으로 되돌리기」 — only for the one who moved it, asked once more
const mineMove = computed(() => !!c.value.moved?.note && String(c.value.moved.by || '') === String(app.me?.user?.id || ''))
const backAsk = ref(false)
const backBusy = ref(false)
const backErr = ref('')
async function moveBack() {
  backBusy.value = true
  backErr.value = ''
  try { await app.undoMove(c.value.moved.conv, props.msg.thread_id) } catch (e) { backErr.value = e.message } finally { backBusy.value = false }
}
// 강력 알람 question (server lib/alarms.js afterSchedule): the person's pick, kept on the routine (POST /schedules/<id>/alarm); the chip then says
// what was chosen
// 예약마다 로그인 동의 (server lib/scheduleLogins.js — spec scheduled-login-consent): the card's 「허락」 · 「안 함」. What became of it comes
// back on the card itself (its loginAsk.state, written by the server and sent to every device) — loginNow is this page's answer until then
const loginNow = ref('')
const loginBusy = ref(false)
const loginErr = ref('')
const loginState = computed(() => loginNow.value || c.value?.loginAsk?.state || 'pending')
const dayText = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: 'long', day: 'numeric' }) : '')
async function answerLogin(answer) {
  loginBusy.value = true
  loginErr.value = ''
  try {
    const r = await api(`/schedules/${encodeURIComponent(c.value.scheduleId)}/login`, { method: 'POST', body: { consentId: c.value.loginAsk.id, answer } })
    loginNow.value = r?.status === 'granted' ? 'granted' : r?.status === 'declined' ? 'declined' : ''
  } catch (e) { loginErr.value = e.message } finally { loginBusy.value = false }
}
const alarmPicked = ref('')
const alarmBusy = ref(false)
const alarmErr = ref('')
async function pickAlarm(level) {
  alarmBusy.value = true
  alarmErr.value = ''
  try { await api(`/schedules/${encodeURIComponent(c.value.scheduleId)}/alarm`, { method: 'POST', body: { level } }); alarmPicked.value = level } catch (e) { alarmErr.value = e.message } finally { alarmBusy.value = false }
}
// 「배웠어요: … · 되돌리기 · 보기」(server lib/browserHabitsOwn.js — a browser habit of the person's own, learned from what they showed or approved
// outside a project of theirs, change browser-learn-from-pc-view): 되돌리기 takes that line back (the chip says so — on every screen, from the
// server), 보기 opens 설정 › 습관
const habitUndone = ref(false)
// (whose habit: in a project someone shared, the room's others see the chip as they see the task's card — 되돌리기 · 보기 are the person's own;
// an older chip that names no one: as before)
const myHabit = computed(() => !c.value.habitLearned?.who || c.value.habitLearned.who === meId.value)
async function undoHabit() {
  planBusy.value = true
  planErr.value = ''
  try {
    await api(`/browser/habits/${encodeURIComponent(c.value.habitLearned.id)}`, { method: 'DELETE', body: { chipId: props.msg.id } })
    habitUndone.value = true
  } catch (e) { planErr.value = e.message } finally { planBusy.value = false }
}
// 「지금 반영하기」(server lib/projectNote.js offerApply): the words kept as a principle only run now — the chip turns 「반영을 시작했어요」 when the
// server takes it (its message comes back on the live line); pressed already, here or on another screen, it says so
async function applyPlan() {
  planBusy.value = true
  planErr.value = ''
  try { await app.applyPlan(props.msg.thread_id, props.msg.id) } catch (e) { planErr.value = e.message } finally { planBusy.value = false }
}
const ctx = computed(() => (c.value.context && c.value.context.action !== 'stay' && c.value.context.title ? c.value.context : null))
const byName = { judge: '판단 모델', logprob: 'logprob', json: 'json', pinned: '대화에서 직접', trivial: '', none: '' }
const ctxBy = computed(() => (ctx.value ? (ctx.value.rechecked ? '판단 모델 재확인→logprob' : ctx.value.escalated ? '판단 모델→logprob' : byName[ctx.value.strategy] ?? ctx.value.strategy) : ''))
const ctxWhy = computed(() => (ctx.value ? `${ctx.value.action === 'new' ? '새 대화로 시작' : '이 대화로 이어감'} · ${ctxBy.value} 확신도 ${ctx.value.confidence ?? '-'}` : ''))
// the conversation the label names: one of the main chat's, or a sub-topic of the project the message is in (src/projectTopics.js)
function openCtx() {
  const id = ctx.value?.conversationId
  if (!id) return
  router.push(app.projects.some((p) => p.id === props.msg.thread_id) ? topicPath(props.msg.thread_id, id) : `/chat/c/${encodeURIComponent(id)}`)
}

// a picture, a sound or a video shows under its card (MediaPreview.vue): a thumbnail that opens the viewer, a player in place —
// by the type it was stored with, else by its name (a site's download named only "download" is typed from its bytes: server
// lib/fileSniff.js). Pressing the card opens the viewer too, never an ArtCraft editor (src/openPlan.js 'view'; the viewer's
// 「… 로 편집」 does). One the agent left in its workspace has no address yet: it is published once (POST
// /messages/:id/open-file, as opening it does) so the preview is ready before it is pressed.
const media = computed(() => (props.msg.kind === 'file' ? mediaKindOf(c.value) : ''))
// where its sound · video plays (src/mediaDock.js): this message on this page — the mini player's 「원래 자리로」 comes back here (?m=)
const mediaOrigin = computed(() => {
  const project = app.projects.find((p) => p.id === props.msg.thread_id)
  return { kind: 'chat', msgId: props.msg.id, threadId: props.msg.thread_id, path: router.currentRoute.value.path,
    place: project?.title || (props.msg.thread_id === app.mainThread?.id ? '채팅' : '') }
})
const resolved = ref('')
const mediaErr = ref('')
const mediaUrl = computed(() => c.value.url || resolved.value)
const fk = computed(() => cardKind(c.value))
// the card's name: its head is cut on a narrow screen, never a 「 (2)」 with the extension after it
const cardName = computed(() => nameParts(c.value.name))
// what pressing the card does
const hint = computed(() => {
  if (media.value && mediaUrl.value) return viewHint(media.value, c.value)
  const ed = officeEditorFor(c.value.name)
  return ed && c.value.url && !craftMissing(ed) ? (c.value.edited ? '편집본 · 눌러서 이어 편집' : '눌러서 바로 편집') : openHint(c.value)
})
// 답을 공유 · 프로젝트로 시작 (spec answer-share · chat-to-project): an AI answer's message menu (AnswerShareSheet.vue — 대화방 · 사람에게
// 보내기 · 문서로 남기기 · 프로젝트로 시작 · 글 선택 · 글 복사) — held on a phone, right-clicked on a computer (components/holdMenu.js), or its ⋯
// (a computer: shown by the answer under the pointer, and to the keyboard). No buttons under the answer.
// (only an answer takes the hold — the directive reads the binding at each press: an answer that stops being one, or becomes one, follows;
// the others keep the browser's own long press — text selection)
const vHold = hold
const holdable = computed(() => isAnswer(props.msg))
const bubbleEl = ref(null)
const docEl = ref(null)
// the focus goes back where it was when the menu closes (Esc · ✕): the ⋯ it was opened from, what had it before a right-click — none after a
// long press (a phone's keyboard would come up on the composer)
const focusBack = () => { const a = document.activeElement; return a && a !== document.body ? a : null }
// held: the bubble goes along (the menu's 「글 선택」 selects its words for the browser's own handles — a long press no longer does)
const openShare = (step = 'menu', el = null, from = null) => {
  app.answerShare = { msg: props.msg, step, ...(el ? { el: markRaw(el) } : {}), ...(from ? { from: markRaw(from) } : {}) }
}
const onHold = (el, at) => { closeHint(); openShare('menu', el, at?.touch ? null : focusBack()) }
const onMore = (e, el) => openShare('menu', el, e.currentTarget)
// a person's own words (theirs, or a teammate's in a shared project) have a menu too (change multi-select-messages): held on a phone,
// right-clicked or its ⋯ on a computer — 여러 개 고르기 · 글 선택 · 글 복사 (AnswerShareSheet.vue, its 「mine」 items)
const mine = computed(() => props.msg.role === 'user' && props.msg.kind === 'text' && isWords(props.msg))
const userEl = ref(null)
const openMine = (el = null, from = null) => { app.answerShare = { msg: props.msg, step: 'menu', mine: true, ...(el ? { el: markRaw(el) } : {}), ...(from ? { from: markRaw(from) } : {}) } }
const onMineHold = (el, at) => openMine(el, at?.touch ? null : focusBack())
// 여러 개 고르기 of words: while picking, pressing the message anywhere picks or unpicks it (src/fileSelect.js pressWords — its links open
// nothing then), Enter · Space too on the focused message; held or its ⋯ opens the picked things' menu (holdFile · moreFile)
const pickable = computed(() => isWords(props.msg))
const picking = computed(() => pick.on && pickable.value)
const picked = computed(() => isPicked(props.msg.id))
const wordsAttrs = computed(() => (picking.value ? { tabindex: 0, role: 'button', 'aria-pressed': picked.value ? 'true' : 'false' } : {}))
const onWordsPress = (e) => { pressWords(props.msg, e) }
// (Shift and press picks a range — never the browser's selection of the words between)
const onWordsDown = (e) => { if (picking.value && e.shiftKey) e.preventDefault() }
function onWordsKey(e) {
  if (!picking.value || (e.key !== 'Enter' && e.key !== ' ') || e.target !== e.currentTarget) return
  e.preventDefault()
  togglePick(props.msg, { shift: e.shiftKey })
}

// a file card's menu (FileCardMenu.vue): 열기 · 팀원에게 공유 · 폴더에 정리 — pressing the card still opens the file; held (a phone) or
// right-clicked · its ⋯ · Shift+F10 (a computer) it opens the menu. No share button beside the card: 팀원에게 공유 is in the menu
// (2026-12-02 사용자: 「공유하는 저 아이콘들 … 다 없애고 우클릭 … 컨텍스트 메뉴로 다 바꾸자」). A document that came in (attached,
// made by the agent, sent by a teammate — not one opened from a folder) is offered a folder: the judge is asked once the card is on screen,
// the card shows a dot while it waits.
const fileRow = ref(null)
const canFile = computed(() => props.msg.kind === 'file' && !!(c.value.url || c.value.path || c.value.video) && !c.value.folder)
const filing = props.msg.kind === 'file' ? useFiling(() => (canFile.value ? { messageId: props.msg.id } : null), () => c.value.filing, () => fileRow.value) : null
const fileMenu = ref(null)
const openFileMenu = (from = null) => { closeHint(); fileMenu.value = { from: from ? markRaw(from) : null } }
const onFileHold = (el, at) => openFileMenu(at?.touch ? null : focusBack())
// (dragging a card is a computer's — on a phone a long press is the card's menu, never a drag)
const draggable = !touchOnly()

// 「길게 누르면 …」 once on a phone (src/holdHint.js): under the newest answer worth acting on or file card drawn
const menuHere = computed(() => (holdable.value && showsActions(props.msg)) || props.msg.kind === 'file')
const hintHere = computed(() => holdHint.host === props.msg.id && !holdHint.closed)
// where this answer went (server lib/answerShare.js keeps it on the answer): 「「…」에 공유했어요」 — the newest
const sharedTo = computed(() => {
  const s = c.value.answerShares || {}
  const [room, x] = Object.entries(s).sort((a, b) => String(b[1]?.at || '').localeCompare(String(a[1]?.at || '')))[0] || []
  return room ? { room, title: x?.title || '', n: Object.keys(s).length } : null
})
// (one line, the room's name inside — the English screen's patterns translate it whole and keep the name)
const sharedLine = computed(() => {
  const x = sharedTo.value
  if (!x) return ''
  if (!x.title) return x.n > 1 ? `대화방 ${x.n}곳에 공유했어요` : '대화방에 공유했어요'
  return x.n > 1 ? `「${x.title}」 외 ${x.n - 1}곳에 공유했어요` : `「${x.title}」에 공유했어요`
})
const openRoom = (id) => team.openMessenger(id)
onMounted(async () => {
  if (menuHere.value) claimHint(props.msg.id)
  if (!media.value || c.value.url || (!c.value.path && !c.value.copyGone && !c.value.video)) return
  try {
    resolved.value = (await api(`/messages/${encodeURIComponent(props.msg.id)}/open-file`, { method: 'POST' }))?.url || ''
    // (a long video: this server's own address — lib/bigUpload.js)
    if (resolved.value.startsWith('/api/')) resolved.value = BASE + resolved.value
  } catch (e) { mediaErr.value = `${media.value === 'image' ? '미리 볼' : '재생할'} 파일을 가져오지 못했어요 · ${e.message}` }
})
</script>

<template>
  <div class="row" :data-id="msg.id" :class="[`r-${msg.role}`, `k-${msg.kind}`, { 'by-other': !!byOther, pinned: pin && msg.kind === 'task' && c.state === 'running', needs: c.state === 'needs_input' || c.state === 'pending', 'intent-gone': msg.kind === 'intent' && c.state === 'declined' }]">
    <span v-if="msg.kind !== 'divider'" class="ts">{{ time }}</span>

    <!-- which context this answer belongs to, as the context-router decided (hark-style threads) — in the whole chat only: inside one
         conversation every answer is that one, and the bar over the list says so (2026-11-28: 「필터링해서 들어왔기 때문에 … 필요 없지」) -->
    <div v-if="msg.role === 'agent' && ctx && !narrowed" role="link" tabindex="0" @click="openCtx" class="ctx" :class="ctx.action" :title="ctxWhy">
      <span class="arrow">↳</span><span class="tt">{{ ctx.action === 'new' ? '새 주제 · ' : '' }}{{ ctx.title }}</span>
      <small v-if="ctxBy" class="by" :class="ctx.escalated || ctx.rechecked ? 'escalated' : ctx.strategy">{{ ctxBy }} {{ ctx.confidence != null ? ctx.confidence.toFixed(2) : '' }}</small>
    </div>
    <!-- the plan this answer worked to, over it — where the running turn's plan card was (2026-11-28 녹화 20:49) -->
    <PlanFold v-if="showPlan" :plan="c.plan" :notes="planNotes" :guard="c.guard || null" :thread-id="msg.thread_id" :at="msg.created_at" />
    <!-- a scheduled run's output is introduced by its task, tappable to manage it (hark) -->
    <button v-if="msg.kind === 'divider' && c.scheduleId" class="sched press" @click="router.push(`/settings/schedules?open=${c.scheduleId}`)"><Icon name="clock" :size="15" /> {{ c.text }} 관리</button>
    <div v-else-if="msg.kind === 'divider'" class="divider">{{ c.text }}</div>

    <template v-else-if="msg.kind === 'text' && msg.role === 'user'">
      <span v-if="byOther" class="byline" data-test="msg-by" :data-person="byOther.id"><PersonAvatar :id="byOther.id" :name="byOther.name" size="xs" /><b data-no-i18n>{{ byOther.name }}</b></span>
      <span v-if="panelReq" class="req">새 패널 만들기</span>
      <div class="hbox mine" :data-pick-host="pickable ? '' : null" data-pick-at="badge-end" @click.capture="onWordsPress" @mousedown.capture="onWordsDown">
        <button v-if="mine" class="mbtn press" data-pick-keep data-test="mine-more" aria-haspopup="dialog" aria-label="이 메시지의 메뉴 열기" title="여러 개 고르기 · 복사" @click="moreFile(msg, $event, (m, e) => openMine(userEl, e.currentTarget))"><Icon name="more" :size="16" /></button>
        <div ref="userEl" v-hold="mine ? holdFile(msg, onMineHold) : null" class="bubble user" :class="{ other: !!byOther, holdable: mine }" :data-picked="picked ? '' : null" v-bind="wordsAttrs" @keydown="onWordsKey">{{ panelReq ?? c.text }}</div>
        <PickMark v-if="pickable" :msg="msg" />
      </div>
      <!-- sent to a CLI on the sender's own PC from the composer's picker (server lib/localAgents/chat.js) -->
      <small v-if="c.agent?.label" class="to-agent" data-test="msg-agent-tag">→ {{ c.agent.label }} · {{ c.agent.where || '내 PC' }}</small>
      <!-- the files dragged in with this message (server lib/fileRefs.js turnRefs): what it is about -->
      <div v-if="c.refs?.length" class="urefs" data-test="sent-refs">
        <template v-for="(r, i) in c.refs" :key="i + r.name">
          <!-- a mail (server lib/mailMention.js): opens its sheet again -->
          <!-- a message in words it pointed at (its menu's 「언급하기」): who wrote it; pressed, it is brought into view -->
          <button v-if="r.as === 'words' && !r.error" class="uref words press" data-test="sent-ref" data-kind="words" :data-file="r.name" :title="`${wordsWho(r)} · ${r.name}`" @click="openWords(r)">
            <span class="fx words"><Icon name="chat" :size="13" /></span><b data-no-i18n>{{ r.name }}</b><small>{{ wordsWho(r) }}</small>
          </button>
          <button v-else-if="r.as === 'mail' && !r.error" class="uref mail press" data-test="sent-ref" data-kind="mail" :data-file="r.name" :title="`${r.from} · ${r.name}`" @click="openMail(r)">
            <span class="fx mail"><Icon name="mail" :size="13" /></span><b>{{ r.name }}</b><small>{{ r.from || '메일' }}</small>
          </button>
          <!-- a mail's attachment (server lib/mailAttachments.js): opens it again, as from the mail sheet -->
          <button v-else-if="r.as === 'mailatt' && !r.error" class="uref matt press" data-test="sent-ref" data-kind="mailatt" :data-file="r.name" :title="`메일 첨부 · ${r.subject || ''}`" @click="openAtt(r)">
            <span class="fx" :class="kindOf(r.name)">{{ kindLabel[kindOf(r.name)] || 'FILE' }}</span><b>{{ r.name }}</b><small>메일 첨부</small>
          </button>
          <span v-else class="uref" :class="{ error: !!r.error }" data-test="sent-ref" :data-file="r.name" :title="r.error || (r.path ? `${r.folder} › ${r.path}` : '')">
            <span class="fx" :class="kindOf(r.name)">{{ kindLabel[kindOf(r.name)] || 'FILE' }}</span><b>{{ r.name }}</b>
            <small>{{ r.error ? '쓰지 못함' : r.folder ? `${r.folder}${r.variation ? ' · 반영 전 변형' : ''}` : '내 파일' }}</small>
          </span>
        </template>
        <a v-if="attNote" class="uref dl" :href="attNote" download data-test="sent-ref-download"><Icon name="down" :size="13" /><b>내려받기</b></a>
      </div>
      <!-- 링크 미리보기: 글 속 처음 세 링크의 카드(server lib/linkPreview.js) -->
      <LinkPreviews :text="c.text" />
      <!-- sent while an answer of the same conversation was still coming: it waits its turn (lib/turns.js) -->
      <small v-if="c.fresh" class="queue">새로 하기 · 이전 답 대신 새로 만들어요</small>
      <small v-if="c.fromHabit" class="queue" data-testid="from-habit">습관 · 제안을 수락했어요</small>
      <!-- a browser task the agent asked for ended after its answer: Lite sent this so the agent goes on (server lib/agentBrowser.js handback) -->
      <small v-if="c.handback" class="queue" data-testid="handback">Lite 가 보냄 · 브라우저 작업이 끝나 에이전트가 이어서 해요</small>
      <small v-if="c.queued" class="queue">대기 · 앞 답이 끝나면 이어서 답해요</small>
      <small v-else-if="c.dropped" class="queue">서버가 다시 시작되어 이 요청은 답하지 못했어요 · 다시 보내 주세요</small>
      <!-- 팀 맥락 공유: 이 요청에 붙인 다른 대화 맥락(답 위 칩) -->
      <ReferChips v-if="c.refer" part="used" :refer="c.refer" :thread="msg.thread_id" :key="c.refer.refer_id || 'off'" />
    </template>
    <ModelRetryReply v-else-if="msg.kind === 'text' && c.modelRetry" :key="c.modelRetry.id" :content="c" />
    <template v-else-if="msg.kind === 'text'">
      <!-- 구독해 받은 정기 작업의 결과(server lib/teamJobs/deliver.js): 누가 제공하는지와, 그 작업의 자리(끊기 · 주기 변경 요청) -->
      <small v-if="c.subscription?.share" class="subtag" data-testid="sub-tag"><span v-if="c.subscription.provider">{{ `${c.subscription.provider}님이 공유` }}</span><button data-testid="sub-manage" @click="router.push({ path: '/team-activity', query: { job: c.subscription.share } })">구독 관리</button></small>
      <!-- the answer of a CLI on my PC (its last words at the end of a turn) -->
      <small v-if="c.localAgent?.label" class="via" data-test="msg-local-answer">{{ c.localAgent.label }} · {{ c.localAgent.where || '내 PC' }}<template v-if="c.localAgent.handoff"><span v-if="c.localAgent.device" data-no-i18n>({{ c.localAgent.device }})</span> · <span data-test="msg-local-handoff">Lite 가 넘김</span></template></small>
      <div class="hbox ans" :data-pick-host="pickable ? '' : null" data-pick-at="badge" @click.capture="onWordsPress" @mousedown.capture="onWordsDown">
        <div ref="bubbleEl" v-hold="holdable ? holdFile(msg, onHold) : null" class="bubble agent md" :class="{ holdable }" :data-picked="picked ? '' : null" v-bind="wordsAttrs" @keydown="onWordsKey" v-html="md(replies ? replies.body : c.text)" />
        <button v-if="holdable" class="mbtn press" data-pick-keep data-test="msg-more" aria-haspopup="dialog" aria-label="이 답의 메뉴 열기" title="공유 · 프로젝트로 시작 · 복사" @click="moreFile(msg, $event, (m, e) => onMore(e, bubbleEl))"><Icon name="more" :size="16" /></button>
        <PickMark v-if="pickable" :msg="msg" />
      </div>
      <!-- the words above are the summary; what the browser kept for them, as cards with their sources, under it -->
      <EvidenceCards v-if="c.evidence?.items?.length" :evidence="c.evidence" />
      <LinkPreviews v-else :text="replies ? replies.body : c.text" />
      <DataChatAnswer v-if="c.data?.kind" :data="c.data" :me="String(meId || '')" :message="String(msg.id)" askable @again="app.send($event, msg.thread_id)" />
      <MailChips v-if="mailRefs.length" :refs="mailRefs" :event="c.mailEvent || ''" />
      <!-- 회사 프로세스 지도의 업무 에이전트: 일 정의의 점검 항목마다 지켰는지(근거는 마우스를 올리면) -->
      <ul v-if="c.checks?.length" class="checks" data-testid="onto-checks">
        <li v-for="(x, i) in c.checks" :key="i" :class="x.ok === true ? 'ok' : x.ok === false ? 'no' : 'na'" :title="x.note"><b>{{ x.ok === true ? '✓' : x.ok === false ? '✗' : '?' }}</b><span>{{ x.checkpoint }}</span></li>
      </ul>
      <small v-if="raisedLine" class="raised" data-no-i18n data-test="raised-by">{{ raisedLine }}</small>
      <div v-if="workLine || raisable" class="wrow">
        <div v-if="workLine" class="work" :class="{ open: workOpen }" data-test="work-trail">
          <button class="wl press" :aria-expanded="workOpen" @click="workOpen = !workOpen">{{ workLine }} <span class="car">{{ workOpen ? '▴' : '▾' }}</span></button>
          <ol v-if="workOpen">
            <li v-for="(w, i) in work" :key="i"><b>{{ w.phase || w.tool }}</b><template v-if="w.n > 1"> ×{{ w.n }}</template><small v-if="workWhere(w)">{{ workWhere(w) }}</small></li>
          </ol>
        </div>
        <RaiseButton v-if="raisable" ref="raiseEl" :msg="msg" />
      </div>
      <LearnCard v-if="learns" :msg="msg" :again="raisable" @again="raiseEl?.press()" />
      <div v-if="hasDetail" class="work taskdetail" :class="{ open: didOpen }" data-testid="task-detail">
        <button class="wl press" :aria-expanded="didOpen" data-testid="task-detail-toggle" @click="didOpen = !didOpen">자세히 · {{ did.length }}단계 <span class="car">{{ didOpen ? '▴' : '▾' }}</span></button>
        <div v-if="didOpen" class="tdbody" data-testid="task-detail-body">
          <p v-if="c.detail" class="tdtext" data-no-i18n>{{ c.detail }}</p>
          <b v-if="did.length" class="tdh">실제로 한 일</b>
          <ol v-if="did.length"><li v-for="(d, i) in did" :key="i" data-no-i18n>{{ d.text }}</li></ol>
          <template v-if="c.refused?.length"><b class="tdh">요청하지 않은 구매라 누르지 않은 것</b><ol><li v-for="(d, i) in c.refused" :key="i" data-no-i18n>{{ d }}</li></ol></template>
        </div>
        <!-- the task's own record, as the server kept it (each action and its time, stalls, what it asked, how it ended): components/RunJournal.vue -->
        <RunJournal v-if="didOpen && c.taskId" :task="String(c.taskId)" />
      </div>
      <GuardrailCard v-if="c.guardrail" :msg="msg" />
      <BoardSayCard v-if="c.boardSay" :msg="msg" />
      <div v-if="c.ruleConfirm" class="ruleask" data-testid="rule-confirm">
        <template v-if="c.ruleConfirm.state === 'pending'">
          <button class="press go" :disabled="ruleBusy" data-testid="rule-confirm-replace" @click="ruleChoose('replace')">바꾸기</button>
          <button class="press sub" :disabled="ruleBusy" data-testid="rule-confirm-once" @click="ruleChoose('once')">이번 작업에만 적용</button>
        </template>
        <small v-else data-testid="rule-confirm-done">{{ c.ruleConfirm.state === 'replaced' ? '규칙을 바꿨어요' : '이번 작업에만 적용했어요' }}</small>
        <p v-if="ruleErr" class="aerr">{{ ruleErr }}</p>
      </div>
      <!-- 「계획의 … 이 가득 찼어요」 (server lib/projectNote.js addFromMessage full): the item the person said replaces the one they pick -->
      <div v-if="c.planFull" class="planfull" data-testid="plan-full">
        <template v-if="c.planFull.state === 'pending'">
          <button v-for="(it, i) in c.planFull.items" :key="i" class="press pf" :disabled="planBusy" data-testid="plan-full-replace" @click="replacePlan(i)">
            <small>이 항목과 바꾸기</small><span data-no-i18n>{{ it }}</span>
          </button>
          <button class="press pf sub" data-testid="plan-full-open" @click="app.planOpen = msg.thread_id">원칙 보기</button>
        </template>
        <small v-else data-testid="plan-full-done">바꿔 넣었어요</small>
        <p v-if="planErr" class="aerr">{{ planErr }}</p>
      </div>
      <div v-if="replies" class="replies">
        <button v-for="o in replies.options" :key="o.label" class="reply press" :title="o.hint" @click="reply(o.label)">{{ o.label }}</button>
      </div>
      <div v-if="c.quick?.deeper" class="deeper" data-testid="quick-deeper">
        <button v-if="c.quick.deeper === 'offer' && !deeperBusy" class="press" data-testid="quick-deeper-go" @click="goDeeper"><Icon name="search" :size="14" /><span>더 깊게 조사할까요?</span></button>
        <small v-else data-testid="quick-deeper-taken"><Icon name="check" :size="12" /><span>더 깊게 조사하도록 에이전트에게 맡겼어요</span></small>
      </div>
      <!-- what it did (no buttons — they are in its menu): 「「…」에 공유했어요 · 방 열기」 -->
      <p v-if="sharedTo" class="ashared" data-test="answer-shared"><Icon name="check" :size="12" /><span>{{ sharedLine }}</span>
        <button class="alink press" data-test="answer-shared-open" @click="openRoom(sharedTo.room)">방 열기</button></p>
    </template>

    <template v-else-if="doc">
    <div class="hbox ans" :data-pick-host="pickable ? '' : null" data-pick-at="badge" @click.capture="onWordsPress" @mousedown.capture="onWordsDown">
      <div ref="docEl" v-hold="holdable ? holdFile(msg, onHold) : null" class="doc" :class="{ open: expanded, holdable }" :data-picked="picked ? '' : null" v-bind="wordsAttrs" @keydown="onWordsKey">
        <h3 class="serif">{{ doc.title }}</h3>
        <div class="inner md" v-html="doc.body" />
        <button class="more press" data-pick-keep :aria-label="expanded ? '접기' : '펼치기'" @click="expanded = !expanded">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" :style="{ rotate: expanded ? '180deg' : '0deg' }"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </div>
      <button v-if="holdable" class="mbtn press" data-pick-keep data-test="msg-more" aria-haspopup="dialog" aria-label="이 답의 메뉴 열기" title="공유 · 프로젝트로 시작 · 복사" @click="moreFile(msg, $event, (m, e) => onMore(e, docEl))"><Icon name="more" :size="16" /></button>
      <PickMark v-if="pickable" :msg="msg" />
    </div>
    <EvidenceCards v-if="c.evidence?.items?.length" class="evdoc" :evidence="c.evidence" />
    </template>

    <!-- 대화를 프로젝트로: the confirm card (name · the template folders that fit · 만들기) -->
    <ProjectOfferCard v-else-if="msg.kind === 'project_offer'" :msg="msg" />
    <!-- 「이 대화 프로젝트로 옮겨 줘」 (server lib/conversationMove.js offerByWords): the same picker and notice as the bar's 「프로젝트로 옮기기」 -->
    <ConvMoveCard v-else-if="msg.kind === 'conv_move'" :msg="msg" />
    <TaskCard v-else-if="msg.kind === 'task'" :msg="msg" />
    <VaultCard v-else-if="msg.kind === 'vault'" :msg="msg" />
    <!-- Agentic BPM (docs/agentic-bpm): a policy decision, a decision brief, the alternatives of a blocked action -->
    <PolicyCard v-else-if="msg.kind === 'policy'" :msg="msg" />
    <!-- 같은 요청 알아보기: 이미 한 요청이면 에이전트 대신 이 카드 -->
    <RepeatCard v-else-if="msg.kind === 'repeat'" :msg="msg" />
    <!-- 비슷한 정기 작업의 제안(공유하기 · 구독하기): 상대는 카드가 지금 권한으로 읽는다 -->
    <JobOfferCard v-else-if="msg.kind === 'job_offer'" :msg="msg" />
    <!-- 후행 습관: 결과물 뒤에 평소 하던 다음 일을 먼저 묻는다 -->
    <FollowupCard v-else-if="msg.kind === 'followup'" :msg="msg" />
    <!-- 넘겨받은 일(server lib/handoverIntent.js): 맡은 폴더의 하위 방에 받는 사람에게만 「이렇게 할까요?」 — 서버가 받는 사람에게만 보낸다 -->
    <HandoverIntentCard v-else-if="msg.kind === 'intent'" :card="intentCard" />
    <!-- 회사 프로세스 지도: 지도 요약 · 들어온 메일의 시작 일 · 열린 일의 다음 걸음 -->
    <OntoSummaryCard v-else-if="msg.kind === 'onto-summary'" :msg="msg" />
    <OntoEntryCard v-else-if="msg.kind === 'onto-entry'" :msg="msg" />
    <OntoHabitCard v-else-if="msg.kind === 'onto-habit'" :msg="msg" />
    <OntoStepCard v-else-if="msg.kind === 'onto-step'" :msg="msg" />
    <OntoHabitShareCard v-else-if="msg.kind === 'habit-share'" :msg="msg" />
    <OntoTimerAskCard v-else-if="msg.kind === 'onto-timer'" :msg="msg" />
    <!-- 말로 프로세스 지도 고치기: 고친 뒤 그림 · 적용 · 의견으로 남기기 -->
    <OntoEditCard v-else-if="msg.kind === 'onto-edit'" :msg="msg" />
    <BriefCard v-else-if="msg.kind === 'brief'" :msg="msg" />
    <OptimizeCard v-else-if="msg.kind === 'optimize'" :msg="msg" />
    <!-- 「텔레그램으로 알려줘」 before a bot is connected: connect it right here (server lib/agent.js telegramTurn) -->
    <div v-else-if="msg.kind === 'telegram_connect'" class="tgc"><TelegramConnect :schedule-name="c.scheduleName || ''" /></div>
    <ChoiceCard v-else-if="msg.kind === 'choice'" :msg="msg" />
    <!-- a mail the agent wrote for the person: it leaves from their own mailbox only when they press 보내기 (server lib/mailOut.js) -->
    <MailOutCard v-else-if="msg.kind === 'mail_out'" :msg="msg" @connect="emit('connect')" />
    <!-- a skill or a folder of the person's PC their own CLI proposed: registered · uploaded only when they press it (server lib/localAgents/pcTools.js) -->
    <PcProposalCard v-else-if="msg.kind === 'pc_proposal'" :msg="msg" />
    <!-- 「내 PC 에서 할까요?」 — work the 기본 agent found needs the person's own PC and changes something there (server lib/localAgents/handoff.js) -->
    <PcHandoffCard v-else-if="msg.kind === 'pc_handoff'" :msg="msg" />
    <!-- a value only a teammate knows: ask them on the messenger? — and their answer filling the draft (server lib/askTeammate.js) -->
    <AskTeamCard v-else-if="msg.kind === 'ask_team' || msg.kind === 'ask_team_reply'" :msg="msg" />
    <!-- a step run by a CLI agent on its assignee's computer (server lib/localAgents): the card follows the run -->
    <!-- (a chat message's run — its 「대화 / 터미널」 in full; a step's card in its instance conversation is the compact one) -->
    <LocalRunCard v-else-if="msg.kind === 'local_run'" :run="c" :compact="!c.chat" />
    <ProcessCard v-else-if="msg.kind === 'process'" :msg="msg" />
    <ProcessDraftCard v-else-if="msg.kind === 'process_draft'" :msg="msg" />
    <SkillDraftCard v-else-if="msg.kind === 'skill_draft'" :msg="msg" />
    <TodoCard v-else-if="msg.kind === 'todo'" :todo-id="c.todoId" :msg-id="msg.id" :done="c.state === 'submitted'" />

    <!-- the company process map's processes (server agent.js mapProcessTurn — where a process starts in Lite): a tap starts a case of it
         (the start card comes next), 「지도」 opens it on the map; a Classic definition list only where there is no map -->
    <div v-else-if="msg.kind === 'catalog' && c.map" class="list glass" data-test="map-catalog">
      <div class="lh">회사 프로세스 지도의 프로세스 {{ c.total || c.items.length }}개<template v-if="c.total > c.items.length"> 중 {{ c.items.length }}개 — 나머지는 지도에서</template></div>
      <div v-for="d in c.items" :key="d.key" class="li-row">
        <button class="li press" data-test="map-catalog-start" :data-proc="d.key" @click="app.send(`'${d.name}' 프로세스 한 건 시작해 줘`)">
          <b data-no-i18n>{{ d.name }}</b><small>{{ d.status === 'adopted' ? '자동' : '제안' }}<template v-if="d.steps"> · 일 {{ d.steps }}개</template><template v-if="d.description"> · <span data-no-i18n>{{ d.description }}</span></template></small>
        </button>
        <button class="li-go press" data-test="map-catalog-map" :aria-label="`${d.name} 지도에서 보기`" @click="router.push(`/process-map?proc=${encodeURIComponent(d.key)}`)">지도</button>
      </div>
    </div>
    <div v-else-if="msg.kind === 'catalog'" class="list glass">
      <div class="lh">시작할 수 있는 프로세스 {{ c.items.length }}개</div>
      <button v-for="d in c.items" :key="d.id" class="li press" @click="app.send(`'${d.name}' 프로세스 보여줘`)">
        <!-- (a description that is only an untranslated key, like process.description, is not shown) -->
        <b>{{ d.name }}</b><small v-if="d.description && !/^[a-z]+(\.[A-Za-z_]+)+$/.test(d.description)">{{ d.description }}</small>
      </button>
    </div>
    <div v-else-if="msg.kind === 'instances'" class="list glass">
      <div class="lh">{{ c.title || `진행 중인 프로세스 ${c.items.length}건` }}</div>
      <button v-for="it in c.items" :key="it.proc_inst_id + (it.activity || '')" class="li press" @click="router.push(`/routines/${encodeURIComponent(it.proc_inst_id)}`)">
        <b>{{ it.activity || it.display_name || it.proc_inst_name || it.def_name }}</b>
        <small><template v-if="it.activity">{{ it.display_name || it.proc_inst_name || it.def_name }}</template><template v-else>{{ it.def_name }} · {{ instStatus[it.status] || it.status }}</template><span v-if="it.needs_me" class="me"> · 입력 필요</span></small>
      </button>
      <p v-if="!c.items.length" class="empty">진행 중인 프로세스가 없어요.</p>
    </div>

    <div v-else-if="msg.kind === 'file'" class="filecol" :class="media ? `m-${media}` : ''">
      <div ref="fileRow" class="filerow" :draggable="draggable" data-test="file-card" :data-file="c.name" :data-filing="filing?.pending ? 'suggested' : filing?.filed ? 'filed' : null" @dragstart="dragCard">
        <!-- pressed: opens the file; held · right-clicked: its menu (data-hold-tap — components/holdMenu.js) -->
        <button v-hold="holdFile(msg, onFileHold)" data-hold-tap class="file press" data-pick-host :data-picked="isPicked(msg.id) ? '' : null" :aria-pressed="pressedAttr(msg)" @click="pressFile(msg, $event, openFile)">
          <PickMark :msg="msg" />
          <span class="fic" :class="fk">{{ kindLabel[fk] || 'FILE' }}</span>
          <span class="fmeta"><b :title="c.name"><span class="fhead">{{ cardName[0] }}</span><span v-if="cardName[1]" class="ftail">{{ cardName[1] }}</span></b><small><span v-if="c.review" class="reviewed" :class="{ warn: !c.review.ok }" :title="c.review.summary">{{ c.review.ok ? '검수됨' : '검수 확인 필요' }}</span><template v-if="c.shared">{{ c.shared.by }}님이 공유 · </template>{{ hint }}</small></span>
          <!-- a folder suggestion waits in the menu -->
          <span v-if="filing?.pending" class="fdot" data-test="filing-dot" role="img" aria-label="지식 정리 제안이 있어요" title="지식 정리 제안이 있어요" />
        </button>
        <button class="mbtn press" data-test="file-more" aria-haspopup="dialog" :aria-label="`${c.name} 메뉴 열기`" title="파일 메뉴" @click="moreFile(msg, $event, (m, e) => openFileMenu(e.currentTarget))"><Icon name="more" :size="16" /></button>
      </div>
      <!-- which browser task brought it back, and whether the person did it by hand on that task's screen (lib/browser.js fromTask) —
           a file that turns up late is otherwise a stranger (2026-12-01: 「이건 아마 다른 걸 거야」 of NotebookLM's own audio overview) -->
      <p v-if="c.fromTask?.title" class="ashared fromtask" data-testid="file-from-task">{{ c.fromTask.by === 'person' ? `「${c.fromTask.title}」 작업에서 받은 파일 · 직접 제어하며 받음` : `「${c.fromTask.title}」 작업에서 받은 파일` }}</p>
      <!-- a picture to look at, a sound or a video that plays right here (on the phone too) -->
      <!-- (held · right-clicked, the preview is the card too: its menu — never the phone's own callout on the picture) -->
      <MediaPreview v-if="media && mediaUrl" v-hold="holdFile(msg, onFileHold)" hold-tap :kind="media" :src="mediaUrl" :name="c.name" :origin="mediaOrigin" @open="pressFile(msg, null, openFile)" @play="sawShare(c.shared?.shareId)" />
      <small v-else-if="media && mediaErr" class="playerr">{{ mediaErr }}</small>
      <!-- 폴더에 정리 — what it did (the suggestion itself is in the card's menu): 「‘견적서’에 정리했어요 · 열기」 -->
      <p v-if="filing?.filed" class="ashared filed" data-test="filing-line"><Icon name="check" :size="12" />
        <span data-test="filing-done">{{ filing.filed.already ? `이미 ‘${filing.filed.name}’에 있어요` : `‘${filing.filed.name}’에 정리했어요` }}</span>
        <button class="alink press" data-test="filing-open" @click="filing.openFolder()">열기</button></p>
      <FileCardMenu v-if="fileMenu" :msg="msg" :filing="canFile ? filing : null" :hint="hint" :from="fileMenu.from" @close="fileMenu = null" @open="openFile" />
      <HoldHint v-if="hintHere" />
    </div>

    <!-- an agent's change in a shared folder: a variation to review and merge (lib/folders/work.js) -->
    <SkillForkCard v-else-if="msg.kind === 'folder_variation' && c.fork" :msg="msg" />
    <SkillForkAskCard v-else-if="msg.kind === 'skill_fork_ask'" :msg="msg" />
    <button v-else-if="msg.kind === 'folder_variation'" class="fvar press" @click="router.push(c.url)">
      <span class="fvh"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 4v10M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 10c0 4-6 3-12 6" /></svg>
        {{ c.skill ? `스킬 ${c.skill}` : c.folderName }} · 새 변형</span>
      <b>{{ c.title }}</b>
      <small v-if="c.summary">{{ c.summary }}</small>
      <span class="fvf">{{ (c.files || []).map((f) => f.name || f.path?.split('/').pop()).join(', ') }}</span>
      <span class="fvgo">{{ c.requested ? `반영 요청을 보냈어요 · ${c.requested.to} 님 검토 대기 →` : '검토하고 반영하기 →' }}</span>
    </button>
    <!-- process improvement numbers the assistant explained (lib/agent.js improveTurn) -->
    <ImproveCard v-else-if="msg.kind === 'improve'" :c="c" />
    <SkillShareCard v-else-if="msg.kind === 'skill_share'" class="sharecard" :skill="c.skill" :folder="c.folder" :after="c.after" />
    <SkillOfferCard v-else-if="msg.kind === 'skill_offer'" class="sharecard offercard" :msg="msg" />

    <button v-else-if="msg.kind === 'connect'" class="connect press" :class="{ done: c.state === 'done' }" :disabled="c.state === 'done'" @click="emit('connect')">
      <Icon v-if="c.state === 'done'" name="check" :size="16" />
      <svg v-else width="16" height="16" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
      {{ c.state === 'done' ? (c.doneText || '메일 연결됨') : c.text }}
    </button>

    <!-- a chip about an instance (a step waiting for me, a finished run) opens its page (server lib/engine.js) -->
    <!-- a chip about a folder (the work folder of an instance started from a mail — server lib/mailWork.js) opens it -->
    <button v-else-if="msg.kind === 'chip' && c.folder" class="chip link press" data-test="folder-chip" @click="router.push(`/folders/${encodeURIComponent(c.folder)}`)">
      <Icon :name="chipIcon[c.icon] || 'folder'" :size="16" /> <span class="ct">{{ c.text }}</span> <Icon name="chevron" :size="14" />
    </button>
    <button v-else-if="msg.kind === 'chip' && c.procMap" class="chip link press" data-test="proc-map-chip" @click="router.push(c.procMap === '-' ? '/process-map' : `/process-map?proc=${encodeURIComponent(c.procMap)}`)">
      <Icon name="panel" :size="16" /> <span class="ct">{{ c.text }}</span> <Icon name="chevron" :size="14" />
    </button>
    <button v-else-if="msg.kind === 'chip' && c.instId" class="chip link press" @click="router.push(`/routines/${encodeURIComponent(c.instId)}`)">
      <Icon :name="chipIcon[c.icon] || 'check'" :size="16" /> <span class="ct">{{ c.text }}</span> <Icon name="chevron" :size="14" />
    </button>
    <!-- 대화를 프로젝트로 (server lib/chatProject.js): in the chat 「프로젝트로 옮겼어요 · 열기」, in the project 「채팅에서 이어 온 프로젝트예요 · 원래 대화 열기」 -->
    <button v-else-if="msg.kind === 'chip' && c.project?.id" class="chip link press" data-test="moved-to-project" :data-project="c.project.id" @click="router.push(`/projects/${c.project.id}`)">
      <Icon name="folder" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span> <span class="cgo">열기</span> <Icon name="chevron" :size="14" />
    </button>
    <button v-else-if="msg.kind === 'chip' && c.fromChat" class="chip link press" data-test="from-chat" @click="router.push(c.fromChat.conversationId ? `/chat/c/${encodeURIComponent(c.fromChat.conversationId)}` : '/chat')">
      <Icon name="chat" :size="16" /> <span class="ct">{{ c.text }}</span> <span class="cgo">원래 대화 열기</span> <Icon name="chevron" :size="14" />
    </button>
    <!-- a conversation moved in from the chat (server lib/conversationMove.js): where it came from, and 「채팅으로 되돌리기」 (its mover only) -->
    <div v-else-if="msg.kind === 'chip' && c.moved?.note" class="chip planchg movednote" data-test="moved-note" :data-conv="c.moved.conv">
      <Icon name="chat" :size="16" /> <span class="ct" data-test="moved-note-text">{{ c.text }}</span>
      <span class="pacts">
        <template v-if="backAsk">
          <small class="bq" data-test="moved-back-ask">채팅으로 되돌릴까요? 프로젝트에서 이어서 나눈 이야기도 함께 옮겨요</small>
          <button class="pbtn press" :disabled="backBusy" data-test="moved-back-yes" @click="moveBack">{{ backBusy ? '되돌리는 중…' : '되돌리기' }}</button>
          <button class="pbtn press" :disabled="backBusy" data-test="moved-back-no" @click="backAsk = false">아니요</button>
        </template>
        <button v-else-if="mineMove" class="pbtn press" data-test="moved-back" @click="backAsk = true">채팅으로 되돌리기</button>
      </span>
      <small v-if="backErr" class="aerr" role="alert">{{ backErr }}</small>
    </div>
    <!-- a change of the project's plan (「프로젝트 원칙」 to people) from before it was kept in tables: told, no longer taken back from here -->
    <div v-else-if="msg.kind === 'chip' && c.planChange" class="chip planchg" data-testid="plan-change">
      <Icon name="plan" :size="16" /> <span class="ct" data-testid="plan-change-text">{{ c.text }}</span>
      <span class="pacts">
        <small v-if="c.planChange.undone" class="pdone" data-testid="plan-change-undone">되돌렸어요</small>
        <button class="pbtn press" data-testid="plan-change-open" @click="app.planOpen = msg.thread_id">원칙 보기</button>
        <!-- the words kept only — a document open or an output just made: they can run now (server lib/projectNote.js offerApply) -->
        <small v-if="c.planChange.apply?.state === 'applied'" class="pdone" data-testid="plan-change-applied">반영을 시작했어요</small>
        <button v-else-if="c.planChange.apply?.state === 'offered'" class="pbtn press pgo" :disabled="planBusy" data-testid="plan-change-apply" @click="applyPlan">지금 반영하기</button>
      </span>
      <small v-if="planErr" class="aerr">{{ planErr }}</small>
    </div>
    <!-- a browser habit of my own (server lib/browserHabitsOwn.js): 「배웠어요: <사이트> — <한 줄>」, 「되돌리기」 and 「보기」 (설정 › 습관) -->
    <div v-else-if="msg.kind === 'chip' && c.habitLearned" class="chip planchg" data-testid="habit-learned">
      <Icon name="check" :size="16" /> <span class="ct" data-testid="habit-learned-text">{{ c.text }}</span>
      <span class="pacts">
        <small v-if="c.habitLearned.undone || habitUndone" class="pdone" data-testid="habit-learned-undone">되돌렸어요</small>
        <button v-else-if="myHabit" class="pbtn press" :disabled="planBusy" data-testid="habit-learned-undo" @click="undoHabit">되돌리기</button>
        <button v-if="myHabit" class="pbtn press" data-testid="habit-learned-open" @click="router.push('/settings/habits')">보기</button>
      </span>
      <small v-if="planErr" class="aerr">{{ planErr }}</small>
    </div>
    <!-- a change of the project's principles, milestones or goals: the row only points at it, the chip reads its words -->
    <ProjectChangeChip v-else-if="msg.kind === 'chip' && c.projectChange" class="planchg" :msg="msg" />
    <!-- a change of the milestones from before they were kept in tables: told, no longer taken back from here -->
    <div v-else-if="msg.kind === 'chip' && c.milestoneChange" class="chip planchg" data-testid="milestone-change">
      <Icon name="calendar" :size="16" /> <span class="ct" data-testid="milestone-change-text">{{ c.text }}</span>
      <span class="pacts">
        <small v-if="c.milestoneChange.undone" class="pdone" data-testid="milestone-change-undone">되돌렸어요</small>
        <button class="pbtn press" data-testid="milestone-change-open" @click="app.showMilestones(msg.thread_id)">마일스톤 보기</button>
      </span>
    </div>
    <!-- 예약마다 로그인 동의 (server lib/scheduleLogins.js): may this schedule's runs sign in as me on these sites — 「허락」 · 「안 함」; the
         company policy line when the 「내 계정으로 하는 작업」 guardrail asks first -->
    <div v-else-if="msg.kind === 'chip' && c.loginAsk && c.scheduleId" class="chip planchg loginask" data-test="login-ask" :data-schedule="c.scheduleId" :data-state="loginState">
      <Icon name="key" :size="16" /> <span class="ct" data-test="login-ask-text" data-no-i18n>{{ c.text }}</span>
      <span v-if="c.loginAsk.work" class="lmeta lwork" data-test="login-ask-work"><b>할 일</b> <span data-no-i18n>{{ c.loginAsk.work }}</span></span>
      <span class="lmeta" data-test="login-ask-scope" data-no-i18n>{{ c.loginAsk.scope }}</span>
      <span v-if="c.loginAsk.policy" class="lmeta lpol" data-test="login-ask-policy" data-no-i18n>{{ c.loginAsk.policy }}</span>
      <span class="pacts">
        <small v-if="loginState === 'granted'" class="pdone" data-test="login-ask-done">{{ c.loginAsk.until ? `허락했어요 · ${dayText(c.loginAsk.until)}까지` : '허락했어요' }}</small>
        <small v-else-if="loginState === 'declined'" class="pdone" data-test="login-ask-done">허락하지 않았어요 — 예약 실행은 공개 페이지만 읽어요</small>
        <small v-else-if="loginState === 'revoked'" class="pdone" data-test="login-ask-done">허락을 거뒀어요</small>
        <template v-else>
          <small class="pdone" data-test="login-ask-until">{{ `허락하면 ${c.loginAsk.days}일 동안` }}</small>
          <button class="pbtn pgo press" :disabled="loginBusy" data-test="login-ask-grant" @click="answerLogin('grant')">허락</button>
          <button class="pbtn press" :disabled="loginBusy" data-test="login-ask-decline" @click="answerLogin('decline')">안 함</button>
        </template>
      </span>
      <small v-if="loginErr" class="aerr" role="alert">{{ loginErr }}</small>
    </div>
    <!-- …or why it is not asked: this server's switch or the company's guardrail keeps scheduled runs from signing in -->
    <div v-else-if="msg.kind === 'chip' && c.loginCapped" class="chip planchg loginask" data-test="login-capped" :data-capped="c.loginCapped">
      <Icon name="lock" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span>
    </div>
    <!-- a routine that would be costly to miss (server lib/alarms.js): 「강력 알람으로」 (rings on the Android app until 「받음」) or 「보통 알림으로」 -->
    <div v-else-if="msg.kind === 'chip' && c.alarmAsk && c.scheduleId" class="chip planchg alarmask" data-test="alarm-ask" :data-schedule="c.scheduleId">
      <Icon name="bell" :size="16" /> <span class="ct" data-test="alarm-ask-text">{{ c.text }}</span>
      <span class="pacts">
        <small v-if="alarmPicked" class="pdone" data-test="alarm-ask-done">{{ alarmPicked === 'strong' ? '강력 알람으로 정했어요' : '보통 알림으로 둘게요' }}</small>
        <template v-else>
          <button class="pbtn press" :disabled="alarmBusy" data-test="alarm-ask-strong" @click="pickAlarm('strong')">강력 알람으로</button>
          <button class="pbtn press" :disabled="alarmBusy" data-test="alarm-ask-normal" @click="pickAlarm('normal')">보통 알림으로</button>
        </template>
      </span>
      <small v-if="alarmErr" class="aerr" role="alert">{{ alarmErr }}</small>
    </div>
    <!-- a panel bound to a Google sheet (server lib/sheetPanels): the chip opens the sheet itself on Google, not in IeumOffice -->
    <button v-else-if="msg.kind === 'chip' && sheetChip" class="chip link press" data-test="gsheet-chip" :title="sheetChip" @click="openOnGoogle(c.source)">
      <Icon :name="chipIcon[c.icon] || 'panel'" :size="16" /> <span class="ct">{{ c.text }}</span> <span class="cgo">Google 시트</span>
    </button>
    <!-- what is missing to read a Google sheet: connecting Google with the signed-in account, one tap (src/googleConnect.js) — back to
         this chat afterwards; or the Google connection in Settings › Accounts -->
    <span v-else-if="msg.kind === 'chip' && c.go === 'google-connect'" class="gcwrap">
      <button class="chip link press" data-test="google-connect-chip" :data-scope="Array.isArray(c.scopes) && c.scopes.includes('drive_upload') ? 'drive_upload' : null" :disabled="gcBusy" @click="connectGoogle">
        <Icon :name="chipIcon[c.icon] || 'refresh'" :size="16" /> <span class="ct">{{ c.text }}</span> <span class="cgo">Google</span>
      </button>
      <small v-if="gcErr" class="aerr">{{ gcErr }}</small>
    </span>
    <!-- 드라이브에서 되받기 실패(server lib/driveSync.js beforeTurn): the reason and 「다시 시도」 — the restore again; the room says when it is back -->
    <span v-else-if="msg.kind === 'chip' && c.go === 'drive-restore'" class="gcwrap" data-test="drive-restore-chip">
      <span class="chip"><Icon name="alert" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span></span>
      <button class="chip link press" data-test="drive-restore-retry" :disabled="drBusy" @click="retryRestore"><Icon name="refresh" :size="16" /> <span class="cgo">{{ drBusy ? '되받는 중…' : '다시 시도' }}</span></button>
      <small v-if="drErr" class="aerr">{{ drErr }}</small>
    </span>
    <!-- 포크하기(server lib/projectForks.js): 「…님이 작업본을 만들었어요」 in the project's room opens that working copy's sub-room -->
    <button v-else-if="msg.kind === 'chip' && c.forkMade?.conv" class="chip link press" data-test="fork-made-chip" :data-conv="c.forkMade.conv" @click="router.push(topicPath(msg.thread_id, c.forkMade.conv))">
      <Icon name="branch" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span> <span class="cgo">열기</span> <Icon name="chevron" :size="14" />
    </button>
    <!-- 이 폴더 맡기기(server lib/projectHandovers.js): who handed which folder to whom, the one line asked; 받기 · 거절 · 거두기 while it waits,
         「하위 방」 once taken -->
    <div v-else-if="ho" class="forkreq hoc" data-test="handover-card" :data-handover="ho.id" :data-status="ho.status">
      <p class="fr-h"><Icon name="hand" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span></p>
      <p v-if="hoNow?.stageText" class="fr-t fr-stage" data-test="handover-card-stage" :data-stage="hoNow.stage"><span data-no-i18n>{{ hoNow.to?.name }}</span> · {{ hoNow.stageText }}</p>
      <p v-if="ho.note" class="fr-t" data-test="handover-card-note">부탁 · <span data-no-i18n>「{{ ho.note }}」</span></p>
      <p v-if="ho.answer" class="fr-t" data-no-i18n>「{{ ho.answer }}」</p>
      <div v-if="(ho.status === 'offered' && (hoTo || hoFrom)) || ho.conv" class="fr-b">
        <button v-if="(ho.status === 'offered' || (ho.status === 'accepted' && !ho.conv)) && hoTo" class="fr-go press" data-test="handover-accept" :disabled="hoBusy" @click="answerHo('accept')"><Icon name="check" :size="14" /> {{ hoBusy ? '받는 중…' : '받기' }}</button>
        <button v-if="ho.status === 'offered' && hoTo" class="fr-no press" data-test="handover-decline" :disabled="hoBusy" @click="answerHo('decline')">거절</button>
        <button v-if="ho.status === 'offered' && hoFrom && !hoTo" class="fr-no press" data-test="handover-cancel" :disabled="hoBusy" @click="answerHo('cancel')">거두기</button>
        <button v-if="ho.conv" class="fr-no press" data-test="handover-room" @click="router.push(topicPath(msg.thread_id, ho.conv))">하위 방 <Icon name="chevron" :size="13" /></button>
      </div>
      <small v-if="hoErr" class="hoerr" role="alert">{{ hoErr }}</small>
    </div>
    <!-- 병합 요청(server lib/projectForks.js request): in the project's room, the working copy's name · whose · its changed files · the line its
         maker left; 「검토」 opens the review (components/ForkReviewSheet.vue — the owner merges or sends it back there), 「하위 방」 its
         sub-room. Withdrawn · sent back · merged: the card says so (the server rewrites its words) and keeps only the way to the sub-room -->
    <div v-else-if="msg.kind === 'chip' && c.forkRequest?.id" class="forkreq" data-test="fork-request-card" :data-fork="c.forkRequest.id" :data-done="forkReqDone ? '1' : null">
      <p class="fr-h"><Icon name="branch" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span></p>
      <p class="fr-t" data-no-i18n>{{ c.forkRequest.title }}<template v-if="c.forkRequest.note"> · 「{{ c.forkRequest.note }}」</template></p>
      <ul v-if="!forkReqDone && c.forkRequest.files?.length" class="fr-f"><li v-for="f in c.forkRequest.files.slice(0, 4)" :key="f" data-no-i18n>{{ f }}</li><li v-if="c.forkRequest.changed > 4" class="more">그 밖에 {{ c.forkRequest.changed - 4 }}개</li></ul>
      <!-- a handed folder's copy asked with files changed outside its folder (12-08): how many, and which — the owner chooses in the review -->
      <template v-if="!forkReqDone && c.forkRequest.outsideN">
        <p class="fr-t fr-out" data-test="fork-request-outside" :data-n="c.forkRequest.outsideN">맡은 폴더 <span v-if="c.forkRequest.scope" data-no-i18n>「{{ c.forkRequest.scope }}/」</span> 밖 변경 {{ c.forkRequest.outsideN }}개</p>
        <ul class="fr-f fr-outl"><li v-for="f in (c.forkRequest.outside || []).slice(0, 4)" :key="f" data-no-i18n>{{ f }}</li><li v-if="c.forkRequest.outsideN > 4" class="more">그 밖에 {{ c.forkRequest.outsideN - 4 }}개</li></ul>
      </template>
      <div class="fr-b">
        <button v-if="!forkReqDone" class="fr-go press" data-test="fork-request-review" @click="app.forkReview = { threadId: msg.thread_id, forkId: c.forkRequest.id, mode: 'review' }"><Icon name="eye" :size="14" /> 검토</button>
        <button class="fr-no press" data-test="fork-request-room" @click="router.push(topicPath(msg.thread_id, c.forkRequest.conv))">하위 방 <Icon name="chevron" :size="13" /></button>
      </div>
    </div>
    <!-- 충돌 · 병합됨(server lib/projectForks.js afterMerge): a conflict opens the review (the owner picks each file's side there); merged opens its sub-room -->
    <button v-else-if="msg.kind === 'chip' && c.forkConflict?.id" class="chip link press alarm" data-test="fork-conflict-chip" :data-fork="c.forkConflict.id" @click="app.forkReview = { threadId: msg.thread_id, forkId: c.forkConflict.id, mode: 'review' }">
      <Icon name="alert" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span> <span class="cgo">보기</span> <Icon name="chevron" :size="14" />
    </button>
    <button v-else-if="msg.kind === 'chip' && c.forkMerged?.conv" class="chip link press" data-test="fork-merged-chip" :data-fork="c.forkMerged.id" @click="router.push(topicPath(msg.thread_id, c.forkMerged.conv))">
      <Icon name="check" :size="16" /> <span class="ct" data-no-i18n>{{ c.text }}</span> <span class="cgo">하위 방</span> <Icon name="chevron" :size="14" />
    </button>
    <button v-else-if="msg.kind === 'chip' && c.go === 'accounts'" class="chip link press" data-test="google-accounts-chip" @click="router.push('/settings/accounts')">
      <Icon :name="chipIcon[c.icon] || 'refresh'" :size="16" /> <span class="ct">{{ c.text }}</span> <Icon name="chevron" :size="14" />
    </button>
    <!-- (an alarm level's chip — server lib/alarms.js chipFor: data-alarm is the level kept · changed by the person's words) -->
    <div v-else-if="msg.kind === 'chip'" class="chip" :class="{ alarm: c.alarm === 'strong' }" :data-test="c.alarm === 'strong' ? 'alarm-strong-chip' : c.alarm ? 'alarm-level-chip' : null" :data-alarm="c.alarm || null"><Icon :name="chipIcon[c.icon] || 'check'" :size="16" /> {{ c.text }}</div>
    <!-- 팀 맥락 공유: 관계있지만 아직 볼 수 없는 팀원의 맥락(답 아래 요청 후보) -->
    <ReferChips v-if="msg.role === 'agent' && c.refer_id" part="requestable" :refer-id="c.refer_id" :thread="msg.thread_id" />
    <!-- a document answer's trail too (its card is above; the text answer has it under its bubble) -->
    <small v-if="raisedLine && msg.kind === 'doc'" class="raised" data-no-i18n data-test="raised-by">{{ raisedLine }}</small>
    <div v-if="(workLine || raisable) && msg.kind === 'doc'" class="wrow">
      <div v-if="workLine" class="work" :class="{ open: workOpen }" data-test="work-trail">
        <button class="wl press" :aria-expanded="workOpen" @click="workOpen = !workOpen">{{ workLine }} <span class="car">{{ workOpen ? '▴' : '▾' }}</span></button>
        <ol v-if="workOpen">
          <li v-for="(w, i) in work" :key="i"><b>{{ w.phase || w.tool }}</b><template v-if="w.n > 1"> ×{{ w.n }}</template><small v-if="workWhere(w)">{{ workWhere(w) }}</small></li>
        </ol>
      </div>
      <RaiseButton v-if="raisable" ref="raiseEl" :msg="msg" />
    </div>
    <LearnCard v-if="learns && msg.kind === 'doc'" :msg="msg" :again="raisable" @again="raiseEl?.press()" />
    <p v-if="msg.kind === 'doc' && sharedTo" class="ashared" data-test="answer-shared"><Icon name="check" :size="12" /><span>{{ sharedLine }}</span>
      <button class="alink press" data-test="answer-shared-open" @click="openRoom(sharedTo.room)">방 열기</button></p>
    <!-- 「길게 누르면 …」 — once, on a phone (src/holdHint.js) -->
    <HoldHint v-if="hintHere && msg.kind !== 'file'" />
  </div>
</template>

<style scoped src="./answerBody.css"></style>
<style scoped>
/* 넘겨받은 일의 카드에 「아니요」 — 카드만 닫는다(server lib/handoverIntent.js) */
.row.intent-gone { display: none; }
.checks { list-style: none; margin: 6px 0 0; padding: 10px 14px; border-radius: 14px; border: 1px solid var(--hairline); display: flex; flex-direction: column; gap: 5px; font-size: 13px; max-width: 560px; }
.checks li { display: flex; gap: 8px; line-height: 1.45; color: var(--text-secondary); }
.checks b { flex: none; width: 14px; text-align: center; }
.checks .ok b { color: var(--color-success, #1a7f37); }
.checks .no b { color: var(--color-danger, #d1242f); }
.checks .no span { color: var(--text-primary); }
/* the last 검수 of an edited copy (lib/review.js) */
.reviewed { display: inline-block; margin-right: 6px; padding: 0 6px; border-radius: 8px; font-size: 11px; font-weight: 600; background: rgba(60, 190, 120, .22); color: #8fe0a8; }
.reviewed.warn { background: rgba(240, 160, 40, .22); color: #ffc46b; }
.row { position: relative; display: flex; flex-direction: column; align-items: flex-start; min-width: 0; max-width: 100%; animation: blur-in .5s var(--spring) both; }
.row.r-user { align-items: flex-end; }
/* someone else's message in a shared project: on the left, under their face and name (a group room's way) */
.row.r-user.by-other { align-items: flex-start; }
.row.r-user.by-other .ts { left: auto; right: calc(100% + 24px); }
.byline { display: inline-flex; align-items: center; gap: 6px; margin: 0 0 5px 4px; font-size: 12.5px; color: var(--text-secondary); max-width: 100%; }
.byline b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* Only the opaque preview sticks within its own task. The site list, instructions and journal
   move with their row so later replies cannot scroll behind their text. The dock stays available
   once the task has passed, and on short screens where the preview would cover the controls. */
@media (min-height: 640px) {
  .row.pinned :deep(.task > .screen) { position: sticky; top: var(--preview-top, 0px); z-index: 1; }
}
.row.k-task { align-self: stretch; }
.ts { position: absolute; right: calc(100% + 24px); top: 50%; translate: 0 -50%; white-space: nowrap; font-size: 14px; color: var(--text-secondary); opacity: 0; transition: opacity .2s; pointer-events: none; text-align: right; }
.row.r-user .ts { right: auto; left: -160px; }
.row:hover .ts { opacity: 1; }
.req { font-size: 14px; color: var(--text-secondary); margin: 0 6px 6px 0; }
.queue { display: block; text-align: right; font-size: 12.5px; color: var(--text-tertiary); margin: 4px 8px 0 0; }
.to-agent { display: block; text-align: right; font-size: 12px; color: var(--text-secondary); margin: 4px 8px 0 0; }
.subtag { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 8px; font-size: 12px; color: var(--text-secondary); margin: 0 0 4px 6px; }
.subtag button { font-size: inherit; color: inherit; text-decoration: underline; text-underline-offset: 3px; }
.subtag button:hover { color: var(--text-primary); }
.via { display: block; font-size: 12px; color: var(--text-secondary); margin: 0 0 4px 6px; }
/* the answer's trail and, beside it, 「더 높은 모델로」 (under it when there is no room, or when the button is an offer) */
.wrow { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; max-width: 100%; }
.wrow .work { margin-top: 0; min-width: 0; } .wrow .work.open { flex-basis: 100%; }
.raised { display: block; margin: 5px 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
.work { max-width: min(424px, 100%); margin-top: 4px; font-size: 12.5px; color: var(--text-secondary); }
.work .wl { text-align: left; padding: 4px 8px; border-radius: 10px; color: var(--text-secondary); font-size: 12.5px; line-height: 1.45; overflow-wrap: anywhere; }
.work .car { font-size: 10px; }
.work ol { margin: 4px 0 0; padding: 8px 12px 8px 28px; border-radius: 14px; background: var(--bubble-agent-bg); }
.work li { margin: 2px 0; line-height: 1.45; overflow-wrap: anywhere; }
.work li b { font-weight: 500; color: var(--text-primary); }
.work li small { display: block; color: var(--text-tertiary); }
.taskdetail .tdbody { margin-top: 4px; padding: 10px 14px; border-radius: 14px; background: var(--bubble-agent-bg); color: var(--text-primary); }
.taskdetail .tdtext { margin: 0 0 8px; white-space: pre-line; line-height: 1.5; font-size: 13px; overflow-wrap: anywhere; word-break: keep-all; }
.taskdetail .tdh { display: block; margin: 6px 0 2px; font-weight: 600; font-size: 12.5px; color: var(--text-secondary); }
.taskdetail ol { margin: 0; padding: 0 0 0 18px; background: none; }
.deeper { margin-top: 8px; }
.deeper button { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border-radius: 9999px; font-size: 14px; font-weight: 500; background: rgba(127 127 127 / .13); color: var(--text-primary); }
.deeper small { display: inline-flex; align-items: center; gap: 4px; font-size: 13px; color: var(--text-secondary); }
.ruleask { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; max-width: min(424px, 100%); }
.ruleask button { height: 40px; padding: 0 16px; border-radius: 9999px; font-size: 14.5px; font-weight: 600; }
.ruleask .go { background: var(--color-attention); color: #fff; }
.ruleask .sub { background: rgba(127 127 127 / .13); color: var(--text-primary); font-weight: 500; }
.ruleask small { font-size: 13px; color: var(--text-secondary); }
.ruleask .aerr { flex-basis: 100%; margin: 0; font-size: 13px; color: var(--color-error); }
.tgc { width: min(424px, 100%); }
/* never wider than the column: a phone's column is narrower than 424px, and a wide table inside used to push
   the bubble past the screen's right edge (2026-11-21 recording) */
.bubble { max-width: min(424px, 100%); min-width: 0; border-radius: 24px; padding: 13px 18px; font-size: 16px; line-height: 1.6; word-break: keep-all; overflow-wrap: anywhere; transition: background-color 1s; }
/* an AI answer: as wide as the chat column — its right edge meets the composer's (2026-12-26 recording 「여기까지는 나와주는게」); a short one
   still takes only its words (change wider-answer-width) */
.bubble.agent { max-width: 100%; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); }
.bubble.user { background: var(--bubble-user-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); max-width: 512px; white-space: pre-wrap; }
.bubble.user.other { background: var(--bubble-agent-bg); box-shadow: inset 0 0 0 1px rgba(127, 127, 127, .18); }
/* a document answer: the column's whole width, as the answer it was while it was being written (change wider-answer-width) */
.row.k-doc > .hbox { width: 100%; }
.doc { position: relative; width: 100%; border-radius: 24px; padding: 8px; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(50px); backdrop-filter: blur(50px); box-shadow: var(--shadow-card); }
.doc h3 { font-size: 24px; font-weight: 400; letter-spacing: .02em; margin: 14px 14px 16px; line-height: 1.3; }
.doc .inner { background: var(--cell-bg); border-radius: 16px; padding: 14px 16px; font-size: 15px; line-height: 1.55; max-height: 150px; overflow: hidden;
  -webkit-mask-image: linear-gradient(#000 60%, transparent); mask-image: linear-gradient(#000 60%, transparent); transition: max-height .5s var(--spring); }
.doc.open .inner { max-height: 4000px; -webkit-mask-image: none; mask-image: none; }
.doc .more { position: absolute; left: 50%; bottom: -14px; translate: -50% 0; width: 32px; height: 32px; border-radius: 9999px; display: grid; place-items: center; background: var(--regular-solid-bg); box-shadow: 0 2px 10px rgba(0 0 0 / .1); }
.doc .more svg { transition: rotate .3s; }
/* (the evidence under a document answer: clear of its round ▾ button) */
.evdoc { margin-top: 22px; }
.file { display: inline-flex; align-items: center; gap: 12px; height: 64px; padding: 0 22px; border-radius: 22px; background: #1d1d1f; color: #f5f5f7; font-size: 16px; font-weight: 500; }
.file { text-align: left; }
.filerow { display: inline-flex; align-items: center; gap: 8px; max-width: 100%; }
.filerow[draggable="true"] { cursor: grab; }
/* files dragged in with a message (sent refs) */
.urefs { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; margin-top: 6px; max-width: 512px; }
.uref { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; height: 30px; padding: 0 10px 0 3px; border-radius: 15px; font-size: 12.5px; color: var(--text-primary);
  background: var(--bubble-user-bg); border: 1px solid rgba(122, 90, 245, .4); }
.uref .fx { flex: none; width: 24px; height: 24px; border-radius: 7px; display: grid; place-items: center; font-size: 8.5px; font-weight: 700; color: #fff; background: #6b6b66; }
.uref .fx.doc { background: #2b579a; } .uref .fx.xls { background: #217346; } .uref .fx.ppt { background: #c43e1c; } .uref .fx.pdf { background: #d93025; } .uref .fx.hwp { background: #1f6fd1; } .uref .fx.md { background: #3d4451; }
.uref b { font-weight: 500; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uref small { color: var(--text-secondary); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.uref.error { border-color: rgba(198, 40, 40, .45); opacity: .75; }
.uref .fx.mail { background: #7a5af5; }
.uref .fx.words { background: #3a8f74; }
.uref.matt { border-color: rgba(122, 90, 245, .45); }
.uref.dl { text-decoration: none; color: var(--text-primary); }
button.uref { text-align: left; }
.filerow .file { min-width: 0; }
.filecol { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; max-width: 100%; }
.filecol.m-audio, .filecol.m-video { width: 424px; }
.playerr { font-size: 12.5px; color: var(--text-tertiary); margin-left: 6px; }
.fvar { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; width: 424px; max-width: 100%; padding: 14px 18px; border-radius: 22px; background: var(--bubble-agent-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); text-align: left; }
.fvh { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-secondary); }
.fvar b { font-size: 16px; font-weight: 500; line-height: 1.35; }
.fvar small { font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
.sharecard { width: 424px; max-width: 100%; }
.offercard { width: 520px; }
.fvf { font-size: 12.5px; color: var(--text-tertiary); }
.fvgo { margin-top: 6px; font-size: 13.5px; font-weight: 500; color: var(--color-info); }
.fic { flex: none; width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; font-size: 11px; font-weight: 700; color: #fff; background: #6b6b66; }
.fic.hwp { background: #1f6fd1; } .fic.doc { background: #2b579a; } .fic.xls { background: #217346; } .fic.ppt { background: #c43e1c; } .fic.pdf { background: #d93025; } .fic.md { background: #3d4451; } .fic.txt { background: #5f6670; } .fic.web { background: #e44d26; } .fic.map { background: #b8860b; } .fic.cad { background: #0b6f88; } .fic.vec { background: #c2570c; } .fic.img { background: #7b3fbf; } .fic.snd { background: #0f8a5f; } .fic.vid { background: #b0223c; }
.fmeta { display: flex; flex-direction: column; min-width: 0; }
.fmeta b { display: flex; min-width: 0; font-weight: 500; white-space: nowrap; }
/* a long name is cut before its 「 (2).pdf」: two files of one name stay apart (src/downloadPlan.js nameParts) */
.fmeta .fhead { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.fmeta .ftail { flex: none; white-space: pre; }
.fmeta small { color: rgba(245, 245, 247, .62); font-size: 12.5px; }
.connect { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 9999px; background: var(--regular-solid-bg); font-size: 14px; font-weight: 500; box-shadow: 0 2px 12px rgba(0 0 0 / .06); }
.connect.done { background: var(--bubble-user-bg); color: var(--text-primary); }
.chip { display: inline-flex; align-items: center; gap: 8px; min-height: 36px; padding: 6px 14px; border-radius: 9999px; background: var(--bubble-user-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); font-size: 14px; }
.chip.link { max-width: 100%; text-align: left; color: var(--text-primary); }
.chip.link .ct { min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
.chip.link > :deep(svg) { flex: none; }
/* (a long chip — a handed folder's first line on a phone: its icon keeps its size) */
.chip > :deep(svg) { flex: none; }
.chip.planchg { flex-wrap: wrap; max-width: 100%; border-radius: 18px; padding: 7px 8px 7px 14px; gap: 6px 8px; color: var(--text-primary); }
.chip.planchg > :deep(svg) { flex: none; }
.chip.planchg .ct { flex: 1 1 180px; min-width: 0; word-break: keep-all; overflow-wrap: anywhere; line-height: 1.4; }
.chip.planchg .pacts { display: inline-flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.chip.planchg .pbtn { height: 28px; padding: 0 11px; border-radius: 14px; background: var(--cell-bg); color: var(--text-primary); font-size: 12.5px; white-space: nowrap; }
.chip.planchg .pbtn:disabled { opacity: .5; }
.chip.planchg .pbtn.pgo { background: var(--ink); color: var(--ink-inverse); font-weight: 600; }
.chip.planchg .pdone { align-self: center; color: var(--text-tertiary); font-size: 12.5px; }
.chip.planchg .aerr { flex-basis: 100%; margin: 0; font-size: 12.5px; color: var(--color-error); }
.chip.loginask .lmeta { flex-basis: 100%; padding-left: 24px; font-size: 12.5px; line-height: 1.4; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.chip.loginask .lpol { color: var(--text-primary); font-weight: 600; }
/* 병합 요청 card (server lib/projectForks.js request): a rounded card under the room's chips, its files listed, 「검토」 dark */
.forkreq { display: flex; flex-direction: column; gap: 6px; max-width: min(460px, 100%); padding: 10px 12px; border-radius: 18px; background: var(--bubble-user-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); color: var(--text-primary); }
.forkreq p { margin: 0; }
.forkreq .fr-h { display: flex; align-items: flex-start; gap: 8px; font-size: 14px; line-height: 1.4; }
.forkreq .fr-h > :deep(svg) { flex: none; margin-top: 2px; }
.forkreq .fr-t { font-size: 13px; color: var(--text-secondary); padding-left: 24px; overflow-wrap: anywhere; }
.forkreq .fr-f { margin: 0; padding: 0 0 0 40px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.forkreq .fr-f .more { list-style: none; margin-left: -14px; }
.forkreq .fr-b { display: flex; gap: 6px; padding-left: 24px; flex-wrap: wrap; }
.forkreq .fr-go { display: inline-flex; align-items: center; gap: 5px; height: 30px; padding: 0 13px; border-radius: 15px; background: #1d1d1f; color: #fff; font-size: 13px; font-weight: 600; }
:root:not([data-theme="light"]) .forkreq .fr-go { background: rgb(245 245 247); color: #1d1d1f; }
.forkreq .fr-stage { font-weight: 600; color: var(--color-info, #2a78d6); }
.forkreq .fr-out { font-weight: 600; color: var(--color-warning, #b4541a); }
:root:not([data-theme="light"]) .forkreq .fr-out { color: #f0a070; }
.forkreq .hoerr { padding-left: 24px; font-size: 12.5px; color: var(--color-error, #c62828); overflow-wrap: anywhere; }
.forkreq button:disabled { opacity: .6; }
.forkreq .fr-no { display: inline-flex; align-items: center; gap: 3px; height: 30px; padding: 0 12px; border-radius: 15px; background: var(--cell-bg); color: var(--text-primary); font-size: 13px; }
.forkreq[data-done] { opacity: .8; }
.chip.alarm > :deep(svg), .chip.alarmask > :deep(svg) { color: var(--color-error); }
.chip.movednote .bq { flex-basis: 100%; font-size: 12.5px; color: var(--text-secondary); line-height: 1.4; word-break: keep-all; overflow-wrap: anywhere; }
.planfull { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; max-width: 424px; }
.planfull .pf { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; text-align: left; padding: 8px 12px; border-radius: 14px; background: var(--cell-bg); color: var(--text-primary); font-size: 13.5px; line-height: 1.4; overflow-wrap: anywhere; }
.planfull .pf small { color: var(--text-tertiary); font-size: 11.5px; }
.planfull .pf.sub { align-self: flex-start; padding: 6px 12px; }
.planfull .pf:disabled { opacity: .5; }
.planfull > small { color: var(--text-tertiary); font-size: 12.5px; }
.planfull .aerr { margin: 0; font-size: 12.5px; color: var(--color-error); }
.replies { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.reply { height: 36px; padding: 0 16px; border-radius: 9999px; background: var(--regular-solid-bg); font-size: 14px; font-weight: 500; box-shadow: 0 2px 10px rgba(0 0 0 / .06); animation: pop-in .4s var(--spring) both; }
.list { width: 424px; max-width: 100%; border-radius: 24px; padding: 8px; display: flex; flex-direction: column; --regular-bg: var(--bubble-agent-bg); }
.lh { font-size: 13px; color: var(--text-secondary); margin: 10px 12px 6px; }
.li { text-align: left; padding: 12px; border-radius: 16px; display: flex; flex-direction: column; gap: 3px; }
.li-row { display: flex; align-items: stretch; gap: 4px; min-width: 0; }
.li-row .li { flex: 1; min-width: 0; }
.li-row .li small { overflow-wrap: anywhere; }
.li-go { flex: none; align-self: center; height: 36px; padding: 0 12px; border-radius: 15px; font-size: 12.5px; color: var(--text-secondary); border: 1px solid var(--hairline); }
.li:hover { background: var(--cell-bg); }
.li b { font-weight: 500; font-size: 15px; line-height: 1.35; }
.li small { color: var(--text-secondary); font-size: 13px; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.me { color: var(--color-attention); font-weight: 500; }
.empty { margin: 4px 12px 10px; font-size: 14px; color: var(--text-secondary); }
.ctx { cursor: pointer; display: inline-flex; align-items: center; gap: 7px; max-width: min(424px, 100%); min-height: 28px; padding: 3px 5px 3px 11px; border-radius: 9999px; background: var(--bubble-user-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); font-size: 13px; color: var(--text-primary); margin: 0 0 6px 2px; animation: blur-in .4s var(--spring) both; }
.ctx .arrow { color: var(--text-secondary); }
.ctx .tt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }
.ctx .by { flex: none; font-size: 11.5px; padding: 2px 8px; border-radius: 9999px; color: #fff; background: #64748b; font-family: ui-monospace, Menlo, monospace; }
.ctx .by.judge { background: #0284c7; } .ctx .by.logprob { background: #7c3aed; } .ctx .by.escalated { background: linear-gradient(90deg, #0284c7, #7c3aed); }
.sched { display: inline-flex; align-items: center; gap: 7px; height: 36px; padding: 0 16px; border-radius: 9999px; background: var(--regular-solid-bg); color: var(--text-primary); font-size: 14px; font-weight: 500; box-shadow: 0 2px 10px rgba(0 0 0 / .06); margin-top: 6px; }
.row.k-divider { align-items: center; }
.divider { align-self: stretch; text-align: center; font-size: 14px; color: var(--text-tertiary); padding-top: 18px; border-top: 1px solid var(--hairline); margin-top: 10px; }
.ashared { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; max-width: min(424px, 100%); min-width: 0; margin: 6px 0 0 8px; font-size: 12px; color: var(--text-secondary); overflow-wrap: anywhere; }
.ashared.filed { margin-top: 0; }
/* an answer (its bubble · its document card) and the ⋯ beside it */
.hbox { display: flex; align-items: flex-start; gap: 6px; max-width: 100%; min-width: 0; }
.hbox > .bubble, .hbox > .doc { min-width: 0; }
/* a person's words: the ⋯ on the bubble's left (the bubble keeps the row's right edge) */
.hbox.mine { justify-content: flex-end; }
/* 여러 개 고르기 of words (change multi-select-messages): picked — the bubble's outline (both themes, the info blue as a picked file's); the
   round mark on its corner (PickMark.vue — data-pick-at) */
.bubble[data-picked], .doc[data-picked] { outline: 2px solid var(--color-info, #2a78d6); outline-offset: 1px; }
.bubble[role="button"], .doc[role="button"] { cursor: pointer; }
.bubble[role="button"]:focus-visible, .doc[role="button"]:focus-visible { outline: 2px solid var(--color-info, #2a78d6); outline-offset: 3px; }
/* what follows a document answer clears its ⌄ (it hangs 14px below the card — a long 「「…」에 공유했어요 · 방 열기」 ran under it) */
.row.k-doc > .hbox + * { margin-top: 20px; }
/* ⋯ — the message's menu on a computer: shown by the message under the pointer, and to the keyboard */
.mbtn { flex: none; align-self: center; width: 28px; height: 28px; border-radius: 14px; display: grid; place-items: center; color: var(--text-secondary);
  background: var(--regular-solid-bg); border: 1px solid rgba(127, 127, 127, .2); opacity: 0; transition: opacity .12s; }
.row:hover .mbtn, .mbtn:focus-visible { opacity: 1; }
.mbtn:hover { color: var(--text-primary); }
/* an answer's bubble takes the column's whole width: its ⋯ takes none of it — just outside the bubble's right edge, and the strip between
   them keeps the message under the pointer on the way there. Where the chat has no room beside its column: ChatColumn.vue .tight */
@media (hover: hover) {
  .hbox.ans { position: relative; }
  .hbox.ans > .mbtn { position: absolute; z-index: 2; left: calc(100% + 6px); top: calc(50% - 14px); }
  .hbox.ans::after { content: ""; position: absolute; left: 100%; top: 0; bottom: 0; width: 34px; }
}
/* a phone: a long press — the ⋯ takes no room and no look, but stays for a screen reader, a switch, a tablet's keyboard (PR #126 review);
   with the keyboard's focus it shows over the answer's · card's corner */
@media (hover: none) {
  .hbox, .filerow { position: relative; }
  .mbtn:not(:focus-visible) { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
  .mbtn:focus-visible { position: absolute; top: 6px; right: 6px; z-index: 2; width: 36px; height: 36px; border-radius: 18px; box-shadow: var(--shadow-card); }
  /* (a card's: in its row, beside the card) */
  .filerow .mbtn:focus-visible { position: static; }
}
/* a folder suggestion waits in the card's menu */
.file { position: relative; }
.fdot { position: absolute; top: 9px; right: 9px; width: 9px; height: 9px; border-radius: 50%; background: #3b8cf0; box-shadow: 0 0 0 2px #1d1d1f; }
.ashared > :deep(svg) { color: var(--color-success); flex: none; }
.alink { margin-left: 4px; font-size: 12px; font-weight: 600; color: var(--text-primary); text-decoration: underline; text-underline-offset: 2px; }
.chip.link .cgo { flex: none; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
/* a phone's long press opens the answer's menu, not the text selection (as the messenger's bubbles — its 「글 선택」 gives the selection back);
   a file card's opens its menu, never the system's own callout (an audio · video player keeps its own — PR #126 last check) */
@media (pointer: coarse) { .holdable:not([data-selecting]), .file, .filecol :deep(.mp img) { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }
</style>
