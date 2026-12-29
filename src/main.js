// first: picks the screen language and tags every /api call with it (X-PGL-Lang)
import { isEnglish } from './i18n/lang.js'
import { createApp, watch } from 'vue'
import { createPinia } from 'pinia'
import { createRouter, createWebHistory } from 'vue-router'
import App from './App.vue'
import './styles/base.css'
// the desktop app's title bar (desktop/): only under html.pgl-desktop, nothing in a browser
import './styles/desktop.css'
// **굵게** right before a Korean particle (src/markdownCjk.js): every marked.parse in the app
import { installCjkMarkdown } from './markdownCjk.js'
import { watchUaTransitions } from './uaTransition.js'
import { api, auth, adoptHostSession } from './api.js'
import { registerWorker, setBadge } from './browserNotify.js'
import { watchInstall } from './install.js'
import { useApp } from './stores/app.js'
import { useSky } from './stores/sky.js'
import { useBackground } from './stores/background.js'
// the installed app's window: Chrome's title bar hidden (Window Controls Overlay) and the window's colour (src/appWindow.js)
import { watchWindowControls, restoreThemeColor, setThemeColor, windowColorOf } from './appWindow.js'
// 다른 앱의 「공유」로 열렸다(public/sw.js → …/chat?share=<id>): the id leaves the address before the router reads it (src/shareInbox.js)
import { stashShare } from './shareInbox.js'

