// 파일을 내는 단계 — 그 파일을 업무 화면 안에서 열어 검토한다 (change process-board-case-flow, design.md D11). PO 12-26: 「특정한 산출물 포맷으로 된
// 경우는 에이전트에 의하여 기본적으로 초안이 생성된채로 열어서 검토할 수 있는 형태」.
// 파일을 내는 단계인지는 정의에 적힌 꼴로만 안다 — 단계 이름이나 글의 낱말은 보지 않는다:
//   1. 활동의 남길 것  activity.outputs: [{name: '제안서', format: 'docx'}]   (회사 지도의 일 정의도 같은 자리 — ontology/stepdoc.js outputFormat)
//   2. 양식의 파일 칸  form field {key, type: 'file', format?: 'pptx'}        (Process GPT 디자이너의 file-field)
// 여는 법은 꼴이 정한다(KINDS): 문서 · 표 · 발표자료 · 한글은 이음오피스 편집기, 영상 · 소리는 재생기, 그림은 그림, 그 밖은 내려받기. 새 꼴은 이 표에
// 한 줄이면 된다. 초안을 만드는 쪽은 상관하지 않는다: 누가 만들든 단계의 초안 · 결과에 {url, name} (또는 에이전트 실행기의 {path, name}) 이면 된다.
import { config } from '../../config.js'
import { editable, extOf } from '../office.js'
import { bindable } from '../stepUi/fields.js'

export { extOf }

const KINDS = { mp4: 'video', webm: 'video', mov: 'video', mp3: 'audio', wav: 'audio', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image' }
// (a video, a sound and a picture are looked at here — their own editors are another work's)
export const showAs = (name) => KINDS[extOf(name)] || (editable(name) ? 'editor' : 'file')
export const formatOf = (x) => String(x || '').trim().toLowerCase().replace(/^\./, '')
// (formats with no viewer here: taken and downloaded)
const PLAIN_FILES = ['pdf', 'hwp', 'zip', 'csv', 'txt', 'md', 'dwg', 'svg', 'json']
export const knownFormat = (f) => showAs(`x.${formatOf(f)}`) !== 'file' || PLAIN_FILES.includes(formatOf(f))
export const typeOf = (f) => String(f?.type || '').replace(/-field$/, '')

// the keys Lite's own steps leave a file under (run.js · stepdoc.js · mining/worker.js)
export const FILE_KEYS = ['document', 'quote', 'proposal']

// a value that is a file: {url, name} — Lite's; {path: 'http…', name} — Process GPT's agent executor's → {url, name} | null
export function fileOf(v) {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const url = [v.url, v.path, v.file_url].find((u) => typeof u === 'string' && /^https?:\/\//.test(u))
  if (!url) return null
  let name = typeof v.name === 'string' && v.name ? v.name : ''
  if (!name) { try { name = decodeURIComponent(new URL(url).pathname.split('/').pop() || '') } catch { /* no name */ } }
  return { url, name: name || 'file' }
}

// a file this person put in this company's store themselves (POST /files: files/<company>/pgpt-pro/<their id>/…)
export function uploadedBy(user, url) {
  try { const u = new URL(String(url)); return u.origin === new URL(config.supabaseUrl).origin && u.pathname.startsWith(`/storage/v1/object/public/files/${config.tenantId}/pgpt-pro/${user.id}/`) } catch { return false }
}

// What file this step leaves → {format, name, key} | null (it leaves none)
export function wantedOf({ step = {}, form = null } = {}) {
  const out = (Array.isArray(step.outputs) ? step.outputs : []).filter((o) => o && typeof o === 'object').map((o) => ({ name: String(o.name || ''), format: formatOf(o.format), key: bindable(o.key) ? String(o.key) : '' })).find((o) => knownFormat(o.format))
  const field = (form?.fields || []).find((f) => typeOf(f) === 'file')
  if (!out && !field) return null
  return { format: out?.format || (knownFormat(formatOf(field?.format)) ? formatOf(field.format) : ''), name: out?.name || field?.text || '', key: field?.key || out?.key || FILE_KEYS[0], field: !!field }
}

// the file kept among a step's values: under its own key, or where Lite's own steps leave one
export const fileIn = (want, values) => { for (const k of new Set([want?.key, ...FILE_KEYS].filter(Boolean))) { const f = fileOf(values?.[k]); if (f) return { at: k, file: f } } return null }

// ---------- who writes a draft of each format (design.md D11 · 계약 I4) ----------
// writers[format] = async ({todo, step, ask}) => ({url, name, summary?})
//   todo — the work item's row · step — {name, instruction, description, checkpoints, outputs, label, earlier (the earlier steps' outputs as text),
//   file, text (the document now and its words, when there is one), owner, threadId} · ask — the reviewer's words ('' the first time)
// Word is Lite's own (ontology/stepdoc.js writeWord). Another module adds its format with registerWriter — a format without one says so, and the person
// uploads the file: no format pretends to be written.
const writers = { docx: async (x) => (await import('../ontology/stepdoc.js')).writeWord(x) }
export function registerWriter(format, write) {
  if (typeof write !== 'function' || !knownFormat(format)) throw new Error(`registerWriter: a known file format and a function (${format})`)
  writers[formatOf(format)] = write
}
export const writerOf = (format) => writers[formatOf(format)] || null

// The step's file as the work screen shows it. values: the step's own (the draft, or what was handed in) · drafting · failed: the agent's side
// → null | {key, format, label, writes (the agent can write this format), state: 'ready' | 'drafting' | 'failed' | 'none', file?: {url, name}, show?}
//   A step whose definition names no file still shows one its agent left under Lite's own keys.
export function deliverableOf({ step, form, values = {}, drafting = false, failed = false } = {}) {
  const want = wantedOf({ step, form })
  const kept = fileIn(want, values)
  const key = kept?.at, file = kept?.file || null
  if (!want && !file) return null
  const base = { key: want?.key || key, format: want?.format || extOf(file.name), label: want?.name || '', writes: !!writerOf(want?.format || extOf(file?.name)) }
  if (drafting) return { ...base, state: 'drafting', ...(file ? { file, show: showAs(file.name) } : {}) }
  if (file) return { ...base, state: 'ready', file, show: showAs(file.name) }
  return { ...base, state: failed ? 'failed' : 'none' }
}
// the same for a work item read by itself (GET /todos/:id — the chat's card): d — processes.js getTodo's
export function docOfTodo({ todo: t, step, form, values }) {
  const st = String(t.draft_status || ''), writing = !!t.lease_until && new Date(t.lease_until) > new Date(), agent = !!t.agent_orch && !String(t.agent_orch).startsWith('none')
  return deliverableOf({ step, form, values, drafting: writing || agent && (['STARTED', 'FB_REQUESTED'].includes(st) || (!t.draft && !st)), failed: st === 'FAILED' })
}
