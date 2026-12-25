// 파일을 내는 단계 — 그 파일을 업무 화면 안에서 열어 검토한다 (change process-board-case-flow, design.md D11). PO 12-26: 「특정한 산출물 포맷으로 된
// 경우는 에이전트에 의하여 기본적으로 초안이 생성된채로 열어서 검토할 수 있는 형태」.
// 파일을 내는 단계인지는 정의에 적힌 꼴로만 안다 — 단계 이름이나 글의 낱말은 보지 않는다:
//   1. 활동의 남길 것  activity.outputs: [{name: '제안서', format: 'docx'}]   (회사 지도의 일 정의도 같은 자리 — ontology/stepdoc.js outputFormat)
//   2. 양식의 파일 칸  form field {key, type: 'file', format?: 'pptx'}        (Process GPT 디자이너의 file-field)
// 여는 법은 꼴이 정한다(KINDS): 문서 · 표 · 발표자료 · 한글은 이음오피스 편집기, 영상 · 소리는 재생기, 그림은 그림, 그 밖은 내려받기. 새 꼴은 이 표에
// 한 줄이면 된다. 초안을 만드는 쪽은 상관하지 않는다: 누가 만들든 단계의 초안 · 결과에 {url, name} (또는 에이전트 실행기의 {path, name}) 이면 된다.
import { editable, extOf } from '../office.js'

export { extOf }

const KINDS = { mp4: 'video', webm: 'video', mov: 'video', mp3: 'audio', wav: 'audio', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image' }
export const showAs = (name) => (editable(name) ? 'editor' : KINDS[extOf(name)] || 'file')
export const formatOf = (x) => String(x || '').trim().toLowerCase().replace(/^\./, '')
const knownFormat = (f) => showAs(`x.${f}`) !== 'file'
const typeOf = (f) => String(f?.type || '').replace(/-field$/, '')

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

// What file this step leaves → {format, name, key} | null (it leaves none)
export function wantedOf({ step = {}, form = null } = {}) {
  const out = (Array.isArray(step.outputs) ? step.outputs : []).filter((o) => o && typeof o === 'object').map((o) => ({ name: String(o.name || ''), format: formatOf(o.format) })).find((o) => knownFormat(o.format))
  const field = (form?.fields || []).find((f) => typeOf(f) === 'file')
  if (!out && !field) return null
  return { format: out?.format || (knownFormat(formatOf(field?.format)) ? formatOf(field.format) : ''), name: out?.name || field?.text || '', key: field?.key || FILE_KEYS[0], field: !!field }
}

// The step's file as the work screen shows it. values: the step's own (the draft, or what was handed in) · drafting · failed: the agent's side
// → null | {key, format, label, state: 'ready' | 'drafting' | 'failed' | 'none', file?: {url, name}, show?}
//   A step whose definition names no file still shows one its agent left under Lite's own keys.
export function deliverableOf({ step, form, values = {}, drafting = false, failed = false } = {}) {
  const want = wantedOf({ step, form })
  const keys = [want?.key, ...FILE_KEYS].filter(Boolean)
  const key = keys.find((k) => fileOf(values?.[k]))
  const file = key ? fileOf(values[key]) : null
  if (!want && !file) return null
  const base = { key: key || want.key, format: want?.format || extOf(file.name), label: want?.name || '' }
  if (drafting) return { ...base, state: 'drafting', ...(file ? { file, show: showAs(file.name) } : {}) }
  if (file) return { ...base, state: 'ready', file, show: showAs(file.name) }
  return { ...base, state: failed ? 'failed' : 'none' }
}