const routes = [
  { path: '/login', component: () => import('./views/LoginView.vue'), meta: { public: true } },
  { path: '/auth/done', component: () => import('./views/AuthDone.vue'), meta: { public: true } },
  // the Android app's Google sign-in, in the phone's browser (src/appSignIn.js — change android-google-login-in-app)
  { path: '/auth/app', component: () => import('./views/AppSignIn.vue'), meta: { public: true } },
  // 파일 하나를 보는 바깥 링크(파일 메뉴 「다른 앱으로 보내기」): 로그인 전에도 열리고, 로그인한 누구나 그 파일만 본다 — change file-share-external-link
  { path: '/s/:token', component: () => import('./views/ShareLinkView.vue'), meta: { public: true } },
  // (noTeam: a page without the top bar — the team messenger is not shown over it: App.vue)
  { path: '/welcome/age', component: () => import('./views/OnboardAge.vue'), meta: { noTeam: true } },
  { path: '/welcome/intro', component: () => import('./views/OnboardIntro.vue'), meta: { noTeam: true } },
  { path: '/chat', component: () => import('./views/MainView.vue'), meta: { mode: 'chat' } },
  // one conversation the context router told apart, inside the main chat
  { path: '/chat/c/:cid', component: () => import('./views/MainView.vue'), meta: { mode: 'chat' } },
  // 루틴: a process instance (2026-11-18: "프로세스 인스턴스는 프로젝트가 아니다") — the list, and one
  // instance's page (InstanceHeader + its conversation). The old /projects/p/<instId> links (Home cards,
  // chat cards, notifications already sent) land on the same page.
  // 지금 단계 업무 화면 (change process-board-first-workitem-view): a board's card opens its case at the step it is in now (?step= the column),
  // the case's conversation under it — components/board/WorkPanel.vue
  { path: '/routines/:instId/work', name: 'work', component: () => import('./views/MainView.vue'), meta: { mode: 'routine', work: true } },
  { path: '/routines/:instId?', name: 'routine', component: () => import('./views/MainView.vue'), meta: { mode: 'routine' } },
  { path: '/projects/p/:instId', redirect: (to) => ({ name: 'routine', params: { instId: to.params.instId } }) },
  // one sub-topic of a project (2026-11-25: 「하나의 프로젝트 내에서도 서브 레벨로 주제들이 자동 분류」 — src/projectTopics.js)
  { path: '/projects/:id/t/:tid', component: () => import('./views/MainView.vue'), meta: { mode: 'project' } },
  { path: '/projects/:id?', component: () => import('./views/MainView.vue'), meta: { mode: 'project' } },
  { path: '/settings/:page?/:sub?', component: () => import('./views/MainView.vue'), meta: { mode: 'chat', settings: true } },
  { path: '/workroom/:kind/:id', component: () => import('./views/WorkroomView.vue'), meta: { noTeam: true } },
  // 공유 폴더 (UI 프로토타입, 가짜 데이터)
  { path: '/folders', component: () => import('./views/FoldersView.vue') },
  { path: '/folders/:slug', component: () => import('./views/FoldersView.vue') },
  { path: '/folders/:slug/v/:variation', component: () => import('./views/FoldersView.vue') },
  // 옛 「마이닝」 화면(/mining): 「프로세스」 탭의 회사 프로세스 지도에 흡수됐다(change mining-admin-project-cases — 2026-12-09 PO 「마이닝은 기존
  // 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수」, D-1209-03). 옛 링크 · 이미 보낸 알림은 지도의 알맞은 자리로: 프로젝트 흐름은 지도의 그
  // 프로세스(키가 같다), 메일 추천은 「새 프로세스」의 재료로(관리자 — ProcessMapView ?suggestion), 나머지는 지도
  { path: '/mining/project/:key', redirect: (to) => ({ path: '/process-map', query: { proc: to.params.key } }) },
  { path: '/mining/:id?', redirect: (to) => ({ path: '/process-map', query: to.params.id ? { suggestion: to.params.id } : {} }) },
  // 프로세스 개선: 병목 · 가치 흐름 · 제약 · 크리티컬 패스 · 개선 실행(what-if → 새 버전) — 지도에 없는 정의 프로세스만(아래 넘기기)
  { path: '/improve/:defId?', component: () => import('./views/ImproveView.vue') },
  { path: '/process-map', component: () => import('./views/ProcessMapView.vue') },
  // 프로세스 보드 (change process-kanban-sales-example): a registered process's instances by step — the boards, a map process's board (the
  // map's 「보드」 → its definition), one definition's board
  { path: '/boards/map/:mapKey', component: () => import('./views/BoardView.vue') },
  { path: '/boards/:defId?', component: () => import('./views/BoardView.vue') },
  // 패키지 가져오기 (change company-process-examples): GitHub 저장소의 프로세스 패키지 — 목록 · 내용 · 설치(관리자)
  { path: '/packages/:id?', component: () => import('./views/PackagesView.vue') },
  // 회사 자료 (change process-system-of-record): 회사의 테이블 그림 · 행 · 통계 · 확인할 것
  { path: '/data/view/:view', component: () => import('./views/DataView.vue') },
  { path: '/data/:table?/:row?', component: () => import('./views/DataView.vue') },
  // 전략맵: 목표·우선순위·위험 허용·제약, 단계·기능·정책의 기여 (Agentic BPM)
  { path: '/strategy', component: () => import('./views/StrategyView.vue') },
  // Agentic BPM 리포트 (관리자): 원장에서 배우는 것 — 판단·승인 대기·막은 일·최적화, 정책 조정 제안
  { path: '/agentic', component: () => import('./views/AgenticReportView.vue') },
  // 빌링 백오피스 (운영자): 회사마다 요금제 · 이번 달 사용 · 청구서 · 충전 크레딧
  { path: '/backoffice/:tenant?', component: () => import('./views/BackofficeView.vue') },
  // 팀 활동 (팀 맥락 공유): 공유된 작업만, 보는 사람의 깊이로 — 사람마다 지금 하는 일·주로 하는 일·프롬프트 유형, 장·관리자는 조직도로
  { path: '/team-activity', component: () => import('./views/TeamActivityView.vue') },
  // 다른 사람(또는 내) 대화 맥락 하나를 보는 사람의 깊이로 — 볼 수 없는 깊이는 「요청하기」
  { path: '/context/:conv', component: () => import('./views/ContextView.vue') },
  { path: '/', redirect: '/chat' },
]

