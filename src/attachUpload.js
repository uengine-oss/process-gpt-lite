// A file attached in the chat goes up: how much has gone, and on from where it was cut (change video-attachment-upload — 2026-12-27 녹화:
// 휴대폰 화면 녹화를 붙이자 「올리는 중…」만 몇 분). Up to PART in one request (POST /api/attachments, as always); a larger one in parts
// (/api/attachments/parts — server routes/attachParts.js), one after another:
//   progress  of each request too (XHR: fetch does not say how much of an upload has gone)
//   a cut     a part that fails, or moves nothing for STALL_MS, is asked again (1 s … 15 s apart) for GIVE_UP_MS without any progress; with
//             the device offline it waits for the connection. Only the part under way is sent again
//   again     picked again on this device (after a reload, or 「다시」), the same file goes on with the parts the server has
//   too big   said the moment it is picked, before anything is sent, with the limit and why (tooBig)
import { BASE } from './base.js'
import { auth, refreshToken } from './api.js'
import { PART, PLAIN_MAX, MEDIA_MAX } from './attachLimits.js'

const STALL_MS = 30_000
const giveUpMs = () => Number(globalThis.__PGL_UPLOAD_GIVE_UP_MS__) || 3 * 60_000 // (a test page may shorten it)
const MEDIA_EXT = /\.(mp4|m4v|mov|webm|mkv|avi|3gp|mpg|mpeg|m4a|mp3|wav|aac|ogg|oga|opus|flac|amr)$/i
export const isMedia = (f) => /^(video|audio)\//i.test(f?.type || '') || (!f?.type && MEDIA_EXT.test(f?.name || ''))
const mb = (n) => Math.ceil(n / 1048576)
// why a file cannot be attached, in the person's words; '' when it can
export function tooBig(file) {
  if (!file?.size) return '빈 파일이라 올릴 수 없어요'
  if (isMedia(file)) return file.size > MEDIA_MAX ? `${mb(file.size)}MB예요. 영상 · 녹음은 300MB까지 올릴 수 있어요(휴대폰 화면 녹화로 8~13분). 나누어 녹화하거나 짧게 잘라 주세요` : ''
  return file.size > PLAIN_MAX ? `${mb(file.size)}MB예요. 저장소가 파일 하나로 받는 크기라서 문서 · 사진은 50MB까지 올릴 수 있어요` : ''
}

// ---------- which upload a file was on (this device, this person) ----------
const KEY = 'pgl-uploads'
const DAY = 24 * 3600_000
const nameOf = (f) => `${f.name}|${f.size}|${f.lastModified || 0}`
const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {} } catch { return {} } }
function remember(file, id) {
  try {
    const all = Object.fromEntries(Object.entries(read()).filter(([, v]) => Date.now() - v.at < DAY).slice(-20))
    if (id) all[nameOf(file)] = { id, at: Date.now() }; else delete all[nameOf(file)]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* storage blocked: it starts over when picked again */ }
}

// ---------- one request ----------
const aborted = () => Object.assign(new Error('취소했어요'), { name: 'AbortError', aborted: true })
function request(method, path, { body = null, headers = {}, signal, onSent } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted())
    const x = new XMLHttpRequest()
    let last = Date.now()
    const watch = setInterval(() => { if (Date.now() - last > STALL_MS) x.abort() }, 1000)
    const stop = () => x.abort()
    const done = (fn) => { clearInterval(watch); signal?.removeEventListener('abort', stop); fn() }
    x.open(method, `${BASE}/api${path}`)
    for (const [k, v] of Object.entries({ ...headers, Authorization: `Bearer ${auth.get()?.session?.access_token || ''}` })) x.setRequestHeader(k, v)
    x.upload.onprogress = (e) => { last = Date.now(); onSent?.(e.loaded) }
    x.upload.onload = () => { last = Date.now() }
    x.onload = () => done(() => {
      let j = null
      try { j = JSON.parse(x.responseText) } catch { /* a proxy's page */ }
      if (x.status >= 200 && x.status < 300 && j) resolve(j)
      else reject(Object.assign(new Error(j?.error || '올리지 못했어요'), { status: x.status, missing: j?.missing, said: !!j?.error }))
    })
    x.onerror = () => done(() => reject(Object.assign(new Error('연결이 끊겼어요'), { cut: true })))
    x.onabort = () => done(() => reject(signal?.aborted ? aborted() : Object.assign(new Error('연결이 끊겼어요'), { cut: true })))
    signal?.addEventListener('abort', stop)
    x.send(body)
  })
}
const pause = (ms, signal) => new Promise((ok, no) => {
  const t = setTimeout(end, ms)
  function end() { clearTimeout(t); signal?.removeEventListener('abort', end); globalThis.removeEventListener?.('online', end); signal?.aborted ? no(aborted()) : ok() }
  signal?.addEventListener('abort', end); globalThis.addEventListener?.('online', end)
})
const offline = () => globalThis.navigator?.onLine === false

