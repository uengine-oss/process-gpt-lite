import * as SO from './lib/sendOnce.js'
import express from 'express'
import { apiHeaders } from './lib/apiHeaders.js'
import { refuseAgentBrowser, guardUpgrades, fromAgentBrowser } from './lib/agentBrowserGuard.js'
import { ownOrigins } from './lib/liteOwn.js'
import { noteSignInMail } from './lib/mailCode.js'
import nodeFs from 'node:fs'
import nodePath from 'node:path'
import path from 'node:path'
import crypto from 'node:crypto'
import { config } from './config.js'
import { q, sessionFor, refresh, userFromJwt, isMember, isMemberEmail, normEmail } from './lib/supa.js'
import { subscribe, emit, poll, lastSeq } from './lib/bus.js'
import { mainThread, getThread, addMessage, updateMessage, setThreadStatus, roomRows } from './lib/store.js'
import { runTurn, delegate, stopTurns, onceTurn, resumeTask, taskWordsOf } from './lib/agent.js'
import { turnRoutes } from './lib/turnPlan.js'
import { projectNoteRoutes } from './routes/projectNote.js'
import { projectMilestoneRoutes } from './routes/projectMilestones.js'
import { projectGoalRoutes } from './routes/projectGoals.js'
import { projectBoardRoutes } from './routes/projectBoard.js'
import { startGoalJobs } from './lib/projectGoalJobs.js'
import { projectChangeRoutes } from './routes/projectChanges.js'
import { createProject } from './lib/projectStore.js'
import { driveSyncRoutes } from './routes/driveSync.js'
import { startDriveSync } from './lib/driveSyncWorker.js'
import { startPdfPageWorker, workerOn as pdfPageWorkerOn } from './lib/pdfPageJobs.js'
import { startVideoReadWorker, workerOn as videoReadWorkerOn } from './lib/videoReadJobs.js'
// 프로젝트를 여럿이(lib/projectMembers.js): a project's owner and the members who accepted open its room — the chat stays its owner's
import { projectMemberRoutes } from './routes/projectMembers.js'
import * as PM from './lib/projectMembers.js'
// 프로젝트 방에서 포크하기(lib/projectForks.js): a person's working copy of the project's folder with its own sub-room, merged after review
import { projectForkRoutes } from './routes/projectForks.js'
// 프로젝트의 하위 폴더를 팀원에게 맡기기(routes/projectHandovers.js — sql/079)
import { projectHandoverRoutes } from './routes/projectHandovers.js'
// 넘겨받은 일의 「이렇게 할까요?」 카드에 답하기(routes/handoverIntents.js — lib/handoverIntent.js, change handover-intent-next-steps)
import { handoverIntentRoutes } from './routes/handoverIntents.js'
import { scheduleLoginRoutes } from './routes/scheduleLogins.js'
// 답을 공유(대화방 · 사람 · 문서) · 대화를 프로젝트로(확인 카드 · 템플릿 추천) — routes/answers.js
import { answerRoutes } from './routes/answers.js'
// 대화를 프로젝트로 옮기기(lib/conversationMove.js): GET · POST /conversations/:cid/move, …/move/undo, …/move/offer, …/place
import { conversationMoveRoutes } from './routes/conversationMove.js'
// 고른 파일을 프로젝트로(lib/fileSend.js — change file-multi-select)
import { fileSendRoutes } from './routes/fileSend.js'
// 프로젝트 이름(change multi-select-messages): 주인이 고치기 · 고른 것으로 만든 프로젝트는 그 방의 첫 말로 다시 짓기
import * as PTL from './lib/projectTitle.js'
import { roomTrashRoutes } from './routes/roomTrash.js'
import { placeOf as movedPlaceOf } from './lib/conversationMove.js'
import { searchMessages } from './lib/search.js'
import { ruleOf, removeRule, settleRuleConfirm } from './lib/roomRules.js'
import * as vault from './lib/vault.js'
import { fileReply, FILE_CANCELLED } from './lib/fileChoice.js'
import * as browser from './lib/browser.js'
import * as browserAllows from './lib/browserAllows.js'
import * as browserHabitsOwn from './lib/browserHabitsOwn.js'
import * as browserRemote from './lib/browserRemote.js'
import * as browserWhere from './lib/browserWhere.js'
import * as browserLease from './lib/browserLease.js'
import { every as repeatEvery } from './lib/every.js'
import { listSchedules, deleteSchedule, ontoTimer, startScheduleTicker } from './lib/scheduler.js'
import { generatePanel, revisePanel, savePanelData, proxyFetch } from './lib/panels.js'
import { chat } from './lib/llm.js'
import { retryForChat } from './lib/modelRetryRuns.js'
import { policyOf as retryPolicyOf, stepAllowed } from './lib/modelRetry.js'
import * as retrySettings from './lib/modelRetrySettings.js'
import { modelRetryRoutes } from './routes/modelRetry.js'
import * as modelTrace from './lib/modelTrace.js'
import { modelTraceRoutes } from './routes/modelTrace.js'
import { raiseRoutes } from './routes/raise.js'
import { learnedRoutes } from './routes/learned.js'
import * as learnedWays from './lib/learned/ways.js'
import * as raiseLadder from './lib/raise/ladder.js'
import { probeModel } from './lib/raise/probe.js'
import { sweep as sweepRaises } from './lib/raise/run.js'
import { show as showSkillFile } from './lib/folders/git.js'
import * as mail from './lib/mail.js'
import { reviewFor, recordReview } from './lib/review.js'
import { processRoutes } from './routes/process.js'
import { startBrowserWorker } from './lib/browserWorker.js'
import { mountConnectors, connectorStatus, ensureHubBinding, CONNECTORS } from './mcp/connectors.js'
import { mountCraft, craftStatus } from './mcp/craft.js'
import { mountOffice } from './mcp/office.js'
import { agentTools, shape, none } from './lib/agentTools.js'
import { commitEdit } from './lib/team/worktree.js'
import { craftLiveRoutes, attachCraftLive, openDocOf } from './lib/craftLive.js'
import { mountFolders } from './mcp/folders.js'
import { folderRoutes } from './routes/folders.js'
import { filingRoutes } from './routes/filing.js'
import { localAgentRoutes } from './routes/localAgents.js'
import { pcToolRoutes, pcProposalRoutes } from './routes/pcProposals.js'
import { startSweeper as startPcProposalSweep } from './lib/localAgents/pcTools.js'
import { startLocalAgents, steerFromThread } from './lib/localAgents/steps.js'
import { send as chatToLocal } from './lib/localAgents/chat.js'
import { gitAccess } from './lib/localAgents/devices.js'
import { threadFolderRoutes } from './routes/threadFolders.js'
import { ssoInfo, refreshSso } from './lib/sso.js'
import * as webpush from './lib/webpush.js'
import * as alarms from './lib/alarms.js'
import * as TF from './lib/folders/threadFolders.js'
import * as PF from './lib/folders/projectFolder.js'
import * as PT from './lib/projectTopics.js'
import { panelAppRoutes } from './routes/panelApps.js'
import { sorRoutes } from './routes/sor.js'
import { sheetPanelRoutes } from './routes/sheetPanels.js'
import { teamRoutes } from './routes/team.js'
// 프로세스 보드 — a Lite process's cases as a kanban: requests, the card's conversation, approvals (change process-kanban-sales-example)
import { boardRoutes } from './routes/boards.js'
// 프로세스 패키지 — process · skills · tables from the package repository on GitHub (change company-process-examples)
import { packageRoutes } from './routes/packages.js'
// the drafts of a step's file: PowerPoint and video (Word is boards/deliverable.js's own), and the ones written as the step opens
import './lib/drafts/index.js'
import { startAutoDrafts } from './lib/drafts/auto.js'
// 자리 비움 대신 답 — 설정 · 미리 보기 · 기록 · 정정 (routes/away.js, lib/awayReply/)
import { awayRoutes } from './routes/away.js'
// 상시 상황인식 — 안드로이드 앱이 휴대폰 안에서 판단한 단서를 Home 카드로, 회사의 판단 기준을 앱에 (routes/awareness.js, lib/awareness.js)
import { awarenessRoutes } from './routes/awareness.js'
import { contextRoutes } from './routes/context.js'
import { teamActivityRoutes } from './routes/teamActivity.js'
import { teamJobsRoutes } from './routes/teamJobs.js'
import { settleOfSchedule } from './lib/teamJobs/service.js'
import { sweepAll as sweepTeamJobs } from './lib/teamJobs/deliver.js'
import { contextGradeRoutes } from './routes/contextGrade.js'
import { meetingRoutes } from './routes/meetings.js'
import { dictationRoutes } from './routes/dictation.js'
import { transcribeHealth, startSelfTest } from './lib/meetings/transcribe.js'
import { attachVoice } from './lib/meetings/voice.js'
import { resolveMain, saveMainLang, forgetMain, uiLangFor } from './lib/mainLang.js'
import { miningRoutes, startMiningScan } from './routes/mining.js'
import { improveRoutes } from './routes/improve.js'
import { billingRoutes } from './routes/billing.js'
import { backofficeRoutes } from './routes/backoffice.js'
import { agenticRoutes } from './routes/agentic.js'
import { guardrailRoutes } from './routes/guardrails.js'
import { followupRoutes } from './routes/followups.js'
import { personWayRoutes } from './routes/personWays.js'
// 약속 알림: plans agreed in mail and team rooms, reminded when they come (lib/agenda/*)
import { agendaRoutes } from './routes/agenda.js'
import { startAgendaTicker } from './lib/agenda/fire.js'
import { start as startCompanyData } from './lib/sor/outbox.js'
import { ontologyRoutes } from './routes/ontology.js'
import { ontologyLaneRoutes } from './routes/ontologyLanes.js'
import { scenarioMailRoutes } from './routes/scenario-mail.js'
import { scenarioPurchaseRoutes } from './routes/scenario-purchase.js'
import { scenarioReleaseRoutes } from './routes/scenario-release.js'
import { startPlanSync } from './lib/plans/apply.js'
import { startMeter } from './lib/plans/meter.js'
import { telegramRoutes } from './routes/telegram.js'
import { mailReplyRoutes } from './routes/mailReply.js'
import { mailOutRoutes } from './routes/mailOut.js'
import { mailAttachmentRoutes } from './routes/mailAttachments.js'
import { attachPartRoutes } from './routes/attachParts.js'
import { attachmentFits } from './lib/bigUpload.js'
// a ZIP opened as a folder — a mail's attachment, a file card, a shared folder's file (routes/zip.js, lib/zipFolder.js)
import { zipRoutes } from './routes/zip.js'
// a view's files as one zip (「모두 내려받기」) and one file of it — read where they are (routes/artifacts.js, lib/artifactsZip.js)
import { artifactRoutes } from './routes/artifacts.js'
// 파일 하나를 보는 바깥 링크 — 파일 메뉴의 「다른 앱으로 보내기」, 받은 사람은 로그인한 뒤 그 파일만 본다(change file-share-external-link)
import { shareLinkRoutes } from './routes/shareLinks.js'
import { savePrivateCard, saveKindOf } from './lib/mailAttachments.js'
import { keepVersion, saveCardAs, savedCopyOk, startCopiesGc } from './lib/cardCopies.js'
import { linkPreviewRoutes } from './routes/linkPreview.js'
import { enabledFor as linkPreviewOn } from './lib/linkPreview.js'
import { backgroundRoutes } from './routes/background.js'
import { profilePictureRoutes, myPicture, rememberGooglePicture } from './routes/profilePicture.js'
import { signedIn, forget as forgetPerson } from './lib/people.js'
import { enabledFor as backgroundOn } from './lib/background/service.js'
import * as journal from './lib/runJournal.js'
import { journalRoutes } from './routes/journal.js'
import { isReplyCard } from './lib/mailReply.js'
import { mountImprove } from './mcp/improve.js'
import { mountMail } from './mcp/mail.js'
import { startConstraintSweep } from './lib/improve/service.js'
import { startStepRetry } from './lib/stepRetry.js'
import { openFileCard, cardFor } from './lib/fileCards.js'
import { startSkillWorker } from './lib/mining/worker.js'
import { mountPanelApps } from './mcp/panelapps.js'
// ask_teammate: the person is asked whether to ask a teammate on the messenger (mcp/team.js · lib/askTeammate.js · routes/askTeammate.js)
import { mountTeam } from './mcp/team.js'
import { mountModels } from './mcp/models.js'
import { askTeammateRoutes } from './routes/askTeammate.js'
// the browser tasks the agent started, for the screen of the app it works in — Process GPT's own chat draws its card from them
import { agentBrowserRoutes } from './routes/agentBrowser.js'
import * as askTeammate from './lib/askTeammate.js'
import { startFolderSteps } from './lib/folders/work.js'
import { gitRoutes } from './lib/folders/gitHttp.js'
import { afterPush as afterSyncPush } from './lib/folders/sources.js'
import { afterPush as afterSeatPush } from './lib/folders/seatLink.js'
import { startFolderGc } from './lib/folders/gc.js'
import { retryUnreadCards, reindex as reindexFolder, cardsSoon } from './lib/folders/indexer.js'
import * as FS from './lib/folders/service.js'
import * as skills from './lib/folders/skills.js'
import { ensureResultLine, fireSchedule, runMission, listMissionRuns, createMission, listSkills, saveSkillDraft, workspaceHostPath } from './lib/missions.js'
import { getSkill, deleteSkill } from './lib/skills.js'
import { startSystemRegistry, syncSystemRegistry } from './lib/systems.js'
import * as notify from './lib/notify.js'
// the AI waiting on the person, as a notice and a push whose buttons answer it (lib/askPerson.js)
import * as ASK from './lib/askPerson.js'
import { running as turnsRunning } from './lib/turns.js'
import * as team from './lib/team.js'
import * as workroom from './lib/workroom.js'
import { roomSeat } from './lib/folders/rooms.js'
import { startSeatSweep } from './lib/folders/seats.js'
import { saveAttachment, pageFiles, PLAIN_MAX } from './lib/attachments.js'
import { openStream } from './lib/sse.js'
import { resolveLang, withLang, rememberLang, saveLang, L, isEn, asUser } from './lib/lang.js'
import * as gconnect from './lib/googleConnect.js'
import { googleAccountRoutes } from './routes/googleAccount.js'
import { googleConnectRoutes, stateCookie, baseOf, googlePage } from './routes/googleConnect.js'
import * as googleClient from './lib/googleClient.js'
import { tenantMiddleware, withTenant, multiTenant, tenantOfAuthUser, forEachTenant } from './lib/tenant.js'
import { withUsage, featureOf, threadOf, newRun, asJob, jobOf } from './lib/usage.js'
import * as llmKeys from './lib/llmKeys.js'
import * as llmUsage from './lib/llmUsage.js'

