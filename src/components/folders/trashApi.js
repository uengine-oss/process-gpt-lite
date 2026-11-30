// 휴지통 client (server routes/folders.js · lib/folders/trash.js): a whole folder (its owner) · a file or a sub-folder inside one (its
// editors), 「휴지통 뒤지기」, 되살리기, 지금 영구 삭제, and a trashed folder's files read only.
import { api, auth, htmlPage } from '../../api.js'
import { BASE } from '../../base.js'

const enc = encodeURIComponent
async function call(path, opts) {
  const r = await api(path, { ...opts, raw: true })
  const text = await r.text()
  let j = null
  try { j = text ? JSON.parse(text) : null } catch { /* not json */ }
  if (!r.ok) throw Object.assign(new Error(j?.error || (htmlPage(r, text) ? `서버가 응답하지 못했어요 (${r.status}). 잠시 후 다시 시도해 주세요.` : text.slice(0, 200)) || `오류 ${r.status}`), { status: r.status, code: j?.code })
  return j
}

export const trash = {
  // {days, folders: [my trashed folders], groups: [{folder, items}]} — folder: that folder's own trash only
  browse: ({ q = '', folder = '' } = {}) => call(`/folders/_trash?q=${enc(q)}${folder ? `&folder=${enc(folder)}` : ''}`),
  // the whole folder to the trash (its owner): first whether it may go and what goes with it (asked when the sheet opens), then the move
  checkFolder: (slug) => call(`/folders/${enc(slug)}/trash/check`),
  trashFolder: (slug) => call(`/folders/${enc(slug)}/trash`, { method: 'POST' }),
  restoreFolder: (id) => call(`/folders/_trash/folders/${enc(id)}/restore`, { method: 'POST' }),
  purge: (id) => call(`/folders/_trash/folders/${enc(id)}?confirm=${enc(id)}`, { method: 'DELETE' }),
  folderTree: (id) => call(`/folders/_trash/folders/${enc(id)}/tree`),
  folderPublish: (id, path) => call(`/folders/_trash/folders/${enc(id)}/publish`, { method: 'POST', body: { path } }),
  async folderText(id, path) {
    const r = await fetch(trashRawUrl(id, path))
    if (!r.ok) throw new Error('파일을 읽지 못했어요.')
    return r.text()
  },
  // a file or a sub-folder of a folder (its editors): to the trash, what a trashed sub-folder held, back
  remove: (slug, path) => call(`/folders/${enc(slug)}/files?path=${enc(path)}`, { method: 'DELETE' }),
  itemFiles: (slug, id) => call(`/folders/${enc(slug)}/trash/items/${enc(id)}/files`),
  restoreItem: (slug, id) => call(`/folders/${enc(slug)}/trash/items/${enc(id)}/restore`, { method: 'POST' }),
}
// a trashed folder's file, read only (its owner)
export const trashRawUrl = (id, path, download = false) =>
  `${BASE}/api/folders/_trash/folders/${enc(id)}/raw?path=${enc(path)}&token=${enc(auth.get()?.session?.access_token || '')}${download ? '&download=1' : ''}`
// how long it stays — 「N일 남음」, or kept (days 0)
export const leftText = (x) => (x?.daysLeft == null ? '계속 보관' : x.daysLeft <= 0 ? '오늘 지워져요' : `${x.daysLeft}일 남음`)