// → what POST /api/attachments answers ({name, size, type, url, …}). onProgress({sent, wait}): bytes the server has or is getting;
// wait: 'offline' (no connection: goes on when it is back) | 'retry' (asked again) | ''
export async function attachFile(file, { signal, onProgress = () => {} } = {}) {
  const no = tooBig(file)
  if (no) throw Object.assign(new Error(no), { final: true })
  let moved = Date.now(), tries = 0
  const say = (sent, wait = '') => { if (!wait) { moved = Date.now(); tries = 0 } onProgress({ sent: Math.min(sent, file.size), wait }) }
  // asked until it is taken: a cut line or a server away for a moment is asked again; a refusal is not
  async function sure(at, ...args) {
    for (;;) {
      try { return await request(...args) } catch (e) {
        if (e.aborted) throw e
        if (e.status === 401) {
          const ok = await refreshToken()
          if (ok) continue
          if (ok === false) throw new Error('로그인이 끝났어요. 다시 로그인해 주세요')
        } else if (e.status && e.status < 500 && e.status !== 408 && e.status !== 429) throw e
        if (offline()) { while (offline()) { say(at(), 'offline'); await pause(60_000, signal) } moved = Date.now(); tries = 0; continue }
        if (Date.now() - moved > giveUpMs()) throw new Error('연결이 자꾸 끊겨 멈췄어요')
        say(at(), 'retry')
        await pause(Math.min(15_000, 1000 * 2 ** tries++), signal)
      }
    }
  }
  if (file.size <= PART) {
    return sure(() => 0, 'POST', '/attachments', { body: file, signal, onSent: (n) => say(n), headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name) } })
  }
  const json = { 'Content-Type': 'application/json' }
  const begin = async () => {
    const s = await sure(() => 0, 'POST', '/attachments/parts', { body: JSON.stringify({ name: file.name, size: file.size, type: file.type }), headers: json, signal })
    remember(file, s.id)
    return s
  }
  let id = read()[nameOf(file)]?.id
  let up = id ? await sure(() => 0, 'GET', `/attachments/parts/${id}`, { signal }).catch((e) => { if (e.status !== 404) throw e; return null }) : null
  if (!up || up.size !== file.size) up = await begin()
  id = up.id
  const have = new Set(up.have)
  const sizeOf = (n) => Math.min(up.part, file.size - (n - 1) * up.part)
  const sent = () => [...have].reduce((t, n) => t + sizeOf(n), 0)
  say(sent())
  try {
    for (let round = 0; ; round++) {
      for (let n = 1; n <= up.parts; n++) {
        if (have.has(n)) continue
        const from = (n - 1) * up.part
        await sure(sent, 'PUT', `/attachments/parts/${id}/${n}`, { body: file.slice(from, from + sizeOf(n)), headers: { 'Content-Type': 'application/octet-stream' }, signal, onSent: (x) => say(sent() + Math.min(x, sizeOf(n))) })
        have.add(n)
        say(sent())
      }
      try {
        const r = await sure(sent, 'POST', `/attachments/parts/${id}/finish`, { signal })
        remember(file, null)
        return r
      } catch (e) {
        if (e.status !== 409 || !e.missing?.length || round > 2) throw e
        for (const n of e.missing) have.delete(n)
      }
    }
  } catch (e) {
    // given up by the person, refused, or not there any more: this upload is over (one the line cut keeps its parts, for 「다시」)
    if (e.aborted || (e.status >= 400 && e.status < 500)) {
      remember(file, null)
      if (e.aborted) request('DELETE', `/attachments/parts/${id}`).catch(() => {})
    }
    throw e
  }
}
// a long video that is up and taken out of the message box: what is kept of it goes (one a message shows stays — the server looks)
export const dropUpload = (id) => { request('DELETE', `/attachments/parts/${id}`).catch(() => {}) }
// one that stopped partway taken out (its ×, or its message given up): the parts that did go up go too. By its name and size — after the
// page is opened again there is no file to ask
export function forgetUpload({ name, size }) {
  const all = read()
  const key = Object.keys(all).find((k) => k.startsWith(`${name}|${size}|`))
  if (!key) return
  const { id } = all[key]
  delete all[key]
  try { localStorage.setItem(KEY, JSON.stringify(all)) } catch { /* storage blocked */ }
  dropUpload(id)
}
