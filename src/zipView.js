// A ZIP opened as a folder (2026-12-09 사용자: 「이거 하나의 폴더처럼 이렇게 눌러서 보면 안쪽의 내용을 … 파일 열어보기라든지 이런 것들이 가능해야」 —
// change openspec/changes/zip-as-folder). The pure rules of the view, without a browser (server/test/zipView.test.js):
//   zipTree · zipAt   the server's list (POST /api/zip/list — the archive's central directory, paths made safe) as folders: the way back
//                     (crumbs), the folder's folders, its files — the same shape as the project's folder view (src/folderView.js folderAt)
//   whyText           why an entry is not opened, in words (the server's reasons: escape · absolute · name · link · encrypted · method · big · ratio · broken)
//   viewKind          how a file inside opens here: the shared folder's viewers (components/folders/fileKind.js viewOf) — text · csv ·
//                     markdown · code read as text; a picture · sound · video in place; a document in IeumOffice read only; anything else a download
//   decodeText        a text's bytes: UTF-8, else CP949 (a Korean Excel's CSV) — by the bytes alone
//   zipOfMail · zipOfCard · zipOfFolder   where the archive is, as the server takes it ({kind, …})
import { viewOf } from './components/folders/fileKind.js'

const cmp = (a, b) => a.localeCompare(b, 'ko', { numeric: true, sensitivity: 'base' })
const segs = (p) => String(p || '').split('/').filter(Boolean)

// entries: [{path, dir?, size?, why?}] → the root {name: '', path: '', folders: Map, files: [], count, size}; an entry the server refused as a
// path (escape · absolute · name) is not in the tree — blockedOf lists those
const PATHLESS = new Set(['escape', 'absolute', 'name'])
export function zipTree(entries = []) {
  const node = (name, path) => ({ name, path, folders: new Map(), files: [], count: 0, size: 0 })
  const root = node('', '')
  for (const e of entries || []) {
    if (!e?.path || PATHLESS.has(e.why)) continue
    const parts = segs(e.path)
    const dirs = e.dir ? parts : parts.slice(0, -1)
    let n = root
    if (!e.dir) { n.count++; n.size += Number(e.size) || 0 }
    for (const d of dirs) {
      if (!n.folders.has(d)) n.folders.set(d, node(d, n.path ? `${n.path}/${d}` : d))
      n = n.folders.get(d)
      if (!e.dir) { n.count++; n.size += Number(e.size) || 0 }
    }
    if (!e.dir) n.files.push({ ...e, name: parts[parts.length - 1] })
  }
  return root
}
// entries refused as a path — shown apart, under their raw names
export const blockedOf = (entries = []) => (entries || []).filter((e) => PATHLESS.has(e?.why))

// One folder of the archive: {path, crumbs: [{name, path}] ('' first — the archive itself), folders: [{name, path, count, size}], files, moved}
export function zipAt(tree, path = '') {
  let n = tree
  const crumbs = [{ name: '', path: '' }]
  let moved = false
  for (const d of segs(path)) {
    const next = n.folders.get(d)
    if (!next) { moved = true; break }
    n = next
    crumbs.push({ name: d, path: n.path })
  }
  const folders = [...n.folders.values()].sort((a, b) => cmp(a.name, b.name)).map((f) => ({ name: f.name, path: f.path, count: f.count, size: f.size }))
  const files = [...n.files].sort((a, b) => cmp(a.name, b.name))
  return { path: n.path, crumbs, folders, files, moved }
}
// the folder above (the way back from a file or a folder)
export const parentOf = (p) => segs(p).slice(0, -1).join('/')

const WHY = {
  escape: '압축 파일 밖을 가리키는 경로라 열지 않아요',
  absolute: '절대 경로로 든 파일이라 열지 않아요',
  name: '이름이 올바르지 않아 열지 않아요',
  link: '바로 가기(링크)라 열지 않아요',
  encrypted: '암호가 걸려 있어 열 수 없어요',
  method: '이 앱이 풀지 못하는 압축 방식이에요',
  big: '너무 커서 열지 않아요',
  ratio: '풀면 지나치게 커지는 파일이라 열지 않아요',
  broken: '깨진 파일이라 열 수 없어요',
}
export const whyText = (why, { entryMb } = {}) => (why === 'big' && entryMb ? `풀면 ${entryMb}MB 를 넘는 파일이라 열지 않아요` : WHY[why] || WHY.broken)

// how a file inside opens: 'text' (markdown · code · text · csv — read as text), 'image' · 'video' · 'audio' · 'tiff' (in place), 'office' ·
// 'craft' (an editor, read only), 'zip' (an archive inside an archive: downloaded — not opened as a folder in a folder), 'none' (downloaded)
export function viewKind(name) {
  const v = viewOf(name)
  if (['markdown', 'code', 'text', 'csv'].includes(v)) return 'text'
  return v === 'none' || v === 'zip' ? 'none' : v
}

const utf8 = typeof TextDecoder === 'function' ? new TextDecoder('utf-8', { fatal: true }) : null
// bytes → the text (UTF-8, its BOM dropped; else CP949 — a CSV an older Korean Excel saved; else as UTF-8 with replacement marks)
export function decodeText(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf || [])
  const body = b[0] === 0xef && b[1] === 0xbb && b[2] === 0xbf ? b.subarray(3) : b
  try { return utf8.decode(body) } catch { /* not UTF-8 */ }
  try { return new TextDecoder('euc-kr', { fatal: true }).decode(body) } catch { /* nor CP949 */ }
  return new TextDecoder('utf-8').decode(body)
}

export const zipOfMail = (card, i, room = '') => ({ kind: 'mail', card, i, ...(room ? { room } : {}) })
export const zipOfCard = (msg) => ({ kind: 'card', msg })
export const zipOfFolder = (slug, path, ref = 'main') => ({ kind: 'folder', slug, path, ref: ref || 'main' })
// a file that opens as a folder here: a .zip by its name (else a type that says so)
export const isZipFile = (name, type = '') => /\.zip$/i.test(String(name || '').split('?')[0]) || /^application\/(x-)?zip(-compressed)?$/i.test(String(type || '').split(';')[0].trim())