stashShare()
const router = createRouter({ history: createWebHistory(import.meta.env.BASE_URL), routes })
adoptHostSession()
installCjkMarkdown()
watchUaTransitions()
// 앱 설치 안내: the browser's install offer can come right after load (src/install.js)
watchInstall()
// before the first render: the top bar steps around the installed app's own buttons, and its title bar has the last colour the page had
restoreThemeColor()
watchWindowControls()
router.beforeEach((to) => {
  if (!to.meta.public && !auth.get()?.session) return '/login'
})
// signed out — logout, a session that ran out, a sign-in that failed: every way ends on a page with no session. The badge
// (src/browserNotify.js setBadge: the installed app's icon, the desktop app's Dock · taskbar · tray) counted the last person's cards.
router.afterEach(() => { if (!auth.get()?.session) setBadge(0) })
// 개선 분석은 회사 프로세스 지도로 합쳤어요(pgpt-pro/docs/auto-ax-onboarding/design-improve-on-map.md §7, 결정 4): /improve(목록)는 지도의
// 병목 보기로, 지도 프로세스의 스냅샷 정의(/improve/:defId)는 그 프로세스의 병목 보기로 넘기고(server routes/improve.js GET /improve/:defId/map),
// 지도에 없는 정의(손으로 그린 · 생성한 프로세스)는 옛 개선 화면 그대로 — 알림의 /improve/… 주소, 인스턴스 머리글의 링크도 이 규칙을 따른다
// The classic screen opens only when asked (?classic=1 — the routine list's 「클래식 개선 분석」, 2026-11-19), and stays classic while
// one moves inside it; a company without the map (no Ontological DB, /api/me ontology false) has only the classic one.
const IMPROVE = (r) => r.matched.some((m) => m.path === '/improve/:defId?')
router.beforeEach(async (to, from) => {
  if (!IMPROVE(to)) return
  if (to.query.classic) return
  if (IMPROVE(from) && from.query.classic) return { path: to.path, query: { ...to.query, classic: '1' }, hash: to.hash, replace: true }
  if (useApp().me?.ontology === false) return
  if (!to.params.defId) return { path: '/process-map', query: { view: 'flow' }, replace: true }
  // (the old screen's own tab · version changes stay on the same definition)
  if (IMPROVE(from) && from.params.defId === to.params.defId) return
  const r = await api(`/improve/${encodeURIComponent(to.params.defId)}/map`).catch(() => null)
  if (r?.proc) return { path: '/process-map', query: { proc: r.proc, view: 'flow' }, replace: true }
})

// English: the dictionary and the runtime translator go in before the first render
const ready = isEnglish ? import('./i18n/english.js').then((m) => m.installEnglish()).catch((e) => console.error('english mode', e)) : Promise.resolve()
ready.then(() => {
  const pinia = createPinia()
  createApp(App).use(pinia).use(router).mount('#app')
  const app = useApp(pinia)
  // the window's colour (theme-color) follows what the page shows at its top: the sky, a chosen colour or photo (src/appWindow.js)
  const sky = useSky(pinia), bg = useBackground(pinia)
  watch(() => windowColorOf({ me: app.me, route: router.currentRoute.value, bg, sky }), (c) => setThemeColor(c), { immediate: true })
  // the badge follows the Home cards as they go too: a card put away here (✕, a swipe) gets no new list from the server
  watch(() => app.notifications.length, (n) => setBadge(n))
  // the desktop app's tray 「알림 N개 — 열기」 (desktop/src/tray.js): Home — the chat with its dock open
  window.pglDesktop?.onOpenHome?.(() => {
    const r = router.currentRoute.value
    if (r.meta.mode !== 'chat' || r.meta.settings) router.push('/chat').catch(() => {})
    app.dockOpen = true
  })
  // the desktop app: a link to one of these screens that would open a new window shows it here (desktop/src/main.js showInWindow)
  window.pglDesktop?.onNavigate?.((to) => {
    if (typeof to === 'string' && to.startsWith('/') && !to.startsWith('//')) router.push(to).catch(() => {})
  })
})
// push notifications and the installed app's badge (public/sw.js)
registerWorker()
