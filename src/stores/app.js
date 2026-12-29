import { reactive } from 'vue'
import { defineStore } from 'pinia'
import { picksBody } from '../projectPick.js'
import { runner as localRunner, startDesktopRunner, disconnectThis } from '../localRunner.js'
import { api, stream, events, auth, sessionUser } from '../api.js'
import { newId, retryable, backoff, why, clip, retryWindow, loadUnsent, saveUnsent, forgetAllUnsent, ATTEMPT_MS } from '../sendQueue.js'
import { attachFile, dropUpload, forgetUpload } from '../attachUpload.js'
import { BASE } from '../base.js'
import { forgetPlaces } from '../shareTarget.js'
import { syncLang, isEnglish } from '../i18n/lang.js'
import { officeEditorFor, CRAFT_APPS } from '../officeEditor.js'
import { announce } from '../browserNotify.js'
import { inAndroidApp, raisePending, syncAcked, watchAcks, notifyPending } from '../androidAlarm.js'
import { hasAwareness, syncClues, pushSkill, watchClues } from '../androidAwareness.js'
// its state on the page (the profile sheet's row, the avatar's dot, Home's card — change awareness-discoverable)
import { watchAwareness } from '../awarenessStatus.js'
import { keyOf as chatKeyOf } from '../chatAgent.js'
import { readListOpen, saveListOpen } from '../threadList.js'
import { homeAtStart } from '../leftColumn.js'
import { removalKey, removedIds, restoreIds, setRemoved, visibleArtifacts } from '../artifactRemoval.js'
import { artifactScope, artifactItems, readFolded, saveFolded } from '../artifactScope.js'
import { topicOf, topicList } from '../projectTopics.js'
import { forkConvs, forkOfConv } from '../projectForks.js'
// 산출물을 폴더로 보기 · 하위 폴더 맡기기(src/folderView.js — server lib/projectHandovers.js)
import { readView, saveView, scopedItems, withFolderRef } from '../folderView.js'
// a project room's panel: 원칙 · 마일스톤 · 사람 folded so the files get the room (src/panelFolds.js — change project-panel-files-room)
import { readPanelFolds, savePanelFolds, choosePanelFold, toggleBigFiles } from '../panelFolds.js'
import { freshItems } from '../fileDrag.js'
import { applyTurnEvent, fromSnapshot } from '../turnState.js'
import { docSelectionOf, docSelectionKey, selectionMention, mentionContext, docConversation } from '../docSelection.js'
import { convOf as convsOf, convRows, asideOf } from '../convOf.js'

// the room 새 프로젝트 is making (newProject): resolves to its id, or null
let draftJob = Promise.resolve(null)
// 「더 높은 모델로」: the reading of the ladder under way (loadRaise)
let raiseJob = null
// messages not taken yet (src/sendQueue.js): the attempt under way (id → its AbortController), the rooms whose queue is being worked,
// and the composer's attachment chips each one took (id → chips — given back as they were)
const inFlight = new Map()
const working = new Set()
const tookChips = new Map()
// words taken back from a line (그만두기 · 입력창에 넣기): sent again unchanged — in the same conversation, within ten minutes — they keep their
// name: the server may have the first one already (it was on its way when it was taken back) and takes a name once. Later, the same
// words ("네", "계속") are a new message. (conversation key + words → {id, at})
const takenBack = new Map()
const TAKEN_BACK_MS = 10 * 60_000
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// turns this page saw end (turnId → when): a snapshot or a late event does not bring their cards back (src/turnState.js)
const endedTurns = new Map()

// a routed turn that came as a live event (another device, an answer after a dropped connection): the list's titles and summaries
// again, once things settle (the router writes its row as the turn ends)
// each search result chosen and each step of its find bar (app.find.seq — components/ChatColumn.vue brings each up once)
let findSeq = 0
// rooms a conversation moved into (or back to) before they were opened here: read whole when they open (onConversationMove)
const unread = new Set()
// resync (below): one at a time — asked again while one runs, it runs once more after it; what live events brought while it read
// (message ids, rooms) is kept over its snapshot. The page-back listener is put on once, however often the page boots.
let resyncing = null
let resyncAgain = false
let syncWatch = null
let visBound = false
let convReload = null
// the same for a project's sub-topics (src/projectTopics.js): threadId → timer
const topicReload = {}
// a project's working copies changed (server event project.forks): read again once things settle
const forkReload = {}
// a project's goals asked for: threadId → how many times (a late answer never lies over a newer one — loadGoals)
const goalsAsk = {}
// the same for its board; and the changes to it still on their way ({n: how many, again: something changed meanwhile})
const boardAsk = {}
const boardOut = {}
// (the change chips of a room put on screen together ask once: threadId -> the ids asked for in this moment)
const changesAsk = {}

// the open document's sheet answers here before the document is replaced or closed (setOfficeDoc)
let officeLeave = null
export function onOfficeLeave(fn) { officeLeave = fn }
// a chat file card → the document to open: a shared folder's file (folder_open) carries its folder —
// an editor of the folder edits it in place (saved into the folder), anyone else sees it read-only
export function officeDocOf(msgId, c) {
  const folder = c?.folder?.slug ? c.folder : null
  // private: a card with no address of its own (a mail's attachment — server lib/mailAttachments.js): it was opened by a short-lived signed
  // one, and an editor's save never puts an address on it
  // branch: a received share's file — its saves are commits on that conversation's branch (no 「다른 이름으로 저장」 there, OfficeSheet)
  // roomPreview: an agent's report read from its room's stored copy (server fileCards.js workspaceOpen, spec chat-artifacts GRH-02) — read
  // only, by a five-minute signed address; its 「내려받기」 asks the same way again (OfficeSheet docDownload, GRH-07)
  return { msgId, url: c.url, name: c.name, ...(folder ? { folder, readOnly: folder.editable !== true } : {}), ...(c?.private ? { private: true } : {}), ...(c?.branch ? { branch: true } : {}), ...(c?.roomPreview ? { readOnly: true, private: true, roomPreview: true } : {}) }
}

// one opening of a document in the office sheet (setOfficeDoc)
const newOpening = () => globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

// an attachment's upload, to stop it (not in the store's state: an AbortController is no data to watch)
const abortOf = new Map()
const fileOf = new Map()   // a chip's file while it is not up (attachUpload.js)
// a chip taken away: its upload stops, and what went up of it is removed
function stopChip(a) { if (a.state === 'uploading') abortOf.get(a.id)?.abort(); else if (a.state === 'error') forgetUpload(a); abortOf.delete(a.id); fileOf.delete(a.id) }
const FILES_GONE = '화면을 새로 열어 올리던 파일이 멈췄어요 · 파일을 다시 붙여 주세요(올라간 데부터 이어 올려요)'
// a kept message's files as chips again; one that never went up says it has to be attached again
const chipsOf = (u) => [...(u.files || []).map((f) => ({ id: newId(), name: f.name || '파일', size: f.size || 0, state: 'ready', result: f, error: '', job: Promise.resolve(f) })),
  ...(u.waits || []).map((f) => ({ id: newId(), name: f.name || '파일', size: f.size || 0, state: 'error', result: null, error: '파일을 다시 붙여 주세요', fixed: true, lost: true, job: Promise.resolve() }))]

// reads started early (prefetch) — taken once by the open that needs them
const pre = new Map()
const taken = (path) => { const p = pre.get(path); pre.delete(path); return p || null }

