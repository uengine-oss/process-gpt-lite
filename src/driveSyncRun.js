// 드라이브 동기화 한 차례를 끝까지 지켜보고 결과를 알린다 (change drive-sync-done-feedback — 2026-12-14 PO: 「성공적으로 동기화가 되었다면 뭔가
// 표시가 되어야 하는데.. 안 되니 동기화 버튼을 계속 누르게 되는」).
// 「동기화 켜기」 · 「지금 동기화」 · 「새 폴더로 다시 시작」 · 「서버 판으로 덮기」를 누르면 서버가 그 차례를 줄에 넣는다(상태의 phase — 준비 중 ·
// 차례 · 맞추는 중 x/y). 그 프로젝트의 상태(GET /threads/:id/drive-sync)를 2초마다 읽어 phase 가 idle 로 돌아오면 그 차례가 끝난 것이다:
//   - 멈춤(stop): 까닭 — 시트는 그 자리에 까닭과 고칠 단추를 이미 보인다(DriveSyncBand.vue), 입력창 위 알림에도 한 줄
//   - 그 밖: 서버가 적은 그 차례의 결과(last — 올린 수 · 휴지통 수 · 바뀐 것 없음)로 「드라이브에 파일 N개를 올렸어요」 + 「드라이브에서 열기」(켠 사람만)
// 알림은 Lite 의 다른 완료 알림과 같은 자리 — 입력창 위 한 줄(app.notice, tone 'ok' — ChatColumn.vue, 프로젝트 이름 바꾸기 · 대화 옮기기와 같음).
// 띠 · 시트가 닫혀도(더미의 상자를 닫아도) 지켜보기는 이 모듈에서 이어진다. 무엇이 끝났는지는 서버 상태로만 판단한다(화면이 세지 않음).
import { reactive } from 'vue'
import { api } from './api.js'
import { useApp } from './stores/app.js'

const EVERY_MS = 2000
// (a run that never ends — no worker on this server: the band keeps saying 「준비 중」, nothing is announced)
const LIMIT_MS = 15 * 60_000
// how long a finished run's result stays with the band and the sheet
export const SHOW_MS = 60_000

// threadId → { act, state: 'run' | 'ok' | 'stop', view (the latest status), saw (a pass of this press was seen under way), text, link, started, ended }
export const runs = reactive({})
const timers = new Map()

export const runningView = (v) => !!(v?.on && v.phase && v.phase !== 'idle')

// the words for a run that ended (the server's account of its last pass)
export function resultText(view) {
  const l = view?.last
  if (!l) return '드라이브와 맞췄어요'
  if (l.sent > 0) return `드라이브에 파일 ${l.sent}개를 올렸어요`
  if (l.trashed > 0) return `드라이브에서 파일 ${l.trashed}개를 휴지통으로 옮겼어요`
  return '드라이브와 이미 맞아요'
}

// view: the answer to the press (its phase says whether a pass was queued)
export function follow(threadId, act, view) {
  const id = String(threadId)
  clearTimeout(timers.get(id))
  runs[id] = { act, state: 'run', view, saw: runningView(view), text: '', link: null, started: Date.now(), ended: 0 }
  step(id)
}

function step(id) {
  const r = runs[id]
  if (!r || r.state !== 'run') return
  if (!runningView(r.view)) return finish(id)
  if (Date.now() - r.started > LIMIT_MS) { delete runs[id]; return }
  timers.set(id, setTimeout(async () => {
    try {
      const v = await api(`/threads/${id}/drive-sync`)
      if (runs[id] === r) { r.view = v; r.saw ||= runningView(v) }
    } catch { /* a moment off the network: asked again */ }
    step(id)
  }, EVERY_MS))
}

function finish(id) {
  const r = runs[id]
  timers.delete(id)
  const v = r.view
  const app = useApp()
  // the press queued nothing (already on — turned on in another tab): the last pass is not this press's, nothing is announced
  if (!v?.stop && !r.saw) { delete runs[id]; return }
  if (v?.stop) {
    Object.assign(r, { state: 'stop', text: v.stop.message, ended: Date.now() })
    app.notice = { text: `드라이브 동기화를 마치지 못했어요 — ${v.stop.message}` }
    return
  }
  const link = v?.folder?.link ? { href: v.folder.link, text: '드라이브에서 열기', test: 'drive-sync-notice-link' } : null
  Object.assign(r, { state: 'ok', text: resultText(v), link, ended: Date.now() })
  app.notice = { text: r.text, tone: 'ok', link }
}

// the band's view of it: a run under way, or one that ended a moment ago (older results are let go)
export function runOf(threadId) {
  const r = runs[String(threadId)]
  if (!r) return null
  if (r.state !== 'run' && Date.now() - r.ended > SHOW_MS) return null
  return r
}
export function stopFollowing(threadId) {
  const id = String(threadId)
  clearTimeout(timers.get(id))
  timers.delete(id)
  delete runs[id]
}