const app = express()
// the browser the agent drives on the person's PC is never served here — not the API and its sign-in, not the MCP endpoints, not the
// ArtCraft apps: every request, ahead of every route (lib/agentBrowserGuard.js)
app.use(refuseAgentBrowser)
// ArtCraft web apps (static WebAssembly builds) on this origin: their postMessage bridge only
// answers a parent page on the same origin. Hashed assets are immutable; index.html is not.
// the wasm/js are served gzipped (prepared next to them as .gz): VectorCraft's wasm is 70 MB raw, 25 MB gzipped
app.use('/craft', (req, res, next) => {
  if (!/\.(wasm|js)$/.test(req.path) || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next()
  const file = nodePath.join(config.craftWebRoot, nodePath.normalize(req.path)) + '.gz'
  if (!file.startsWith(config.craftWebRoot + nodePath.sep) || !nodeFs.existsSync(file)) return next()
  res.setHeader('Content-Encoding', 'gzip')
  res.setHeader('Vary', 'Accept-Encoding')
  res.setHeader('Cache-Control', /-[0-9a-f]{16}(_bg)?\.(wasm|js)$/.test(req.path) ? 'public, max-age=31536000, immutable' : 'no-cache')
  res.type(req.path.endsWith('.wasm') ? 'application/wasm' : 'text/javascript')
  res.sendFile(file)
})
app.use('/craft', express.static(config.craftWebRoot, {
  setHeaders(res, file) {
    // only content-hashed names are immutable (FilmCraft's are plain filmcraft_web.js …)
    if (/-[0-9a-f]{16}(_bg)?\.(wasm|js)$/.test(file)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
    else if (/\.(wasm|js)$/.test(file)) res.setHeader('Cache-Control', 'no-cache')
    else if (file.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache')
  },
}))
// shared folders over git smart HTTP for agents on another disk (lib/folders/gitHttp.js): ahead of the body
// parser, the session and the tenant middleware — the folder token is the whole of the auth and names the tenant
// every /api answer is data: never sniffed, never a page that runs here (lib/apiHeaders.js)
app.use('/api', apiHeaders)
app.use('/api/git', gitRoutes())
// the same for the desktop app's local agents, the one git path the public address serves: a token of one job on one linked desktop, of
// one folder a linked desktop uploads (champion folders — after a sync push, what it brought in is checked at once: lib/folders/sources.js),
// or of one variation's working copy on a linked desktop at one epoch and its one-push leftover (variation seats — lib/folders/seatLink.js)
app.use('/api/local-git', gitRoutes({ device: true, check: (claims, o) => withTenant(claims.tenant, () => gitAccess(claims, o)),
  after: (claims, folder, commands) => withTenant(claims.tenant, () => (claims.scope === 'sync' ? afterSyncPush : afterSeatPush)(claims, folder, commands)) }))
// the Process GPT tools of a chat run on a person's PC (routes/pcProposals.js — desktop 0.2.8): the run's tool token is the whole of the
// auth and names the company; a skill's files come in one body (up to 16 MB), ahead of the 2 MB parser below
app.use('/api/local-agents/tools', pcToolRoutes())
app.use(express.json({ limit: '2mb' }))
// English mode (lib/lang.js): a request is in the language its X-PGL-Lang header names (the page sends
// it on every /api call); auth() below adds the signed-in person's saved language when it is absent.
// (EventSource cannot send headers: /api/events?lang=en carries it as a query parameter)
const langAsked = (req) => req.headers['x-pgl-lang'] || (typeof req.query?.lang === 'string' ? req.query.lang : undefined)
app.use((req, res, next) => withLang(resolveLang({ header: langAsked(req) }), next))
// whose request this is (lib/tenant.js): behind the ProcessGPT gateway the X-Tenant-Id it sets from the
// address (MCP calls: the tenant in the caller's JWT); with tenants by host name (PRO_TENANT_HOSTS:
// http://en.localhost:5180 is the English demo tenant) the token's person, or before sign-in the host's;
// otherwise the one tenant of this install
app.use(tenantMiddleware())

// ---------- auth ----------
// A stray rejected promise (a background job or feed reconnecting while the database restarts or
// is in recovery mode) is logged, not fatal: the server keeps answering and the job retries later.
process.on('unhandledRejection', (e) => console.warn('[unhandled]', e?.message || e))
// the server is stopped (a new pod, a restart): the browser tasks it holds are cut off on their cards — 「끊김 · … — 다시 하기」, never left
// 「입력 필요」 with a card that answers nothing (lib/browserLease.js, 2026-12-03) — and the run journal's last rows (with those lines) are written
// — at most three seconds (lib/runJournal.js)
// (the tasks stop before their cards are read — lib/browser.js interruptHeld; the journal is written beside the cuts, never after the
// notices: the three seconds are not spent waiting on those)
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.once(sig, () => {
    const last = Promise.all([
      browser.interruptHeld({ flush: () => journal.flush() }).catch((e) => console.warn('[browser-lease] stop', String(e?.message || e).slice(0, 80))),
      journal.flush().catch(() => 0),
      modelTrace.flush(),
    ])
    Promise.race([last, new Promise((r) => setTimeout(r, 3000).unref())]).finally(() => process.exit(sig === 'SIGINT' ? 130 : 143))
  })
}
const demoLogin = process.env.PRO_DEMO_LOGIN !== '0'

async function auth(req, res, next) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer /, '') || req.query.token
  let u
  // the sign-in check could not be made (auth server slow or restarting): 503 + X-Auth-Retry, the client retries
  try { u = jwt && await userFromJwt(jwt, { unavailable: true }) } catch { return res.status(503).set('X-Auth-Retry', '1').json({ error: 'auth unavailable' }) }
  if (!u) return res.status(401).json({ error: 'unauthorized' })
  // behind the ProcessGPT gateway a ProcessGPT account works only at its own tenant's address; with
  // tenants by host name the person's own tenant is the request's (lib/tenant.js)
  if (config.tenantFromHeader && !(await isMember(u.id, config.tenantId))) return res.status(403).json({ error: 'not a member of this tenant' })
  if (multiTenant()) req.tenantId = tenantOfAuthUser(u)
  // the person's name by the one rule every screen uses (lib/people.js: Lite's profile → Process GPT's username → the sign-in's own
  // name → the address), with their saved language — one query
  const p = await signedIn(u, req.tenantId || config.tenantId)
  req.user = { id: u.id, email: u.email, name: p.name }
  // the auth server's own record of the person (identities, app_metadata): their Google picture (routes/profilePicture.js)
  req.authUser = u
  // (authUser: an agent run handed this token keeps its person for Lite's own tools while it lives — lib/agentTokens.js)
  req.session = { access_token: jwt, authUser: u }
  if (p.hasProfile) rememberLang(u.id, p.lang)
  // header > saved > ko; everything this request starts (agent turns, drafts, timers) keeps it
  req.lang = resolveLang({ header: langAsked(req), saved: p?.lang })
  // entered again: a body parser in the route's own chain runs outside the request's async context
  // model calls it makes are the person's, under the feature of the path (lib/usage.js, lib/llmKeys.js)
  withLang(req.lang, () => withUsage({ userId: u.id, feature: featureOf(req.path), thread: threadOf(req.path), run: newRun() },
    () => (req.tenantId ? withTenant(req.tenantId, next) : next())))
}

// (the address as GoTrue keeps it: 「Kim@Corp.com」 signs in as kim@corp.com, and pro_profile says so)
async function finishLogin(email0, name) {
  const email = normEmail(email0)
  const { user, session } = await sessionFor(email, name)
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [user.id, name, email])
  // no administrator yet (an install without install.sh's ADMIN_EMAIL): the first one in becomes it
  await team.claimFirstAdmin(user.id).catch((e) => console.warn('[team] first admin', e.message))
  return { user, session: { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at } }
}

// craft: which ArtCraft apps this install has ({web, cli} flags only); contextRouter: whether messages are routed
// to conversations (services/context-router) — flags only
// google: whether this request's company can connect Google (its own OAuth client from the admin
// settings, else this install's — lib/googleClient.js); googleLogin: whether 「Google로 계속하기」 signs in
// with it — an installed Lite only. sso: behind the ProcessGPT gateway, Google sign-in through
// ProcessGPT's own Supabase project when its Google provider is on (lib/sso.js). agentTools: whether this request's company's
// agent gets each built-in tool server (lib/agentTools.js: booleans; agentToolsVia labels the sources — tenant · common — and
// what stops one: tenant-overrides-common-with-other-url (a tenant row of the built-in name points elsewhere), hub-filtered)
// transcribe: whether speech-to-text answers (lib/meetings/transcribe.js self-test: ok · model · ms · at · error code · fallback —
// no address, no key) for meetings and the composer's dictation
app.get('/api/config', async (req, res) => {
  // (the pod's probe too: a database that does not answer makes it "off" for this answer, not a failed probe)
  const late = (v, ms) => new Promise((r) => setTimeout(() => r(v), ms).unref?.())
  const [google, tools] = await Promise.all([
    Promise.race([mail.googleEnabled().catch(() => false), late(false, 1500)]),
    Promise.race([agentTools.forTenant(config.tenantId).catch(() => null), late(null, 2500)]),
  ])
  const at = tools || { tools: shape(none(), () => false), via: shape(none()) }
  res.json({ google, googleLogin: google && !config.tenantFromHeader, sso: ssoInfo(), demoLogin, vault: vault.vaultInfo(), craft: craftStatus(), contextRouter: !!config.contextRouterUrl,
    agentTools: at.tools, agentToolsVia: at.via, transcribe: transcribeHealth(),
    // this server's own addresses (its public one — a tunnel's when that is it — and the tenant's): the desktop app's agent browser keeps
    // off them by whichever address the app is connected at (desktop/src/server.js appOriginsOf)
    appOrigins: ownOrigins(),
    // the file link page (/s/<값> — change file-share-external-link): behind the ProcessGPT gateway (a company address: its e-mail codes go to its
    // people only — someone from outside signs in with Google) and where 「내 회사로 시작하기」 goes (PRO_SHARE_LINK_START_URL, '' = no button)
    gateway: !!config.tenantFromHeader, shareLinkStart: config.shareLinkStartUrl })
})

// ---------- Google: the installed sign-in, and connecting a signed-in person's account (lib/googleConnect.js) ----------
// (the state cookie · the page's address · the page of its own: routes/googleConnect.js)

// 「Google로 계속하기」 on an installed Lite (LoginView). Behind the gateway the sign-in is ProcessGPT's (sso).
app.get('/api/auth/google/start', async (req, res) => {
  // (behind the gateway: back on the same company address, by path)
  const here = config.tenantFromHeader ? gconnect.publicPath() : gconnect.pageBase()
  // a kept link from before connecting needed a signed-in start (POST /connect): the settings screen has the buttons
  if (req.query.mail === '1') return res.redirect(`${here}/settings/accounts`)
  const client = config.tenantFromHeader ? null : await googleClient.clientFor()
  if (!client) return res.redirect(`${here}/login`)
  const base = here
  // (n: the page's own value for this sign-in, back to it on /auth/done — lib/googleConnect.js loginDoneUrlOf)
  const { state, verifier } = gconnect.newState({ mode: 'login', tenant: config.tenantId, base, lang: isEn() ? 'en' : 'ko', signIn: gconnect.signInValue(req.query.n) })
  stateCookie(res, base, state, 'login')
  res.redirect(mail.googleAuthUrl(state, { client, redirectUri: gconnect.redirectUriOf(base), verifier }))
})

// Connect Google for the signed-in person (POST /api/auth/google/connect: 'browser' · 'phone' · 'here' 「Google 연결(로그인한 계정으로)」)
// and where Google comes back (GET /api/auth/google/callback) — routes/googleConnect.js, with this server's side effects
app.use('/api', googleConnectRoutes({
  auth, browser, mainThread, finishLogin, rememberGooglePicture, ensureHubBinding, onboardConnected, fromAgentBrowser,
  pollMail: (userId) => asUser(userId, () => mail.pollUser(userId, { announce: true }), jobOf('mail_poll')),
}))

// The server browser's last page after the consent (the card says the rest)
app.get('/api/auth/google/done', (req, res) => withLang(resolveLang({ header: req.query.lang }), () => {
  // (fixed sentences only: the reason is on the card — a link must not put its own words on this app's page)
  googlePage(res, req.query.error ? { ok: false, text: L('Lite로 돌아가면 카드에 이유와 다른 방법이 보여요.', 'Back in Lite, the card shows why and what else you can do.') } : { ok: true, text: L('Lite로 돌아가면 카드에 결과가 보여요. 이 브라우저는 Google에 로그인돼 있어요.', 'Back in Lite, the card shows the result. This browser is signed in to Google.') })
}))

// The company's own Google OAuth client (decision ①, lib/googleClient.js): administrators only; the
// secret is write-only. redirectUri: what to register with that client, for the page's address.
const adminOnly = async (req, res, next) => (await team.isAdmin(req.user)) ? next() : res.status(403).json({ error: L('회사 관리자만 바꿀 수 있어요.', 'Only a company administrator can change this.') })
const googleSetup = async (req) => {
  const base = baseOf(req)
  return { ...await googleClient.clientInfo(), redirectUri: base ? gconnect.redirectUriOf(base) : null }
}
app.get('/api/admin/google-client', auth, adminOnly, async (req, res) => res.json(await googleSetup(req)))
app.put('/api/admin/google-client', auth, adminOnly, async (req, res) => {
  try {
    await googleClient.saveClient(config.tenantId, req.body || {}, req.user.id)
    res.json(await googleSetup(req))
  } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})
app.delete('/api/admin/google-client', auth, adminOnly, async (req, res) => {
  await googleClient.removeClient(config.tenantId, req.user.id)
  res.json(await googleSetup(req))
})

// Email OTP through Supabase GoTrue (needs SMTP on the auth service).
// Behind the ProcessGPT gateway the accounts are ProcessGPT's: a code goes only to someone already in
// this address's tenant, and no account is made (the answer is the same either way)
const tenantEmail = async (email) => !config.tenantFromHeader || isMemberEmail(email, config.tenantId)
app.post('/api/auth/email/start', async (req, res) => {
  if (!(await tenantEmail(req.body.email))) return res.json({ sent: true, demo: demoLogin })
  // (a sign-in code mailed to this address now: a browser task watching that mailbox does not type it in — lib/mailCode.js)
  noteSignInMail(req.body.email)
  const r = await fetch(`${config.supabaseUrl}/auth/v1/otp`, {
    method: 'POST', headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: req.body.email, create_user: !config.tenantFromHeader }),
  })
  res.status(r.ok ? 200 : 400).json(r.ok ? { sent: true, demo: demoLogin } : { error: (await r.text()).slice(0, 200), demo: demoLogin })
})
app.post('/api/auth/email/verify', async (req, res) => {
  const { code } = req.body
  // (lower case from here on: the name made from it, the account and its rows — lib/supa.js normEmail)
  const email = normEmail(req.body.email)
  if (!(await tenantEmail(email))) return res.status(400).json({ error: '코드가 맞지 않아요' })
  // (an account of another tenant: 403 with where to sign in — lib/tenant.js)
  const done = (p) => p.then((login) => res.json(login), (e) => { if (!e.status) throw e; res.status(e.status).json({ error: e.message }) })
  if (demoLogin && code === '000000') return done(finishLogin(email, email.split('@')[0]))
  const r = await fetch(`${config.supabaseUrl}/auth/v1/verify`, {
    method: 'POST', headers: { apikey: config.anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'email', email, token: code }),
  })
  if (!r.ok) return res.status(400).json({ error: L('코드가 맞지 않아요', "That code doesn't match") })
  await done(finishLogin(email, email.split('@')[0]))
})
app.post('/api/auth/refresh', async (req, res) => {
  const j = await refresh(req.body.refresh_token).catch(() => ({ unavailable: true }))
  res.status(j.unavailable ? 503 : 200).json(j)
})

// ---------- profile / onboarding ----------
app.get('/api/me', auth, async (req, res) => {
  // teammates find a new account from its first visit, not from when it opens the team settings
  await team.ensureMember(req.user).catch((e) => console.warn('[team] admit', e.message))
  // birth goes out as the calendar date: a pg date parses to local midnight, which JSON shifts to the day before in UTC
  const [p] = await q(`select *, to_char(birth, 'YYYY-MM-DD') as birth from pro_profile where user_id=$1`, [req.user.id])
  const [m] = await q('select provider, address, last_poll from pro_mail_accounts where user_id=$1', [req.user.id])
  // admin: the team and tenant-wide role controls are editable (TeamRoles); otherwise read-only
  // lang: the saved language (null = never chosen); reqLang: the one this request ran in
  // mainLang: the language I speak and read in (meetings, messages); mainLangSet: whether I chose it
  // ontology: the company's process map is there (Ontological DB connected) — the 「프로세스」 tab opens it, otherwise the routine list
  const { ontologyEnabled } = await import('./lib/ontology/store.js')
  // features: what this server turns on that the screens follow — the demo scenarios' settings tabs (PRO_SCENARIOS) and
  // 사용량·요금제 (usage limits on — PRO_LLM_KEYS — or PRO_PLAN_SCREEN=1); linkPreview: the company shows link cards (sql/051)
  // background: the company offers the day's background photos on Home (sql/054); the person's choice is profile.background
  const { enabled: billingOn } = await import('./lib/llmKeys.js')
  // companyData: 「데이터」 (/data) opens for this person — the same two checks as its own GET /data (lib/sor)
  const { canOpen: canOpenData } = await import('./lib/sor/index.js')
  // user.picture: the picture the screens show (users.profile, shared with Process GPT; else the Google picture — routes/profilePicture.js),
  // null = the initial; user.pictureDefault: what clearing a choice goes back to (the Google picture, or null)
  res.json({ user: { ...req.user, ...await myPicture(req.user.id, req.authUser) }, profile: p, mail: m || null, admin: await team.isAdmin(req.user), lang: p?.lang || null, reqLang: req.lang,
    mainLang: resolveMain({ main: p?.main_lang, ui: p?.lang || req.lang }), mainLangSet: p?.main_lang || null, ontology: ontologyEnabled(),
    features: { companyData: await canOpenData(req.user), scenarios: config.scenarios, planScreen: billingOn() || config.planScreen, linkPreview: await linkPreviewOn().catch(() => true), background: await backgroundOn().catch(() => true) } })
})
// my main language (Settings › Accounts › Main language, the meeting lobby): what meetings transcribe me
// in and translate others into for me, and what messages read in; the screens follow it (ko → Korean,
// anything else → English) unless I set the screen language myself afterwards
app.put('/api/me/main-lang', auth, async (req, res) => {
  try {
    await q(`insert into pro_profile(user_id,email) values ($1,$2) on conflict (user_id) do nothing`, [req.user.id, req.user.email])
    const main = await saveMainLang(req.user.id, req.body?.lang)
    res.json({ mainLang: main, uiLang: uiLangFor(main) })
  } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})
// the person's language (Settings › Accounts › Language): background work for them uses it too
app.put('/api/me/lang', auth, async (req, res) => {
  try {
    await q(`insert into pro_profile(user_id,email) values ($1,$2) on conflict (user_id) do nothing`, [req.user.id, req.user.email])
    res.json({ lang: await saveLang(req.user.id, req.body?.lang) })
    forgetMain(req.user.id)
  } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})
