// 파일 여러 개 고르기의 규칙 — no browser state, no Vue (tested in server/test/fileSelect.test.js). The selection itself is src/fileSelect.js;
// what each action does is components/FileSelectBar.vue (change openspec/changes/file-multi-select, spec file-multi-select).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// a file that can be picked: a message of the chat or a room that is a file (a folder's file opened in a shared folder is not one)
export const isCard = (m) => m?.kind === 'file' && UUID.test(String(m?.id || ''))
const where = (c) => !!(c.url || c.path || c.projectFile || c.filing?.filed)
// 내려받기: the file menu's rule (a card with somewhere its file is — a private copy too: it is the person's own)
export const canDownload = (m) => isCard(m) && (where(m.content || {}) || !!m.content?.private?.key)
// 새 프로젝트로 · 프로젝트로 보내기: not private (a project's room is read by others), with somewhere its content is (server lib/fileSend.js copyable)
export const canProject = (m) => isCard(m) && !m.content?.private && where(m.content || {})
// 팀원에게 공유: the file menu's rule — not private, and one the share picker takes (stores/team.js shareable, passed in)
export const canShare = (m, shareable = () => true) => isCard(m) && !m.content?.private && !!shareable(m)

// Shift and press: the files between the last one pressed (anchor) and this one, in the view's order (its outputs, newest first — src/
// artifactScope.js); null when either is not in that order (an older card of the same path: only this one then)
export function rangeIds(order = [], anchor, id) {
  const a = order.indexOf(anchor), b = order.indexOf(id)
  if (a < 0 || b < 0) return null
  return order.slice(Math.min(a, b), Math.max(a, b) + 1)
}
// the picked ids after a press: toggled — or with Shift, the range added (the range's files picked, none taken out)
export function afterPress(ids = [], id, { range = null } = {}) {
  if (range?.length) return [...ids, ...range.filter((x) => !ids.includes(x))]
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
}
// what the bar may do with what is picked: how many each action takes, and why an action takes none
export function abilities(msgs = [], { shareable = () => true } = {}) {
  const n = msgs.length
  const share = msgs.filter((m) => canShare(m, shareable)).length
  const download = msgs.filter(canDownload).length
  const project = msgs.filter(canProject).length
  const priv = msgs.filter((m) => m?.content?.private).length
  const why = (k) => (k ? '' : priv === n && n ? '비공개 파일이라 할 수 없어요' : '고른 파일로는 할 수 없어요')
  return { n, share, download, project, why: { share: why(share), download: why(download), project: why(project) } }
}
// the view the selection belongs to: another room, conversation, sub-topic, working copy or tab ends it
export const viewKey = ({ mode = '', activeId = '', convFilter = '', topicFilter = '', fork = '' } = {}) => [mode, activeId, convFilter, topicFilter, fork].map((x) => String(x ?? '')).join('\u0000')
// the zip of the picked files
export const zipNameFor = (n, en = false) => (en ? `Selected files (${n}).zip` : `고른 파일 ${n}개.zip`)
// what a send left out, in a few words: 「2개는 이미 있어요 · 1개는 비공개라 뺐어요」
export function leftOutText(skipped = []) {
  const c = {}
  for (const s of skipped) c[s.why] = (c[s.why] || 0) + 1
  const parts = []
  if (c.already) parts.push(`${c.already}개는 이미 있어요`)
  if (c.private) parts.push(`${c.private}개는 비공개라 뺐어요`)
  const other = skipped.length - (c.already || 0) - (c.private || 0)
  if (other) parts.push(`${other}개는 넣지 못했어요`)
  return parts.join(' · ')
}
