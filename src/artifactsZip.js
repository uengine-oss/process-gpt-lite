// 「모두 내려받기」 and a file menu's 「내려받기」 in the browser (2026-12-10 휴대폰 녹화: 「전체를 zip으로 다운로드 받는 기능이 필요해요 … 길게
// 눌렀을 때도 … 모두 공유 옆에 다운로드 받기」 — change openspec/changes/artifacts-download-all, spec chat-artifacts 「산출물을 한꺼번에 zip 하나로
// 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」). The server (routes/artifacts.js) checks every card as opening it does and reads each
// where it is; here:
//   downloadZip   the view's cards (ids — what the box shows) → POST /api/artifacts/zip → read with its progress → saved (src/download.js
//                 saveBlob: no new window). 409 busy: 「차례를 기다리는 중…」 and asked again every WAIT_MS, for WAIT_MAX_MS at most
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
// how long the result stays said (a refusal longer — it says what to do)
export const NOTE_MS = 6000
export const ERR_MS = 12_000
export const FAILED = '내려받지 못했어요 — 연결을 확인하고 다시 시도해 주세요.'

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

// what a place says while it works and after (s: {step: 'prep' | 'wait' | 'get' | 'done', pct, name, count, skipped})
export function stateText(s = {}) {
  if (s.step === 'wait') return '차례를 기다리는 중…'
  if (s.step === 'get') return s.pct == null ? '받는 중…' : `받는 중 ${s.pct}%`
  if (s.step === 'done') {
    const done = `내려받았어요 · ${s.name} · 파일 ${s.count}개`
    return s.skipped ? `${done} · ${s.skipped}개는 가져오지 못했어요` : done
  }
  return '준비하는 중…'
}
// the short word on a button (the box's head is narrow on a phone)
export function buttonText(s = {}) {
  if (s.step === 'wait') return '기다리는 중…'
  if (s.step === 'get' && s.pct != null) return `받는 중 ${s.pct}%`
  return '준비 중…'
}
// (progress against the files' bytes: a compressed zip is smaller, so it stops at 99 until it is all here)
export const pctOf = (got, total) => (total > 0 ? Math.min(99, Math.floor((got * 100) / total)) : null)

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const refused = async (r) => {
  let j = null
  try { j = await r.json() } catch { /* not JSON */ }
  return Object.assign(new Error((j && typeof j.error === 'string' && j.error) || refusal(r.status)), { status: r.status, why: j?.why })
}
// req: {ids, name, under?} · onState(s) as it goes → {name, count, skipped, size}
export async function downloadZip(req, onState = () => {}, { wait = WAIT_MS, waitMax = WAIT_MAX_MS } = {}) {
  const t0 = Date.now()
  onState({ step: 'prep' })
  let r
  for (;;) {
    try { r = await api('/artifacts/zip', { method: 'POST', body: { ids: req.ids, name: req.name, ...(req.under ? { under: req.under } : {}) }, raw: true }) } catch { throw new Error(FAILED) }
    if (r.status !== 409) break
    const e = await refused(r)
    if (e.why !== 'busy' || Date.now() - t0 + wait > waitMax) throw e
    onState({ step: 'wait' })
    await sleep(wait)
    onState({ step: 'prep' })
  }
  if (!r.ok) throw await refused(r)
  const total = Number(r.headers.get('X-Zip-Bytes')) || 0
  const count = Number(r.headers.get('X-Zip-Count')) || 0
  const skipped = Number(r.headers.get('X-Zip-Skipped')) || 0
  const parts = []
  let got = 0
  try {
    const reader = r.body.getReader()
    onState({ step: 'get', pct: pctOf(0, total) })
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      got += value.byteLength
      // (more than the page may hold: the limits keep a zip under it — this is a guard, not a way)
      if (got > BLOB_MAX) { reader.cancel().catch(() => {}); throw new Error('너무 커서 이 화면에서 내려받을 수 없어요. 폴더별로 나눠 내려받아 주세요.') }
      parts.push(value)
      onState({ step: 'get', pct: pctOf(got, total) })
    }
  } catch (e) { throw e?.message?.startsWith('너무 커서') ? e : new Error(FAILED) }
  const saved = saveBlob(new Blob(parts, { type: 'application/zip' }), req.name)
  return { name: saved.name, count, skipped, size: got }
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
