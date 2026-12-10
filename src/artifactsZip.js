// 「모두 내려받기」 and a file menu's 「내려받기」 in the browser (2026-12-10 휴대폰 녹화: 「전체를 zip으로 다운로드 받는 기능이 필요해요 … 길게
// 눌렀을 때도 … 모두 공유 옆에 다운로드 받기」 — change openspec/changes/artifacts-download-all, spec chat-artifacts 「산출물을 한꺼번에 zip 하나로
// 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」). The server (routes/artifacts.js) checks every card as opening it does and reads each
// where it is; here:
//   downloadZip   the view's cards (ids — what the box shows) → a job on the server (POST /api/artifacts/zip/jobs) → asked how it goes
//                 every POLL_MS (a tab put away asks again when it is back) → its signed address handed to the browser's own download
//                 (src/download.js press: no new window). The page never holds the zip (2026-12-10 19:17 운영 태블릿: 동영상 셋이 든 59개가
//                 「내려받지 못했어요 — 연결을 확인하고 …」 — change openspec/changes/download-all-large-fix). 409 busy (the server's queue
//                 full): 「차례를 기다리는 중…」 and asked again every WAIT_MS, for WAIT_MAX_MS at most
//   saveArtifact  one card's file → GET /api/artifacts/:id/raw (the sign-in in the header) → saved; past what the page holds (BLOB_MAX)
//                 the browser takes the same address itself (the sign-in in it, as a folder's raw file)
//   useZipDownload  one place's state (a button, the pile's note, a folder's menu): what it says while it works, then the result
//   zipName · viewZipName  「<프로젝트> 산출물.zip」 · 「<대화 · 주제> 산출물.zip」 · 「채팅 산출물.zip」
import { reactive } from 'vue'
import { api, auth } from './api.js'
import { BASE } from './base.js'
import { saveBlob, press } from './download.js'
import { BLOB_MAX, refusal } from './downloadPlan.js'
import { isEnglish } from './i18n/lang.js'

export const WAIT_MS = 3000
export const WAIT_MAX_MS = 60_000
// how often the job is asked how it goes; how long it may not answer (a moment offline) before it is given up
export const POLL_MS = 1000
export const LOST_MS = 30_000
// how long the result stays said (a refusal longer — it says what to do)
export const NOTE_MS = 8000
export const ERR_MS = 12_000
export const FAILED = '내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.'
export const GONE = '내려받기 파일을 찾지 못했어요. 다시 시도해 주세요.'

// the zip's name for a view: scope (src/artifactScope.js) and the name of what is on screen
export function zipName({ scope = '', title = '', en = false } = {}) {
  const t = String(title || '').trim()
  if (scope === 'chat') return en ? 'Chat outputs.zip' : '채팅 산출물.zip'
  if (!t) return en ? 'Outputs.zip' : '산출물.zip'
  return `${t} ${en ? 'outputs' : '산출물'}.zip`
}
export function viewZipName(app) {
  const scope = app?.artifacts?.scope || ''
  let title = ''
  if (scope === 'project') title = app.active?.title
  else if (scope === 'topic') title = (app.topicList || []).find((c) => c.id === app.topicFilter)?.title || app.active?.title
  else if (scope === 'conv') title = (app.convList || []).find((c) => c.id === app.convFilter)?.title
  return zipName({ scope, title, en: isEnglish })
}

