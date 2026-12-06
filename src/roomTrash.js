// 프로젝트 · 대화 지우기의 화면 쪽 규칙(spec openspec/specs/project-thread-delete — server lib/roomTrash.js): 어떤 대화를 지울 수 있나, 확인 창 ·
// 아래 알림 · 휴지통 줄의 말. 화면 없는 조각이라 server/test/roomTrash.test.js 가 함께 시험한다.
import { whenText } from './threadList.js'

// a scheduled task's and the briefs' conversations keep receiving their runs in the chat (server lib/conversationMove.js STANDING): not deleted
export const STANDING = ['schedule', 'brief']
export const deletable = (c) => !!c && !!c.id && !STANDING.includes(c.kind)

const cut = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return [...t].length > n ? `${[...t].slice(0, n - 1).join('')}…` : t }
const nameOf = (it) => cut(it?.title, 40) || (it?.type === 'project' ? '제목 없는 프로젝트' : '제목 없는 대화')

/** the confirm sheet of 「삭제」: {title, body, ok} */
export function confirmText(it) {
  if (it?.type === 'project') {
    return { title: '프로젝트를 지울까요?', body: `「${nameOf(it)}」 프로젝트와 그 안의 대화가 목록에서 빠지고 휴지통으로 가요. 휴지통에서 언제든 되돌릴 수 있어요. 프로젝트가 쓰던 공유 폴더는 그대로예요.`, ok: '삭제' }
  }
  const what = Number(it?.count) > 0 ? `「${nameOf(it)}」 대화의 메시지 ${Number(it.count)}개와 산출물이 채팅에서` : `「${nameOf(it)}」 대화가 채팅 목록에서`
  return { title: '대화를 지울까요?', body: `${what} 빠지고 휴지통으로 가요. 휴지통에서 언제든 되돌릴 수 있어요.`, ok: '삭제' }
}
/** the confirm sheet of 「영구 삭제」 in the trash */
export function purgeText(it) {
  // (a conversation moved into the project from the chat goes back to the chat first — spec thread-to-project)
  if (it?.type === 'project') return { title: '영구 삭제할까요?', body: `「${nameOf(it)}」 프로젝트와 그 안의 모든 메시지를 지워요. 채팅에서 옮겨 온 대화는 채팅으로 돌아가요. 영구 삭제한 것은 되돌릴 수 없어요.`, ok: '영구 삭제' }
  return { title: '영구 삭제할까요?', body: `「${nameOf(it)}」 대화와 그 메시지를 지워요. 영구 삭제한 것은 되돌릴 수 없어요.`, ok: '영구 삭제' }
}
/** the confirm sheet of 「프로젝트에서 나가기」 — a project someone else owns that this person is in (server lib/projectMembers.js leave):
 * only its owner deletes it; a member leaves it, and it stays the owner's as it is */
export function leaveText(it) {
  const owner = cut(it?.owner, 20)
  const stays = owner ? `프로젝트는 ${owner} 님에게 그대로 남아요.` : '프로젝트는 주인에게 그대로 남아요.'
  return { title: '프로젝트에서 나갈까요?', body: `「${nameOf(it)}」 프로젝트가 내 목록에서 빠지고, 그 안의 대화와 산출물을 더 볼 수 없어요. ${stays} 다시 함께하려면 초대를 받아야 해요.`, ok: '나가기' }
}
/** the line over the composer once this person left a project */
export const leftText = (it) => `「${cut(it?.title, 24) || '제목 없는 프로젝트'}」 프로젝트에서 나왔어요`
/** the toast under the screen after 「삭제」 (its 「되돌리기」 beside it — short: a phone has room for one line) */
export const toastText = (it) => `「${cut(it?.title, 24) || (it?.type === 'project' ? '제목 없는 프로젝트' : '제목 없는 대화')}」 ${it?.type === 'project' ? '프로젝트' : '대화'}를 지웠어요`
/** a trash row's second line: what it is · when it was deleted (a conversation: how many messages) */
export function rowMeta(it, now = Date.now()) {
  const kind = it?.type === 'project' ? '프로젝트' : '대화'
  const when = it?.at ? whenText(it.at, now) : ''
  const count = it?.type === 'conversation' && Number(it.count) > 0 ? `메시지 ${Number(it.count)}개` : ''
  return [kind, when ? `${when} 지움` : '', count].filter(Boolean).join(' · ')
}
/** how long the toast with 「되돌리기」 stays */
export const UNDO_MS = 6000