app.post('/api/profile', auth, async (req, res) => {
  const { name, birth, lat, lon, place, onboarded } = req.body
  await q(`insert into pro_profile(user_id,email) values ($1,$2) on conflict (user_id) do nothing`, [req.user.id, req.user.email])
  await q(`update pro_profile set name=coalesce($2,name), birth=coalesce($3,birth), lat=coalesce($4,lat), lon=coalesce($5,lon),
           place=coalesce($6,place), onboarded_at=case when $7 then coalesce(onboarded_at, now()) else onboarded_at end where user_id=$1`,
  [req.user.id, name, birth, lat, lon, place, !!onboarded])
  // the name teammates (and process-gpt's own screens) see
  if (name) await q('update users set username=$1 where id=$2 and tenant_id=$3', [name, req.user.id, config.tenantId])
  // every screen's next answer has the new name (lib/people.js keeps names for a while)
  forgetPerson(req.user.id)
  res.json({ ok: true })
})

// my picture (Settings › 프로필, the avatar in the settings header): users.profile, the field Process GPT's account settings write
app.use('/api', profilePictureRoutes(auth))

// Onboarding conversation, staged so the client can pace the reveal.
app.post('/api/onboard/intro', auth, async (req, res) => {
  const t = await mainThread(req.user.id)
  const [{ n }] = await q('select count(*)::int n from pro_messages where thread_id=$1', [t.id])
  if (n > 0) return res.json({ skipped: true })
  const lines = L([
    `안녕하세요 ${req.user.name}님, 저는 process gpt예요.`,
    '메일과 일정, 결재와 거래처 업무까지 챙기고, 필요한 사이트에는 보관함에 저장한 정보로 안전하게 대신 로그인해서 처리할게요.',
    '허락해 주시면 이메일과 캘린더를 연결해 최근 상황을 파악하고, 제가 어떻게 도울 수 있을지 알아볼게요.',
  ], [
    `Hi ${req.user.name}, I'm Process GPT Lite.`,
    "I'll keep track of your mail and calendar, approvals and client work, and where a site needs it, I'll sign in for you safely with what you've saved in the Vault.",
    "If you let me, I'll connect your email and calendar to get a picture of what's going on lately and see how I can help.",
  ])
  for (const text of lines) {
    await addMessage(req.user.id, t.id, 'agent', 'text', { text })
    await new Promise((r) => setTimeout(r, 900))
  }
  await addMessage(req.user.id, t.id, 'agent', 'connect', { text: (await mail.googleEnabled().catch(() => false)) ? L('Google 연결하기', 'Connect Google') : L('메일 연결하기', 'Connect mail'), state: 'pending' })
  res.json({ ok: true })
})

async function onboardConnected(userId, label) {
  const [p] = await q('select onboarded_at from pro_profile where user_id=$1', [userId])
  if (p?.onboarded_at) return
  const t = await mainThread(userId)
  const [chip] = await q(`select id from pro_messages where thread_id=$1 and kind='connect' order by created_at desc limit 1`, [t.id])
  if (chip) {
    const [m] = await q(`update pro_messages set content=content || $2::jsonb where id=$1 returning *`, [chip.id, JSON.stringify({ state: 'done', doneText: label })])
    emit(userId, 'message', m)
  }
  await addMessage(userId, t.id, 'agent', 'text', { text: L('감사합니다. 자세히 살펴볼게요. 몇 분 뒤에 아이디어를 가지고 돌아올게요.', "Thank you. I'll take a close look and come back with ideas in a few minutes.") })
  await new Promise((r) => setTimeout(r, 1200))
  await addMessage(userId, t.id, 'agent', 'text', { text: L('그동안 오늘 하루는 어떠세요?', "Meanwhile, how's your day going?") })
  await q('update pro_profile set onboarded_at=coalesce(onboarded_at, now()) where user_id=$1', [userId])
}

app.post('/api/mail/connect', auth, async (req, res) => {
  const { provider, host, username, password } = req.body
  // (the tenant it is connected in: its background mail work runs there — lib/mail.js pollInTenant)
  if (provider === 'imap') await vault.putItem(req.user.id, 'login', 'imap', { host, username, password, tenant: config.tenantId })
  await q(`insert into pro_mail_accounts(user_id,provider,address) values ($1,$2,$3)
           on conflict (user_id) do update set provider=$2, address=$3`, [req.user.id, provider, username || req.user.email])
  await q('delete from pro_mail_seen where user_id=$1', [req.user.id])
  res.json({ ok: true })
  await onboardConnected(req.user.id, provider === 'demo' ? L('데모 메일함 연결됨', 'Demo mailbox connected') : L(`${username} 연결됨`, `${username} connected`))
  setTimeout(() => mail.pollUser(req.user.id, { announce: true }).catch((e) => console.warn('[mail]', e.message)), 6000)

  // 오토 AX 온보딩: the promised ideas — the past mail is read and the company's process map drawn (lib/ontology)
  import('./lib/ontology/store.js').then(async ({ ontologyEnabled }) => {
    if (!ontologyEnabled()) return
    const { readMailAndBuild } = await import('./lib/ontology/service.js')
    await readMailAndBuild({ id: req.user.id, email: req.user.email }, { days: 90 })
  }).catch((e) => console.warn('[ontology] onboarding', e.message))
})
// Web Push: the server's public key, and this browser's subscription (lib/webpush.js, public/sw.js)
// (the key alone — what push services answered stays in this server's log: review 11-26, PR #89)
app.get('/api/push/key', auth, (req, res) => res.json({ publicKey: webpush.vapidKeys().publicKey }))
app.post('/api/push/subscriptions', auth, async (req, res) => {
  try { res.json(await webpush.subscribe(req.user, req.body?.subscription, req.headers['user-agent'])) } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})
app.delete('/api/push/subscriptions', auth, async (req, res) => res.json(await webpush.unsubscribe(req.user, req.body?.endpoint)))
// 「시험 알림 보내기」 (Home · Settings): one push to each of my devices now — the person sees it working in seconds. devices: how many
// subscriptions it went to (0: this browser never subscribed — the page then shows one itself)
// (three a minute for one person)
app.post('/api/push/test', auth, async (req, res) => {
  if (!webpush.testSlot(req.user.id)) return res.status(429).json({ error: L('시험 알림은 1분에 세 번까지 보낼 수 있어요. 잠시 뒤에 다시 눌러 주세요.', 'Up to three test notifications a minute. Try again in a moment.') })
  const devices = await webpush.pushTo(req.user.id, { id: `test-${Date.now()}`, type: 'test', tag: 'pgl-test', renotify: true,
    title: L('시험 알림이에요', 'This is a test notification'), body: L('이 알림이 보이면 휴대폰 알림이 켜진 거예요', 'If you can see this, notifications are on.') })
  res.json({ devices })
})
// 「강력 알람 시험」 (설정, in the Android app): one strong alarm for me now — the app raises it when Home's notices are loaded and its
// 「받음」 dismisses it (src/androidAlarm.js). Three a minute for one person, like 「시험 알림 보내기」
app.post('/api/alarms/test', auth, async (req, res) => {
  if (!(await alarms.testSlot(req.user.id))) return res.status(429).json({ error: L('강력 알람 시험은 1분에 세 번까지 할 수 있어요. 잠시 뒤에 다시 눌러 주세요.', 'Up to three strong alarm tests a minute. Try again in a moment.') })
  res.json({ ok: true, id: await alarms.sendTest(req.user.id) })
})
// A button on a phone's notification of the AI waiting on the person (public/sw.js → lib/askPerson.js act). No sign-in: the push carried
// a token for this one notice, signed by this server, bound to the person, the card and the answers it may give, used once, 24 hours.
// The card must still wait (a browser task's pick-one card: lib/browser.js answerCard). A chat question is never answered here: its options
// are the model's own text (re-review 11-26 — lib/askPerson.js act refuses it; the answerer is wired for when its marks come on a channel
// the model cannot write: the option as the person's message, in their own session found by their account id — lib/supa.js sessionOfUser).
const answerChat = ASK.chatAnswerer({ runTurn, busy: turnsRunning })
app.post('/api/push/act', async (req, res) => {
  const r = await ASK.act({ token: req.body?.token, answer: req.body?.answer }, { answerTask: browser.answerCard, answerChat })
    .catch((e) => { console.warn('[push act]', e.message); return { status: 500, error: 'failed' } })
  res.status(r.status).json(r.status === 200 ? { ok: true, answered: r.answered, said: r.said, place: r.place } : { error: r.error })
})
app.post('/api/mail/poll', auth, async (req, res) => res.json(await mail.pollUser(req.user.id, { announce: true })))
// a demo mailbox only: a fictional message arrives (demos, tests) — never real mail
// PRO_BACKGROUND=0: a second server for development (another port) that must not run the pollers,
// workers and registries the main one already runs (mail, cron callbacks, agent workers, mcp-hub sync)
const background = process.env.PRO_BACKGROUND !== '0'
if (background) setTimeout(() => asJob('mail_draft', () => mail.resumeDrafts()).catch((e) => console.warn('[mail] resume', e.message)), 5000)
// 연습 메일 받기 (Settings): the fictional mails a demo mailbox can be sent ({template: id} below)
app.get('/api/mail/demo-templates', auth, (req, res) => res.json(mail.demoTemplates().map(({ id, label, hint, from, subject }) => ({ id, label, hint, from, subject }))))
// 메일 보관함(lib/mailArchive.js): 읽은 메일 — 주인만 보고 지운다
app.get('/api/mail/archive', auth, async (req, res) => {
  const { listArchive } = await import('./lib/mailArchive.js')
  res.json(await listArchive(req.user.id, { search: req.query.q || '', limit: req.query.limit, before: req.query.before || null }))
})
app.get('/api/mail/archive/:id', auth, async (req, res) => {
  const m = await (await import('./lib/mailArchive.js')).readArchived(req.user.id, req.params.id)
  return m ? res.json(m) : res.status(404).json({ error: '보관함에 없는 메일이에요.' })
})
app.delete('/api/mail/archive', auth, async (req, res) => res.json(await (await import('./lib/mailArchive.js')).clearArchive(req.user.id)))
app.post('/api/mail/demo-arrive', auth, async (req, res) => {
  try { res.json(await mail.demoArrive(req.user.id, req.body || {})) } catch (e) { res.status(400).json({ error: e.message }) }
})
// a test site on this machine mails a demo mailbox (the test shop's e-mailed sign-in code): only while demo login is on
// (development and test servers) and only from this machine — never a way in for real mail
app.post('/api/mail/demo-inbound', async (req, res) => {
  const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
  if (!demoLogin || !local) return res.status(404).end()
  try { res.json(await mail.demoInbound(req.body || {})) } catch (e) { res.status(400).json({ error: e.message }) }
})
// 메일로 온 인증 코드 자동 입력 (Settings › 보안): on unless turned off (lib/mailCode.js)
app.put('/api/me/mail-codes', auth, async (req, res) => {
  await q(`insert into pro_profile(user_id,email) values ($1,$2) on conflict (user_id) do nothing`, [req.user.id, req.user.email])
  await q('update pro_profile set mail_codes=$2 where user_id=$1', [req.user.id, req.body?.on !== false])
  res.json({ on: req.body?.on !== false })
})