// what a place says while it works and after (s: {step: 'prep' | 'wait' | 'make' | 'zip' | 'done', done, total, pct, name, count, skipped,
// skippedNames})
export function stateText(s = {}) {
  if (s.step === 'wait') return '차례를 기다리는 중…'
  if (s.step === 'make') return `만드는 중 ${s.done || 0}/${s.total || 0}`
  if (s.step === 'zip') return `묶는 중 ${s.pct || 0}%`
  if (s.step === 'done') {
    const done = `내려받기를 시작했어요 · ${s.name} · 파일 ${s.count}개`
    return s.skipped ? `${done} · ${s.skipped}개는 읽지 못해 뺐어요 · ${namesText(s.skippedNames, s.skipped)}` : done
  }
  return '준비하는 중…'
}
// the names left out: three, then how many more
export function namesText(names = [], count = 0) {
  const shown = (names || []).slice(0, 3).join(', ')
  const more = Math.max(0, (count || 0) - Math.min(3, (names || []).length))
  // (names are not translated: the rest is said in the page's language here)
  return more ? (isEnglish ? `${shown} and ${more} more` : `${shown} 외 ${more}개`) : shown
}
// the short word on a button (the box's head is narrow on a phone)
export function buttonText(s = {}) {
  if (s.step === 'wait') return '기다리는 중…'
  if (s.step === 'make') return `만드는 중 ${s.done || 0}/${s.total || 0}`
  if (s.step === 'zip') return `묶는 중 ${s.pct || 0}%`
  return '준비 중…'
}
// a job's state as a place says it
export function stepOf(job = {}) {
  if (job.state === 'queued') return { step: 'wait' }
  if (job.state === 'collecting') return { step: 'make', done: job.done, total: job.total }
  if (job.state === 'zipping' || job.state === 'ready') return { step: 'zip', pct: job.state === 'ready' ? 100 : job.percent }
  return { step: 'prep' }
}

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const refused = async (r) => {
  let j = null
  try { j = await r.json() } catch { /* not JSON */ }
  return Object.assign(new Error((j && typeof j.error === 'string' && j.error) || refusal(r.status)), { status: r.status, why: j?.why })
}
// req: {ids, name, under?} · onState(s) as it goes → {name, count, skipped, skippedNames, size} once the browser has the address
export async function downloadZip(req, onState = () => {}, { wait = WAIT_MS, waitMax = WAIT_MAX_MS, poll = POLL_MS, lost = LOST_MS, doc } = {}) {
  const t0 = Date.now()
  onState({ step: 'prep' })
  let r
  for (;;) {
    try { r = await api('/artifacts/zip/jobs', { method: 'POST', body: { ids: req.ids, name: req.name, ...(req.under ? { under: req.under } : {}) }, raw: true }) } catch { throw new Error(FAILED) }
    if (r.status !== 409) break
    const e = await refused(r)
    if (e.why !== 'busy' || Date.now() - t0 + wait > waitMax) throw e
    onState({ step: 'wait' })
    await sleep(wait)
    onState({ step: 'prep' })
  }
  if (!r.ok) throw await refused(r)
  let job
  try { job = await r.json() } catch { throw new Error(FAILED) }
  // asked until it is ready or failed: a moment without an answer is asked again (LOST_MS); a job the server does not know any more (it
  // started again) says so
  let heard = Date.now()
  for (;;) {
    onState(stepOf(job))
    if (job.state === 'ready') break
    if (job.state === 'failed') throw Object.assign(new Error(job.error || FAILED), { why: job.why })
    await sleep(poll)
    let g = null
    try { g = await api(`/artifacts/zip/jobs/${encodeURIComponent(job.id)}`, { raw: true }) } catch { /* not reached */ }
    if (g?.ok) {
      try { job = await g.json(); heard = Date.now(); continue } catch { /* half an answer */ }
    } else if (g?.status === 404) throw new Error(GONE)
    if (Date.now() - heard > lost) throw new Error(FAILED)
  }
  // (the browser takes it from here — the page never reads the zip)
  press(`${BASE}/api${job.url}`, job.name, ...(doc ? [doc] : []))
  return { name: job.name, count: job.count, skipped: job.skipped, skippedNames: job.skippedNames || [], size: job.size }
}

// the raw address with the sign-in in it — only for the browser to take a file larger than the page holds
export const artifactRawUrl = (id) => `${BASE}/api/artifacts/${encodeURIComponent(id)}/raw?token=${encodeURIComponent(auth.get()?.session?.access_token || '')}`
// msg: a file card (its id · its name) → {how: 'saved', name}
export async function saveArtifact(msg) {
  const id = String(msg?.id || '')
  const name = String(msg?.content?.name || '')
  let r
  try { r = await api(`/artifacts/${encodeURIComponent(id)}/raw`, { raw: true }) } catch { throw new Error(FAILED) }
  if (!r.ok) throw await refused(r)
  if (Number(r.headers.get('content-length')) > BLOB_MAX) {
    r.body?.cancel?.().catch(() => {})
    press(artifactRawUrl(id), name)
    return { how: 'saved', name }
  }
  let blob
  try { blob = await r.blob() } catch { throw new Error(FAILED) }
  return saveBlob(blob, name)
}

// One place's download (the box's button and the pile's note, the right list's button, a folder's menu): start(req) once at a time —
// pressed again meanwhile it does nothing → true when it was saved
export function useZipDownload() {
  const st = reactive({ busy: false, step: '', pct: null, kind: '', text: '', button: '' })
  let timer = null
  const quiet = (ms) => { clearTimeout(timer); timer = setTimeout(() => { if (!st.busy) { st.kind = ''; st.text = '' } }, ms) }
  async function start(req) {
    if (st.busy || !req?.ids?.length) return false
    clearTimeout(timer)
    Object.assign(st, { busy: true, kind: 'busy', step: 'prep', pct: null, text: stateText(), button: buttonText() })
    try {
      const r = await downloadZip(req, (s) => { st.step = s.step; st.pct = s.pct ?? null; st.text = stateText(s); st.button = buttonText(s) })
      Object.assign(st, { kind: 'ok', step: 'done', text: stateText({ step: 'done', ...r }) })
      quiet(NOTE_MS)
      return true
    } catch (e) {
      Object.assign(st, { kind: 'err', step: '', text: e?.message || FAILED })
      quiet(ERR_MS)
      return false
    } finally { st.busy = false }
  }
  return { st, start }
}
