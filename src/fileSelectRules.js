// 여러 개 고르기의 규칙 — no browser state, no Vue (tested in server/test/fileSend.test.js · pickedWords.test.js). The selection itself is
// src/fileSelect.js; what each action does is components/FileSelectBar.vue (change openspec/changes/file-multi-select, spec file-multi-select;
// 글도 고른다 — change multi-select-messages: 2026-12-12 「멀티셀렉트에는 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다」).

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// a file that can be picked: a message of the chat or a room that is a file (a folder's file opened in a shared folder is not one)
export const isCard = (m) => m?.kind === 'file' && UUID.test(String(m?.id || ''))
// a message in words that can be picked (change multi-select-messages): an AI answer (its words, a document answer — the ones with the
// answer's menu, src/answerActions.js isAnswer) or a person's own words in the room (theirs, or a teammate's in a shared project) — never a
// stopped answer, a note, a card of another kind. The server reads the same shape (lib/pickedWords.js isWordsRow).
// (Lite's own line in the person's place — a browser task handed back to the agent, 「Lite 가 보냄」 — is nobody's words: change
// tablet-longpress-menus)
export function isWords(m) {
  if (!UUID.test(String(m?.id || '')) || !String(m?.content?.text || '').trim() || m.content.stopped || m.content.note || m.content.handback) return false
  return (m.role === 'agent' && (m.kind === 'text' || m.kind === 'doc')) || (m.role === 'user' && m.kind === 'text')
}
// a message's first line, without Markdown's marks (a link reads as its label), cut at n — the server's lib/pickedWords.js firstLine alike:
// the name of a message in words where it is named (the picked things' menu, a mention's chip — change tablet-longpress-menus)
export function wordsLine(m, n = 60) {
  const line = String(m?.content?.text || '').split('\n').map((l) => l.replace(/^#{1,6}\s*/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`>|]/g, '').trim()).find(Boolean) || ''
  const t = line.replace(/\s+/g, ' ').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}
// anything the selection takes: a file card or a message in words
export const isPickable = (m) => isCard(m) || isWords(m)
const where = (c) => !!(c.url || c.path || c.projectFile || c.filing?.filed)
// 내려받기: the file menu's rule (a card with somewhere its file is — a private copy too: it is the person's own). Words are not downloaded:
// they go only with the actions that carry the picked things as one context (delegated judgment — proposal of multi-select-messages)
export const canDownload = (m) => isCard(m) && (where(m.content || {}) || !!m.content?.private?.key)
// 새 프로젝트로 · 프로젝트로 보내기: not private (a project's room is read by others), with somewhere its content is (server lib/fileSend.js
// copyable); words: not private (server lib/pickedWords.js)
export const canProject = (m) => (isWords(m) ? !m.content?.private : isCard(m) && !m.content?.private && where(m.content || {}))
// 팀원에게 공유: the file menu's rule — not private, and one the share picker takes (stores/team.js shareable, passed in); words: not private
// (they go as one message of the words to each teammate — server routes/team.js /team/share)
export const canShare = (m, shareable = () => true) => (isWords(m) ? !m.content?.private : isCard(m) && !m.content?.private && !!shareable(m))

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
// what the bar may do with what is picked: how many each action takes, and why an action takes none (words only: no download)
export function abilities(msgs = [], { shareable = () => true } = {}) {
  const n = msgs.length
  const words = msgs.filter(isWords).length
  const share = msgs.filter((m) => canShare(m, shareable)).length
  const download = msgs.filter(canDownload).length
  const project = msgs.filter(canProject).length
  const priv = msgs.filter((m) => m?.content?.private).length
  // (files only: the words the file selection said)
  const why = (k, act) => (k ? '' : act === 'download' && words === n && n ? '글은 내려받지 않아요 · 파일만 받아요'
    : priv === n && n ? (words ? '비공개라 할 수 없어요' : '비공개 파일이라 할 수 없어요') : words ? '고른 것으로는 할 수 없어요' : '고른 파일로는 할 수 없어요')
  return { n, words, files: n - words, share, download, project, why: { share: why(share), download: why(download, 'download'), project: why(project) } }
}
// the words of what is picked, in a few words: 「글 2개 · 파일 1개」 (one kind only: 「파일 3개」 · 「글 2개」)
export function pickedText(msgs = []) {
  const w = msgs.filter(isWords).length
  const f = msgs.length - w
  return [w ? `글 ${w}개` : '', f ? `파일 ${f}개` : ''].filter(Boolean).join(' · ') || '0개'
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