app.use('/api', processRoutes(auth))
app.use('/api', folderRoutes(auth))
// 폴더에 정리: a document that came in, suggested a folder by the judge and filed there (routes/filing.js)
app.use('/api', filingRoutes(auth))
app.use('/api', panelAppRoutes(auth))
// 회사 자료: the company's own tables, filled by its processes (lib/sor — change process-system-of-record)
app.use('/api', sorRoutes(auth))
// a Home panel bound to a Google sheet: its rows and a new row, with the owner's own Google connection (routes/sheetPanels.js)
app.use('/api', sheetPanelRoutes(auth))
// the Google connection and the signed-in account (GET /api/auth/google/status — lib/googleAccount.js)
app.use('/api', googleAccountRoutes(auth))
// team sharing and messenger (routes/team.js)
app.use('/api', teamRoutes(auth))
app.use('/api', boardRoutes(auth))
app.use('/api', packageRoutes(auth))
app.use('/api', awayRoutes(auth))
app.use('/api', awarenessRoutes(auth))
app.use('/api', contextRoutes(auth))
app.use('/api', teamActivityRoutes(auth))
app.use('/api', teamJobsRoutes(auth))
// 정기 작업 나누기 (change team-shared-jobs): results not delivered yet, shares whose task changed · stopped · went, what a run cost
repeatEvery(5 * 60_000, () => sweepTeamJobs(), { first: 45_000 })
const jobMoved = (id) => settleOfSchedule(id).catch((e) => console.warn('[team-jobs] settle', e.message))
app.use('/api', contextGradeRoutes(auth))
// meetings in a team room: mesh WebRTC signalling, transcription, materials, minutes (routes/meetings.js)
app.use('/api', meetingRoutes(auth))
// the chat composer's dictation where the browser has no speech service (the desktop app, the Android app, Firefox): the same transcription
app.use('/api', dictationRoutes(auth))
// process mining over ad-hoc work → recommended processes (routes/mining.js)
app.use('/api', miningRoutes(auth))
// 프로세스 개선: 병목·가치 흐름·제약·크리티컬 패스·what-if·개선 적용 (lib/improve)
app.use('/api', improveRoutes(auth))
// usage windows, plans and seats (PRO_LLM_KEYS=litellm, lib/plans)
app.use('/api', billingRoutes(auth))
// the operators' billing back office: every company's plan, usage, invoices (PRO_BILLING_OPERATORS)
app.use('/api', backofficeRoutes(auth))
// Agentic BPM PoC (pgpt-pro/docs/agentic-bpm/plan.md): policies·decisions·approvals·strategy, then the three scenarios
app.use('/api', agenticRoutes(auth))
// the browser agent's guardrails: items, changes by administrators (screen · chat card), their evidence (routes/guardrails.js)
app.use('/api', guardrailRoutes(auth))
app.use('/api', followupRoutes(auth))
// 내 방식 — 다른 프로젝트에서 익힌 스킬 · 습관과 「모든 프로젝트에 적용」 (Settings › 습관 — change person-habits-across-projects)
app.use('/api', personWayRoutes(auth))
// 다가오는 약속 · 이건 아니에요 · 캘린더에 추가 · 약속 알림 설정 (routes/agenda.js)
app.use('/api', agendaRoutes(auth))
// 팀원에게 물어 채우기: the card's 물어보기 · 아니요 · 다시 묻기, the teammate's form (lib/askTeammate.js)
app.use('/api', askTeammateRoutes(auth))
// 프로세스 온톨로지: 메일 이력 + 채팅 핸드오버 → Ontological 의 회사 프로세스 지도, 스냅샷 실행, 고정 · 노화 (lib/ontology)
app.use('/api', ontologyRoutes(auth))
// 정식 프로세스(lib/ontology/contracts.md): 레인 설정 · 단계 설정(routes/ontologyLanes.js), Classic 옮기기 · BPMN · 시뮬레이션
// (routes/ontologyFormal.js — 따로 만드는 중이면 아직 없을 수 있어 그때는 건너뛴다)
app.use('/api', ontologyLaneRoutes(auth))
try {
  const { ontologyFormalRoutes } = await import('./routes/ontologyFormal.js')
  app.use('/api', ontologyFormalRoutes(auth))
} catch (e) { if (!(e.code === 'ERR_MODULE_NOT_FOUND' && /Cannot find module '[^']*\/routes\/ontologyFormal\.js'/.test(String(e.message)))) throw e }
// the ontology's agent steps (orchestration pgpt-pro-onto) and habit questions run here even with PRO_BACKGROUND=0:
// no other server polls that orchestration, so nothing races for them (PRO_ONTOLOGY_WORKER=0 turns it off)
import('./lib/ontology/run.js').then((m) => asJob('map_step', () => m.startOntologyWorker())).catch((e) => console.warn('[onto-worker]', e.message))
// the assignees' own CLI agents on their desktops (lib/localAgents, docs/local-agents/design.md): devices, a step's local runs, steering;
// the desktops' links (WebSocket /api/local-agents/link) and the step worker (orchestration pgpt-pro-local) start with the server below
app.use('/api', localAgentRoutes(auth))
// 「스킬을 등록할까요?」 · 「폴더를 올릴까요?」 — the cards of those proposals (only their person presses them)
app.use('/api', pcProposalRoutes(auth))
// the demo scenarios (demo outbox mail, purchase with its sweep, release): PRO_SCENARIOS=off leaves them out (config.scenarios)
if (config.scenarios) {
  app.use('/api', scenarioMailRoutes(auth))
  app.use('/api', scenarioPurchaseRoutes(auth))
  app.use('/api', scenarioReleaseRoutes(auth))
} else console.log('PRO_SCENARIOS=off: the demo scenarios (mail outbox, purchase, release) are off')
app.use('/api', telegramRoutes(auth))
// a mail's Home card: the mail as it arrived, a reply draft, the send on 보내기 (routes/mailReply.js)
app.use('/api', mailReplyRoutes(auth))
// a mail the agent wrote for the person: its 「보낼 메일」 card, sent from their own mailbox on 보내기 (routes/mailOut.js)
app.use('/api', mailOutRoutes(auth))
// a mail's attachments: opened where they belong (IeumOffice · the viewer · a download) from a private copy, never a public address
// (routes/mailAttachments.js)
app.use('/api', mailAttachmentRoutes(auth))
// a chat attachment sent in parts, and a long video kept in them (lib/bigUpload.js)
app.use('/api', attachPartRoutes(auth))
// a ZIP as a folder: its list (the central directory only), one file inside opened where it belongs — the original's access, checked again
app.use('/api', zipRoutes(auth))
// 「모두 내려받기」 · a file menu's 「내려받기」: each card checked as opening it, nothing published for it
app.use('/api', artifactRoutes(auth))
app.use('/api', shareLinkRoutes(auth))
// link preview cards under messages with links, and the company switch (lib/linkPreview.js)
app.use('/api', linkPreviewRoutes(auth))
// the day's background photos on Home: candidates, the person's choice, the company switch and photo-site keys (lib/background)
app.use('/api', backgroundRoutes(auth))
if (config.linkPreviewAllowHosts) console.warn(config.tenantFromHeader
  ? '[link-preview] PRO_LINK_PREVIEW_ALLOW_HOSTS is ignored behind the ProcessGPT gateway'
  : `[link-preview] TEST ONLY: local hosts may be read for link cards: ${config.linkPreviewAllowHosts}`)
mountCraft(app)
mountOffice(app)
app.use('/api', craftLiveRoutes(auth))
mountFolders(app)
mountImprove(app)
mountMail(app)
mountPanelApps(app)
mountTeam(app)
mountModels(app)
mountConnectors(app)
app.get('/api/connectors', auth, async (req, res) => {
  const list = await connectorStatus(req.user.id)
  const hub = list.some((c) => c.connected) ? await ensureHubBinding(req.user.id, config.tenantId) : { bound: false }
  res.json({ connectors: list, hub })
})
app.post('/api/connectors/:name/token', auth, async (req, res) => {
  const site = req.params.name
  if (!['slack', 'github', 'notion', 'youtube'].includes(site)) return res.status(400).end()
  const key = String(req.body.token || '').trim()
  // a key the connector can try first (YouTube) is not saved when it does not work
  const bad = await CONNECTORS.find((c) => c.name === site)?.verify?.(key)
  if (bad) return res.status(400).json({ error: bad })
  await vault.putItem(req.user.id, 'apikey', site, { key })
  res.json({ ok: true, hub: await ensureHubBinding(req.user.id, config.tenantId) })
})

// ---------- events ----------
app.get('/api/events', auth, (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
  res.write(': ok\n\n')
  // the client falls back to long polling when this never arrives (a proxy holding streams back)
  res.write(`event: hello\ndata: ${JSON.stringify({ seq: lastSeq() })}\n\n`)
  const off = subscribe(req.user.id, res)
  const ping = setInterval(() => res.write(': ping\n\n'), 20000)
  req.on('close', () => { off(); clearInterval(ping) })
})

// The same events by long polling, for when a proxy in front does not pass SSE.
app.get('/api/events/poll', auth, async (req, res) => {
  const after = req.query.after != null && Number.isFinite(Number(req.query.after)) ? Number(req.query.after) : lastSeq()
  const events = await poll(req.user.id, after)
  res.json({ seq: events.length ? events[events.length - 1].seq : after, events })
})

// The conversations the context router told apart in this user's main chat (its context_threads).
// (context-router writes the summary's labels in Korean: English mode reads them in English)
const enSummary = (t) => String(t || '').replace(/^최근 요청:/gm, 'Latest request:').replace(/^최근 답:/gm, 'Latest answer:').replace(/진행 중인 요청/g, 'Request in progress')
app.get('/api/conversations', auth, async (req, res) => {
  const rows = await q(`select conversation_id as id, title, summary, gist, kind, turns, updated_at from context_threads
                    where tenant_id=$1 and user_id=$2 order by updated_at desc limit 200`, [config.tenantId, req.user.id]).catch(() => [])
  res.json(req.lang === 'en' ? rows.map((r) => ({ ...r, summary: enSummary(r.summary), title: r.title === '진행 중인 요청' ? 'Request in progress' : r.title })) : rows)
})
// A project's sub-topics (lib/projectTopics.js): the conversations the context router told apart inside it, newest first — kept apart
// from the main chat's (above). routed: whether this server classifies a project's messages at all (no router: none ever appear).
app.get('/api/threads/:id/topics', auth, async (req, res) => {
  const t = await PM.projectFor(req.user.id, req.params.id)
  if (!t || t.kind !== 'project') return res.status(404).end()
  // (kept under the owner's key: every member sees the same sub-topics)
  const rows = await PT.topicsOf(t.user_id, t.id).catch(() => [])
  res.json({ routed: PT.enabled(), topics: req.lang === 'en' ? rows.map((r) => ({ ...r, summary: enSummary(r.summary) })) : rows })
})

// ---------- threads ----------
app.get('/api/threads', auth, async (req, res) => {
  // (each with its folder: lib/folders/threadFolders.js)
  if (req.query.kind !== 'project') return res.json(await TF.withFolders([await mainThread(req.user.id)], req.user).catch(async () => [await mainThread(req.user.id)]))
  const own = await q(`select * from pro_threads where user_id=$1 and kind='project' order by updated_at desc`, [req.user.id])
  // (and the projects others invited this person into, once accepted — marked member, with whose they are: lib/projectMembers.js)
  const theirs = await PM.memberProjects(req.user.id).catch((e) => { console.warn('[project-members] list', e.message); return [] })
  const rows = theirs.length ? [...own, ...theirs].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at)) : own
  res.json(await TF.withFolders(rows, req.user).catch(() => rows))
})
app.post('/api/threads', auth, async (req, res) => {
  // the folder the project works in (an existing one, or a new one by name) — checked first, so a refusal makes no project
  let folder = null
  // 새 프로젝트's picks (openspec/changes/project-start-pick-types): one work kit as its structure, knowledge · skills as references — the
  // project's own folder holds its outputs (TF.projectPicks · linkStart); {folder} — one item, as the page sent it before (TF.linkPicked)
  const picked = req.body.kit || (Array.isArray(req.body.refs) && req.body.refs.length) ? { kit: req.body.kit || null, refs: Array.isArray(req.body.refs) ? req.body.refs : [] } : null
  let picks = null
  try {
    if (picked) picks = await TF.projectPicks(req.user, picked)
    else folder = await TF.projectFolder(req.user, { folder: req.body.folder, newFolder: req.body.newFolder })
  } catch (e) { return res.status(e.status || 500).json({ error: e.message }) }
  // the room is made at once under the request's first words, and the model's title replaces them when it
  // comes: waiting for it first left a new project with nothing on screen for 20 s (recording 2026-11-21)
  const text = String(req.body.text || '')
  const draft = projectDraftTitle(text)
  const row = await createProject({ userId: req.user.id, title: draft })
  if (picks) {
    // (a refusal while laying it down — the work kit could not be laid down: no project after all, the room goes and the person is told)
    try { row.folder = await TF.linkStart(req.user, row, picks) } catch (e) {
      console.warn('[folders] project start', e.message)
      if (e.status && e.status < 500) {
        await q('delete from pro_threads where id=$1', [row.id]).catch(() => {})
        return res.status(e.status).json({ error: e.message, ...(e.code ? { code: e.code } : {}) })
      }
      row.folder = null
    }
  }
  // (one item the old way: a skill · work kit read the new way, a knowledge worked in as before — TF.linkPicked)
  else if (folder) row.folder = await TF.linkPicked(req.user, row, folder).catch((e) => { console.warn('[folders] project link', e.message); return null })
  // no folder chosen: the project's own folder (folders/projectFolder.js — in no folder list, its people the project's)
  else row.folder = await PF.createFor(req.user, row).then((f) => (f ? TF.folderPayload(row.id) : null)).catch((e) => { console.warn('[project folder] new', e.message); return null })
  emit(req.user.id, 'thread', row)
  res.json(row)
  chat({ messages: [{ role: 'system', content: L('요청을 5~12자 한국어 프로젝트 제목으로. 제목만.', 'Turn the request into a 2-5 word English project title. Only the title.') }, { role: 'user', content: text }], temperature: 0.2 })
    .then(async (t) => {
      // (a model that answered the request instead — "링크된 영상은 … 로 판단했습니다" — leaves the first words)
      const title = String(t.content || '').split('\n').map((s) => s.replace(/["'.*#`“”‘’]/g, '').trim()).find(Boolean) || ''
      if (!title || title.length > L(30, 60) || title === draft) return
      // (unless it was renamed meanwhile)
      const [named] = await q(`update pro_threads set title=$2 where id=$1 and title=$3 returning *`, [row.id, title, draft])
      if (named) emit(req.user.id, 'thread', named)
      // (the project's variation was made under the first words — a template's workspace at once: it takes the name too)
      if (named) await TF.retitleProject(named, draft).catch((e) => console.warn('[folders] project title', e.message))
    })
    .catch((e) => console.warn('[threads] title', e.message))
})
// a new project's title until the model names it: the first line of the request, cut short
const DRAFT_TITLE_MAX = 24
function projectDraftTitle(text) {
  const line = String(text || '').trim().split('\n')[0].trim()
  if (!line) return L('새 프로젝트', 'New project')
  // (cut by characters, not UTF-16 units: an emoji is never split in two)
  const chars = [...line]
  return chars.length > DRAFT_TITLE_MAX ? `${chars.slice(0, DRAFT_TITLE_MAX).join('').trim()}…` : line
}
app.use('/api', threadFolderRoutes(auth))
// 방 규칙(lib/roomRules.js): 이 방에 걸린 약속을 보고 끈다
app.get('/api/threads/:id/rule', auth, async (req, res) => res.json({ rule: await ruleOf(req.user.id, req.params.id).catch(() => null) }))
// a turn in progress, as the plan card and the progress panel show it (lib/turnPlan.js): the page opened or reloaded mid-turn
// (a project's member sees their own turns there — lib/projectMembers.js projectFor)
app.use('/api', turnRoutes(auth, { thread: PM.projectFor }))
// 프로젝트 계획(lib/projectNote.js): GET · PUT /threads/:id/note, POST /threads/:id/note/undo, PUT /threads/:id/rule {skill}
app.use('/api', projectNoteRoutes(auth))
// 프로젝트 마일스톤(lib/projectMilestones.js): GET · POST /threads/:id/milestones, PATCH · DELETE /threads/:id/milestones/:item, POST /threads/:id/milestones/revert
app.use('/api', projectMilestoneRoutes(auth))
// 프로젝트 목표(lib/projectGoals.js): GET · PUT /threads/:id/goals, GET · POST …/job, POST …/{checks/:check, kpi/:goal, revert, wires/:wire/skills, wires/:wire/skills/outside}
app.use('/api', projectGoalRoutes(auth))
// 목표 보드(lib/projectBoard.js): GET /threads/:id/board, POST …/{ops, revert}, PUT …/planners
app.use('/api', projectBoardRoutes(auth))
// what a project's chips say (content.projectChange = { changeId } — lib/projectStore.js)
app.use('/api', projectChangeRoutes(auth))
// 프로젝트 산출물 구글 드라이브 동기화 · 아카이브(lib/driveSync.js): GET · POST · DELETE /threads/:id/drive-sync, POST …/{now, overwrite, restart, postpone,
// archive, restore}, GET …/file?path=
app.use('/api', driveSyncRoutes(auth))
// 프로젝트를 여럿이: GET · POST /threads/:id/members, POST /threads/:id/members/answer, DELETE /threads/:id/members/:uid
app.use('/api', projectMemberRoutes(auth))
// 포크하기: GET · POST /threads/:id/forks, POST /threads/:id/forks/:fid/{discard, request, withdraw, return, merge, choose, agent, abort, pull}
app.use('/api', projectForkRoutes(auth))
app.use('/api', projectHandoverRoutes(auth))
// 넘겨받은 일: POST /handover-intents/:id/answer {choice: yes|edit|no|ask, steps}
app.use('/api', handoverIntentRoutes(auth))
app.use('/api', scheduleLoginRoutes(auth))
// 답을 공유 · 대화를 프로젝트로(lib/answerShare.js · lib/chatProject.js): GET · POST /messages/:id/share/…, POST /messages/:id/project-offer, POST /project-offers/:id/make · decline
app.use('/api', answerRoutes(auth))
app.use('/api', conversationMoveRoutes(auth))
// 고른 파일을 프로젝트로(lib/fileSend.js): POST /files/project-offer {ids, threadId}, GET /files/project-targets, POST /files/to-project {ids, project, membersOk}
app.use('/api', fileSendRoutes(auth))
// 프로젝트 이름 바꾸기(lib/projectTitle.js): PATCH /threads/:id {title} — 그 프로젝트의 주인만(함께하는 사람은 403)
app.patch('/api/threads/:id', auth, async (req, res) => {
  try { res.json(await PTL.rename(req.user, req.params.id, req.body?.title)) } catch (e) {
    if (!e.status) console.warn('[project-title] rename', e.message)
    res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
  }
})
// 프로젝트 · 대화 지우기 — 휴지통(lib/roomTrash.js): POST /threads/:id/trash · restore, DELETE /threads/:id, POST /conversations/:cid/trash · restore, DELETE /conversations/:cid, GET /trash
app.use('/api', roomTrashRoutes(auth))
app.delete('/api/threads/:id/rule', auth, async (req, res) => res.json(await removeRule(req.user.id, req.params.id)))
// 「규칙을 바꿀까요?」 card (a room that has a rule, words judged to set a new one): 「바꾸기」 (choice replace) makes that card hold the new
// rule; 「이번 작업에만 적용」 (once) keeps the rule and gives the words to the browser task here (lib/agent.js onceTurn)
app.post('/api/threads/:id/rule/confirm', auth, async (req, res) => {
  const choice = req.body?.choice === 'replace' ? 'replace' : req.body?.choice === 'once' ? 'once' : null
  if (!choice || !req.body?.messageId) return res.status(400).json({ error: 'messageId, choice: replace | once' })
  const r = await settleRuleConfirm(req.user.id, String(req.body.messageId), choice, { threadId: req.params.id }).catch(() => null)
  if (!r) return res.status(404).end()
  emit(req.user.id, 'message', r.message)
  if (r.already) return res.status(409).json({ error: L('이미 고른 카드예요.', 'This card was already answered.') })
  if (choice === 'once') onceTurn({ user: req.user, session: req.session, threadId: req.params.id, text: r.said }).catch((e) => console.warn('[room rule] once', e.message))
  // 「바꾸기」: the room's work changed — its plan is brought up to date (lib/projectNote.js, in the background; design turnplan §4.2)
  if (choice === 'replace') {
    import('./lib/projectNote.js').then((PN) => PN.update({ user: req.user, threadId: req.params.id, from: { messageId: r.message?.id, text: r.said }, reason: L(`사람이 이 방의 규칙(목적)을 바꿨다: 「${String(r.said).slice(0, 300)}」`, `The person changed this room's rule (its purpose): "${String(r.said).slice(0, 300)}"`) }))
      .catch((e) => console.warn('[project-plan] rule replaced', e.message))
  }
  res.json({ ok: true, choice })
})
// 「지금 반영하기」 on a 「원칙에 넣었어요」 chip (lib/projectNote.js offerApply — words kept as a principle only, with a document open or an
// output just made): the chip is taken once (claimApply — 409 when pressed already, here or on another server) and its message's words run
// once as a request of their own (runTurn again — the room's judge is not asked again), on the document open now or the one open when they
// were said. A run that cannot start gives the button back.
app.post('/api/threads/:id/note/apply', auth, async (req, res) => {
  const PN = await import('./lib/projectNote.js')
  const threadId = req.params.id
  const chipId = String(req.body?.chipId || '')
  let got
  try { got = await PN.claimApply(req.user.id, threadId, chipId) } catch (e) {
    if (!e.status) console.warn('[project-plan] apply', e.message)
    return res.status(e.status || 500).json({ error: e.message })
  }
  // (the document open in the page's editor now, else the one open when the words were said — both read as the page's: lib/craftLive.js)
  const now = openDocOf(req.body?.openDoc)
  const openDoc = now ? req.body.openDoc : got.doc ? { app: 'ieumoffice', ...got.doc } : null
  // (the press, said to the agent as a fact with the words: the principle is in — apply it now, do not add it again; 2026-12-06 — the agent
  // judges principles itself now, lib/projectPrinciple.js)
  const { applyNote } = await import('./lib/projectPrinciple.js')
  runTurn({ user: req.user, session: req.session, threadId, text: got.said, again: true, fresh: true, applying: chipId, context: applyNote(), ...(openDoc ? { openDoc } : {}) })
    .catch((e) => { console.warn('[project-plan] apply turn', e.message); PN.releaseApply(req.user.id, threadId, chipId).catch(() => {}) })
  res.json({ ok: true, chip: got.chip })
})
app.get('/api/threads/:id/messages', auth, async (req, res) => {
  const t = await PM.projectFor(req.user.id, req.params.id)
  if (!t) return res.status(404).end()
  // (a project's plan is a row of its room but not a chat message; someone else's private card is not shown — lib/store.js roomRows)
  res.json(await roomRows(t.id, req.user.id))
})
// A file attached in chat (raw body, name in X-File-Name): saved where the agent can read it and
// in storage for the card and the editor.
// (a body that says it is over the limit is refused before it is read: express.raw answers its 413 only once the whole body has come —
// 2026-12-27, a 99 MB screen recording was sent to its end before the page heard no. The page sends anything over 4 MB in parts: routes/attachParts.js)
app.post('/api/attachments', auth, attachmentFits, express.raw({ type: () => true, limit: PLAIN_MAX }), async (req, res) => {
  try {
    res.json(await saveAttachment(req.user, decodeURIComponent(req.headers['x-file-name'] || 'file'), req.headers['content-type'], req.body, { pages: true }))
  } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})

// the page's own 검수 of a step it did (OfficeSheet: a picture put back into the 한글 document)
app.post('/api/reviews', auth, async (req, res) => {
  const file = String(req.body?.file || '').slice(0, 200), summary = String(req.body?.summary || '').slice(0, 400)
  if (!file || !summary) return res.status(400).end()
  recordReview(req.user.id, file, { ok: req.body.ok !== false, summary })
  res.json({ ok: true })
})
// a short note from the page into the person's own thread (e.g. "the recolour lost strokes, redone")
// a file card whose file sits in the workspace outside any conversation folder: publish and open it
app.post('/api/messages/:id/open-file', auth, async (req, res) => {
  try { res.json(await openFileCard(req.user, req.params.id, { preferRoom: req.query.preferRoom === '1' })) } catch (e) { res.status(e.status || 500).json({ error: e.message }) }
})
app.post('/api/threads/:id/note', auth, async (req, res) => {
  const t = await getThread(req.user.id, req.params.id)
  if (!t) return res.status(404).end()
  const text = String(req.body?.text || '').trim().slice(0, 600)
  if (!text) return res.status(400).end()
  res.json(await addMessage(req.user.id, t.id, 'agent', 'text', { text, note: true }))
})
app.post('/api/threads/:id/messages', auth, async (req, res) => {
  // (the owner's room, or a project this person is an accepted member of — their turn runs as them, in the room: lib/projectMembers.js)
  const t = await PM.projectFor(req.user.id, req.params.id)
  if (!t) return res.status(404).end()
  // nothing to send: no words, no file, no dragged file (a composer that once cleared a chip still being checked sent this — PR #45 review)
  const has = (x) => Array.isArray(x) && x.length > 0
  if (!String(req.body?.text ?? '').trim() && !has(req.body?.files) && !has(req.body?.refs)) return res.status(400).json({ error: L('보낼 말이나 파일이 없어요.', 'There is nothing to send.') })
  // an attachment that is not here (never up, or not this person's) stops the message: the agent is never asked without it, unsaid
  if (has(req.body?.files) && pageFiles(req.user.id, req.body.files).length !== req.body.files.length) return res.status(400).json({ error: L('첨부 파일 가운데 올라오지 않은 것이 있어 보내지 않았어요. 다시 붙여서 보내 주세요.', 'An attached file has not been uploaded, so nothing was sent. Attach it again and send.') })
  // the page's own id for this message (lib/sendOnce.js): a message sent again after a lost answer is taken once
  const clientId = SO.validId(req.body?.clientId)
  if (clientId && !(await SO.claim(t.id, clientId))) { const { send, end } = openStream(res); send('done', { duplicate: true }); return end() }
  try { return await postMessage(req, res, t, clientId) } finally { if (clientId) SO.release(t.id, clientId) }
})
async function postMessage(req, res, t, clientId) {
  // a project in the trash (lib/roomTrash.js): nothing more is asked in it until it is brought back
  if (t.kind === 'project_trash') return res.status(409).json({ error: L('휴지통에 있는 프로젝트예요. 되돌린 뒤에 이어서 질문해 주세요.', 'This project is in the trash. Restore it to go on.'), code: 'trashed' })
  // a page still open on a conversation of the chat that has since moved into a project (lib/conversationMove.js): not answered here —
  // the chat would have it again; the page goes there (409 moved, with where)
  if (t.kind === 'chat' && req.body?.conversation?.id) {
    const place = await movedPlaceOf(req.user, String(req.body.conversation.id)).catch(() => null)
    if (place) return res.status(409).json({ error: L(`이 대화는 프로젝트 「${String(place.project.title || '').slice(0, 40)}」로 옮겼어요. 그 프로젝트에서 이어서 질문해 주세요.`, `This conversation moved to the project "${String(place.project.title || '').slice(0, 40)}". Ask there to go on.`), code: 'moved', place })
  }
  if (Object.hasOwn(req.body, 'modelRetry')) {
    const retry = retryForChat(modelRetryDeps, req.user, t, req.body, clientId, retryPolicyOf(await modelRetryDeps.settings(config.tenantId).catch(() => null)))
    if (!retry) return res.status(403).json({ error: '단계별 답변은 권한이 있는 기본 채팅에서 글만 보낼 수 있어요.' })
    const { send, end } = openStream(res)
    const disconnect = new AbortController()
    res.once('close', () => disconnect.abort())
    try {
      const final = await runTurn({ user: req.user, threadId: t.id, text: req.body.text, clientId, retry, disconnect: disconnect.signal })
      send('done', final)
    } catch {
      send('error', { message: '단계별 답변을 완료하지 못했어요.' })
    } finally { end() }
    return
  }
  // the composer's picker named a CLI on the sender's own PC (lib/localAgents/chat.js): the message goes to their desktop — the server
  // agent is not called for it; a refusal (a project folder they may not edit, no desktop at all) is said in the chat under the message.
  // Words for a browser task of theirs in this room (one under way, waiting, or stopped — 「다시해봐」) are that task's all the same: read by
  // the same judgments as any message, only in such a room (lib/agent.js taskWordsOf), and taken the default way (2026-12-14 recording)
  const local = req.body?.agent && req.body.agent !== 'default'
  const hasFiles = (Array.isArray(req.body?.files) && req.body.files.length > 0) || (Array.isArray(req.body?.refs) && req.body.refs.length > 0)
  const taskRead = local && !hasFiles ? await taskWordsOf(req.user.id, t.id, req.body?.text).catch((e) => { console.warn('[local-agents] browser task words', e.message); return null }) : null
  if (local && !taskRead) {
    const { send, end } = openStream(res)
    try { send('done', { local: true, ...(await chatToLocal({ user: req.user, thread: t, text: req.body.text, agent: String(req.body.agent), conversation: req.body.conversation, files: pageFiles(req.user.id, req.body.files), refs: Array.isArray(req.body.refs) ? req.body.refs.slice(0, 10) : undefined, clientId })) }) } catch (e) {
      if (!e.status || e.status >= 500) console.warn('[local-agents] chat send', e.message)
      await addMessage(req.user.id, t.id, 'agent', 'text', { text: L(`내 PC 에이전트로 보내지 못했어요 — ${e.message}`, `Could not send this to the agent on your PC — ${e.message}`), failed: true, localRefused: true }).catch(() => {})
      send('error', { message: e.message, status: e.status || 500 })
    }
    return end()
  }
  // an instance's conversation while a local CLI agent runs one of its steps: what its person types steers that run (lib/localAgents)
  const steered = taskRead ? null : await steerFromThread(req.user, t, req.body?.text, { clientId }).catch((e) => { console.warn('[local-agents] steer', e.message); return null })
  if (steered) { const { send, end } = openStream(res); send('done', { steered: true, steer: steered.steer, delivered: steered.delivered }); return end() }
  // headers and a comment now, one every 20 s: a slow first word is not cut by a proxy (lib/sse.js)
  const { send, end } = openStream(res)
  try {
    // (answers: the agent question card the message was sent from — its reply buttons; the server checks that card itself: lib/hitlResume.js)
    const answers = typeof req.body?.answers === 'string' && /^[0-9a-f-]{36}$/i.test(req.body.answers) ? req.body.answers : null
    // (deeper: the answer written here whose 「더 깊게 조사할까요?」 was pressed — the server claims that answer's button itself: lib/quickAnswer.js)
    const deeper = typeof req.body?.deeper === 'string' && /^[0-9a-f-]{36}$/i.test(req.body.deeper) ? req.body.deeper : null
    // (a project made from picked things names itself from the first words said in it — beside the turn, never waited for: lib/projectTitle.js)
    if (t.kind === 'project' && String(req.body?.text || '').trim()) PTL.fromFirstWords({ user: req.user, thread: t, text: String(req.body.text) }).catch((e) => console.warn('[project-title] first words', e.message))
    const final = await runTurn({ user: req.user, session: req.session, threadId: t.id, text: req.body.text, context: req.body.context, files: pageFiles(req.user.id, req.body.files), conversation: req.body.conversation, fresh: !!req.body.fresh, openDoc: req.body.openDoc, noPc: req.body?.noPc === true, refs: Array.isArray(req.body.refs) ? req.body.refs.slice(0, 10) : undefined, clientId, answers, deeper, taskRead, onDelta: (d) => send('delta', { d }),
      // the draft answer turned out to be an interim text (a tool call followed it): the page clears the draft (lib/turnPlan.js)
      onRetract: () => send('retract', {}) })
    send('done', final)
  } catch (e) {
    // dragged files that all turned out unusable and no words: nothing was sent (handleTurn) — said, not a failed chat turn
    if (e.empty) { send('error', { message: e.message, status: 400 }); return end() }
    console.error(e)
    // a message never goes unanswered: the failure is said in the chat, not only in this stream; a usage
    // limit (lib/llmKeys.js) says which one and when it opens again, with the way to Settings › Usage & plan
    await setThreadStatus(req.user.id, t.id, null).catch(() => {})
    const limit = ['quota_exceeded', 'rate_limited', 'model_not_allowed'].includes(e.code)
    await addMessage(req.user.id, t.id, 'agent', 'text', {
      text: limit ? e.message : L('이 요청을 처리하지 못했어요. 잠시 후 다시 보내 주세요.', "I couldn't handle this request. Please send it again in a moment."),
      failed: true, ...(limit ? { limit: { code: e.code, scope: e.scope || null, resetsAt: e.resetsAt || null } } : {}),
    }).catch(() => {})
    send('error', { message: e.message })
  }
  end()
}
// 멈추기: the answer being written in this thread (deepagents /chat/stop), or its browser task.
// Messages waiting their turn (대기) then go ahead.
app.post('/api/threads/:id/stop', auth, async (req, res) => {
  const t = await PM.projectFor(req.user.id, req.params.id)
  if (!t) return res.status(404).end()
  const r = await stopTurns({ user: req.user, session: req.session, threadId: t.id, conversation: req.body?.conversation ? String(req.body.conversation) : null })
  // (a conversation that is not this person's — review 11-25 #1)
  if (r.refused) return res.status(404).json({ error: L('없는 대화예요.', 'No such conversation.') })
  // (this room's browser tasks — the ones under way, else the ones being planned or in line here; never another room's)
  if (!r.stopped && browser.runningIn(req.user.id, t.id) && browser.cancelIn(req.user.id, t.id)) { r.stopped = 1; r.browser = true }
  res.json(r)
})

// ---------- actions ----------
app.get('/api/actions', auth, async (req, res) =>
  res.json(await q(`select * from pro_actions where user_id=$1 and status in ('open','running') order by created_at desc limit 12`, [req.user.id])))
app.post('/api/actions/:id/run', auth, async (req, res) => {
  // a mail's reply is written and sent in its card (routes/mailReply.js) — an older screen still asking
  // the agent to reply gets a refusal, not a sent mail
  const [card] = await q('select * from pro_actions where id=$1 and user_id=$2', [req.params.id, req.user.id])
  if (card && isReplyCard(card)) return res.status(409).json({ error: L('이 카드는 열어서 답장을 확인하고 보내 주세요.', 'Open this card to check the reply and send it.'), code: 'reply_in_card' })
  const [a] = await q(`update pro_actions set status='running' where id=$1 and user_id=$2 returning *`, [req.params.id, req.user.id])
  if (!a) return res.status(404).end()
  emit(req.user.id, 'action', a)
  res.json(a)
  const t = await mainThread(req.user.id)
  // a card that answers a customer mail reviews that mail's drafts: never a shared-folder edit
  // (source: the card — a value only a teammate knows, asked for in this turn, fills this mail's reply draft too: lib/askTeammate.js)
  runTurn({ user: req.user, session: req.session, threadId: t.id, text: `${a.verb}: ${a.text}\n\n${a.prompt || ''}`, noFolder: !!a.source?.mail_id, composed: true, source: { actionId: a.id } })
    .then(async () => {
      const [d] = await q(`update pro_actions set status='done' where id=$1 returning *`, [a.id])
      if (a.verb === 'Review') import('./lib/mining/recorder.js').then((m) => m.recordReply(req.user, a)).catch((e) => console.warn('[mining] reply', e.message))
      emit(req.user.id, 'action', d)
    })
    .catch((e) => console.warn('[action]', e.message))
})
app.post('/api/actions/:id/dismiss', auth, async (req, res) => {
  const [a] = await q(`update pro_actions set status='dismissed' where id=$1 and user_id=$2 returning *`, [req.params.id, req.user.id])
  emit(req.user.id, 'action', a)
  res.json(a)
})

// ---------- notifications (process-gpt `notifications`) · team · roles ----------
app.get('/api/notifications', auth, async (req, res) => res.json(await notify.listFor(req.user)))
app.post('/api/notifications/:id/act', auth, async (req, res) => {
  try {
    const r = await notify.act(req.user, req.params.id, { choice: req.body.choice })
    if (!r) return res.status(404).end()
    emit(req.user.id, 'notifications', {})
    res.json(r)
  } catch (e) { console.warn('[notify act]', e.message); res.status(500).json({ error: e.message }) }
})
app.post('/api/notifications/:id/dismiss', auth, async (req, res) => {
  const ok = await notify.dismiss(req.user, req.params.id)
  emit(req.user.id, 'notifications', {})
  res.status(ok ? 200 : 404).json({ ok })
})
// Listing the team also admits the signed-in person (lib/team.js ensureMember: in Lite the team is
// the tenant's people, and teammate features only work between members). Changing who is on it,
// and who holds a role for every process, is for administrators (users.is_admin / tenants.owner).
const ADMIN_ONLY = () => L('관리자만 바꿀 수 있어요.', 'Only administrators can change this.')
app.get('/api/team', auth, async (req, res) => {
  await team.ensureMember(req.user)
  res.json(await team.listTeam())
})
app.post('/api/team', auth, async (req, res) => {
  if (!(await team.isAdmin(req.user))) return res.status(403).json({ error: ADMIN_ONLY() })
  if (!/^[^@\s]+@[^@\s]+$/.test(String(req.body.email || ''))) return res.status(400).json({ error: 'email' })
  // (someone of another tenant's workspace: 403 — lib/tenant.js)
  try { res.json(await team.addMember(req.user, req.body.email, req.body.name)) } catch (e) { if (!e.status) throw e; res.status(e.status).json({ error: e.message }) }
})
app.delete('/api/team/:id', auth, async (req, res) => {
  if (req.params.id === req.user.id) return res.status(400).json({ error: 'self' })
  if (!(await team.isAdmin(req.user))) return res.status(403).json({ error: ADMIN_ONLY() })
  // (off the team, but their shared projects not all set right yet: said so — pressing again finishes it, lib/team.js removeMember)
  try { await team.removeMember(req.params.id, req.user.id) } catch (e) { if (!e.status) throw e; return res.status(e.status).json({ error: e.message, code: 'projects' }) }
  res.json({ ok: true })
})
app.get('/api/roles/catalog', auth, async (req, res) => res.json(await team.roleCatalog()))
app.get('/api/roles', auth, async (req, res) => res.json(await team.listAssignments(req.query.defId || null)))
app.put('/api/roles', auth, async (req, res) => {
  const { defId, role, userId } = req.body
  if (!role) return res.status(400).json({ error: 'role' })
  if (!(await team.canAssign(req.user, defId))) return res.status(403).json({ error: defId ? L('이 프로세스의 담당자나 관리자만 역할을 정할 수 있어요.', "Only this process's owner or an administrator can assign its roles.") : L('모든 프로세스에 걸리는 역할 담당은 관리자만 정할 수 있어요.', 'Only administrators can assign roles that apply to every process.') })
  res.json(await team.assign(req.user, { defId, role, userId }))
})

// The editor saved an edited copy next to the original: the card now opens that copy.
app.post('/api/messages/:id/file', auth, async (req, res) => {
  const url = String(req.body.url || '')
  if (!/^https?:\/\//.test(url)) return res.status(400).end()
  // an editor may save in another format of its own (photo.png → photo.pcraft): the card takes that name
  const name = req.body.name ? String(req.body.name).slice(0, 200) : null
  // a private card (a mail's attachment — lib/mailAttachments.js): no address is ever stored on it; the save must be one of its own copies
  // (whose card: a private card that names its person only theirs, in a room they are in; any other card its room's owner's — lib/fileCards.js)
  const own = await cardFor(req.user, req.params.id)
  if (!own) return res.status(404).end()
  // (only a private card saved into the private bucket goes this way; a private card answered with any other address is refused — it never
  // gets an address — and every other card goes on as before)
  const way = saveKindOf(own, url)
  if (way === 'refuse') return res.status(400).json({ error: L('저장한 편집본을 찾지 못했어요.', "I couldn't find the saved copy.") })
  // (any other card: the editor's edited copy beside the card's own file, or a file of this person's — lib/cardCopies.js)
  if (way !== 'private' && !savedCopyOk(req.user, own, url)) return res.status(400).json({ error: L('저장한 편집본을 찾지 못했어요.', "I couldn't find the saved copy.") })
  if (way === 'private') {
    try {
      const pm = await savePrivateCard(req.user, own, { url, session: req.body.session })
      emit(req.user.id, 'message', pm)
      return res.json(pm)
    } catch (e) { return res.status(e.status || 500).json({ error: e.status ? e.message : L('저장하지 못했어요.', "Couldn't save it.") }) }
  }
  // (the editor saves again and again into the same copy: the old url is a version once)
  let [m] = await q(`update pro_messages m set content = content || jsonb_build_object('url', $3::text, 'edited', true,
                         'versions', coalesce(content->'versions','[]'::jsonb) || case when content->>'url' = $3 then '[]'::jsonb else jsonb_build_array(content->>'url') end,
                         'name', coalesce($4::text, content->>'name'))
                       from pro_threads t where m.id=$1 and t.id=m.thread_id and t.user_id=$2 and m.kind='file' returning m.*`,
  [req.params.id, req.user.id, url, name])
  if (!m) return res.status(404).end()
  // a shared folder's file opened from the chat (folder_open): the save is a commit in the folder's main,
  // as on the folder screen — the card follows the version it now stands on
  const ff = m.content.folder
  if (ff?.slug && ff.editable === true) {
    let saved
    try {
      const { folder } = await FS.access(ff.slug, req.user, 'editor')
      // (one opening of the card is one editing session: the screen names it)
      const r = await FS.saveOfficeEdit(folder, { name: req.user.name, email: req.user.email, id: req.user.id }, { path: ff.path, base: ff.sha, url, session: String(req.body.session || m.id) })
      if (r.commit) { await reindexFolder(folder, { cards: false }); cardsSoon(folder) }
      saved = { ok: true, path: r.path, copied: r.copied, at: new Date().toISOString() }
      ;[m] = await q(`update pro_messages set content = content || jsonb_build_object('folder', $2::jsonb, 'folder_save', $3::jsonb) where id=$1 returning *`, [m.id, { ...ff, path: r.path, sha: r.sha }, saved])
    } catch (e) {
      ;[m] = await q(`update pro_messages set content = content || jsonb_build_object('folder_save', $2::jsonb) where id=$1 returning *`, [m.id, { ok: false, error: e.message, at: new Date().toISOString() }])
    }
  }
  // a file of a received share: the save is a commit on this conversation's branch (lib/team/worktree.js)
  if (m.content.branch) await commitEdit(req.user, m).catch((e) => console.warn('[worktree] edit', e.message))
  // the last 검수 of this document travels with its edited copy (lib/review.js)
  const rv = reviewFor(req.user.id, m.content.name) || reviewFor(req.user.id, name)
  if (rv && Date.now() - rv.at < 2 * 3600_000) {
    const [m2] = await q(`update pro_messages set content = content || jsonb_build_object('review', $2::jsonb) where id=$1 returning *`, [m.id, { ok: rv.ok, summary: rv.summary }])
    emit(req.user.id, 'message', m2)
    return res.json(m2)
  }
  emit(req.user.id, 'message', m)
  res.json(m)
})
// 「다른 이름으로 저장」 of a chat's document (lib/cardCopies.js): the card first keeps the version it stands on (the editor is about to write
// over the copy it saved before), then the saved copy becomes a new file card with the name given, in the card's conversation
const cardCopyFail = (res, e) => res.status(e.status || 500).json({ error: e.status ? e.message : L('저장하지 못했어요.', "Couldn't save it.") })
app.post('/api/messages/:id/keep-version', auth, async (req, res) => {
  try {
    const m = await keepVersion(req.user, req.params.id)
    emit(req.user.id, 'message', m)
    res.json(m)
  } catch (e) { cardCopyFail(res, e) }
})
app.post('/api/messages/:id/save-as', auth, async (req, res) => {
  const b = req.body || {}
  if (b.url != null && !/^https?:\/\//.test(String(b.url))) return res.status(400).end()
  try {
    const m = await saveCardAs(req.user, req.params.id, { url: b.url ? String(b.url) : null, name: b.name, conversationId: b.conversationId ? String(b.conversationId).slice(0, 200) : null })
    emit(req.user.id, 'message', m)
    res.json(m)
  } catch (e) { cardCopyFail(res, e) }
})

// ---------- agent workroom (files · terminal · steering) ----------
async function room(req, res) {
  const r = await workroom.resolveRoom(req.params.kind, req.params.id, req.user).catch(() => null)
  if (!r) { res.status(404).json({ error: 'no workroom' }); return null }
  if (!(await workroom.canAccess(req.user, r).catch(() => false))) { res.status(403).json({ error: L('이 작업실을 볼 권한이 없어요', "You don't have access to this workroom") }); return null }
  return r
}
const fail = (res, e) => res.status(e.status || 500).json({ error: e.message, mtime: e.mtime, ...(e.readonly ? { readonly: true } : {}) })
app.get('/api/workroom/:kind/:id', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  // (what stays on the server: the disk paths of a read-only room, the seat's own row, the save hook)
  const { root, cwd, git, seatRow, afterWrite, userId, folderRow, variationRow, role, ...info } = r
  // a variation: where its working copy is (folders/seats.js) — read only here unless it is this person's server workroom
  const seat = r.kind === 'variation' ? await roomSeat(r, req.user).catch(() => null) : null
  res.json({ ...info, folder: root ? path.basename(root) : r.branch || '', ...(seat ? { seat } : {}), terminal: workroom.terminalInfo(r), files: await workroom.tree(r) })
})
app.get('/api/workroom/:kind/:id/file', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  try { res.json(await workroom.readFile(r, req.query.path)) } catch (e) { fail(res, e) }
})
// images, video, pdf: the browser loads these directly, so the token may come in the query
app.get('/api/workroom/:kind/:id/raw', async (req, res, next) => {
  if (!req.headers.authorization && req.query.token) req.headers.authorization = `Bearer ${req.query.token}`
  next()
}, auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  try {
    // an agent-written page, SVG or any XML (.xhtml, .xsl …) must not run script on this origin: it gets the sandbox here. Plain text gets
    // the same script-free policy from the /api rule (apiHeaders); a PDF, picture, song or video goes without one (it would not show or play)
    const passive = /\.(png|jpe?g|gif|webp|avif|bmp|ico|tiff?|mp4|m4v|mov|webm|ogv|mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|pdf|txt|md|csv|json)$/i.test(String(req.query.path))
    const headers = { 'X-Content-Type-Options': 'nosniff', ...(passive ? {} : { 'Content-Security-Policy': "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'" }) }
    const f = await workroom.rawFile(r, req.query.path)
    if (f.path) return res.sendFile(f.path, { headers })
    // a read-only room: the file as the branch has it
    res.set(headers).type(nodePath.extname(f.name) || 'application/octet-stream').send(f.buffer)
  } catch (e) { fail(res, e) }
})
app.put('/api/workroom/:kind/:id/file', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  try { res.json(await workroom.writeAs(r, req.user, req.body.path, String(req.body.content ?? ''), req.body.mtime)) } catch (e) { fail(res, e) }
})
app.post('/api/workroom/:kind/:id/publish', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  try { res.json(await workroom.publishFile(r, req.body.path, req.user)) } catch (e) { fail(res, e) }
})
app.post('/api/workroom/:kind/:id/ticket', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  // no terminal here (no node-pty, no folder, a shared server, a variation whose working copy is elsewhere): say why instead of a socket
  // that never opens
  try { workroom.assertWritable(r, req.user) } catch (e) { return fail(res, e) }
  const st = workroom.terminalStatus(r, req.body.mode === 'claude' ? 'claude' : 'shell')
  if (!st.ok) return res.status(st.status).json({ error: st.reason })
  res.json({ ticket: workroom.issueTicket(req.user, r, req.body.mode) })
})
app.post('/api/workroom/:kind/:id/steer', auth, async (req, res) => {
  const r = await room(req, res); if (!r) return
  res.json(await workroom.steer(r, req.user, String(req.body.text || '').slice(0, 4000)))
})

