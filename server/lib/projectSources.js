// 목표 · 체크 포인트가 가리키는 자료(근거)를 누가 열 수 있는지 (change goals-board). 근거는 셋 가운데 하나를 가리킨다: 이 방의 메시지(파일 카드도 메시지다) ·
// 시작 메일 · 프로젝트에 이어진 폴더의 파일(`folder:<지식>:<경로>`).
//   mayUse     사람이 새 근거로 보낸 것이 정말 이 프로젝트의 것이고 그 사람이 열 수 있는지 — 아니면 400 bad_evidence
//   openTo     함께하는 사람이 열 수 있는 것 — 그 밖의 문서에서 옮긴 구절은 이름까지 보내지 않는다(lib/projectGoals.js forMember)
// 폴더의 권한은 그 폴더가 답한다(folders/service.js access). 확인하지 못하면 열 수 없는 것으로 본다.
import { q } from './supa.js'
import { L } from './lang.js'
import { privateSeenBy } from './privateStore.js'

const slugOf = (ref) => String(ref).split(':')[1] || ''
// every source a thing points at, wherever it lies in it
export function sourcesIn(x, out = { messages: new Set(), mails: new Set(), files: new Set() }) {
  if (Array.isArray(x)) for (const y of x) sourcesIn(y, out)
  else if (x && typeof x === 'object') {
    if (typeof x.messageId === 'string') out.messages.add(x.messageId)
    else if (typeof x.mail === 'string') out.mails.add(x.mail)
    else if (typeof x.file === 'string') out.files.add(x.file)
    for (const y of Object.values(x)) if (y && typeof y === 'object') sourcesIn(y, out)
  }
  return out
}
async function openSlugs(userId, slugs) {
  const { access } = await import('./folders/service.js')
  const open = await Promise.all([...slugs].map((s) => access(s, { id: userId }, 'viewer').then(() => s, () => null)))
  return new Set(open.filter(Boolean))
}
export async function openTo(userId, threadId, x) {
  const { files, messages } = sourcesIn(x)
  const slugs = files.size ? await openSlugs(userId, new Set([...files].map(slugOf))) : new Set()
  const open = new Set([...files].filter((f) => slugs.has(slugOf(f))))
  // (someone else's private card in the room — a mail's attachment, a page their task printed)
  const cards = messages.size ? await q(`select id::text as id, content from pro_messages where thread_id=$1 and id = any($2::uuid[]) and content ? 'private'`, [threadId, [...messages]]) : []
  open.closed = new Set(cards.filter((m) => !privateSeenBy(m.content, userId)).map((m) => m.id))
  return open
}
const bad = () => Object.assign(new Error(L('근거가 이 프로젝트의 것이 아니에요.', "That evidence isn't from this project.")), { status: 400, code: 'bad_evidence' })
// (before the project's lock: the folders are asked on their own connection) → the file refs this person may point at from this project
export async function filesOf(userId, threadId, x) {
  const { files } = sourcesIn(x)
  if (!files.size) return new Set()
  const link = await import('./folders/threadFolders.js').then((m) => m.linkOf(threadId)).catch(() => null)
  const slugs = link?.slug ? await openSlugs(userId, new Set([link.slug])) : new Set()
  return new Set([...files].filter((f) => slugs.has(slugOf(f))))
}
// (in the lock) x: what is new, kept: sources there already — their message may be gone since · files: filesOf's
export async function mayUse(tx, x, { kept = new Set(), files = new Set() } = {}) {
  const s = sourcesIn(x), fresh = (set) => [...set].filter((id) => !kept.has(id))
  const msgs = fresh(s.messages), mails = fresh(s.mails)
  if (msgs.length && (await tx.q('select id from pro_messages where thread_id=$1 and id = any($2::uuid[])', [tx.threadId, msgs])).length !== msgs.length) throw bad()
  if (mails.length) {
    const known = new Set((await tx.q(`select content->'fromMail'->>'actionId' as a from pro_messages where thread_id=$1 and content ? 'fromMail'`, [tx.threadId])).map((m) => m.a))
    if (mails.some((m) => !known.has(m))) throw bad()
  }
  if (fresh(s.files).some((f) => !files.has(f))) throw bad()
}