export const useApp = defineStore('app', {
  state: () => ({
    me: null,
    mainThread: null,
    projects: [],
    activeId: null,            // thread shown in the center column
    messages: {},              // threadId -> []
    drafts: {},                // threadId -> streaming text
    // messages the server has not taken yet (src/sendQueue.js): [{id, threadId, key, conv, text, context, files, refs, openDoc, agent, fresh,
    // at, state: 'waiting' | 'retrying' | 'failed', tries, error}] — asked again while the server is away, kept for the person otherwise,
    // in this browser too; the composer shows the ones of its room (Composer.vue)
    unsent: [],
    askedAt: {},               // threadId -> when this screen last sent a message there (a file the agent opens on request opens here)
    status: {},                // threadId -> live status text
    // threadId -> {turnId -> the turn as it runs}: plan, stage, to-dos, steps, notes (server lib/turnPlan.js; TurnPlanCard · TurnProgress)
    turns: {},
    turnPanel: null,           // the turn whose progress panel is open (its id), or null
    planOpen: null,            // the project whose plan sheet is open (its thread id — ProjectNote.vue, a change chip's 「원칙 보기」), or null
    // an AI answer whose 「공유」 sheet is open (AnswerShareSheet.vue — server lib/answerShare.js): {msg, step: 'menu' | 'room'}, or null
    answerShare: null,
    planTick: {},              // threadId -> bumps when the project's plan changed (server event projectNote)
    // 프로젝트를 여럿이(server lib/projectMembers.js): threadId -> bumps when its people changed (server event project.members —
    // ProjectMembers.vue reads them again); the invite sheet open ({threadId, step: 'members' | 'pick'} — ProjectInviteSheet.vue), or null
    membersTick: {},
    projectInvite: null,
    // 프로젝트 이름 바꾸기 (ProjectRenameSheet.vue — change multi-select-messages): {id, title, from}
    projectRename: null,
    // 프로젝트 마일스톤(server lib/projectMilestones.js): threadId -> bumps when its milestones changed (server event projectMilestones —
    // ProjectMilestones.vue reads them again); 「마일스톤 보기」 on a change chip asks the panel to show them ({threadId, at}), or null
    milestonesTick: {},
    milestonesFocus: null,
    // 프로젝트 목표(server lib/projectGoals.js): threadId -> GET /threads/:id/goals (null — not readable), kept here because the panel's group
    // (ProjectGoals.vue) and the sheet (ProjectGoalsSheet.vue) show the same; the tick bumps on the server event projectGoals; what is open:
    // {threadId, view: 'sheet' | 'interview' | 'draft', wire?} or null
    goals: {},
    goalsTick: {},
    goalsOpen: null,
    // the goals' board (server lib/projectBoard.js): threadId -> GET /threads/:id/board (null — not readable), read while the sheet is open
    boards: {},
    // what the project change chips say (ProjectChangeChip.vue — server lib/projectStore.js): change id -> {subject, text, reverted, revertable, …},
    // null when it cannot be read
    changes: {},
    // threadId -> the project's plan as its owner reads it (GET /threads/:id/note — ProjectNote.vue loads it), null when it cannot be read
    // (another person's room: 404): the files' pile shows it beside the files, 「산출물 · 원칙」 (ArtifactStack.vue · ArtifactList.vue)
    plans: {},
    actions: [],
    mailCard: null,            // a mail's Home card, opened: the mail as it arrived and the reply (MailReplySheet)
    mailCardFrom: null,        // where that sheet was opened: home | chat | instance | inbox (the messenger's 메일 chip) — the sheet's 「Home 카드로」 is for the others
    // the newest row of every mail card this page heard of ('action' events) — a card no longer on Home (done) still updates its sheet
    // (a follow-up action that finished: lib/mailFollow.js)
    cardRows: {},
    flashCard: null,           // a Home card to bring into view and light up once (the mail sheet's 「Home 카드로」)
    panels: [],
    panelApps: [],             // data apps (lib/panelApps) of folders I belong to
    panelAppTick: {},          // appId -> bumps when its rows change (another member, the sheet editor)
    frames: {},                // taskId -> {data,url}
    clicks: {},                // taskId -> {x,y,w,h,kind,n}: where the browser agent is about to click (the live screen's ripple)
    takeover: null,            // task id whose full view opens with 직접 제어 already on (직접 로그인)
    raise: null,               // 「더 높은 모델로」: the company's ladder as this person may climb it (server routes/raise.js GET /api/raise); null: not read yet
    draftProject: null,        // 새 프로젝트 sent, its room still being made: {tmp, id} — the chat shows the message meanwhile
    notice: null,              // a short line over the composer: {text, tone?} (새 프로젝트 could not be made, the text is back in the box; tone 'ok': a done move)
    moved: null,               // the last move of a conversation into a project or back (server lib/conversationMove.js): MainView follows it
    moveSheet: null,           // 「프로젝트로 옮기기」 open for a conversation of the chat: {conv, title, count} (components/ConversationMoveSheet.vue)
    // 프로젝트 · 대화 지우기 — 휴지통 (server lib/roomTrash.js, components/RoomTrash.vue). An item is {type: project | conversation, id, title, count?}
    trashMenu: null,           // a row's small menu: {item, at: {x, y} | null, rect: {left, top, right, bottom} | null, move?: () => void, leave?: true (someone else's project: 「프로젝트에서 나가기」, no 「삭제」)}
    trashAsk: null,            // the confirm sheet: {item, mode: delete | purge | leave}
    trashUndo: null,           // the toast after 「삭제」 with 「되돌리기」: {item, at}
    trashOpen: false,          // the trash list sheet
    trashItems: null,          // what is in the trash (null: not read yet)
    trashGone: null,           // the project or conversation on screen went to the trash (here or on another screen): {type, id, at} — MainView leaves it
    followPlace: null,         // a message sent to a conversation that moved into a project meanwhile: {place, text, chips, refs, at} — MainView goes there
    refill: null,              // …its words and files, waiting for that conversation's view to be on screen: {pid, topic, text, chips, refs, title}
    // Home's dock (the left column on a wide screen, the 홈 tab on a phone, a panel over the chat between them — src/leftColumn.js) —
    // closed at start when the chat's thread list was left open, and between a phone and a wide page (a tablet: it waits for its button)
    dockOpen: homeAtStart({ viewW: window.innerWidth, listOpen: readListOpen() }),
    // the chat's thread list (components/ThreadList.vue): the left column in place of Home on a wide screen, a sheet on a phone; opened
    // by double-clicking 「채팅」 (TopBar), remembered in this browser (src/threadList.js)
    threadList: readListOpen(),
    // the files list in the right column folded to its rail of icons (components/ArtifactList.vue), remembered in this browser
    artifactsFolded: readFolded(),
    // bumped when this device's 「내 산출물 목록에서 삭제」 · 복원 is saved (src/artifactRemoval.js — localStorage is not reactive)
    artifactRemovalRevision: 0,
    // a project's files in the box and the list: 'folders' (folder tiles, drill-down — src/folderView.js) or 'recent' (newest first, as before)
    artifactView: readView(),
    // a project room's panel: which of 원칙 · 마일스톤 · 사람 the person folded or opened, 「크게 보기」, the people's notes — remembered in this
    // browser (src/panelFolds.js); panelAuto: the groups folded for the files' room on a short page (the right column's list measures it — not kept)
    panelFolds: readPanelFolds(),
    panelAuto: [],
    mode: 'chat',              // chat | project | routine (a process instance: /routines)
    panelMode: false,          // "새 패널 만들기" composer mode
    handoff: null,             // message id of a task shown full screen
    officeDoc: null,           // {msgId, url, name} open in the IeumOffice editor
    media: null,               // {kind, url, name, editWith, edit} a picture · sound · video in the viewer (MediaViewer.vue, artifacts.js viewMedia)
    zipView: null,             // {from, name, size} a ZIP opened as a folder (ZipSheet.vue — a mail's attachment, a file card: src/zipView.js)
    docSide: false,            // that document is open beside the page, not over it (OfficeSheet) — the messenger's panel dock joins it
    // files of the app dragged onto the composer (src/fileDrag.js — a shared folder's file, an artifact, a file a teammate sent): the
    // next message is about them, the agent reads each with my access (server lib/fileRefs.js turnRefs): {key, item, name, folder, as, wait, error}
    fileRefs: [],
    // a folder of a project's files dragged onto the composer (src/fileDrag.js pfolder — 2026-12-07 08:36 녹화): one at a time, {key, thread, path,
    // name}. With a person chipped by @ the message opens 「이 폴더 맡기기」 for them; without, the AI is asked with its files (src/folderView.js folderSend)
    folderRefs: [],
    // a folder link opened (a messenger's folder card — /projects/:id?folder=<path>): the folder view opens at it ({threadId, path, at}), or null
    folderJump: null,
    mentionPerson: null,       // 「언급하기」 on a person of 「사람」 (ProjectMembers.vue): {id, name, thread} — the chat composer takes it as their @ chip
    mentionFolder: null,       // 「언급하기」 on a folder's menu (FolderView.vue): {thread, path, name} — the chat composer takes it as the folder's chip
    mentionFile: null,         // 「언급하기」 on a file's menu (FileCardMenu.vue): {item} (src/fileDrag.js mentionItem) — the chat composer takes it as a file chip;
                               // on a message's menu (AnswerShareSheet.vue): {item} (src/fileDrag.js wordsItem) — a chip of that message in the same row
    composers: 0,              // chat composers on the page (Composer.vue, not an overlay's): none — a merged working copy's room — no 「언급하기」 on a file
    attachments: [],           // files waiting in the composer: {id, name, size, state, result, error}
    newProjectPicks: null,     // 새 프로젝트: {kit, refs} — one work kit (its base) and the knowledge · skills it reads (src/projectPick.js)
    folderPicker: false,       // the composer's folder list is open (「+」 › 폴더 붙이기, 새 프로젝트's chip)
    conversations: [],         // what the context router told apart in the main chat (context_threads)
    convFilter: null,          // conversation id the main chat is narrowed to (/chat/c/:cid)
    topics: {},                // projectId -> its sub-topics as the server lists them (GET /threads/:id/topics — server lib/projectTopics.js)
    topicFilter: null,         // the sub-topic a project's view is narrowed to (/projects/:id/t/:tid)
    // 프로젝트 방에서 포크하기(server lib/projectForks.js): projectId -> {ready, forks, can: {fork, why}, limits} as GET /threads/:id/forks gave
    // it — a fork's sub-room is /projects/:id/t/<its conv>; the sheet that makes one ({threadId, from: message | null}), or null
    forks: {},
    forkSheet: null,
    // 하위 폴더 맡기기(server lib/projectHandovers.js): projectId -> {ready, handovers, can: {hand, owner, holds, why?}} as GET /threads/:id/handovers
    // gave it (read with the forks — the same event tells both changed); the sheet that hands a folder ({threadId, path}), or null
    handovers: {},
    handoverSheet: null,
    // a working copy's changes in one sheet (components/ForkReviewSheet.vue): {threadId, forkId, mode: 'request' | 'review'}, or null
    forkReview: null,
    searchOpen: false,
    // a search result chosen (components/SearchOverlay.vue — spec chat-search): the words, the message, its room, where its whole room is
    // (a project's sub-topic not showing it opens the project), seq (each pick its own: the same result again is brought up again), and
    // the room read once more for it (a message this page had not got) — the view on that room brings it up and shows the find bar
    // (components/ChatColumn.vue · FindBar.vue); null when there is none
    find: null,
    prefill: '',
    focusTick: 0,              // bumps: the chat composer takes the focus (an open document's AI 도우미 button)
    mentions: [],              // objects pointed at in an open document (@표 2, @이미지 1, @B3:D6) for the next message
    docSel: null,              // what is selected in the open document right now (OfficeEditorFrame 'selection', src/docSelection.js)
    docSelOff: '',             // …a selection put away (its chip's ✕, or sent): no chip again until the selection changes
    beforeSend: null,          // (text, mentions) => true when it took the message (OfficeSheet: an image goes to PhotoCraft)
    instances: [],
    todos: [],
    notifications: [],         // process-gpt notifications addressed to me (Home "needs action")
    agenda: { items: [], trips: [], calendar: 'none', prefs: null }, // 다가오는 약속 · 출장 준비 on Home: plans read from my rooms and mail (server lib/agenda)
    tripFocus: null,           // the plan whose 출장 준비 card a notice just opened (components/TripCard.vue scrolls to it)
    handled: [],               // work items just decided from a card (the engine catches up a moment later)
    instance: null,
    // 지금 단계 업무 화면 (/routines/:instId/work — change process-board-first-workitem-view, server lib/boards/work.js): the case's step for
    // this person; the case itself is in instance (the same as its page), so 「건 전체 보기」 opens at once
    work: null,
    booted: false,             // the first load is done (boot): a page drawn again does not wait for it once more
    localActive: {},           // instId → the card of its local CLI agent run that is on now (Home cards — server lib/localAgents)
    nextAgent: null,           // the composer's agent for the message it is sending now: {key, agent} (ComposerAgent · src/chatAgent.js)
    teamJobsTick: 0,           // bumps when a shared periodic task changes (정기 작업 나누기 — components/teamjobs): the team board and an open task read again
    missionTick: 0,             // bumps on mission run events so open lists refresh            // detail of the instance page               // text pushed into the composer from elsewhere
  }),
  getters: {
    // the open document's selection, as the composer's chip and the next message's mention (src/docSelection.js)
    docSelChip(s) { return s.docSel && docSelectionKey(s.docSel) !== s.docSelOff ? selectionMention(s.docSel) : null },
    // the thread list on screen: the chat's page, not replaced by Home's dock. Beside a document open beside the page it follows the
    // left column's rule like the project and routine lists — beside the chat where the page holds all three, else folded to a rail
    // (src/leftColumn.js, views/MainView.vue)
    threadListShown(s) { return s.mode === 'chat' && s.threadList && !s.dockOpen },
    active(s) { return s.activeId === s.mainThread?.id ? s.mainThread : s.projects.find((p) => p.id === s.activeId) },
    thread(s) {
      const all = s.messages[s.activeId] || []
      // one sub-topic of the project on screen (src/projectTopics.js) — or one of its sub-rooms (a fork's: src/projectForks.js)
      if (s.topicFilter && s.mode === 'project' && this.projectOpen) {
        const of = this.topicOf
        return all.filter((m) => of[m.id] === s.topicFilter)
      }
      // the project's room: its sub-rooms' lines are theirs, not the room's
      if (s.mode === 'project' && this.projectOpen && this.forkSet.size) {
        const of = this.topicOf
        return all.filter((m) => !this.forkSet.has(of[m.id]))
      }
      if (!s.convFilter || s.activeId !== s.mainThread?.id) return all
      const of = this.convOf
      return all.filter((m) => of[m.id] === s.convFilter)
    },
    // the view on screen is a project's (not a draft being made, not the main chat)
    projectOpen(s) { return !!s.activeId && s.projects.some((p) => p.id === s.activeId) },
    // the turns running in the view on screen, oldest first (server lib/turnPlan.js): in one conversation's (or sub-topic's) view only
    // that one's — by the message it answers, or the conversation it went to (design turnplan §3.3)
    viewTurns(s) {
      const all = Object.values(s.turns[s.activeId] || {})
      if (!all.length) return []
      const narrowed = s.convFilter || (s.topicFilter && s.mode === 'project' ? s.topicFilter : null)
      const shown = narrowed ? new Set(this.thread.map((m) => m.id)) : null
      // (the project's room: not its sub-rooms' turns — each shows in its own)
      const sub = !narrowed && s.mode === 'project' ? this.forkSet : null
      return all.filter((t) => (!narrowed || shown.has(t.msgId) || t.conversationId === narrowed) && !(sub?.size && sub.has(String(t.conversationId || '')))).sort((a, b) => (a.startedAt || 0) - (b.startedAt || 0))
    },
    // which sub-topic each message of the project on screen belongs to, and its sub-topics with message counts (src/projectTopics.js)
    topicOf(s) { return this.projectOpen ? topicOf(s.messages[s.activeId] || [], this.forkSet) : {} },
    topicList(s) { return this.projectOpen ? topicList(s.topics[s.activeId] || [], s.messages[s.activeId] || [], this.topicOf).filter((c) => !this.forkSet.has(String(c.id))) : [] },
    // the open project's working copies (src/projectForks.js), their sub-rooms' conversations, and the one on screen (/projects/:id/t/<conv>)
    forkList(s) { return this.projectOpen ? s.forks[s.activeId]?.forks || [] : [] },
    forkSet() { return forkConvs(this.forkList) },
    forkNow(s) { return s.mode === 'project' && s.topicFilter ? forkOfConv(this.forkList, s.topicFilter) : null },
    // the open project's handovers and what this person may hand (src/folderView.js mayHandHere)
    handoverList(s) { return this.projectOpen ? s.handovers[s.activeId]?.handovers || [] : [] },
    handoverCan(s) { return this.projectOpen ? s.handovers[s.activeId]?.can || null : null },
    // Which conversation each main-chat message belongs to (src/convOf.js): the router's call on an answer, and what arrives without
    // the person typing it — a scheduled run, a brief — in its own conversation, aside from the one the chat is in
    convOf(s) { return convsOf(s.messages[s.mainThread?.id] || [], { briefId: s.conversations.find((c) => c.kind === 'brief')?.id }) },
    // The files the view on screen made (src/artifactScope.js): the whole chat, one conversation of it, or a project's room — newest
    // first, each with the conversation it came from (the right column's list and the pile both show these)
    // — less the files this person took out of this room's list on this device (src/artifactRemoval.js). What a file's folder holds (the
    // composer's folder handover · asking the AI with a folder) reads artifactCandidates: a file kept out of the list is still in its folder.
    // (a project's: by path across the room — its sub-topics and sub-rooms too, so the room's messages go with it)
    artifacts(s) { return visibleArtifacts(this.artifactCandidates, this.removedArtifactIds, s.messages[s.activeId]) },
    artifactRemovalKey(s) { return removalKey(s.me?.user?.id, s.activeId) },
    removedArtifactIds(s) {
      void s.artifactRemovalRevision
      return removedIds(this.artifactRemovalKey)
    },
    artifactCandidates(s) {
      const scope = artifactScope({ mode: s.mode, activeId: s.activeId, mainId: s.mainThread?.id, convFilter: s.convFilter, topicFilter: s.topicFilter, projectIds: s.projects.map((p) => p.id) })
      if (!scope) return { scope, items: [] }
      // one sub-topic of a project: its files only — a sub-room's (a fork's) are its working copy's
      if (scope === 'topic') {
        const titles = Object.fromEntries(this.topicList.map((c) => [c.id, c.title]))
        const own = artifactItems({ scope, messages: s.messages[s.activeId] || [], convOf: this.topicOf, convFilter: s.topicFilter, titles })
        // (a handed folder's sub-room: the project's files in that folder too — it would be empty when just taken; src/folderView.js scopedItems)
        const f = this.forkNow
        if (f?.scope) {
          const of = this.topicOf
          const room = (s.messages[s.activeId] || []).filter((m) => !this.forkSet.has(of[m.id]))
          return { scope, fork: true, items: scopedItems(artifactItems({ scope: 'project', messages: room }), own, f.scope) }
        }
        return { scope, ...(f ? { fork: true } : {}), items: own }
      }
      const main = scope !== 'project'
      const titles = main ? Object.fromEntries(this.convList.map((c) => [c.id, c.title])) : {}
      // (the project's room: not what its sub-rooms made — those are in their working copies until merged)
      const of = !main && this.forkSet.size ? this.topicOf : null
      const msgs = (s.messages[s.activeId] || []).filter((m) => !of || !this.forkSet.has(of[m.id]))
      return { scope, items: artifactItems({ scope, messages: msgs, convOf: main ? this.convOf : {}, convFilter: s.convFilter, titles }) }
    },
    // conversation list: the server's titles and summaries (and kinds — a scheduled task's, the briefs'), with message counts from the chat
    convList(s) { return convRows(s.conversations, s.messages[s.mainThread?.id] || [], this.convOf) },
  },
  actions: {
    setArtifactRemoved(key, msg, removed) {
      if (key !== this.artifactRemovalKey || !this.artifactCandidates.items.some((x) => x.msg.id === msg.id)) return false
      // (a restore also takes back what hid this card — in a project, a newer card of its path taken out: src/artifactRemoval.js restoreIds)
      const also = removed ? [] : restoreIds(msg, this.removedArtifactIds, this.artifactCandidates.scope, this.messages[this.activeId])
      if (!setRemoved(key, msg, removed, undefined, also)) return false
      this.artifactRemovalRevision++
      return true
    },
    // Replacing or closing the open document: the sheet saves what is left in it first (OfficeSheet
    // registers onOfficeLeave; it answers false to stay open — a save that did not finish, said on the sheet).
    // The agent opened a file of this conversation in the office panel (office_open — server lib/officeOpen.js; 2026-12-07 it told the
    // person to open it themselves): the card opens as a tap on it would — on the screen that asked (not their other devices), in the
    // conversation on screen, while its answer runs (askedAt), and not again when it is the document already open here.
    async openAsked(d) {
      if (!d?.msgId || d.threadId !== this.activeId || !this.askedAt[d.threadId] || this.officeDoc?.msgId === d.msgId) return false
      let m = (this.messages[d.threadId] || []).find((x) => x.id === d.msgId)
      // (a card older than what this page read: what it opens is asked of the server, as a private card's is)
      if (!m) {
        const c = await api(`/messages/${encodeURIComponent(d.msgId)}/open-file`, { method: 'POST' }).catch(() => null)
        if (!c) return false
        m = { id: d.msgId, content: c }
      }
      const ed = officeEditorFor(m.content?.name || '')
      if (!ed || CRAFT_APPS.has(ed)) return false
      const A = await import('../artifacts.js')
      return (await A.openArtifact(this, null, m, { link: false }).catch(() => ({ opened: false }))).opened
    },
    async setOfficeDoc(doc) {
      // the card of the document already open, pressed again: nothing to open — the same opening goes on (its saves, its 이력 line, what
      // 「다른 이름으로 저장」 keeps of it; review #107 — a new opening of the same frame forgot the copy the card stood on)
      const cur = this.officeDoc
      if (doc && cur && doc.msgId && doc.msgId === cur.msgId && doc.url === cur.url && !!doc.readOnly === !!cur.readOnly) return true
      if (this.officeDoc && officeLeave) {
        const ok = await Promise.resolve(officeLeave()).catch(() => true)
        if (!ok) return false
      }
      // (each opening its own: what the sheet keeps about one — a failed save, a 「한 번 더 닫으면」 — ends with it, OfficeSheet)
      this.officeDoc = doc ? { ...doc, opening: newOpening() } : null
      return true
    },
    async boot() {
      // a second page of the app (back from a board, the process map, the folders — MainView is drawn again): the store is live already
      // (the events kept it so), so the page is drawn at once and what may have changed meanwhile is read behind it — the full boot held
      // the page blank for 3 · 4 seconds each time (2026-12-25 PO recording: a board's card → the instance page)
      if (this.booted && this.me && this.mainThread) {
        Promise.all([this.resync(), this.loadProcesses(), this.loadNotifications()]).catch(() => {})
        return
      }
      this.me = await api('/me')
      syncLang(this.me)
      // messages a reload or a sign-in left before the server took them: kept, and asked again where they were being
      this.unsent = loadUnsent(this.me?.user?.id).map((u) => (u.waits?.length ? { ...u, state: 'failed', error: FILES_GONE } : u.state === 'sending' ? { ...u, state: 'retrying', tries: Math.max(1, u.tries || 0) } : u))
      for (const t of new Set(this.unsent.filter((u) => u.state !== 'failed').map((u) => u.threadId))) this.runUnsent(t)
      // in the desktop app: this computer's CLI agents run this person's local steps (src/localRunner.js)
      startDesktopRunner(this.me).catch(() => {})
      ;[this.mainThread] = await api('/threads')
      this.activeId = this.mainThread.id
      await Promise.all([this.load(this.mainThread.id), this.loadActions(), this.loadPanels(), this.loadPanelApps(), this.loadProjects(), this.loadProcesses(), this.loadNotifications(), this.loadConversations(), this.loadLocalActive(), this.loadAgenda()])
      events((t, d) => this.onEvent(t, d))
      this.booted = true
      // (the page back after 30 s or more hidden — a phone's tab in the background, its live events may have stopped without a word)
      if (typeof document !== 'undefined' && !visBound) {
        visBound = true
        let hiddenAt = 0
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'hidden') hiddenAt = Date.now()
          else if (hiddenAt && Date.now() - hiddenAt >= 30_000) { hiddenAt = 0; this.resync().catch(() => {}) }
          else hiddenAt = 0
        })
      }
    },
    async load(id) {
      this.messages[id] = await api(`/threads/${id}/messages`)
      // a turn still running (the page opened or reloaded mid-turn): its card and panel come back as they are
      this.loadTurns(id)
    },
    async loadTurns(id) {
      const r = await api(`/threads/${id}/turn`).catch(() => null)
      if (!r || !Array.isArray(r.turns)) return
      // (a turn that ended while the snapshot was on the way stays ended: src/turnState.js)
      this.turns = { ...this.turns, [id]: fromSnapshot(r, endedTurns) }
      if (this.turnPanel && !Object.values(this.turns[id]).some((t) => t.turnId === this.turnPanel) && endedTurns.has(this.turnPanel)) this.turnPanel = null
    },
    // the turn.* events (server lib/turnPlan.js) → this.turns
    onTurn(type, d) {
      if (!d?.threadId || !d.turnId) return
      const all = this.turns[d.threadId] || {}
      const next = applyTurnEvent(all, type, d, endedTurns)
      if (next !== all) this.turns = { ...this.turns, [d.threadId]: next }
      if (type === 'turn.end' && this.turnPanel === d.turnId) this.turnPanel = null
      // (pressed while the answer was coming: nothing was raised — the answer's own button does it)
      if (type === 'turn.raise' && d.state === 'late') this.raiseLate()
    },
    // ---- 「더 높은 모델로」 (components/RaiseButton.vue, src/raise.js) ----
    raiseLate() { this.notice = { text: isEnglish ? 'The answer just arrived. You can raise it from the answer.' : '방금 답이 나왔어요. 더 높은 모델로 하려면 그 답에서 눌러 주세요.', tone: 'ok' } },
    // (read once when the first button is about to show, and again after a raise or a change of the company's settings)
    loadRaise(again = false) {
      if (!again && (this.raise || raiseJob)) return raiseJob
      raiseJob = api('/raise').then((r) => { this.raise = r }, () => {}).finally(() => { raiseJob = null })
      return raiseJob
    },
    patchRaise(threadId, turnId, r) {
      const t = this.turns[threadId]?.[turnId]
      if (t) this.turns = { ...this.turns, [threadId]: { ...this.turns[threadId], [turnId]: { ...t, raise: { ...(t.raise?.rung ? { rung: t.raise.rung } : {}), ...r } } } }
    },
    // a raise of a turn, followed until it goes on: the turn may run on another server, whose events do not reach this page
    async followRaise(threadId, turnId, id) {
      this.patchRaise(threadId, turnId, { state: 'raising', id })
      if (!id) return
      for (let i = 0; i < 400; i++) {
        await new Promise((ok) => setTimeout(ok, 2000))
        const t = this.turns[threadId]?.[turnId]
        if (!t || (t.raise?.id && t.raise.id !== id) || t.raise?.state === 'ready') return
        const r = await api(`/raise/${id}`).catch(() => null)
        if (!r) continue
        if (r.state === 'choosing' && t.raise?.state !== 'choosing' && !t.raise?.chosen) this.patchRaise(threadId, turnId, { state: 'choosing', id, to: r.to, tools: r.tools })
        else if (r.state === 'running' || r.state === 'done' || r.state === 'failed' || r.state === 'stopped') return this.loadTurns(threadId)
        else if (r.state === 'closed') { if (r.reason === 'late') this.raiseLate(); return this.loadTurns(threadId) }
      }
    },
    // the local CLI agent runs on now (Home cards) and one run's newest card (a push, or what a steer answered)
    async loadLocalActive() {
      const rows = await api('/local-agents/active').catch(() => null)
      if (rows) this.localActive = Object.fromEntries(rows.map((c) => [c.instId, c]))
    },
    patchLocalRun(card) {
      const on = ['queued', 'offered', 'running'].includes(card.state)
      if (on) this.localActive = { ...this.localActive, [card.instId]: card }
      else if (this.localActive[card.instId]?.jobId === card.jobId) { const { [card.instId]: _gone, ...rest } = this.localActive; this.localActive = rest }
      if (this.instance && card.instId === this.instance.inst.proc_inst_id) {
        const runs = [...(this.instance.localRuns || [])]
        const i = runs.findIndex((x) => x.jobId === card.jobId)
        if (i >= 0) runs[i] = card
        else runs.unshift(card)
        this.instance = { ...this.instance, localRuns: runs }
      }
    },
    async loadActions() { this.actions = await api('/actions') },
    async loadPanels() { this.panels = await api('/panels') },
    async loadPanelApps() { this.panelApps = await api('/panel-apps').catch(() => this.panelApps) },
    async loadConversations() { this.conversations = await api('/conversations').catch(() => []) },
    // ---------- 지우기 · 휴지통 (server lib/roomTrash.js) ----------
    async loadTrash() { this.trashItems = (await api('/trash')).items || [] },
    // 「삭제」 confirmed: the item goes to the trash; the toast offers 「되돌리기」 (an error is thrown to the sheet, which says it)
    async trashItem(item) {
      const path = item.type === 'project' ? `/threads/${item.id}/trash` : `/conversations/${encodeURIComponent(item.id)}/trash`
      const r = await api(path, { method: 'POST' })
      if (item.type === 'project') this.onTrashed('thread.trashed', { id: item.id })
      else this.onTrashed('conversation.trashed', { conv: item.id, from: this.mainThread?.id, ids: r.ids || [] })
      this.trashUndo = { item, at: Date.now() }
      if (this.trashOpen) this.loadTrash().catch(() => {})
      return r
    },
    async restoreItem(item) {
      const path = item.type === 'project' ? `/threads/${item.id}/restore` : `/conversations/${encodeURIComponent(item.id)}/restore`
      const r = await api(path, { method: 'POST' })
      if (item.type === 'project') this.onTrashed('thread.restored', r.project)
      else this.onTrashed('conversation.restored', { conv: item.id })
      if (this.trashUndo?.item?.id === item.id) this.trashUndo = null
      if (this.trashItems) this.trashItems = this.trashItems.filter((x) => !(x.type === item.type && x.id === item.id))
      return r
    },
    async purgeItem(item) {
      const path = item.type === 'project' ? `/threads/${item.id}` : `/conversations/${encodeURIComponent(item.id)}`
      const r = await api(path, { method: 'DELETE' })
      if (this.trashItems) this.trashItems = this.trashItems.filter((x) => !(x.type === item.type && x.id === item.id))
      return r
    },
    // what went to the trash or came back — from this screen (above) or another screen of this person (its live events)
    onTrashed(type, d) {
      if (type === 'thread.trashed' && d?.id) {
        this.projects = this.projects.filter((p) => p.id !== d.id)
        if (this.activeId === d.id) this.trashGone = { type: 'project', id: d.id, at: Date.now() }
      } else if (type === 'thread.restored' && d?.id) {
        if (!this.projects.some((p) => p.id === d.id)) this.projects = [d, ...this.projects]
        else this.projects = this.projects.map((p) => (p.id === d.id ? { ...p, ...d } : p))
      } else if (type === 'conversation.trashed' && d?.conv) {
        const gone = new Set(d.ids || [])
        const main = this.mainThread?.id
        if (main && this.messages[main] && gone.size) this.messages[main] = this.messages[main].filter((m) => !gone.has(m.id))
        this.conversations = (this.conversations || []).filter((c) => c.id !== d.conv)
        if (this.convFilter === d.conv) this.trashGone = { type: 'conversation', id: d.conv, at: Date.now() }
        this.loadConversations()
      } else if (type === 'conversation.restored' && d?.conv) {
        if (this.mainThread?.id) this.load(this.mainThread.id).catch(() => {})
        this.loadConversations()
      }
      if (type === 'trash' || ((type === 'thread.trashed' || type === 'conversation.trashed') && this.trashOpen)) this.loadTrash().catch(() => {})
    },
    // a project's working copies (server lib/projectForks.js) — kept as they were when the server does not answer
    async loadForks(id) {
      if (!id) return
      const [r] = await Promise.all([api(`/threads/${id}/forks`).catch(() => null), this.loadHandovers(id)])
      if (r) this.forks = { ...this.forks, [id]: { ready: !!r.ready, forks: Array.isArray(r.forks) ? r.forks : [], can: r.can || { fork: false }, limits: r.limits || null } }
    },
    // a project's handovers (server lib/projectHandovers.js) — kept as they were when the server does not answer
    async loadHandovers(id) {
      if (!id) return
      const r = await api(`/threads/${id}/handovers`).catch(() => null)
      if (r) this.handovers = { ...this.handovers, [id]: { ready: !!r.ready, handovers: Array.isArray(r.handovers) ? r.handovers : [], can: r.can || { hand: false } } }
    },
    // 「맡기기」: a folder of the project to someone of it, with a line of what is asked → the handover
    async offerHandover(threadId, { path, to, note = '', key }) {
      const h = await api(`/threads/${threadId}/handovers`, { method: 'POST', body: { path, to, note, key } })
      this.loadHandovers(threadId)
      return h
    },
    // 「받기」 → {handover, fork} (its sub-room opens) · 「거절」 {note} · 「거두기」
    async answerHandover(threadId, hid, action, body = {}) {
      const r = await api(`/threads/${threadId}/handovers/${hid}/${action}`, { method: 'POST', body })
      this.loadForks(threadId)
      return r
    },
    setArtifactView(view) {
      this.artifactView = view === 'recent' ? 'recent' : 'folders'
      saveView(this.artifactView)
    },
    // a group's head pressed (원칙 · 마일스톤 · 사람): the person's choice from now on
    setPanelFold(key, folded) {
      this.panelFolds = choosePanelFold(this.panelFolds, key, folded)
      savePanelFolds(this.panelFolds)
    },
    // 「크게 보기」: the groups on the panel folded at once — pressed again, as they were
    toggleBigFiles(keys) {
      this.panelFolds = toggleBigFiles(this.panelFolds, keys)
      savePanelFolds(this.panelFolds)
    },
    // the people's notes (ⓘ): shown until the person puts them away
    setPanelNotes(shown) {
      this.panelFolds = { ...this.panelFolds, notes: shown ? 'shown' : 'hidden' }
      savePanelFolds(this.panelFolds)
    },
    // 「포크하기」: a working copy and its sub-room (from a message of the room, or the room's menu) → the fork; its sub-room opens
    async makeFork(threadId, { from = null, title = '', key }) {
      const f = await api(`/threads/${threadId}/forks`, { method: 'POST', body: { from, title, key } })
      const cur = this.forks[threadId] || { ready: true, forks: [], can: { fork: true } }
      this.forks = { ...this.forks, [threadId]: { ...cur, forks: [...cur.forks.filter((x) => x.id !== f.id), f] } }
      return f
    },
    // one fork as an action gave it back: kept in the project's list at once (the event reads the list again after)
    forkUpdated(threadId, f) {
      const cur = this.forks[threadId]
      if (cur && f?.id) this.forks = { ...this.forks, [threadId]: { ...cur, forks: cur.forks.map((x) => (x.id === f.id ? f : x)) } }
      return f
    },
    async discardFork(threadId, forkId) {
      return this.forkUpdated(threadId, await api(`/threads/${threadId}/forks/${forkId}/discard`, { method: 'POST' }))
    },
    // 「최신 내용 받기」: the project's folder as it is now, into the working copy (its maker)
    async pullFork(threadId, forkId) {
      return this.forkUpdated(threadId, await api(`/threads/${threadId}/forks/${forkId}/pull`, { method: 'POST' }))
    },
    async withdrawFork(threadId, forkId) {
      return this.forkUpdated(threadId, await api(`/threads/${threadId}/forks/${forkId}/withdraw`, { method: 'POST' }))
    },
    // 「범위 밖 변경 되돌리기」: a handed folder's copy — what it changed outside its folder, put back as the project has it → {…fork, reverted, files}
    async revertOutside(threadId, forkId) {
      return this.forkUpdated(threadId, await api(`/threads/${threadId}/forks/${forkId}/revert-outside`, { method: 'POST' }))
    },
    // a project's sub-topics (server lib/projectTopics.js) — kept as they were when the server does not answer
    async loadTopics(id) {
      if (!id) return
      const r = await api(`/threads/${id}/topics`).catch(() => null)
      if (r) this.topics = { ...this.topics, [id]: Array.isArray(r.topics) ? r.topics : [] }
    },
    foldArtifacts(folded) {
      this.artifactsFolded = !!folded
      saveFolded(this.artifactsFolded)
    },
    // the chat's thread list open or closed (remembered in this browser); opening it puts Home's dock away — the two share the left
    // column — and fetches the list again so it shows what the router recorded last
    // a search result chosen: the view on its room brings it up (ChatColumn), the find bar goes from it
    // (seq counts every pick and step of this page — never again from 1 after the bar was put away: the view knows which it has done)
    startFind(r, words) {
      this.find = { q: String(words || '').trim(), id: r.id, threadId: r.thread_id, whole: r.whole || null, seq: ++findSeq, reloaded: false, at: r.id }
    },
    // the find bar's ↑ · ↓: the one it points at now (at), brought up by the view as a new pick of the same words
    moveFind(id) {
      if (this.find && id) this.find = { ...this.find, at: id, seq: ++findSeq, step: true }
    },
    closeFind() { this.find = null },
    setThreadList(open) {
      this.threadList = !!open
      saveListOpen(this.threadList)
      if (this.threadList) {
        this.dockOpen = false
        this.loadConversations()
      }
    },
    async loadNotifications() {
      this.notifications = await api('/notifications')
      // a background tab gets them as browser notifications (src/browserNotify.js); a click opens them (MainView)
      announce(this.notifications, (n) => window.dispatchEvent(new CustomEvent('pgl:open-notification', { detail: n })))
      // in the Android app: a strong alarm rings there until 「받음」 (src/androidAlarm.js); what was received there is put away here
      // (received ones first: an alarm received while the page was away is not raised again)
      if (inAndroidApp()) {
        watchAcks(api, () => this.loadNotifications())
        const acked = await syncAcked(api).catch(() => [])
        if (acked.length) this.notifications = await api('/notifications')
        raisePending(this.notifications)
        // 보통 · 참고 (change notification-urgency-levels): the app notifies them or not, by the person's choices there
        notifyPending(this.notifications)
      }
      // 상시 상황인식 (src/androidAwareness.js): the clues the phone judged meanwhile become Home cards; the company's criteria go to the phone
      if (hasAwareness()) {
        watchClues(api, () => this.loadNotifications(), sessionUser)
        watchAwareness()
        pushSkill(api).catch(() => {})
        const made = await syncClues(api, undefined, sessionUser()).catch(() => [])
        if (made.length) this.notifications = await api('/notifications')
      }
    },
    // 다가오는 약속 (server routes/agenda.js): the next days' plans of mine, soonest first; a server without it (older) leaves the list empty
    async loadAgenda() {
      try { const a = await api('/agenda'); this.agenda = { ...a, trips: a?.trips || [] } } catch { this.agenda = { items: [], trips: [], calendar: 'none', prefs: null } }
    },
    // 출장 준비 (server lib/agenda/trip.js): 「숙소 알아봐 줘」 (ask — an agent looks in the background) · 「이미 했어요」 (done) · 「필요 없어요」 (skip)
    async answerTrip(trip, kind) {
      const r = await api(`/agenda/${trip.id}/trip/${kind}`, { method: 'POST' })
      // (done · skip: off Home at once; ask: the card says the agent is looking)
      if (kind !== 'ask') this.agenda = { ...this.agenda, trips: (this.agenda.trips || []).filter((x) => x.id !== trip.id) }
      else if (r?.run) this.agenda = { ...this.agenda, trips: (this.agenda.trips || []).map((x) => (x.id === trip.id ? { ...x, state: 'asked', run: r.run } : x)) }
      this.loadAgenda()
      return r
    },
    // 「이건 아니에요」: off my list at once (the server keeps it as feedback and sends me no reminder)
    async dismissAgenda(item) {
      this.agenda = { ...this.agenda, items: this.agenda.items.filter((x) => x.id !== item.id) }
      try { await api(`/agenda/${item.id}/dismiss`, { method: 'POST' }) } finally { this.loadAgenda() }
    },
    // 길 안내 (server lib/agenda/place.js): 「이 곳으로 안내」 {query} · 「안내할 곳 없어요」 {none: true} — mine, for that plan's place as it is
    // now; the plan's (and its trip card's) button follows at once. A server without it, or a database before sql/088: nothing kept (the
    // map was opened already)
    async answerPlace(plan, body) {
      const r = await api(`/agenda/${plan.id}/place`, { method: 'POST', body })
      const nav = r?.nav ?? null
      this.agenda = { ...this.agenda, items: (this.agenda.items || []).map((x) => (x.id === plan.id ? { ...x, nav } : x)),
        trips: (this.agenda.trips || []).map((x) => (x.id === plan.id ? { ...x, nav } : x)) }
      return r
    },
    // 길 안내 앱: ask | naver | kakaomap | system — the person's, on every device (saving it takes no reminder back)
    async saveNav(nav) {
      const p = await api('/agenda/prefs', { method: 'PUT', body: { nav } })
      this.agenda = { ...this.agenda, prefs: { ...(this.agenda.prefs || {}), nav: p?.nav || nav, ...(p?.route ? { route: p.route } : {}) } }
      return p
    },
    // 바로 길 안내 (server lib/agenda/route.js): where exactly these words are, for this press → {state: 'go', dest, key?} | {state: 'pick',
    // cands, key?} | {state: 'search'}. The key (티맵 · 카카오내비 only) is the caller's for this one press — never put in the store.
    async findRoute(plan, { query, app }) {
      return api(`/agenda/${plan.id}/route`, { method: 'POST', body: { query, app } })
    },
    // 바로 길 안내, mine: {route: on | off} · {routeTold: true} (the first 바로 길 안내 said where the words go)
    async saveRoute(body) {
      const p = await api('/agenda/prefs', { method: 'PUT', body })
      if (p?.route) this.agenda = { ...this.agenda, prefs: { ...(this.agenda.prefs || {}), route: p.route, nav: p.nav || this.agenda.prefs?.nav } }
      return p
    },
    // 「캘린더에 추가」: in my Google Calendar (a demo mailbox records it only) — the same event already there is not made twice
    async addAgendaToCalendar(item) {
      const r = await api(`/agenda/${item.id}/calendar`, { method: 'POST' })
      if (r?.plan) this.agenda = { ...this.agenda, items: this.agenda.items.map((x) => (x.id === item.id ? r.plan : x)) }
      return r
    },
    async loadProcesses() {
      ;[this.instances, this.todos] = await Promise.all([api('/instances'), api('/todos')])
    },
    // a read the page needs, started before the app's first load is done (MainView — an instance page opened from a link): the open below
    // takes it instead of asking again
    // (a failure is the open's to show — not an unhandled rejection meanwhile)
    prefetch(path) { const p = api(path); p.catch(() => {}); pre.set(path, p); setTimeout(() => pre.delete(path), 30_000) },
    // current(): still on this instance's page once the answer comes (the person may have closed it)
    async openInstance(id, current = () => true) {
      const path = `/instances/${encodeURIComponent(id)}`
      const inst = await (taken(path) || api(path))
      if (!current()) return null
      if (!this.messages[inst.threadId]) await this.load(inst.threadId)
      if (!current()) return null
      this.instance = inst
      this.activeId = inst.threadId
      return inst
    },
    async refreshInstance() {
      if (!this.instance) return
      // (the work screen reads the case with its step: lib/boards/work.js)
      if (this.work && this.mode === 'routine' && this.work.instId === this.instance.inst.proc_inst_id) return this.refreshWork()
      this.instance = { ...await api(`/instances/${encodeURIComponent(this.instance.inst.proc_inst_id)}`) }
    },
    // 지금 단계 업무 화면: the case at its step now (step — the column the board's card was in) and its conversation (the case's own)
    async openWork(id, step = '', current = () => true) {
      const path = `/work/${encodeURIComponent(id)}${step ? `?step=${encodeURIComponent(step)}` : ''}`
      const r = await (taken(path) || api(path))
      if (!current()) return null
      if (!this.messages[r.instance.threadId]) await this.load(r.instance.threadId)
      if (!current()) return null
      this.instance = r.instance
      this.work = { ...r.work, instId: id, asked: step || '' }
      this.activeId = r.instance.threadId
      return r
    },
    async refreshWork() {
      const w = this.work
      if (!w) return
      const r = await api(`/work/${encodeURIComponent(w.instId)}${w.asked ? `?step=${encodeURIComponent(w.asked)}` : ''}`)
      if (this.work?.instId !== w.instId) return
      this.instance = r.instance
      this.work = { ...r.work, instId: w.instId, asked: w.asked }
    },
    openTodo(t) { return api(`/todos/${t.id}/open`, { method: 'POST' }) },
    async loadProjects() { this.projects = await api('/threads?kind=project') },
    // a project's people (owner first, then the members — accepted and invited) and whether this person owns it or is a member
    projectMembers(threadId) { return api(`/threads/${threadId}/members`) },
    // 프로젝트 마일스톤(server lib/projectMilestones.js): read (its owner's first open fills them — filling), one added or taken out on the
    // panel, a change taken back ({rowId} — the panel's, {chipId} — a chip's)
    projectMilestones(threadId) { return api(`/threads/${threadId}/milestones`) },
    addMilestone(threadId, body) { return api(`/threads/${threadId}/milestones`, { method: 'POST', body }) },
    // 고치기(2026-12-07 change milestone-end-date-edit): its name, first and last day ({title, date, end — null for a single day}) — the owner or whoever added it
    editMilestone(threadId, itemId, body) { return api(`/threads/${threadId}/milestones/${encodeURIComponent(itemId)}`, { method: 'PATCH', body }) },
    removeMilestone(threadId, itemId) { return api(`/threads/${threadId}/milestones/${encodeURIComponent(itemId)}`, { method: 'DELETE' }) },
    revertMilestone(threadId, body) { return api(`/threads/${threadId}/milestones/revert`, { method: 'POST', body }) },
    // 「마일스톤 보기」: the panel (the right column, or the pile's box) shows them
    showMilestones(threadId) { this.milestonesFocus = { threadId, at: Date.now() } },
    // the words of a change chip, read with those of the other chips asking now (at most 200 a request — the server's limit)
    readChange(threadId, id) {
      if (changesAsk[threadId]) { changesAsk[threadId].add(id); return }
      const asked = (changesAsk[threadId] = new Set([id]))
      setTimeout(async () => {
        delete changesAsk[threadId]
        const ids = [...asked]
        for (let i = 0; i < ids.length; i += 200) {
          const part = ids.slice(i, i + 200)
          const r = await api(`/threads/${threadId}/project-changes?ids=${part.join(',')}`).catch(() => null)
          const by = new Map((r?.changes || []).map((x) => [x.id, x]))
          // (no answer just now: what was read before stays)
          this.changes = { ...this.changes, ...Object.fromEntries(part.map((x) => [x, by.get(x) || (r ? null : this.changes[x] || null)])) }
        }
      }, 30)
    },
    // 프로젝트 목표(server lib/projectGoals.js): read; every change answers with the same shape, kept as it comes. (A read that began before a
    // change went out is older than the change's answer: dropped — the server's event reads once more.)
    async loadGoals(threadId) {
      const n = (goalsAsk[threadId] = (goalsAsk[threadId] || 0) + 1)
      let r
      try { r = await api(`/threads/${threadId}/goals`) } catch (e) { if (e.status !== 404 && e.status !== 403) return this.goals[threadId]; r = null }
      if (goalsAsk[threadId] === n) this.goals = { ...this.goals, [threadId]: r }
      return r
    },
    async goalsChange(threadId, path, method, body) {
      const r = await api(`/threads/${threadId}/goals${path}`, { method, body })
      goalsAsk[threadId] = (goalsAsk[threadId] || 0) + 1
      if (r && (Array.isArray(r.goals) || r.empty)) this.goals = { ...this.goals, [threadId]: r }
      return r
    },
    saveGoals(threadId, body) { return this.goalsChange(threadId, '', 'PUT', body) },
    // action: confirm · reject (the AI's proposal) · check · uncheck (by hand)
    goalCheck(threadId, checkId, action) { return this.goalsChange(threadId, `/checks/${encodeURIComponent(checkId)}`, 'POST', { action }) },
    goalKpi(threadId, goalId, action) { return this.goalsChange(threadId, `/kpi/${encodeURIComponent(goalId)}`, 'POST', { action }) },
    // (who: null — a new one; body: null — taken out)
    goalStakeholder(threadId, who, body) { return this.goalsChange(threadId, `/stakeholders${who ? `/${encodeURIComponent(who)}` : ''}`, who ? (body ? 'PATCH' : 'DELETE') : 'POST', body || undefined) },
    revertGoals(threadId, body) { return this.goalsChange(threadId, '/revert', 'POST', body) },
    // 목표 보드(server lib/projectBoard.js · projectBoardSay.js). Every change answers with the whole board. While one is on its way nothing read
    // meanwhile is shown — a board that holds the change but does not say so (saved) would have the page lay what it just saved onto it once more
    async loadBoard(threadId) {
      const out = boardOut[threadId]
      if (out?.n) { out.again = true; return this.boards[threadId] }
      const n = (boardAsk[threadId] = (boardAsk[threadId] || 0) + 1)
      let r
      try { r = await api(`/threads/${threadId}/board`) } catch (e) { if (e.status !== 404 && e.status !== 403) throw e; r = null }
      if (boardAsk[threadId] === n) this.boards = { ...this.boards, [threadId]: r }
      return r
    },
    async boardChange(threadId, path, method, body) {
      const out = (boardOut[threadId] ||= { n: 0, again: false })
      out.n += 1
      boardAsk[threadId] = (boardAsk[threadId] || 0) + 1
      try {
        const r = await api(`/threads/${threadId}/board${path}`, { method, body })
        this.boards = { ...this.boards, [threadId]: r }
        return r
      } finally {
        out.n -= 1
        if (!out.n && out.again) { out.again = false; this.loadBoard(threadId).catch(() => {}) }
      }
    },
    // {rev, ops, via: 'screen' | 'words' | 'reread'}
    saveBoard(threadId, body) { return this.boardChange(threadId, '/ops', 'POST', body) },
    // {changeId} — the board's record · {chipId} — a chip in the room
    revertBoard(threadId, body) { return this.boardChange(threadId, '/revert', 'POST', body) },
    setPlanners(threadId, userIds) { return this.boardChange(threadId, '/planners', 'PUT', { userIds }) },
    // the card a room's words got: {messageId, choice: save · cancel · answer · again, answers?} → its message as it is now (server lib/projectBoardChat.js)
    async boardCard(threadId, body) { const r = await api(`/threads/${threadId}/board/card`, { method: 'POST', body }); if (r.board) this.loadBoard(threadId).catch(() => {}); return r.message },
    // (nothing is saved: what the words mean, as changes to look at first — {ops, note, asks?}; ops: the changes on the screen that are not saved yet)
    sayBoard(threadId, body) { return api(`/threads/${threadId}/board/say`, { method: 'POST', body }) },
    // (these change nothing: a first set to look over, the skills for a wire)
    // 「목표 정하기」: the reading goes on behind (server lib/projectGoalJobs.js) — put in (or the one there is), and how it goes → its job or null
    startGoalsJob(threadId, body = { kind: 'start' }) { return api(`/threads/${threadId}/goals/job`, { method: 'POST', body }).then((r) => r.job) },
    stopGoalsJob(threadId) { return this.startGoalsJob(threadId, { kind: 'stop' }) },
    goalsJob(threadId) { return api(`/threads/${threadId}/goals/job`).then((r) => r.job) },
    goalSkills(threadId, wireId) { return api(`/threads/${threadId}/goals/wires/${encodeURIComponent(wireId)}/skills`, { method: 'POST', body: {} }) },
    // (kept for the record only: that it could not be kept stops nothing)
    goalPractice(threadId, wireId, body) { return api(`/threads/${threadId}/goals/wires/${encodeURIComponent(wireId)}/practices`, { method: 'POST', body }).catch(() => null) },
    goalSkillsOutside(threadId, wireId, query) { return api(`/threads/${threadId}/goals/wires/${encodeURIComponent(wireId)}/skills/outside`, { method: 'POST', body: { query } }) },
    // 「목표 보기」 · 「전체 보기」: the sheet (App.vue), on a wire when one was pressed
    // (ops: changes to look at on the board, none of them saved — a card in the room)
    showGoals(threadId, { view = 'sheet', wire = null, ops = null } = {}) { this.goalsOpen = { threadId, view, wire, ops } },
    async inviteToProject(threadId, userIds) {
      const r = await api(`/threads/${threadId}/members`, { method: 'POST', body: { userIds } })
      this.membersTick = { ...this.membersTick, [threadId]: (this.membersTick[threadId] || 0) + 1 }
      return r
    },
    // oneself: leave; someone else: the owner takes them out (an invitation not answered yet too)
    async removeProjectMember(threadId, userId) {
      const r = await api(`/threads/${threadId}/members/${userId}`, { method: 'DELETE' })
      this.membersTick = { ...this.membersTick, [threadId]: (this.membersTick[threadId] || 0) + 1 }
      if (userId === this.me?.user?.id) {
        this.projects = this.projects.filter((p) => p.id !== threadId)
        if (this.projectInvite?.threadId === threadId) this.projectInvite = null
      }
      return r
    },
    // What happened while the live events did not reach this page (src/api.js 'reconnect' — a phone that slept, a network that dropped;
    // or the page coming back after a while hidden): read again, not waited for. The 2026-12-01 recording: a turn ended while the phone
    // slept, and 50 minutes later its room still said 「찾아보는 중」 with no answer — the end, the answer and its 32 file cards were events
    // the page never got, and a reconnect read only the running turns.
    //   - the running turns (their cards and the pill's stage)
    //   - the open room's messages (an answer and its files that came unseen); what this page has not saved yet stays
    //   - each room's status: a 「…하는 중」 left by an end not seen goes, and so does 「생각하는 중」 when nothing runs there now
    resync() {
      if (resyncing) { resyncAgain = true; return resyncing }
      resyncing = (async () => {
        do { resyncAgain = false; await this.resyncOnce() } while (resyncAgain)
      })().finally(() => { resyncing = null })
      return resyncing
    },
    async resyncOnce() {
      const began = Date.now()
      const watch = (syncWatch = { msgs: new Set(), rooms: new Set() })
      try {
        const ids = [...new Set([...Object.keys(this.turns), this.activeId].filter(Boolean))]
        const open = this.activeId
        const [, msgs, main, projects] = await Promise.all([
          Promise.all(ids.map((id) => this.loadTurns(id).catch(() => {}))),
          open ? api(`/threads/${open}/messages`).catch(() => null) : null,
          api('/threads').then((r) => (Array.isArray(r) ? r[0] : null)).catch(() => null),
          api('/threads?kind=project').catch(() => null),
        ])
        // the open room: the snapshot, merged — what a live event brought or changed while it was read keeps the page's copy, and what this
        // page has not saved yet stays (unless the snapshot has it: the server's copy of a user message shown before it was saved)
        if (open && open === this.activeId && Array.isArray(msgs)) {
          const cur = this.messages[open] || []
          const has = new Set(msgs.map((m) => m.id))
          const saved = (m) => msgs.some((x) => x.role === 'user' && x.kind === 'text' && x.content?.text === m.content?.text)
          const merged = msgs.map((m) => (watch.msgs.has(m.id) ? cur.find((x) => x.id === m.id) || m : m))
          for (const m of cur) if (!has.has(m.id) && (watch.msgs.has(m.id) || (m.content?.local && !saved(m)))) merged.push(m)
          this.messages[open] = merged
        } else if (open && open !== this.activeId) {
          // (the room changed while it was read: that one is read again when opened, and the room now open is read once more)
          unread.add(open)
          resyncAgain = true
        }
        // the other rooms this page holds: read again when opened (an answer that came unseen there too)
        for (const id of Object.keys(this.messages)) if (id !== open && !id.startsWith('draft-')) unread.add(id)
        if (main && main.id === this.mainThread?.id && !watch.rooms.has(main.id)) this.mainThread = { ...this.mainThread, ...main }
        if (Array.isArray(projects)) {
          const got = new Set(projects.map((p) => p.id))
          // (a room a live event changed or added while the list was read keeps the page's copy)
          this.projects = [...projects.map((p) => (watch.rooms.has(p.id) ? this.projects.find((x) => x.id === p.id) || p : { ...(this.projects.find((x) => x.id === p.id) || {}), ...p })),
            ...this.projects.filter((p) => !got.has(p.id) && watch.rooms.has(p.id))]
        }
        // each room the server says is idle: its 「…하는 중」 goes, and 「생각하는 중」 when nothing runs there — not a room something happened
        // in while this was read, nor one this page sent to since (its turn may not be on the server yet)
        for (const t of [main, ...(Array.isArray(projects) ? projects : [])].filter(Boolean)) {
          if (t.status || watch.rooms.has(t.id) || (this.askedAt[t.id] || 0) >= began) continue
          this.status[t.id] = null
          if (!Object.values(this.turns[t.id] || {}).length && this.drafts[t.id] === '') this.drafts[t.id] = null
        }
      } finally { if (syncWatch === watch) syncWatch = null }
    },

    onEvent(type, d) {
      // (a resync reading meanwhile keeps what this brings over its snapshot)
      if (syncWatch) {
        if (type === 'message' && d?.id) { syncWatch.msgs.add(d.id); if (d.thread_id) syncWatch.rooms.add(d.thread_id) }
        else if (type === 'thread' && d?.id) syncWatch.rooms.add(d.id)
        else if ((type === 'status' || type.startsWith('turn.')) && d?.threadId) syncWatch.rooms.add(d.threadId)
      }
      if (type === 'message') {
        // (a room this page never read — a project someone just let me into: its first live line is not all of it; read whole when opened)
        if (d.thread_id && !this.messages[d.thread_id]) unread.add(d.thread_id)
        const list = (this.messages[d.thread_id] ||= [])
        const i = list.findIndex((m) => m.id === d.id)
        // the server's copy of a message shown before it was saved (새 프로젝트) takes its place
        // (only my own: in a project shared with others, someone else's message — content.by — is never my copy's)
        const byOther = !!d.content?.by?.id && !!this.me?.user?.id && d.content.by.id !== this.me.user.id
        const mine = i < 0 && d.role === 'user' && d.kind === 'text' && !byOther ? list.findIndex((m) => m.content?.local) : -1
        if (i >= 0) list[i] = d
        else if (mine >= 0) list[mine] = d
        else {
          list.push(d)
          if (d.role === 'agent' && (d.kind === 'text' || d.kind === 'doc') && !asideOf(d) && !d.content?.silent) this.drafts[d.thread_id] = null
          // a turn of the main chat the router placed: the conversation list follows (its row is written as the turn ends)
          if (d.role === 'agent' && d.thread_id === this.mainThread?.id && d.content?.context?.conversationId) {
            clearTimeout(convReload)
            convReload = setTimeout(() => this.loadConversations(), 2500)
          }
          // a project's turn answered in one of its sub-topics: the project's list follows the same way
          if (d.role === 'agent' && d.content?.conv && this.projects.some((p) => p.id === d.thread_id)) {
            clearTimeout(topicReload[d.thread_id])
            topicReload[d.thread_id] = setTimeout(() => this.loadTopics(d.thread_id), 2500)
          }
          // a document the person asked to see (folder_open: "장진영 이력서 열어 줘") opens in the editor at
          // once — on the screen that asked (not their other devices), in the conversation on screen, as the
          // answer to that message (askedAt lasts until shortly after its answer ends), once
          if (d.role === 'agent' && d.kind === 'file' && d.content?.open && d.content.url && d.thread_id === this.activeId && this.askedAt[d.thread_id]) {
            const ed = officeEditorFor(d.content.name || d.content.url)
            if (ed && !CRAFT_APPS.has(ed)) { this.setOfficeDoc(officeDocOf(d.id, d.content)); delete this.askedAt[d.thread_id] }
          }
        }
      } else if (type === 'office.open') {
        this.openAsked(d)
      } else if (type === 'conversation.moved' || type === 'conversation.unmoved') {
        this.onConversationMove(type, d)
      } else if (type === 'thread.trashed' || type === 'thread.restored' || type === 'conversation.trashed' || type === 'conversation.restored' || type === 'trash') {
        this.onTrashed(type, d)
      } else if (type === 'projectNote') {
        this.planTick = { ...this.planTick, [d.threadId]: (this.planTick[d.threadId] || 0) + 1 }
      } else if (type === 'project.forks') {
        // (a working copy made, changed, merged or discarded — by anyone of the project: its list again, once things settle)
        const id = d.thread
        if (id && this.projects.some((p) => p.id === id)) {
          clearTimeout(forkReload[id])
          forkReload[id] = setTimeout(() => this.loadForks(id), 400)
        }
      } else if (type === 'projectMilestones') {
        this.milestonesTick = { ...this.milestonesTick, [d.threadId]: (this.milestonesTick[d.threadId] || 0) + 1 }
      } else if (type === 'projectGoals') {
        this.goalsTick = { ...this.goalsTick, [d.threadId]: (this.goalsTick[d.threadId] || 0) + 1 }
      } else if (type === 'project.members') {
        this.membersTick = { ...this.membersTick, [d.threadId]: (this.membersTick[d.threadId] || 0) + 1 }
        // (taken out of a project, or left it on another device: it leaves the list)
        if (d.gone) this.projects = this.projects.filter((p) => p.id !== d.threadId)
      } else if (type === 'thread') {
        // (merged: a status-only event carries no folder, the thread keeps the one it has)
        if (d.id === this.mainThread?.id) this.mainThread = { ...this.mainThread, ...d }
        const i = this.projects.findIndex((p) => p.id === d.id)
        if (i >= 0) this.projects[i] = { ...this.projects[i], ...d }
        else if (d.kind === 'project') this.projects.unshift(d)
        if (!d.status) this.status[d.id] = null
      } else if (type === 'action') {
        if (d?.id && d.source?.mail_id) this.cardRows = { ...this.cardRows, [d.id]: d }
        const i = this.actions.findIndex((a) => a.id === d.id)
        if (d.status === 'done' || d.status === 'dismissed') { if (i >= 0) this.actions.splice(i, 1) }
        else if (i >= 0) this.actions[i] = d
        else this.actions.unshift(d)
      } else if (type === 'panel') {
        const i = this.panels.findIndex((p) => p.id === d.id)
        if (i >= 0) this.panels[i] = d
        else this.panels.push(d)
      } else if (type === 'panel.deleted') {
        this.panels = this.panels.filter((p) => p.id !== d.id)
      } else if (type === 'panelapp') {
        const i = this.panelApps.findIndex((p) => p.id === d.id)
        if (i >= 0) this.panelApps[i] = { ...this.panelApps[i], ...d }
        else this.panelApps.push(d)
      } else if (type === 'panelapp.rows') {
        this.panelAppTick[d.id] = (this.panelAppTick[d.id] || 0) + 1
      } else if (type === 'panelapp.deleted') {
        this.panelApps = this.panelApps.filter((p) => p.id !== d.id)
      } else if (type === 'panelapp.changed') {
        this.loadPanelApps()
      } else if (type === 'notifications') {
        this.loadNotifications()
      } else if (type === 'agenda') {
        this.loadAgenda()
      } else if (type === 'mission') {
        this.missionTick++
      } else if (type === 'team-jobs') {
        this.teamJobsTick++
      } else if (type === 'process') {
        this.loadProcesses()
        if (this.instance && d.instId === this.instance.inst.proc_inst_id) this.refreshInstance()
      } else if (type === 'local_run') {
        // a step runs on someone's desktop: its card follows wherever it is shown (LocalRunCard — the instance page, Home), no reload
        // (a chat message's run follows in its chat's message — not a Home card)
        if (d.card && !d.card.chat) this.patchLocalRun(d.card)
      } else if (type === 'local_presence') {
        // my PC app came on, went off or found its CLIs: the composer's agent picker looks again (ComposerAgent)
        window.dispatchEvent(new CustomEvent('pgl:local-presence', { detail: d }))
      } else if (type.startsWith('turn.')) {
        this.onTurn(type, d)
      } else if (type === 'reconnect') {
        // the live events were cut and came back (src/api.js): what happened meanwhile is read again (resync)
        this.resync().catch(() => {})
      } else if (type === 'status') {
        this.status[d.threadId] = d.text
      } else if (type === 'browser.frame') {
        this.frames[d.taskId] = d
      } else if (type === 'browser.click') {
        // hark: a ring where the agent is about to click, drawn on every view of its live screen (TaskCard, BrowserDock)
        this.clicks[d.taskId] = { ...d, n: (this.clicks[d.taskId]?.n || 0) + 1 }
      }
    },

    // composer attachments: upload starts at once, so sending only waits for what is still going
    // extra: marks on each (share: the id of a share from another app — components/ShareArrival.vue takes those back for 「다른 곳에」)
    addAttachments(list, extra = {}) {
      for (const file of [...list].slice(0, 10)) {
        // (attached again after the page was opened again: it takes the place of the one that says so, and goes on from its parts)
        this.attachments = this.attachments.filter((x) => !(x.lost && x.name === file.name && x.size === file.size))
        // (reactive: it goes on saying how far it is after a message took it — send)
        const a = reactive({ id: crypto.randomUUID(), name: file.name, size: file.size, state: 'uploading', sent: 0, wait: '', result: null, error: '', ...extra })
        fileOf.set(a.id, file)
        this.attachments.push(a)
        this.uploadChip(a)
      }
    },
    // its upload (src/attachUpload.js); again after a failure (「다시」), it goes on with what the server has
    // (taken away before it is up — its ×, or a share put somewhere else: the upload stops)
    uploadChip(a) {
      const file = fileOf.get(a.id)
      if (!file) return
      const ctl = new AbortController()
      abortOf.set(a.id, ctl)
      Object.assign(a, { state: 'uploading', wait: '', error: '', fixed: false })
      a.job = attachFile(file, { signal: ctl.signal, onProgress: (p) => { a.sent = p.sent; a.wait = p.wait } })
        .then((r) => { a.state = 'ready'; a.result = r; a.wait = ''; fileOf.delete(a.id) })
        // (fixed: asking again would not change it — over the limit, refused)
        .catch((e) => { a.state = 'error'; a.wait = ''; a.error = e.message; a.fixed = !!e.final || (e.status >= 400 && e.status < 500) })
        .finally(() => { if (abortOf.get(a.id) === ctl) abortOf.delete(a.id) })
    },
    removeAttachment(id) {
      // (a long video that is up and not sent: what is kept of it goes too — the server keeps one a message shows)
      const up = this.attachments.find((a) => a.id === id)?.result?.video
      this.dropAttachments((a) => a.id === id)
      if (up) dropUpload(up)
    },
    // the chips that match go, and their uploads still going stop
    dropAttachments(match) {
      for (const a of this.attachments.filter(match)) stopChip(a)
      this.attachments = this.attachments.filter((a) => !match(a))
    },
    // dropped files of the app → chips at once, then what each one is (or why it cannot be used) from the server
    addFileRefs(items) {
      const job = this._addFileRefs(items)
      this._refsJob = Promise.all([this._refsJob, job]).then(() => {})
      return job
    },
    // the composer's message takes them (Composer.vue submit): it waits for any still being checked, takes the usable ones and clears
    // what it took (and the refused ones, which said why). Only the composer's own send carries them — no other send of the store picks
    // up chips lying in the composer, and a message queued for a room being made keeps its own (PR #45 review).
    async takeFileRefs() {
      await this._refsJob
      const taken = this.fileRefs.filter((r) => !r.wait)
      this.fileRefs = this.fileRefs.filter((r) => r.wait)
      return taken.filter((r) => !r.error).map((r) => r.item)
    },
    async _addFileRefs(items) {
      // (a file chipped already — dropped, or 「언급하기」 on its menu — is not a second chip: src/fileDrag.js freshItems)
      const fresh = freshItems(this.fileRefs, items)
      if (!fresh.length) return
      const keys = fresh.map(() => crypto.randomUUID())
      this.fileRefs = [...this.fileRefs, ...fresh.map((it, i) => ({ key: keys[i], item: it, name: it.name || '파일', folder: it.folder || '', as: it.as || 'link', ...(it.src === 'mail' ? { from: it.from || '' } : {}),
        ...(it.src === 'mailatt' ? { subject: it.subject || '' } : {}), wait: true, error: '' }))]
      let res = []
      // (room: the chat's room the chips are for — a private message of mine is not pointed at where others read: server lib/fileRefs.js)
      try { res = (await api('/files/resolve', { method: 'POST', body: { items: fresh, ...(this.activeId ? { room: this.activeId } : {}) } })).items } catch (e) { res = fresh.map(() => ({ ok: false, error: e.message })) }
      this.fileRefs = this.fileRefs.map((r) => {
        const i = keys.indexOf(r.key)
        if (i < 0) return r
        const x = res[i]
        if (!x?.ok) return { ...r, wait: false, error: x?.error || '이 파일을 쓸 수 없어요' }
        // a mail of mine (server lib/mailMention.js): its chip says who sent it and its subject
        if (x.as === 'mail') return { ...r, wait: false, name: x.name || r.name, as: 'mail', from: x.mail?.from || r.item?.from || '', mail: x.mail || null }
        // an attachment of a mail of mine (server lib/mailAttachments.js): its chip names the file and the mail it came with
        if (x.as === 'mailatt') return { ...r, wait: false, name: x.name || r.name, as: 'mailatt', att: x.att || null, subject: x.att?.subject || r.subject || '' }
        // a message in words (its menu's 「언급하기」 — server lib/fileRefs.js wordsRef): its chip names its first line and who wrote it
        if (x.as === 'words') return { ...r, wait: false, name: x.name || r.name, as: 'words', words: x.words || null }
        return { ...r, wait: false, name: x.name || r.name, as: x.as, folder: x.ref?.folder || '', variation: x.ref?.variation || null }
      })
    },
    removeFileRef(key) { this.fileRefs = this.fileRefs.filter((r) => r.key !== key) },
    // a project's folder dropped on the composer (src/fileDrag.js validFolderItem), or 「언급하기」 on its menu: its chip — the same folder again
    // keeps its chip, another one takes its place (src/folderView.js withFolderRef)
    addFolderRef(item) {
      const next = withFolderRef(this.folderRefs, item, crypto.randomUUID())
      if (next !== this.folderRefs) this.folderRefs = next
    },
    removeFolderRef(key) { this.folderRefs = this.folderRefs.filter((r) => r.key !== key) },
    addMention(m) {
      if (!m?.label) return
      this.mentions = [...this.mentions.filter((x) => !(x.label === m.label && x.file === m.file)), m].slice(-4)
    },
    removeMention(i) { this.mentions = this.mentions.filter((_, k) => k !== i) },
    // the open document's selection as it changes (null: nothing selected, or the document closed — a chip put away may come back
    // for the same words selected again)
    setDocSel(sel, file) { this.docSel = docSelectionOf(sel, file); if (!this.docSel) this.docSelOff = '' },
    dropDocSel() { if (this.docSel) this.docSelOff = docSelectionKey(this.docSel) },
    // attachments: the files this message carries when they were taken earlier (a message queued while 새 프로젝트's room is made)
    // opts.fresh: 「이미 한 요청」 카드의 「그래도 새로 하기」·허락 뒤 다시 답하기 — 서버가 같은 요청 알아보기를 건너뛴다
    // opts.agent: who answers — 'default' (the server's agent) or a CLI on my PC ('claude-code' · 'codex', server lib/localAgents/chat.js);
    // unless given, the composer's choice for this chat when it was the composer that sent it (nextAgent), else 'default'
    // opts.noPc: words sent back to 기본 from a run on the person's PC (LocalRunCard 「기본으로 다시 보내기」) — the server never hands them back
    // to that PC (server lib/localAgents/handoff.js, change my-pc-handoff)
    // opts.answers: the agent's question card this was sent from (its reply buttons — components/Message.vue): the server resumes the run
    // that asked when that card still waits (server lib/hitlResume.js)
    // opts.deeper: the answer written here whose 「더 깊게 조사할까요?」 was pressed (components/Message.vue): the server hands its question and
    // that answer to the agent (server lib/quickAnswer.js)
    async send(text, threadId = this.activeId, context, attachments, opts = {}) {
      const picked = this.nextAgent
      this.nextAgent = null
      // mentions: the chips read first in the message; where each one is goes to the agent — the open document's selection too
      // (its chip goes with this message, then stays away until the selection changes)
      const sel = this.docSelChip
      if (sel) this.dropDocSel()
      const mentions = [...this.mentions, ...(sel ? [sel] : [])]
      if (mentions.length) {
        this.mentions = []
        if (this.beforeSend && (await this.beforeSend(text, mentions, threadId))) return
        text = `${mentions.map((m) => `@${m.label}`).join(' ')} ${text}`
        context = [context, mentionContext(mentions, isEnglish)].filter(Boolean).join('\n\n')
      }
      const pending = attachments || this.attachments
      if (!attachments) this.attachments = []
      // files dragged onto the composer: only what the composer gave this message (opts.refs, takeFileRefs)
      const refs = Array.isArray(opts.refs) ? opts.refs : []
      // (what is not up yet: the message waits for it in the unsent list, said over the box, and is sent once by itself when all of it is up —
      // runUnsent. One that cannot go up keeps the message here: it is never sent without a file the person attached, unsaid)
      const files = pending.filter((a) => a.result).map((a) => a.result)
      const waits = pending.filter((a) => !a.result).map((a) => ({ name: a.name, size: a.size }))
      // asked from inside one conversation's view: it continues that conversation — and inside one sub-topic of a project, that
      // sub-topic (server lib/projectTopics.js: the router is not asked)
      const conv = this.convFilter && threadId === this.mainThread?.id ? this.convList.find((c) => c.id === this.convFilter) : null
      const inTopic = this.topicFilter && this.mode === 'project' && threadId === this.activeId && this.projects.some((p) => p.id === threadId)
      const topic = inTopic ? this.topicList.find((c) => c.id === this.topicFilter) || { id: this.topicFilter } : null
      const chosen = conv ? { id: conv.id, title: conv.title } : this.convFilter && threadId === this.mainThread?.id ? { id: this.convFilter }
        : topic ? { id: topic.id, title: topic.title || '' } : null
      // an editable document open in the editor (OfficeSheet): the message is about it, even when its
      // live link (src/liveLink.js) is down — the server still edits it in place (lib/agent.js delegate)
      const d = this.officeDoc, ed = d && !d.readOnly ? officeEditorFor(d.name || d.url) : null
      // (opening: which opening of it this page has — the office host lists it with the live session, so the turn edits this page's editor
      // when the same file is open in two places — server lib/craftLive.js liveHint)
      const openDoc = ed && !CRAFT_APPS.has(ed) && d.name ? { app: 'ieumoffice', file: d.name, name: d.name, editor: ed, ...(d.msgId ? { msgId: d.msgId } : {}), ...(d.url ? { url: d.url } : {}), ...(d.opening ? { opening: d.opening } : {}) } : undefined
      // …and it stays in the conversation the document is in: the context router does not file it under a new topic (src/docSelection.js)
      const docConv = openDoc ? docConversation({ doc: d, threadId, mainId: this.mainThread?.id, convOf: this.convOf, convList: this.convList, chosen }) : null
      const conversation = chosen || docConv || undefined
      const key = chatKeyOf(threadId, conversation?.id)
      const agent = opts.agent || (picked && picked.key === key ? picked.agent : 'default')
      // Each message is named (src/sendQueue.js newId — the server takes a name once, lib/sendOnce.js) and kept until the server takes it:
      // a server away for a moment (a deploy's restart — 2026-11-27 recording) is asked again, anything else is kept for the person.
      const back = takenBack.get(`${key}\n${text}`)
      takenBack.delete(`${key}\n${text}`)
      const again = back && Date.now() - back.at < TAKEN_BACK_MS ? back.id : null
      const entry = { id: again || newId(), ...(opts.modelRetry ? { modelRetry: opts.modelRetry } : {}), threadId, key, conv: conversation || null, text, context, files, ...(waits.length ? { waits } : {}), refs, openDoc, agent, fresh: !!opts.fresh, ...(opts.noPc ? { noPc: true } : {}), ...(opts.answers ? { answers: String(opts.answers) } : {}), ...(opts.deeper ? { deeper: String(opts.deeper) } : {}), at: Date.now(), tries: 0 }
      tookChips.set(entry.id, pending)
      // behind a message of this room not taken yet: it waits its turn (the server answers them in the order they reach it)
      if (this.unsent.some((u) => u.threadId === threadId && u.state !== 'failed')) { this.keepUnsent({ ...entry, state: 'waiting' }); this.runUnsent(threadId); return }
      if (waits.length) { this.keepUnsent({ ...entry, state: 'uploading' }); this.runUnsent(threadId); return }
      // kept from the first try on (state 'sending' — no line for it): a reload while the first try hangs (a gateway may take 15 – 100 s to
      // give up) does not lose it; at the next start it is sent again under its name
      this.keepUnsent({ ...entry, state: 'sending' })
      const r = await this.trySend(entry, (ev, data) => {
        // a document whose card is in no conversation: the one its first message went to is the document's from now on
        const went = ev === 'done' && data?.content?.context?.conversationId
        if (went && openDoc && !docConv && !chosen && this.officeDoc === d && threadId === this.mainThread?.id) this.officeDoc = { ...d, conv: went }
      })
      if (r.accepted) { tookChips.delete(entry.id); return r.finished }
      // (taken back meanwhile: nothing more)
      if (!this.unsent.some((x) => x.id === entry.id)) return
      if (this.followMoved(entry, r.error)) return
      if (retryable(r.error)) { this.patchUnsent(entry.id, { state: 'retrying', tries: 1, error: why(r.error) }); this.runUnsent(threadId); return }
      this.failUnsent(entry, r.error)
    },
    // One attempt: resolves the moment the server took the message ({accepted: true, finished — the whole answer}) or did not ({error});
    // the answer streams into the room's draft as it always did. A message taken leaves the unsent list at once — its line goes before
    // the answer is written, so 「그만두기」 is never offered for a message already in the room.
    async trySend(entry, extra) {
      const { threadId } = entry
      const ctl = typeof AbortController === 'function' ? new AbortController() : null
      inFlight.set(entry.id, ctl)
      // (no answer at all for a while — a gateway that has not given up: given up here and asked again under the same name)
      let timedOut = false
      const timer = setTimeout(() => { timedOut = true; ctl?.abort() }, ATTEMPT_MS)
      this.drafts[threadId] = ''
      const asked = this.askedAt[threadId] = Date.now()
      let ended = false, accepted = false, took
      const tookIt = new Promise((ok) => { took = ok })
      const run = stream(`/threads/${threadId}/messages`, { text: entry.text, context: entry.context, files: entry.files, conversation: entry.conv || undefined, openDoc: entry.openDoc,
        ...(entry.refs?.length ? { refs: entry.refs } : {}), ...(entry.fresh ? { fresh: true } : {}), ...(entry.agent && entry.agent !== 'default' ? { agent: entry.agent } : {}),
        ...(entry.modelRetry ? { modelRetry: entry.modelRetry } : {}), ...(entry.answers ? { answers: entry.answers } : {}), ...(entry.deeper ? { deeper: entry.deeper } : {}), ...(entry.noPc ? { noPc: true } : {}), clientId: entry.id }, (ev, data) => {
        if (ev === 'delta' && this.drafts[threadId] != null) this.drafts[threadId] += data.d
        // the draft was an interim text after all (a tool call followed it — server lib/turnPlan.js): back to 「생각하는 중」
        if (ev === 'retract' && this.drafts[threadId] != null) this.drafts[threadId] = ''
        if (ev === 'done' || ev === 'error') { ended = true; this.drafts[threadId] = null }
        extra?.(ev, data)
      }, { signal: ctl?.signal, onAccepted: () => { accepted = true; clearTimeout(timer); inFlight.delete(entry.id); this.dropUnsent(entry.id); took() } })
      const outcome = run.then(() => null, (e) => (timedOut && !accepted ? Object.assign(e, { timedOut: true }) : e))
      const finished = outcome.then((e) => {
        if (!accepted) return
        if (e) console.warn('[send]', e.message)
        // the connection dropped before the answer (a proxy cutting a long request, a server restart):
        // stop showing "생각하는 중"; the answer, if it comes, arrives as a live event
        if (!ended) { this.drafts[threadId] = null; this.load(threadId).catch(() => {}) }
        // the answer's cards come as live events, a moment after it ends; a dropped connection waits longer
        setTimeout(() => { if (this.askedAt[threadId] === asked) delete this.askedAt[threadId] }, ended ? 15_000 : 10 * 60_000)
        if (threadId === this.mainThread?.id) this.loadConversations()
        else if (this.projects.some((p) => p.id === threadId)) this.loadTopics(threadId)
      })
      const first = await Promise.race([tookIt.then(() => null), outcome])
      clearTimeout(timer)
      if (accepted) return { accepted: true, finished }
      inFlight.delete(entry.id)
      this.drafts[threadId] = null
      return { accepted: false, error: first || Object.assign(new Error('no answer'), { accepted: false }) }
    },
    // The room's messages not taken yet, asked again one at a time in the order they were sent, each for retryWindow() from its first
    // try (2 s, 4 s … 15 s apart). One worker per room.
    async runUnsent(threadId) {
      if (working.has(threadId)) return
      working.add(threadId)
      try {
        for (;;) {
          const u = this.unsent.find((x) => x.threadId === threadId && x.state !== 'failed')
          if (!u) break
          // (the room's first message still on its first try — send() has it: the ones behind it wait)
          if (u.state === 'sending' && inFlight.has(u.id)) { await sleep(300); continue }
          if (u.waits?.length) { await this.waitUploads(u); continue }
          if (Date.now() - (u.at || 0) > retryWindow()) { this.failUnsent(u, null, u.error); continue }
          if (u.tries) { u.state = 'retrying'; this.saveUnsent(); await sleep(backoff(u.tries)) }
          // (taken back or put aside meanwhile)
          const now = this.unsent.find((x) => x.id === u.id && x.state !== 'failed')
          if (!now) continue
          now.state = now.tries || now.state !== 'sending' ? 'retrying' : 'sending'
          const r = await this.trySend(now)
          if (r.accepted) { tookChips.delete(now.id); continue }
          if (!this.unsent.some((x) => x.id === now.id)) continue
          if (this.followMoved(now, r.error)) continue
          if (retryable(r.error)) { now.tries = (now.tries || 0) + 1; now.error = why(r.error); this.saveUnsent(); continue }
          this.failUnsent(now, r.error)
        }
      } finally { working.delete(threadId) }
    },
    // a message whose files are still going up (send): until all are up — then it is sent, once — or one of them fails
    async waitUploads(u) {
      if (u.state !== 'uploading') this.patchUnsent(u.id, { state: 'uploading' })
      const chips = tookChips.get(u.id) || []
      const here = () => this.unsent.some((x) => x.id === u.id && x.state === 'uploading')
      while (here() && chips.some((a) => a.state === 'uploading')) await sleep(200)
      if (!here()) return
      const bad = chips.find((a) => !a.result)
      if (bad || !chips.length) { this.failUnsent(this.unsent.find((x) => x.id === u.id), null, bad ? `첨부 파일을 올리지 못했어요(${clip(bad.name, 24)}) · ${bad.error}` : FILES_GONE); return }
      // (the time to ask again counts from here — for what waited behind it in this room too)
      this.unsent = this.unsent.map((x) => (x.id === u.id ? { ...x, files: chips.map((a) => a.result), waits: undefined, state: 'sending', tries: 0, at: Date.now() }
        : x.threadId === u.threadId && x.state === 'waiting' ? { ...x, at: Date.now() } : x))
      this.saveUnsent()
    },
    // how far a waiting message's files are → {sent, size, wait}
    unsentUpload(id) {
      const chips = tookChips.get(id) || []
      return { sent: chips.reduce((n, a) => n + (a.result ? a.size : a.sent || 0), 0), size: chips.reduce((n, a) => n + a.size, 0), wait: chips.find((a) => a.wait)?.wait || '' }
    },
    // can 「다시 보내기」 do it: not when a file it needs is not on this page any more (a reload), or would be refused again
    canRetryUnsent(u) { return !u.waits?.length || !!tookChips.get(u.id)?.every((a) => a.result || !a.fixed) },
    // Sent from a page still open on a conversation that has since moved into a project (409 moved — server lib/conversationMove.js): not a
    // failure to keep here — the page goes to the project's conversation with the words back in its composer (MainView, this.followPlace)
    // (PR #125 review 10)
    // Every message kept for that conversation goes along — the words joined in the order they were sent, their files and dragged files back
    // as chips (as a 새 프로젝트 that could not be made gives them back) — not only the one the server answered (PR #125 final check 2)
    followMoved(u, error) {
      if (error?.code !== 'moved' || !error.place?.project?.id) return false
      const list = this.unsent.filter((x) => x.threadId === u.threadId && x.key === u.key)
      if (!list.some((x) => x.id === u.id)) list.unshift(u)
      const chips = []
      const refs = []
      for (const x of list) {
        chips.push(...(tookChips.get(x.id) || chipsOf(x)))
        refs.push(...(x.refs || []))
        tookChips.delete(x.id)
      }
      const gone = new Set(list.map((x) => x.id))
      this.unsent = this.unsent.filter((x) => !gone.has(x.id))
      this.saveUnsent()
      this.followPlace = { place: error.place, text: list.map((x) => x.text).filter(Boolean).join('\n'), chips, refs, at: Date.now() }
      return true
    },
    keepUnsent(u) { this.unsent = [...this.unsent.filter((x) => x.id !== u.id), u]; this.saveUnsent() },
    // a kept message changed in its place (the room's order stays)
    patchUnsent(id, patch) { this.unsent = this.unsent.map((x) => (x.id === id ? { ...x, ...patch } : x)); this.saveUnsent() },
    dropUnsent(id) { if (this.unsent.some((x) => x.id === id)) { this.unsent = this.unsent.filter((x) => x.id !== id); this.saveUnsent() } },
    saveUnsent() { saveUnsent(this.me?.user?.id, this.unsent) },
    // not taken, and not asked again (a refusal, the server away past the window, a sign-in gone): kept for the person — its line offers
    // 다시 보내기 · 입력창에 넣기 · 지우기, and an empty composer of its own conversation takes it back at once (Composer.vue)
    failUnsent(u, error, said) {
      const row = { ...u, state: 'failed', error: said || why(error) }
      this.unsent = this.unsent.some((x) => x.id === u.id) ? this.unsent.map((x) => (x.id === u.id ? row : x)) : [...this.unsent, row]
      this.dropLocalCopy(row)
      this.saveUnsent()
    },
    // a new project's message shown before its room existed (newProject): it is not in the room after all
    dropLocalCopy(u) {
      const list = this.messages[u.threadId]
      if (list?.some((m) => m.content?.local && m.content?.text === u.text)) this.messages[u.threadId] = list.filter((m) => !(m.content?.local && m.content?.text === u.text))
    },
    // 그만두기 · 입력창에 넣기: the message is not sent (an attempt under way stops); its words come back (the composer puts them in its
    // box), its files back among the composer's attachments, its dragged files back as chips → {text, threadId, key} or null
    takeBackUnsent(id) {
      const u = this.unsent.find((x) => x.id === id)
      if (!u) return null
      inFlight.get(id)?.abort()
      inFlight.delete(id)
      this.unsent = this.unsent.filter((x) => x.id !== id)
      this.saveUnsent()
      this.dropLocalCopy(u)
      takenBack.set(`${u.key}\n${u.text}`, { id: u.id, at: Date.now() })
      const chips = tookChips.get(id) || chipsOf(u)
      tookChips.delete(id)
      if (chips.length) this.attachments = [...this.attachments, ...chips.filter((a) => !this.attachments.some((b) => b.id === a.id))]
      if (u.refs?.length) this.addFileRefs(u.refs)
      return { text: u.text, threadId: u.threadId, key: u.key, ...(u.modelRetry ? { modelRetry: u.modelRetry } : {}) }
    },
    // 다시 보내기 on a message kept for the person: asked again (a new window), in its place in the room's order
    retryUnsent(id) {
      const u = this.unsent.find((x) => x.id === id)
      if (!u) return
      // (files that did not go up: they go on from where they were cut, and the message waits for them again)
      if (u.waits?.length) for (const a of tookChips.get(id) || []) if (a.state === 'error') this.uploadChip(a)
      this.patchUnsent(id, { state: u.waits?.length ? 'uploading' : 'retrying', tries: 0, at: Date.now(), error: '' })
      this.runUnsent(u.threadId)
    },
    // 지우기: the message is let go (its words are not kept anywhere any more)
    forgetUnsent(id) { for (const a of tookChips.get(id) || []) stopChip(a); tookChips.delete(id); this.dropUnsent(id) },
    // the key of the conversation the composer writes into now (as send() works it out): a message kept for it is given back here only
    composerKey(threadId = this.activeId) {
      const conv = this.convFilter && threadId === this.mainThread?.id ? this.convFilter
        : this.topicFilter && this.mode === 'project' && threadId === this.activeId ? this.topicFilter : null
      return chatKeyOf(threadId, conv || undefined)
    },
    // 멈추기: the answer being written in this thread (in a conversation view, only that conversation's)
    async stopTurn(threadId = this.activeId) {
      const conversation = this.convFilter && threadId === this.mainThread?.id ? this.convFilter
        : this.topicFilter && this.mode === 'project' && threadId === this.activeId ? this.topicFilter : undefined
      const r = await api(`/threads/${threadId}/stop`, { method: 'POST', body: { conversation } }).catch(() => null)
      if (r && !r.waiting) { this.status[threadId] = null }
      return r
    },
    // 새 프로젝트: the message and "생각하는 중" show at once, in a room that is not made yet — making it
    // (POST /threads, a title from the model) can take a while (recording 2026-11-21: 20 s of nothing).
    // → the new room's id, or null when it could not be made (the text goes back into the composer).
    newProject(text, refs = []) {
      // what was picked on the 새 프로젝트 screen: one work kit as its base, knowledge · skills as references (src/projectPick.js picksBody)
      const picked = picksBody(this.newProjectPicks)
      // the files attached for this message go with it, not with whatever is sent next while the room is made
      const att = this.attachments
      this.attachments = []
      const tmp = `draft-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`
      this.messages[tmp] = [{ id: `${tmp}-1`, thread_id: tmp, role: 'user', kind: 'text', content: { text, local: true }, created_at: new Date().toISOString() }]
      this.drafts[tmp] = ''
      // more: what was sent after it while the room is made (queueDraft) — shown, and sent in order once it exists
      const more = []
      this.draftProject = { tmp, id: null, more }
      this.notice = null
      this.activeId = tmp
      draftJob = (async () => {
        let t
        try {
          t = await api('/threads', { method: 'POST', body: { text, ...picked } })
        } catch (e) {
          delete this.messages[tmp]
          delete this.drafts[tmp]
          // still on that screen: the text goes back into the composer (elsewhere it would land in another chat)
          const here = this.activeId === tmp
          if (here) {
            this.activeId = null; this.prefill = [text, ...more.map((m) => m.text)].join('\n'); this.attachments = [...att, ...more.flatMap((m) => m.att), ...this.attachments]
            const back = [...refs, ...more.flatMap((m) => m.refs || [])]
            if (back.length) this.addFileRefs(back)
          }
          this.draftProject = null
          // a refusal the server explains (the folder) is said as it is; anything else plainly
          const why = e.status && e.status < 500 && /[가-힣]/.test(e.message || '') ? e.message : '프로젝트를 만들지 못했어요'
          this.notice = { text: here ? `${why} · 보낸 글은 입력창에 돌려놓았어요. 다시 보내 주세요.` : `${why} · 다시 보내 주세요.` }
          return null
        }
        this.newProjectPicks = null
        // what is on screen moves into the new room as it is (the server's copy replaces the message: onEvent)
        this.messages[t.id] = (this.messages[tmp] || []).map((m) => ({ ...m, thread_id: t.id }))
        this.drafts[t.id] = ''
        delete this.messages[tmp]
        delete this.drafts[tmp]
        if (!this.projects.some((p) => p.id === t.id)) this.projects.unshift(t)
        if (this.draftProject?.tmp === tmp) this.draftProject = { tmp, id: t.id, more }
        if (this.activeId === tmp) this.activeId = t.id
        this.send(text, t.id, undefined, att, { refs })
        // (a moment apart: the server keeps them in the order sent and answers them in turn — lib/turns.js)
        more.forEach((m, i) => setTimeout(() => this.send(m.text, t.id, undefined, m.att, { refs: m.refs || [] }), 400 * (i + 1)))
        return t.id
      })()
      return draftJob
    },
    // a second message sent while the room is still being made: on screen now, to the room once it exists
    queueDraft(text, refs = []) {
      const d = this.draftProject
      if (!d || d.id || !this.messages[d.tmp]) return this.send(text, undefined, undefined, undefined, { refs })
      // (its own files, taken now: a file attached for it must not leave with the first message)
      d.more.push({ text, att: this.attachments, refs })
      this.attachments = []
      this.messages[d.tmp].push({ id: `${d.tmp}-${d.more.length + 1}`, thread_id: d.tmp, role: 'user', kind: 'text', content: { text, local: true }, created_at: new Date().toISOString() })
      return draftJob
    },
    // 「+」 › 폴더 붙이기: a folder for reference in this thread (the agent reads its main; a change goes to a variation)
    async attachFolder(folder, threadId = this.activeId) {
      const r = await api(`/threads/${threadId}/folder`, { method: 'POST', body: { folder: folder.id || folder.slug } })
      this.setThreadFolder(threadId, r.folder)
    },
    async detachFolder(threadId = this.activeId) {
      await api(`/threads/${threadId}/folder`, { method: 'DELETE' })
      this.setThreadFolder(threadId, null)
    },
    setThreadFolder(threadId, folder) {
      if (this.mainThread?.id === threadId) this.mainThread = { ...this.mainThread, folder }
      const i = this.projects.findIndex((p) => p.id === threadId)
      if (i >= 0) this.projects[i] = { ...this.projects[i], folder }
    },
    async open(id) {
      this.activeId = id
      // a project's sub-topics and working copies come beside its messages (not waited for: the chat shows at once)
      if (this.projects.some((p) => p.id === id)) { this.loadTopics(id); this.loadForks(id) }
      // (a room a conversation just moved into is read whole — a live line that came before it was opened is not all of it)
      if (!this.messages[id] || unread.delete(id)) await this.load(id)
    },
    // a card button: the step's choice is submitted right there (with no choice the answer names the instance to open)
    async actNotification(n, choice) {
      this.notifications = this.notifications.filter((x) => x.id !== n.id || !choice)
      if (choice && n.todoId) this.handled.push(n.todoId)
      const r = await api(`/notifications/${n.id}/act`, { method: 'POST', body: { choice } })
      // (a choice the server did not take — the step went to someone else meanwhile: the card stays with why)
      if (choice && r?.error && !r.done) this.handled = this.handled.filter((x) => x !== n.todoId)
      await Promise.all([this.loadNotifications(), this.loadProcesses()])
      if (r?.thread) await this.open(r.thread)
      return r
    },
    async dismissNotification(n) {
      this.notifications = this.notifications.filter((x) => x.id !== n.id)
      // a work item's notice takes its Home card with it (the server remembers: lib/homeCards.js)
      if (n.todoId) this.todos = this.todos.map((t) => (t.id === n.todoId ? { ...t, home_hidden: true } : t))
      await api(`/notifications/${n.id}/dismiss`, { method: 'POST' })
    },
    runAction(a) { return api(`/actions/${a.id}/run`, { method: 'POST' }) },
    // a mail's card: the mail, a reply draft, the send — only on 보내기 (routes/mailReply.js)
    mailOfCard(id) { return api(`/actions/${id}/mail`) },
    // a chat chip of a mail (모닝 브리프 · 메일에서 찾은 요청 · 보낸 답장, server lib/mailFlow.js refOf): its card's mail sheet — the
    // card on Home, else the server's (a card put away from Home still opens its mail)
    async openMailCard(ref, from = 'chat') {
      const id = ref?.actionId
      let a = (id && this.actions.find((x) => x.id === id)) || (ref?.mailId && this.actions.find((x) => x.source?.mail_id === ref.mailId)) || null
      if (!a) a = await api(`/mail/card?${new URLSearchParams(Object.entries({ action: id || '', mail: ref?.mailId || '' }).filter(([, v]) => v))}`)
      this.mailCardFrom = from
      this.mailCard = a
      return a
    },
    // the mail's place in the work (lib/mailFlow.js): its instance, or what it may start or join — nothing starts until the person presses
    mailFlow(id) { return api(`/actions/${id}/flow`) },
    startMailFlow(id, body) { return api(`/actions/${id}/flow/start`, { method: 'POST', body }) },
    joinMailFlow(id, body) { return api(`/actions/${id}/flow/join`, { method: 'POST', body }) },
    declineMailFlow(id, undo = false) { return api(`/actions/${id}/flow/decline`, { method: 'POST', body: { undo } }) },
    // {answers: {values, a2ui}} — the questions' screen sent (server lib/mailReplyAsk.js); without it the server asks first or drafts
    draftReply(id, body) { return api(`/actions/${id}/reply-draft`, { method: 'POST', ...(body ? { body } : {}) }) },
    replyAskSpeech(id, text) { return api(`/actions/${id}/reply-ask/speech`, { method: 'POST', body: { text } }) },
    sendReply(id, body) { return api(`/actions/${id}/reply`, { method: 'POST', body }) },
    // what the card is for (calendar · reply · task, decided once — lib/mailCard.js), the calendar card's event read from the mail,
    // and 「캘린더에 추가」 — made only when pressed
    mailCardKind(id) { return api(`/actions/${id}/kind`) },
    mailEvent(id, tz) { return api(`/actions/${id}/event${tz ? `?tz=${encodeURIComponent(tz)}` : ''}`) },
    addMailEvent(id, body) { return api(`/actions/${id}/event`, { method: 'POST', body }) },
    // not only a reply (server lib/mailFollow.js): the sheet's row of follow-up actions, and an agent action run when pressed
    mailFollow(id) { return api(`/actions/${id}/follow`) },
    runMailFollow(id, key, again = false) { return api(`/actions/${id}/follow/${encodeURIComponent(key)}`, { method: 'POST', body: { again } }) },
    // an AI answer of the chat (server lib/answerShare.js): the rooms to send it to, the send, the answer as a document
    answerRooms(id) { return api(`/messages/${id}/share/rooms`) },
    shareAnswer(id, body) { return api(`/messages/${id}/share/room`, { method: 'POST', body }) },
    saveAnswerDoc(id) { return api(`/messages/${id}/share/doc`, { method: 'POST' }) },
    // the words of the sheet's 「글 복사」 (text) and 「다른 앱으로 보내기」 (plain — the phone's share sheet): cleaned as the room's are, never the raw answer
    answerOutText(id) { return api(`/messages/${id}/share/text`) },
    // 대화를 프로젝트로 옮기기 (server lib/conversationMove.js): where it may go, the move, back to the chat, 「새 프로젝트로」's card, where one went
    moveTargets(conv) { return api(`/conversations/${encodeURIComponent(conv)}/move`) },
    // (this screen follows at once — the live event comes to the person's other screens, and here a moment later)
    async moveConversation(conv, body) {
      const r = await api(`/conversations/${encodeURIComponent(conv)}/move`, { method: 'POST', body })
      if (r?.project?.id && !r.already) this.onConversationMove('conversation.moved', { conv, from: r.from, project: r.project, ids: r.ids })
      return r
    },
    async undoMove(conv, project) {
      const r = await api(`/conversations/${encodeURIComponent(conv)}/move/undo`, { method: 'POST', body: { project } })
      if (r?.to) this.onConversationMove('conversation.unmoved', { conv, to: r.to, project: r.project, ids: r.ids, notes: r.notes })
      return r
    },
    moveOffer(conv) { return api(`/conversations/${encodeURIComponent(conv)}/move/offer`, { method: 'POST' }) },
    // 「지금 반영하기」 on a 「원칙에 넣었어요」 chip (server lib/projectNote.js claimApply, POST /api/threads/:id/note/apply): the words that chip
    // kept run now, on the document open in the editor at this moment (the one open when they were said, when none is — the server keeps it)
    // (the open document as send() reads it — kept apart so the two do not change the same lines)
    applyPlan(threadId, chipId) {
      const d = this.officeDoc, ed = d && !d.readOnly ? officeEditorFor(d.name || d.url) : null
      const openDoc = ed && !CRAFT_APPS.has(ed) && d.name ? { app: 'ieumoffice', file: d.name, name: d.name, editor: ed, ...(d.msgId ? { msgId: d.msgId } : {}), ...(d.url ? { url: d.url } : {}) } : undefined
      return api(`/threads/${threadId}/note/apply`, { method: 'POST', body: { chipId, ...(openDoc ? { openDoc } : {}) } })
    },
    placeOf(conv) { return api(`/conversations/${encodeURIComponent(conv)}/place`).catch(() => null) },
    // A conversation went into a project (or back): its messages leave the room they were in on every screen of this person at once, the
    // room they went to is read again (with the chip about the move), and the lists follow; MainView takes the view along (this.moved).
    onConversationMove(type, d) {
      if (!d?.conv || !d.project?.id) return
      const back = type === 'conversation.unmoved'
      const gone = new Set([...(d.ids || []), ...(back ? d.notes || [] : [])])
      const from = back ? d.project.id : d.from
      const to = back ? d.to : d.project.id
      if (from && this.messages[from]) this.messages[from] = this.messages[from].filter((m) => !gone.has(m.id))
      // (the room it went to is read again — or for the first time when it opens: what a line pushed in meanwhile left there is not all of it)
      if (to && this.messages[to]) this.load(to).catch(() => {})
      else if (to) unread.add(to)
      this.loadConversations()
      this.loadTopics(d.project.id)
      const i = this.projects.findIndex((p) => p.id === d.project.id)
      if (i >= 0) this.projects[i] = { ...this.projects[i], updated_at: new Date().toISOString() }
      this.moved = { ...d, back, at: Date.now() }
    },
    // 대화를 프로젝트로 (server lib/chatProject.js): the confirm card for an answer, then 「만들기」 · 「아니요」 on it
    projectOffer(id) { return api(`/messages/${id}/project-offer`, { method: 'POST' }) },
    makeProject(offerId, body) { return api(`/project-offers/${offerId}/make`, { method: 'POST', body }) },
    declineProject(offerId) { return api(`/project-offers/${offerId}/decline`, { method: 'POST' }) },
    // the mail to a conversation (server lib/mailRooms.js): the picker (only 'shared': where it is shared now), 보내기, and 끄기 (body · files · follow)
    mailRooms(id, { only } = {}) { return api(`/actions/${id}/rooms${only ? `?only=${only}` : ''}`) },
    shareMailToRoom(id, body) { return api(`/actions/${id}/rooms`, { method: 'POST', body }) },
    stopMailRoom(id, room, what) { return api(`/actions/${id}/rooms/${encodeURIComponent(room)}/stop`, { method: 'POST', body: { what } }) },
    // 「프로젝트로 시작」 on a mail's sheet (server lib/chatProject.js offerFromMail): the confirm card about that mail in the chat → {offer};
    // nothing is made before its 「만들기」
    mailProjectOffer(id) { return api(`/actions/${id}/project-offer`, { method: 'POST' }) },
    // 고른 파일을 프로젝트로 (server lib/fileSend.js — change file-multi-select): the files' confirm card, the person's projects to send to, the send
    filesProjectOffer(ids, threadId) { return api('/files/project-offer', { method: 'POST', body: { ids, threadId } }) },
    fileProjectTargets() { return api('/files/project-targets') },
    // 프로젝트 이름 바꾸기 (server lib/projectTitle.js rename — its owner only): the list and the room take the new name at once (the 'thread' event too)
    async renameProject(id, title) {
      const r = await api(`/threads/${encodeURIComponent(id)}`, { method: 'PATCH', body: { title } })
      const i = this.projects.findIndex((p) => p.id === id)
      if (i >= 0 && r?.thread) this.projects[i] = { ...this.projects[i], title: r.thread.title }
      return r
    },
    sendFilesToProject(ids, body) { return api('/files/to-project', { method: 'POST', body: { ids, ...body } }) },
    // 「채팅에서 이어서」 · 「프로젝트에서 이어서」: the mail as a chip in the composer of the chat or the project open now (src/fileDrag.js mailItem —
    // the agent turn reads it), the composer focused
    async mailToChat(item) {
      await this.addFileRefs([item])
      this.focusTick = (this.focusTick || 0) + 1
    },
    dismissAction(a) {
      this.actions = this.actions.filter((x) => x.id !== a.id)
      return api(`/actions/${a.id}/dismiss`, { method: 'POST' })
    },
    // Home is notifications: a work item's card put away — the work item stays mine (루틴 lists it)
    dismissTodo(t) {
      this.todos = this.todos.map((x) => (x.id === t.id ? { ...x, home_hidden: true } : x))
      return api(`/todos/${t.id}/dismiss`, { method: 'POST' })
    },
    // 팀 메시지 › 대화 › 메일: the cards made from mail, a card put away from Home among them
    mailCardList() { return api('/mail/cards') },
    async createPanel(description) {
      this.panelMode = false
      await this.send(`새 패널 만들기: ${description}`, this.mainThread.id)
    },
    // (in the desktop app this computer's local runner is let go first: it no longer runs this person's steps)
    async logout() {
      if (localRunner.desktop) await disconnectThis({ optOut: false }).catch(() => {})
      // (this device forgets the places kept for sharing, a share still waiting and the messenger's unsent words — src/shareTarget.js)
      try { forgetPlaces(window.localStorage, window.sessionStorage) } catch { /* nothing kept */ }
      // (and the messages kept before the server took them — src/sendQueue.js: their words, context, files): the tries stop first, so
      // none writes the list back while the page leaves
      for (const c of inFlight.values()) c?.abort()
      inFlight.clear()
      this.unsent = []
      forgetAllUnsent(window.localStorage)
      auth.clear(); location.href = BASE + '/login'
    },
  },
})