// ---------- panels ----------
app.get('/api/panels', auth, async (req, res) => res.json(await q('select * from pro_panels where user_id=$1 order by sort, updated_at', [req.user.id])))
app.post('/api/panels', auth, async (req, res) => {
  // (a sheet that cannot be read says what is missing — {error, code}, 4xx — and no panel is made: lib/sheetPanels)
  try { res.json(await generatePanel({ userId: req.user.id, description: req.body.description, loginEmail: req.user.email })) } catch (e) { res.status(e.status && e.status !== 401 ? e.status : 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) }) }
})
app.post('/api/panels/:id/revise', auth, async (req, res) =>
  res.json(await revisePanel({ userId: req.user.id, id: req.params.id, instruction: req.body.instruction })))
app.put('/api/panels/:id/data', auth, async (req, res) => res.json(await savePanelData(req.user.id, req.params.id, req.body)))
app.delete('/api/panels/:id', auth, async (req, res) => {
  await q('delete from pro_panels where id=$1 and user_id=$2', [req.params.id, req.user.id])
  emit(req.user.id, 'panel.deleted', { id: req.params.id })
  res.json({ ok: true })
})
app.get('/api/panel-proxy', auth, async (req, res) => {
  try { res.json(await proxyFetch(req.query.url)) } catch (e) { res.status(400).json({ error: e.message }) }
})
app.post('/api/panel-ask', auth, async (req, res) => {
  const m = await chat({ model: config.llm.fastModel, messages: [{ role: 'system', content: L('짧게 한국어로 답해.', 'Answer briefly in English.') }, { role: 'user', content: req.body.prompt }] })
  res.json({ text: m.content })
})

// ---------- schedules ----------
app.get('/api/schedules', auth, async (req, res) => res.json(await listSchedules(req.user.id)))
app.delete('/api/schedules/:id', auth, async (req, res) => { await deleteSchedule(req.user.id, req.params.id); await jobMoved(req.params.id); res.json({ ok: true }) })
// A short interval (every minute) can fire again while the last run is still working; that tick
// is skipped rather than stacking runs of the same task.
const firing = new Set()
function fire(id) {
  if (firing.has(id)) return console.log(`[cron] ${id.slice(0, 8)} still running, tick skipped`)
  firing.add(id)
  // skills, processes and plain prompts alike (lib/missions.js): every run is in the task's run history,
  // a failure is announced in chat and on Home, a run that found nothing new posts nothing, and a tick
  // the database could not even record is tried again a little later
  fireSchedule(id).catch((e) => console.warn('[cron]', e.message)).finally(() => firing.delete(id))
}
app.post('/api/cron/fire', async (req, res) => {
  if (req.body.secret !== config.cronSecret) return res.status(403).end()
  res.json({ ok: true })
  fire(req.body.id)
})

// 단계별 모델 전환 (change model-retry-skill-learning): the company's settings (lib/modelRetrySettings.js — 설정 › 시스템 설정, administrators),
// each step checked against the person's plan seat right before it is called
const modelRetryDeps = {
  tenant: () => config.tenantId, q, call: chat,
  settings: (tenant) => retrySettings.settingsOf(q, tenant),
  // (with 「더 높은 모델로」 on, each rung is really tried through the agent before it is kept — lib/raise/ladder.js, change raise-model-and-learn)
  saveSettings: async (tenant, input, by, req) => {
    const s = await retrySettings.saveSettings(q, tenant, input, by, { verify: (next, was) => raiseLadder.verifySteps(next, was, { probe: (model) => probeModel({ user: req.user, session: req.session, model }) }) })
    raiseLadder.forgetOn(tenant)
    return s
  },
  adminView: raiseLadder.adminView,
  isAdmin: (user) => team.isAdmin(user),
  async modelAllowed(tenant, userId, step) {
    return stepAllowed(step, await retrySettings.seatTiersOf(tenant, userId))
  },
  save: (user, dir, name) => skills.saveDraftPrivate(user, dir, name, { cards: false }),
  async readPrivate(user, name) {
    const v = await skills.visibility(name)
    if (v?.visibility !== 'private' || String(v.author_id) !== user.id) return
    const f = await skills.skillFolder(name)
    if (!f || f.settings?.trash || String(f.id) !== String(v.folder_id) || String(f.created_by) !== user.id) return
    return showSkillFile(f.repo_path, 'main', 'SKILL.md').then(b => b.toString('utf8')).catch(() => null)
  },
}
app.use(modelRetryRoutes(auth, modelRetryDeps))
// 모델 호출 기록 (change model-call-trace): the calls of one piece of work, for the company's administrators — kept from here on, behind the answers
app.use(modelTraceRoutes(auth, { isAdmin: (user) => team.isAdmin(user) }))
modelTrace.start()
// 배운 방식 (change learn-from-raised-model): how a higher model did it, kept by the person for the usual one
app.use(learnedRoutes(auth, { isAdmin: (user) => team.isAdmin(user), retentionDays: async () => (await retrySettings.settingsOf(q, config.tenantId)).retentionDays }))
// 「더 높은 모델로」 (change raise-model-and-learn): a turn under way or the last answer, given to a higher rung of the company's ladder
app.use(raiseRoutes(auth, {
  room: async (user, id) => { const t = await PM.projectFor(user.id, id); return t && t.kind !== 'project_trash' ? t : null },
  async start({ user, session, threadId, row, raise }) {
    try { return await runTurn({ user, session, threadId, text: '', raise: { ...raise, row } }) } catch (e) {
      console.error('[raise]', e.message)
      await setThreadStatus(user.id, threadId, null).catch(() => {})
      const limit = ['quota_exceeded', 'rate_limited', 'model_not_allowed'].includes(e.code)
      await addMessage(user.id, threadId, 'agent', 'text', { text: `${limit ? e.message : L('더 높은 모델로 올리지 못했어요.', "Couldn't raise it to a higher model.")} ${L('앞 답은 그대로 있어요.', 'The earlier answer is still there.')}`,
        failed: true, conv: raise.conv, raise: { ...raise.msg.content.raise } }).catch(() => {})
    }
  },
}))
repeatEvery(30_000, () => sweepRaises(), { first: 5000 })
// (learned ways whose day passed without a raise: done — and after three, 「회사에 공유할까요?」 once, in the company of each)
repeatEvery(5 * 60_000, () => forEachTenant(async () => { await learnedWays.sweep(); learnedWays.tieNext().catch((e) => console.warn('[learned] tie', e.message)) }), { first: 20_000 })

// ---------- missions (scheduled skills) ----------
const ownSchedule = async (req) => (await q('select * from pro_schedules where id=$1 and user_id=$2', [req.params.id, req.user.id]))[0]
app.post('/api/skill-drafts/:msgId/save', auth, async (req, res) => {
  const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2 and m.kind='skill_draft'`, [req.params.msgId, req.user.id])
  if (!m) return res.status(404).end()
  try {
    // a new skill starts private (내 스킬): kept as a skill folder, not installed for the tenant —
    // the card then asks whether to share it (lib/folders/skills.js)
    const host = await workspaceHostPath(m.content.dir)
    // saved to run on a schedule: the skill reports its outcome the way missions read it
    if (req.body.cron) await ensureResultLine(host).catch((e) => console.warn('[mission] result line', e.message))
    const folder = await skills.saveDraftPrivate(req.user, host, m.content.name)
    const saved = { skill_name: m.content.name, folder: folder.slug }
    let mission = null
    if (req.body.cron) {
      mission = await createMission({ userId: req.user.id, name: req.body.missionName || m.content.name, cron: req.body.cron, skill: saved.skill_name, params: req.body.params || {} })
    }
    const [u] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 returning *`, [m.id, JSON.stringify({ state: 'saved', skill: saved.skill_name, visibility: 'private', folder: saved.folder, missionId: mission?.id || null, cron: mission?.cron || null })])
    emit(req.user.id, 'message', u)
    res.json({ skill: saved.skill_name, mission })
  } catch (e) {
    res.status(e.message.includes('already exists') ? 409 : 500).json({ error: e.message })
  }
})
app.post('/api/systems/sync', auth, async (req, res) => res.json(await syncSystemRegistry()))
app.get('/api/skills', auth, async (req, res) => {
  const [skills, schedules] = await Promise.all([listSkills(req.session.access_token), q('select id, name, cron, skill, paused from pro_schedules where user_id=$1 and skill is not null', [req.user.id])])
  res.json(skills.map((s) => ({ ...s, missions: schedules.filter((m) => m.skill === s.name) })))
})
app.get('/api/skills/:name', auth, async (req, res) => {
  try {
    const skill = await getSkill(req.session.access_token, req.params.name)
    const missions = await q('select id, name, cron, paused from pro_schedules where user_id=$1 and skill=$2', [req.user.id, req.params.name])
    res.json({ ...skill, missions })
  } catch (e) { res.status(404).json({ error: e.message }) }
})
app.delete('/api/skills/:name', auth, async (req, res) => {
  try { await deleteSkill(req.session.access_token, req.params.name); res.json({ ok: true }) } catch (e) { res.status(500).json({ error: e.message }) }
})
app.post('/api/skills/:name/missions', auth, async (req, res) => {
  const { cron, params, name } = req.body
  if (!cron) return res.status(400).json({ error: 'cron required' })
  res.json(await createMission({ userId: req.user.id, name: name || req.params.name, cron, skill: req.params.name, params: params || {} }))
})
app.post('/api/missions', auth, async (req, res) => {
  const { name, cron, skill, params, notify } = req.body
  res.json(await createMission({ userId: req.user.id, name, cron, skill, params, notify }))
})
app.get('/api/missions/:id/runs', auth, async (req, res) => res.json(await listMissionRuns(req.user.id, req.params.id)))
app.post('/api/missions/:id/run', auth, async (req, res) => {
  if (!(await ownSchedule(req))) return res.status(404).end()
  res.json({ started: true })
  runMission(req.params.id, 'manual').catch((e) => console.warn('[mission]', e.message))
})
const MISSION_AGENTS = { deepagents: null, 'claude-code': 'cliagents', codex: 'cliagents' }
app.post('/api/missions/:id/agent', auth, async (req, res) => {
  if (!(await ownSchedule(req))) return res.status(404).end()
  const id = req.body.agent
  if (!(id in MISSION_AGENTS)) return res.status(400).json({ error: 'agent must be deepagents, claude-code or codex' })
  const agent = MISSION_AGENTS[id] ? { orch: 'cliagents', cli: id, model: req.body.model || '', permission: 'command_exec' } : { orch: 'deepagents' }
  const [s] = await q('update pro_schedules set agent=$2 where id=$1 returning agent', [req.params.id, agent])
  res.json(s)
})
// where a task's results go besides the chat: the person's Telegram bot (lib/telegram.js)
app.post('/api/missions/:id/channels', auth, async (req, res) => {
  const s = await ownSchedule(req)
  if (!s) return res.status(404).end()
  const cur = Array.isArray(s.state?.channels) ? s.state.channels : []
  const next = [...new Set([...cur.filter((c) => c !== 'telegram'), ...(req.body?.telegram ? ['telegram'] : [])])]
  await q(`update pro_schedules set state = jsonb_set(coalesce(state,'{}'::jsonb), '{channels}', $2::jsonb) where id=$1`, [s.id, JSON.stringify(next)])
  res.json({ channels: next })
})
app.post('/api/missions/:id/pause', auth, async (req, res) => {
  if (!(await ownSchedule(req))) return res.status(404).end()
  const [s] = await q('update pro_schedules set paused=$2 where id=$1 returning paused', [req.params.id, !!req.body.paused])
  ontoTimer(req.params.id)
  await jobMoved(req.params.id)
  res.json(s)
})
// a routine's alarm level (lib/alarms.js): 'strong' rings on the Android app until 「받음」, 'normal' is the usual notice — the chat's
// 「강력 알람으로」 · 「보통 알림으로」 (components/Message.vue); nothing is posted to the chat
app.post('/api/schedules/:id/alarm', auth, async (req, res) => {
  const level = req.body?.level
  if (!alarms.LEVELS.includes(level)) return res.status(400).json({ error: 'level must be urgent, normal or info' })
  if (!(await ownSchedule(req))) return res.status(404).end()
  let set
  try { set = await alarms.setAlarm(req.user.id, req.params.id, level) } catch (e) { if (e.status === 400) return res.status(400).json({ error: e.message }); throw e }
  if (!set) return res.status(404).end()
  res.json({ ok: true, level: set })
})

// whether this company's process steps name the run in their output's media (run_id compared as text, whatever its JSON
// type); a video's seeks ask again and again, so the answer is kept for a few minutes per company and run
const namedRuns = new Map()
async function runNamed(runId) {
  const key = `${config.tenantId}|${runId}`
  const hit = namedRuns.get(key)
  if (hit && hit.until > Date.now()) return hit.ok
  const rows = await q(`select 1 from todolist where tenant_id=$1 and exists (select 1 from jsonb_array_elements(case when jsonb_typeof(output->'media')='array' then output->'media' else '[]'::jsonb end) m where m->>'run_id' = $2) limit 1`, [config.tenantId, runId])
    .catch((e) => { console.warn('[agent-files] lookup', e.message); return null })
  if (rows === null) return false
  const ok = rows.length > 0
  if (namedRuns.size > 5000) namedRuns.clear()
  namedRuns.set(key, { ok, until: Date.now() + (ok ? 5 : 1) * 60_000 })
  return ok
}

// Files a CLI agent produced in its run workspace (e.g. a demo video), streamed from cli-agent.
// A <video> element cannot send a bearer header, so the token may come as a query parameter.
app.get('/api/agent-files/:runId', async (req, res) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '') || String(req.query.token || '')
  const user = await userFromJwt(token).catch(() => null)
  if (!user) return res.status(401).end()
  // only a run this company's process steps name (their output's media), and only the media itself (videos · pictures)
  const runId = String(req.params.runId)
  const rel = String(req.query.path || '')
  if (!/\.(mp4|webm|png|jpe?g|gif|webp)$/i.test(rel)) return res.status(415).end()
  if (!(await runNamed(runId))) return res.status(404).end()
  const url = `${config.cliAgentUrl}/runs/${encodeURIComponent(req.params.runId)}/download?tenant_id=${encodeURIComponent(config.tenantId)}&path=${encodeURIComponent(String(req.query.path || ''))}`
  const up = await fetch(url, { headers: req.headers.range ? { Range: req.headers.range } : {} })
  res.status(up.status)
  for (const h of ['content-length', 'content-range', 'accept-ranges']) if (up.headers.get(h)) res.setHeader(h, up.headers.get(h))
  // the type comes from the name we allowed, not from upstream
  const ext = rel.split('.').pop().toLowerCase()
  res.setHeader('Content-Type', { mp4: 'video/mp4', webm: 'video/webm', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }[ext])
  if (!up.body) return res.end()
  const { Readable } = await import('node:stream')
  Readable.fromWeb(up.body).pipe(res)
})

// ---------- vault ----------
// Responses never carry a secret: items come back as {id, kind, site, label, status, meta, ...}.
const vaultRoute = (fn) => async (req, res) => {
  try { await fn(req, res) } catch (e) {
    if (e instanceof vault.VaultError) return res.status(e.status).json({ error: e.message })
    console.warn('[vault]', e.message)
    res.status(500).json({ error: L('보관함 처리 중 오류가 났어요.', 'Something went wrong in the Vault.') })
  }
}
// a vault card in chat (request / update / capture) owned by this user
async function vaultCard(userId, id) {
  const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id
                       where m.id=$1 and t.user_id=$2 and m.kind in ('vault','choice')`, [id, userId])
  return m
}
async function settleCard(userId, id, patch) {
  const [m] = await q(`update pro_messages set content=content || $2::jsonb where id=$1 returning *`, [id, JSON.stringify(patch)])
  if (m) emit(userId, 'message', m)
}

app.get('/api/vault', auth, vaultRoute(async (req, res) => res.json(await vault.listItems(req.user.id))))
app.post('/api/vault', auth, vaultRoute(async (req, res) => {
  const { kind, site, data, messageId } = req.body
  const card = messageId && await vaultCard(req.user.id, messageId)
  if (card && card.content.state !== 'pending') return res.status(409).json({ error: L('이 요청은 만료됐어요.', 'This request has expired.') })
  const item = await vault.putItem(req.user.id, kind, site, data, { taskId: card?.content?.taskId })
  if (card) {
    await settleCard(req.user.id, card.id, { state: 'saved', label: item.label })
    browser.resume(req.user.id, `the user saved a ${kind} for ${item.site} in the vault; use fill_secret`, card.content?.taskId || null)
  }
  res.json(item)
}))
// change fields of a saved item (e.g. the password a site rejected)
app.patch('/api/vault/:id', auth, vaultRoute(async (req, res) => {
  const card = req.body.messageId && await vaultCard(req.user.id, req.body.messageId)
  if (card && card.content.state !== 'pending') return res.status(409).json({ error: L('이 요청은 만료됐어요.', 'This request has expired.') })
  const item = await vault.updateItem(req.user.id, req.params.id, req.body.data, { taskId: card?.content?.taskId })
  if (card) {
    await settleCard(req.user.id, card.id, { state: 'saved', label: item.label })
    browser.resume(req.user.id, `the user updated the saved login for ${item.site}; use fill_secret again`, card.content?.taskId || null)
  }
  res.json(item)
}))
// keep / drop a login or card captured from a form the user typed into
app.post('/api/vault/:id/confirm', auth, vaultRoute(async (req, res) => {
  await vault.confirmItem(req.user.id, req.params.id)
  if (req.body.messageId && await vaultCard(req.user.id, req.body.messageId)) await settleCard(req.user.id, req.body.messageId, { state: 'saved' })
  res.json({ ok: true })
}))
app.post('/api/vault/:id/discard', auth, vaultRoute(async (req, res) => {
  await vault.deleteItem(req.user.id, req.params.id)
  if (req.body.messageId && await vaultCard(req.user.id, req.body.messageId)) await settleCard(req.user.id, req.body.messageId, { state: 'discarded' })
  res.json({ ok: true })
}))
app.delete('/api/vault/:id', auth, vaultRoute(async (req, res) => { await vault.deleteItem(req.user.id, req.params.id); res.json({ ok: true }) }))
// the user closed a request card instead of answering it
app.post('/api/vault/requests/:msgId/dismiss', auth, vaultRoute(async (req, res) => {
  const card = await vaultCard(req.user.id, req.params.msgId)
  if (!card) return res.status(404).end()
  await settleCard(req.user.id, card.id, { state: 'dismissed' })
  browser.resume(req.user.id, 'The user closed the request without providing it. Do not ask again; continue without it or finish and say what is missing.', card.content?.taskId || null)
  res.json({ ok: true })
}))
// a one-time code typed into a secret card: filled into the waiting page field, never stored
app.post('/api/vault/requests/:msgId/secret', auth, vaultRoute(async (req, res) => {
  const card = await vaultCard(req.user.id, req.params.msgId)
  if (!card || card.content.kind !== 'secret' || card.content.state !== 'pending') return res.status(404).end()
  if (!String(req.body.value || '')) return res.status(400).json({ error: L('값을 입력해 주세요.', 'Please enter a value.') })
  if (!await browser.provideSecret(req.user.id, String(req.body.value), card.content?.taskId || null)) return res.status(409).json({ error: L('이 요청은 더 이상 기다리고 있지 않아요.', 'This request is no longer waiting.') })
  await settleCard(req.user.id, card.id, { state: 'used' })
  res.json({ ok: true })
}))
app.get('/api/vault/audit', auth, vaultRoute(async (req, res) => res.json(await vault.listAudit(req.user.id, req.query.limit))))
// what is stored for this user and that it behaves like envelope encryption — no plaintext
app.get('/api/vault/proof', auth, vaultRoute(async (req, res) => res.json(await vault.proof(req.user.id))))

// ---------- browser ----------
app.use('/api', agentBrowserRoutes(auth))
// (taskId: that task's own screen — each task works in a tab of its own)
app.get('/api/browser/frame', auth, (req, res) => res.json(browser.lastFrame(req.user.id, req.query.taskId ? String(req.query.taskId) : null)))
// 직접 제어: input for one task's screen (taskId); one task's at a time — another one's while the person drives one is refused, saying which
app.post('/api/browser/input', auth, async (req, res) => {
  const r = await browser.input(req.user.id, req.body || {})
  if (r?.needsTask) return res.status(400).json({ error: L('여러 작업이 진행 중이에요. 어느 작업의 화면인지 알려 주세요(taskId).', 'Several tasks are under way. Say whose screen this is (taskId).') })
  if (r?.busy) return res.status(409).json({ error: L(`다른 작업('${r.busy}')을 직접 제어하는 중이에요. 그 작업에서 「제어 돌려주기」를 누른 뒤 해 주세요.`, `You are taking control of another task ('${r.busy}'). Press "Give control back" there first.`), busy: true })
  res.json({ ok: r?.ok !== false, ...(r?.gone ? { gone: true } : {}) })
})
// The user picked one of the options the browser agent offered; it continues with that choice.
// A card that no longer waits (answered, closed, its task cut off by a restart — lib/browserLease.js) is not answered again: before
// 2026-12-03 a card left by a restart showed ✓ 승인 and its answer reached no task. A browser task's card is answered only while that task
// waits here; else it closes and says so.
app.post('/api/choices/:msgId', auth, async (req, res) => {
  const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2 and m.kind='choice'`, [req.params.msgId, req.user.id])
  if (!m) return res.status(404).end()
  const gone = L('이 물음은 더 이상 기다리지 않아요. 작업 카드에서 「다시 하기」를 누르면 이어서 해요.', 'This question is no longer waiting. Press "Do it again" on the task card to go on.')
  if (m.content?.state && m.content.state !== 'pending') return res.status(409).json({ error: gone, state: m.content.state })
  const taskId = m.content?.taskId ? String(m.content.taskId) : null
  if (taskId && !browser.waitingFor(req.user.id, taskId)) {
    const [x] = await q(`update pro_messages set content = content || '{"state":"expired","cutOff":true}'::jsonb where id=$1 and content->>'state'='pending' returning *`, [m.id])
    if (x) emit(req.user.id, 'message', x)
    return res.status(409).json({ error: gone, state: 'expired' })
  }
  if (m.content?.files || req.body?.cancel === true) {
    const reply = fileReply(m.content, req.body)
    if (!reply) return res.status(400).json({ error: L('파일 선택을 확인해 주세요.', 'Check the file selection.') })
    const respond = browser.fileChoiceWait(req.user.id, taskId, m.id)
    if (!respond) return res.status(409).json({ error: gone })
    const [saved] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 and content->>'state'='pending' returning *`,
      [m.id, JSON.stringify(reply)])
    if (!saved) return res.status(409).json({ error: gone })
    respond(reply.cancelled ? FILE_CANCELLED : browser.choseLine(reply.value))
    emit(req.user.id, 'message', saved)
    return res.json({ ok: true })
  }
  const value = String(req.body.value || '')
  // (「다음부터 묻지 않기」 on an approval card the server offered it on — content.remember; on any other card it is not read: lib/browser.js)
  const remember = !!m.content?.remember && req.body?.remember === true
  const [u] = await q(`update pro_messages set content = content || $2::jsonb where id=$1 and content->>'state'='pending' returning *`, [m.id, JSON.stringify({ state: 'answered', value, ...(m.content?.remember ? { remembered: remember } : {}) })])
  if (!u) return res.status(409).json({ error: gone })
  emit(req.user.id, 'message', u)
  browser.resume(req.user.id, browser.choseLine(value), taskId, m.content?.remember ? { remember } : null)
  res.json({ ok: true })
})
// 지우기 승인 기억 (Settings › 계정 — lib/browserAllows.js, spec agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」): the person's own, this
// company's only; 거두기 also makes this server's tasks of theirs under way forget that host (lib/browser.js forgetAllows)
app.get('/api/browser/allows', auth, async (req, res) => {
  try { res.json(await browserAllows.list(req.user.id)) } catch (e) { console.warn('[browser-allows]', e.message); res.status(500).json({ error: e.message }) }
})
app.delete('/api/browser/allows', auth, async (req, res) => {
  const host = String(req.body?.host || '').trim()
  if (!host) return res.status(400).json({ error: 'host' })
  try { const r = await browserAllows.revoke(req.user.id, host); browser.forgetAllows(req.user.id, host); res.json({ ok: true, ...r }) } catch (e) { console.warn('[browser-allows]', e.message); res.status(500).json({ error: e.message }) }
})
// 거두기 on a task card's line — a removal approved in words in the chat and kept as the person's memory (change chat-approval-memory): that one
// memory, the person's own only (lib/browser.js revokeAllowById)
app.delete('/api/browser/allows/:id', auth, async (req, res) => {
  try { const r = await browser.revokeAllowById(req.user.id, req.params.id); if (r.notYours) return res.status(403).json({ error: L('다른 사람의 승인 기억이라 거둘 수 없어요.', "That remembered approval is someone else's — it cannot be taken back here.") }); res.status(r.removed ? 200 : 404).json({ ok: !!r.removed, ...r }) } catch (e) { console.warn('[browser-allows]', e.message); res.status(500).json({ error: e.message }) }
})
// 내 브라우저 습관 (Settings › 습관 — lib/browserHabitsOwn.js, 2026-12-14 change browser-learn-from-pc-view): what the person showed or approved
// in a browser task outside a project of theirs, per site — the person's own, this company's only. DELETE: 지우기 in the list, and 되돌리기 on
// the room's chip 「배웠어요: …」 (chipId: that chip says 「되돌렸어요」) — the line is kept as taken back, not learned again on that site
app.get('/api/browser/habits', auth, async (req, res) => {
  try { res.json(await browserHabitsOwn.list(req.user.id)) } catch (e) { console.warn('[browser-habits]', e.message); res.status(500).json({ error: e.message }) }
})
app.delete('/api/browser/habits/:id', auth, async (req, res) => {
  try {
    const r = await browserHabitsOwn.takeBack(req.user.id, req.params.id)
    // (the chip of that very line says it was taken back, on every device — only when this person's own line was just taken back: its id is
    // theirs alone, made by the server, so the chip that carries it is the one posted for them)
    const chipId = String(req.body?.chipId || '')
    if (/^[0-9a-f-]{36}$/i.test(chipId) && r.removed) {
      const [m] = await q(`select id, content from pro_messages where id=$1 and kind='chip' and content->'habitLearned'->>'id' = $2`, [chipId, req.params.id])
      if (m) await updateMessage(req.user.id, m.id, { habitLearned: { ...m.content.habitLearned, undone: true } })
    }
    res.status(r.removed ? 200 : 404).json({ ok: !!r.removed, ...r })
  } catch (e) { console.warn('[browser-habits]', e.message); res.status(500).json({ error: e.message }) }
})
// 「다시 하기」 on a task card cut off by a restart (lib/browserLease.js again, need 'restart'): claimed in one statement — queued, held by
// this server — then that task again on its own card, from where it stopped (lib/agent.js resumeTask — the result goes to the chat as any
// task's); a resume that does not get going puts the card back. Once: a second press, or one on another device, finds it already taken
// again (409).
app.post('/api/browser/again', auth, async (req, res) => {
  const r = await browserLease.again({ userId: req.user.id, taskId: req.body?.taskId, live: (id) => browser.heldTasks().has(id),
    resume: ({ threadId, id, claim }) => resumeTask({ user: req.user, threadId, id, claim }) })
  if (r.status === 400) return res.status(400).json({ error: 'taskId' })
  if (r.status === 409) return res.status(409).json({ error: L('이 작업은 이미 다시 시작했거나, 이어서 할 수 있는 작업이 아니에요.', 'This task was already started again, or it is not one that can go on.') })
  res.json({ ok: true })
})
app.post('/api/browser/resume', auth, (req, res) => { browser.resume(req.user.id, req.body.text, req.body?.taskId ? String(req.body.taskId) : null); res.json({ ok: true }) })
// the task holding the browser, or (taskId = its card) one waiting in line behind it
// (no taskId — an older screen: the task under way when there is one; with several, the screen names one)
app.post('/api/browser/cancel', auth, (req, res) => {
  const taskId = req.body?.taskId ? String(req.body.taskId) : undefined
  if (!taskId && browser.underWayCount(req.user.id) > 1) return res.status(400).json({ ok: false, error: L('여러 작업이 진행 중이에요. 멈출 작업을 골라 주세요(taskId).', 'Several tasks are under way. Say which one to stop (taskId).') })
  res.json({ ok: browser.cancel(req.user.id, taskId) })
})
// a card in line (lib/browser.js queueAction): 「이 말을 앞 작업의 답으로」 (answer) · 「앞 작업 멈추고 이것부터」 (first) · 「앞 작업 뒤에 줄 세우기」 (after)
app.post('/api/browser/queue', auth, async (req, res) => {
  const action = ['answer', 'first', 'after'].includes(req.body?.action) ? req.body.action : null
  if (!action || !req.body?.taskId) return res.status(400).json({ error: 'taskId, action: answer | first | after' })
  const r = await browser.queueAction(req.user.id, String(req.body.taskId), action)
  res.status(r.ok ? 200 : 409).json(r)
})
// 다시 시도 on a card whose step stalled (content.stall): that step is left and the turn starts again from a fresh look
app.post('/api/browser/retry', auth, (req, res) => { res.json({ ok: browser.retryStep(req.user.id, req.body?.taskId ? String(req.body.taskId) : undefined) }) })
// a browser task on the person's PC (lib/browser.js routeTo): 「서버에서 이어서」 (to: 'server') — one paused because the PC went off, one
// working there now, or one in line for it · 「PC가 다시 켜지면」 (to: 'wait') — a paused one ·
// 「내 PC에서 이어서」 (to: 'pc') — one in this server's browser that waits for a sign-in or a check
app.post('/api/browser/route', auth, async (req, res) => {
  const to = ['server', 'wait', 'pc'].includes(req.body?.to) ? req.body.to : null
  if (!to) return res.status(400).json({ error: 'to: server | wait | pc' })
  res.json({ ok: await browser.routeTo(req.user.id, req.body?.taskId ? String(req.body.taskId) : undefined, to) })
})
// 「이 PC에서 보기」: the browser on the person's PC shows its window there (on: false hides it)
app.post('/api/browser/show', auth, async (req, res) => {
  try { res.json({ ok: await browser.showOnPc(req.user.id, req.body?.taskId ? String(req.body.taskId) : undefined, req.body?.on !== false) }) } catch (e) { res.status(409).json({ error: e.message }) }
})
// 「브라우저 작업은 내 PC에서」 (Settings › 계정 › 내 컴퓨터의 에이전트): where the person's browser tasks run (lib/browserRemote.js) — each PC's
// own setting, kept by the desktop app and sent with its link; shown here, changed only on that PC
app.get('/api/browser/where', auth, async (req, res) => res.json(await browserRemote.whereFor(req.user)))
// 「브라우저 작업 위치」: the person's own default — 'pc' (their PC when its app is on, as each PC's setting says) · 'server' (this server's
// browser even with a PC on) — lib/browserWhere.js. It only ever keeps tasks off a PC, so any of their devices may change it.
app.put('/api/browser/where', auth, async (req, res) => {
  try {
    await browserWhere.setPersonWhere(req.user, String(req.body?.where || ''))
    res.json(await browserRemote.whereFor(req.user))
  } catch (e) { res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) }) }
})
// the run journal: the person's own record of a browser task or a chat (routes/journal.js)
app.use('/api', journalRoutes(auth))
// ---------- search ----------
// (lib/search.js — a message of a conversation moved into a project is found there, with its sub-topic)
app.get('/api/search', auth, async (req, res) => res.json(await searchMessages(req.user.id, req.query.q)))

const server = app.listen(config.port, async () => {
  console.log(`pgpt-pro server on :${config.port}`)
  // the folders this server writes to on a volume that starts empty (production: the PVC at /data) — the map's form files
  // (PRO_FORMS_DIR, one folder per tenant inside: lib/ontology/history.js formsDirOf)
  for (const dir of [process.env.PRO_FORMS_DIR].filter(Boolean)) {
    try { nodeFs.mkdirSync(dir, { recursive: true }) } catch (e) { console.warn(`[startup] could not make ${dir}: ${e.message}`) }
  }
  // the first sign-in page after a start already knows whether Google sign-in is there (lib/sso.js)
  refreshSso().then((on) => config.tenantFromHeader && console.log(`[sso] Google through Supabase: ${on ? 'on' : 'off'}`))
  // a second development server shares the database: it must not reset the main server's tasks either
  // the usage event consumer (lib/plans/meter.js): one server reads at a time (advisory lock), so a development
  // server may run it too (PRO_BILLING_METER=1)
  if (background || process.env.PRO_BILLING_METER === '1') startMeter()
  // is there a transcription model behind PRO_TRANSCRIBE_*? (/api/config transcribe) — a development server checks once
  asJob('transcribe_check', () => startSelfTest({ repeat: background }))
  // (a development or test server with PRO_NOTIFY_FEED=1 sends its own tenant's notices to its subscriptions — e2e push-hitl's fake push service)
  if (!background && process.env.PRO_NOTIFY_FEED === '1') notify.startNotificationFeed()
  // the reminders of plans (lib/agenda/fire.js): every minute; a test stack with PRO_BACKGROUND=0 runs it with PRO_AGENDA_TICK_MS
  if (background || process.env.PRO_AGENDA_TICK_MS) asJob('agenda_tick', () => startAgendaTicker(forEachTenant))
  // finished steps go into the company's own tables (lib/sor/outbox.js): any number of servers, one at a time per process. A test stack
  // without the background runs it by giving PRO_SOR_TICK_MS
  if (background || process.env.PRO_SOR_TICK_MS) asJob('company_data', () => startCompanyData())
  // a step whose definition says so has its file drafted as it opens (lib/drafts/auto.js): any number of servers, one writing per step
  if (background || process.env.PRO_DRAFT_TICK_MS) asJob('step_draft', () => startAutoDrafts())
  // projects kept in step with their owner's Google Drive, archived once over (lib/driveSyncWorker.js — PRO_DRIVE_SYNC, PRO_DRIVE_SYNC_TICK_SEC;
  // a test stack without the background starts it by giving PRO_DRIVE_SYNC_TICK_SEC)
  if (background || process.env.PRO_DRIVE_SYNC_TICK_SEC) asJob('drive_sync', () => startDriveSync(forEachTenant))
  // picture-PDF page reads (lib/pdfPageJobs.js — change agent-ocr-transcribe): a single install takes its own jobs in this process; in production the
  // work pods do (server/workers/pdfPages.js, KEDA) and this server only puts them in — PRO_PDF_PAGES_WORKER=off. (A test stack too: its jobs.)
  if (pdfPageWorkerOn()) asJob('pdf_pages', () => startPdfPageWorker())
  // …and the videos people attach (lib/videoReadJobs.js), the same way
  if (videoReadWorkerOn()) asJob('video_read', () => startVideoReadWorker())
  // the reading and the first draft of a project's goals (lib/projectGoalJobs.js): any number of servers, one at a time per project
  startGoalJobs()
  // this server still holds the cards of its browser tasks under way: said every beat, with what each has done so far (lib/browserLease.js)
  repeatEvery(browserLease.LIMITS().beatMs, () => browser.beat(), { first: browserLease.LIMITS().beatMs })
  // (a development or test server sweeps the cards nobody holds too when asked — its own company's people only: PRO_BROWSER_SWEEP=1, e2e
  // browser-restart)
  if (!background && process.env.PRO_BROWSER_SWEEP === '1') await browserLease.startSweep({ tenant: config.tenantId }).first
  if (!background) return console.log('PRO_BACKGROUND=0: pollers, workers, registries and startup resets are off')
  // Browser tasks live in the memory of the server that runs them: the cards of the ones whose server is gone (this pod's last process, a
  // replica that died) are cut off — 「끊김 · … — 다시 하기」, their question cards closed — and the ones another server still holds are left
  // to it (looked at again until they are over or their holder goes silent). lib/browserLease.js · ADR openspec/changes/archive/2026-12-03-browser-task-lease/design.md
  await browserLease.startSweep().first
  // a vault request whose task is no longer under way anywhere answers nothing
  // (the database in recovery at start: tried again later — browserLease.retrying — and the start goes on: pollers, workers)
  await browserLease.retrying(() => q(`update pro_messages v set content = v.content || '{"state":"expired"}'::jsonb where v.kind='vault' and v.content->>'state'='pending'
             and not exists (select 1 from pro_messages t where t.id::text = v.content->>'taskId' and t.kind='task' and t.content->>'state' in ('running','needs_input','queued'))`), { label: 'vault reset' }).first
  // …and nothing waits on the person for them any more: their notices go (lib/askPerson.js — the Home lists only live ones anyway)
  // (by the task cards' own state: a wait another server still holds keeps its notice)
  await ASK.resetTaskAsks().catch((e) => console.warn('[ask] reset', e.message))
  // (these two only at start — later they would undo what is live: a database that does not answer now leaves them, and the start goes on)
  await q(`update pro_threads set status=null where status is not null`).catch((e) => console.warn('[start] room status reset', String(e?.message || e).slice(0, 80)))
  // turns wait their turn in memory (lib/turns.js): a message still marked 대기 will not be answered now
  await q(`update pro_messages set content = (content - 'queued') || '{"dropped":true}'::jsonb where role='user' and content ? 'queued'`)
    .catch((e) => console.warn('[start] queued turns reset', String(e?.message || e).slice(0, 80)))
  asJob('mail_poll', () => mail.startPoller())
  // what grows by itself on this server and in storage (2026-11-30): people's browser profiles emptied of all but their sign-ins when too
  // big or long unused (lib/browserProfiles.js), and a file card's own copy in storage once a shared folder holds the same content
  // (lib/storageCopies.js) — a minute or two after start, then every PRO_BROWSER_PROFILE_SWEEP_HOURS / PRO_STORAGE_SWEEP_HOURS (0: never)
  {
    const { every } = await import('./lib/every.js')
    const { sweepProfiles } = await import('./lib/browser.js')
    const { PROFILE_LIMITS } = await import('./lib/browserProfiles.js')
    const { sweepCopies, COPY_LIMITS } = await import('./lib/storageCopies.js')
    every(PROFILE_LIMITS().everyMs, () => sweepProfiles(), { first: 60_000 })
    every(COPY_LIMITS().everyMs, async () => {
      const r = await sweepCopies()
      if (r.busy) console.log('[storage] another server is cleaning copies')
    }, { first: 90_000 })
    // shared folders in the trash past PRO_FOLDER_TRASH_DAYS (30; 0: never) removed for good, every PRO_FOLDER_TRASH_SWEEP_HOURS (24; 0:
    // never) — one server at a time per company (lib/folders/trash.js)
    const { sweepTrash, TRASH } = await import('./lib/folders/trash.js')
    every(TRASH().everyMs, () => forEachTenant(async () => {
      const r = await sweepTrash()
      if (r.busy) console.log('[folders trash] another server is sweeping the trash')
      else if (r.count) console.log(`[folders trash] ${r.count} folder(s) removed for good`)
    }, 'folders trash'), { first: 120_000 })
    // the run journal past PRO_RUN_JOURNAL_DAYS (14; 0: kept) — once a day, every company's rows in one pass (lib/runJournal.js)
    every(journal.LIMITS().days > 0 ? 24 * 3600_000 : 0, async () => {
      const n = await journal.sweep()
      if (n) console.log(`[journal] ${n} row(s) past ${journal.LIMITS().days} days removed`)
    }, { first: 150_000 })
    // the record of model calls: words past their time every hour, the rest once a day — one server does it (lib/modelTrace.js)
    every(3600_000, async () => {
      const n = await modelTrace.sweep()
      if (n) console.log(`[model-trace] ${n} row(s) past their time removed`)
    }, { first: 155_000 })
    // 단계별 모델 전환의 실행 기록 past each company's retention (90 days unless its administrator set it) — once a day, every company in one
    // statement; saved runs (the ones that became a skill) stay (lib/modelRetrySettings.js)
    every(24 * 3600_000, async () => {
      const n = await retrySettings.sweepExpired(q)
      if (n) console.log(`[model-retry] ${n} run record(s) past their retention removed`)
    }, { first: 160_000 })
  }
  // every company's plan, re-applied to LiteLLM every ten minutes (lib/plans/apply.js)
  startPlanSync(forEachTenant)
  asJob('browser_step', () => startBrowserWorker())
  asJob('skill_step', () => startSkillWorker())
  // proposals from a PC (「스킬을 등록할까요?」 · 「폴더를 올릴까요?」) past their hour, and a skill's files once its proposal no longer waits
  startPcProposalSweep(forEachTenant)
  asJob('mining_scan', () => startMiningScan())
  // registering Lite's connectors in the tenant's system list changes what ProcessGPT shows: not
  // behind the ProcessGPT gateway, where the tenants are ProcessGPT's own
  if (!config.tenantFromHeader) startSystemRegistry()
  notify.startNotificationFeed()
  asJob('schedule_run', () => startScheduleTicker(fire))
  asJob('folder_steps', () => startFolderSteps())
  // the folders' repositories packed at night, one at a time (lib/folders/gc.js)
  startFolderGc()
  startCopiesGc()
  // shared folders' documents the old image could not read get their cards now (lib/folders/indexer.js)
  asJob('folder_index', () => setTimeout(() => retryUnreadCards().then((n) => n && console.log(`[folders] cards again in ${n} folder(s)`)).catch((e) => console.warn('[folders] cards again', e.message)), 30_000))
  asJob('constraint_sweep', () => startConstraintSweep())
  // agent steps stopped by a passing error are queued again (lib/stepRetry.js)
  asJob('step_retry', () => startStepRetry())
  // a teammate the AI asked for someone who has not answered in a day: the person hears of it (lib/askTeammate.js)
  // (one query for every company — lib/askTeammate.js sweep)
  asJob('ask_teammate', () => askTeammate.startSweep())
})
// how long one request may take to arrive whole (Node's own default is five minutes): an upload of 200 MB on a slow line takes longer.
// A folder going up request by request gives up on its own when a body stops coming (lib/folders/batchBody.js, 30 s).
server.requestTimeout = 15 * 60 * 1000

// a websocket from the browser the agent drives on the person's PC is refused before any of the links below sees it
// (lib/agentBrowserGuard.js)
guardUpgrades(server)
// terminals in the agent workroom (websocket upgrade on /api/workroom/term)
workroom.attachTerminal(server)
// the desktops' links for local CLI agents (websocket upgrade on /api/local-agents/link) and their step worker — like the business
// agent's, even with PRO_BACKGROUND=0 (PRO_LOCAL_AGENT_WORKER=0 turns the worker off)
asJob('local_agent_step', () => startLocalAgents(server))
// variations' seats (lib/folders/seats.js): moves that ran out of time end as 보관 중; the main server also puts away the server agents'
// working copies whose run died with the last process
startSeatSweep(forEachTenant, { restart: background })
// an ArtCraft app open in the page, driven live by the agent (websocket upgrade on /api/craft/live)
attachCraftLive(server)
// the interpreter's voice in a meeting (websocket upgrade on /api/meetings/voice)
attachVoice(server)
