// 목표 보드 — 관점 셋 × 줄 일곱 × 단계의 표를 읽고, 연산(op)의 목록으로 고치고, 한 번에 되돌린다 (change goals-board; 설계 openspec/changes/goals-board/design.md).
// 셈과 고치기의 규칙은 server/shared/boardOps.js 한 벌이고(화면도 같은 것을 쓴다), 행은 lib/projectBoardStore.js 가 읽고 쓴다.
//   · 읽기: 주인과 함께하는 사람. 고치기: 주인과, 주인이 「계획 관리」를 맡긴 사람(canPlan). 확인 · 처음 정하기 · 목표 · 역할 맡기기는 주인만.
//   · 판 번호 rev 는 목표의 가장 새 바뀐 기록의 id 다(GET …/goals 의 id 와 같은 것). 보고 있던 판이 아니면 409 stale — 어느 서버에서 저장했든 같다.
//   · 저장 한 번 = 바뀐 기록 하나(kind 'plan') = 되돌리기 하나. 처음 정하는 저장은 PUT …/goals 의 board 다(layFirst).
import { config } from '../config.js'
import { q } from './supa.js'
import { L, isEn } from './lang.js'
import * as PG from './projectGoals.js'
import * as PMS from './projectMilestones.js'
import { withProject, logChange, changesByIds, postChangeChip } from './projectStore.js'
import { load, write } from './projectGoalStore.js'
import * as S from './projectBoardStore.js'
import * as SRC from './projectSources.js'
import { applyOps, undoOn, summaryOf, wordOf, isTemp, BoardError, LIMITS } from '../shared/boardOps.js'

export const KIND = 'plan'
const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const fail = (status, message, code, more = {}) => Object.assign(new Error(message), { status, code, ...more })
const notPlanner = () => fail(403, L('프로젝트 주인이나 계획 관리를 맡은 사람만 고칠 수 있어요.', "Only the project's owner, or someone the owner gave the plan to, can change this."), 'not_planner')
const badEvidence = () => fail(400, L('근거가 이 프로젝트의 것이 아니에요.', "That evidence isn't from this project."), 'bad_evidence')

// who asks, and what they may do → roomFor's, with canPlan and the people of the project (its owner first)
async function who(userId, threadId, { plan = false } = {}) {
  const r = await PG.roomFor(userId, threadId)
  const { membersOf } = await import('./projectMembers.js')
  const [canPlan, m] = await Promise.all([r.isOwner || (!!r.project && S.plans(q, threadId, config.tenantId, userId)), membersOf({ id: threadId, user_id: r.ownerId })])
  if (plan && !canPlan) throw notPlanner()
  return { ...r, canPlan, people: [m.owner, ...m.members.filter((x) => x.state === 'accepted')].map(({ id, name }) => ({ id, name })) }
}

// ---------- read ----------
async function stateFor(w, threadId, extra = {}) {
  const { rules: R } = await PG.goalsSkill(), en = isEn()
  const { st, x } = await S.readRows(threadId, config.tenantId)
  // (an old project's milestones are read from where they are until its first change)
  const items = PMS.sortItems(await PG.milestonesOf(w.ownerId, threadId)), today = PMS.today()
  const { board } = S.toBoard(st, x, { R, en, people: w.people, milestones: items })
  board.milestones.forEach((m, i) => { m.status = PMS.statusOf(items[i], today).status })
  const planners = (await S.plannersOf(q, threadId, config.tenantId)).map((p) => p.id)
  const history = board.empty ? [] : (await PG.historyOf(threadId, R.keepRows)).map((h) => ({ ...h, revertable: h.revertable && (w.isOwner || (w.canPlan && h.kind === KIND)) }))
  const seen = w.isOwner ? board : PG.forMember(board, await SRC.openTo(w.userId, threadId, [board.wires, board.initiatives]))
  return { ...seen, at: st?.at || null, today, canEdit: w.isOwner, canPlan: w.canPlan, views: R.views.map((v) => ({ key: v.key, title: en ? v.en : v.ko })), planners, history, limits: LIMITS, ...extra }
}
export const readFor = async (userId, threadId) => stateFor(await who(userId, threadId), threadId)

// ---------- change ----------
// each op's evidence in shape
function tidy(ops) {
  if (!Array.isArray(ops)) return ops
  return ops.map((op) => {
    if (!isObj(op)) return op
    const out = { ...op }
    for (const k of ['from', 'found']) {
      if (op[k] === undefined || op[k] === null) { delete out[k]; continue }
      out[k] = PG.evidenceOf(op[k])
      if (!out[k]) throw badEvidence()
    }
    return out
  })
}
const refused = (e) => (e instanceof BoardError ? fail(e.code === 'owner_only' ? 403 : 400, wordOf(e.code, isEn()), e.code, { at: e.at }) : e)
// The board (readFor's) with changes on it that are not saved — a draft's before the goals are set, or a person's own: asked the same as when they are
// saved (what each may do, their shape, whose evidence), and nothing is written
export async function withOps(userId, threadId, board, ops) {
  if (!Array.isArray(ops) || !ops.length) return board
  const own = tidy(ops), files = await SRC.filesOf(userId, threadId, own), s = SRC.sourcesIn([board.wires, board.initiatives])
  let laid
  try { laid = applyOps(board, own, { owner: board.canEdit, max: board.empty ? LIMITS.startOps : LIMITS.ops }).board } catch (e) { throw refused(e) }
  await SRC.mayUse({ q, threadId }, own, { kept: new Set([...s.messages, ...s.mails, ...s.files]), files })
  return laid
}
// ops onto the rows, in the lock (st: as just read) → { detail, applied, ids } — detail null: nothing differs
async function applyIn(tx, st, ops, { w, R, files, max, owner = w.isOwner }) {
  const read = async (s) => S.toBoard(s, await S.extrasOf(tx.q, tx.threadId, tx.tenantId), { R, en: isEn(), people: w.people, set: true })
  let { board, missing } = await read(st), now = st
  if (missing.length) { await S.layRows(tx, missing, R, w.userId); now = await load(tx.q, tx.threadId, tx.tenantId); ({ board } = await read(now)) }
  let applied
  try { applied = applyOps(board, ops, { owner, max }) } catch (e) { throw refused(e) }
  const bareRow = applied.board.wires.find((x) => isTemp(x.id) && x.levels.every((l) => !l.checks.length))
  if (bareRow) throw fail(400, wordOf('empty_wire', isEn()), 'empty_wire', { at: ops.findIndex((o) => o.id === bareRow.id) })
  await SRC.mayUse(tx, ops, { kept: new Set([...now.ev.values()].map(PG.sourceOf)), files })
  const ids = S.realIds(applied.board), real = (id) => ids[id] || id
  const detail = await S.writeBoard(tx, now, board, applied.board, { userId: w.userId, touched: applied.touched.map(real) })
  return { detail, applied, ids }
}
// {rev, ops, via?: 'screen' | 'words' | 'reread'} → the board as it is now, with saved: { change, ids: temp id → id, leveled }
export async function save(userId, threadId, body = {}) {
  const w = await who(userId, threadId, { plan: true }), { rules: R } = await PG.goalsSkill()
  const ops = tidy(body.ops), files = await SRC.filesOf(userId, threadId, ops)
  const saved = await withProject(threadId, async (tx) => {
    // (asked again in the lock: the plan may have been taken from this person meanwhile)
    if (!w.isOwner && !(await S.plans(tx.q, threadId, tx.tenantId, userId))) throw notPlanner()
    const st = await load(tx.q, threadId, tx.tenantId)
    if (PG.isEmpty(st.doc)) throw fail(409, L('먼저 목표를 정해 주세요.', 'Set the goals first.'), 'not_set')
    if (String(body.rev || '') !== String(st.id)) throw fail(409, L('그사이 목표가 바뀌었어요. 다시 불러올게요.', 'The goals changed meanwhile. Loading them again.'), 'stale')
    const { detail, applied, ids } = await applyIn(tx, st, ops, { w, R, files })
    if (!detail) return { change: null, ids: {}, leveled: [] }
    const c = await logChange(tx, { subject: 'alphas', kind: KIND, byKind: 'person', byUser: userId, summary: summaryOf(applied.changes, isEn()), detail: { ...detail, via: ['words', 'reread'].includes(body.via) ? body.via : 'screen' } })
    return { change: c.id, ids, leveled: applied.leveled }
  })
  if (saved.change) {
    await PG.announce(w.ownerId, threadId, saved.change)
    // (one chip a save, whatever it held. The plan is saved already: a room that takes no message now is no reason to say it was not)
    await postChangeChip(userId, threadId, { id: saved.change }, { icon: 'goal' }).catch((e) => console.warn('[board] chip', e.message))
  }
  return stateFor(w, threadId, { saved })
}
// The first set's board (lib/projectGoals.js put): what the AI drafted, or the owner put together, as ops on the bare frame
export async function firstBody(userId, threadId, ops) {
  const w = await who(userId, threadId, { plan: true }), own = tidy(ops)
  return { w, ops: own, files: await SRC.filesOf(userId, threadId, own) }
}
// … in its lock. A draft found before makes way → { st: the goals read again, ids: temp id → id, extras: what the goals' own undo does not know of }
export async function layFirst(tx, st, ops, { w, R, files }) {
  const now = st.isDraft ? await write(tx, st, { goals: [], wires: [], targets: {} }, { byUser: w.userId, wires: R.wires }) : st
  const { detail, ids } = await applyIn(tx, now, ops, { w, R, files, max: LIMITS.startOps, owner: true })
  const only = (o) => Object.fromEntries(Object.entries(o || {}).filter(([k]) => 'idn'.includes(k[0])))
  return { st: await load(tx.q, tx.threadId, tx.tenantId), ids, extras: { before: only(detail?.before), after: only(detail?.after) } }
}

// ---------- back ----------
// one change's parts back, in the lock (R: read before it) → what that changed, or null when nothing was left to take back
export async function undoIn(tx, detail, { R, userId, people = [] }) {
  const st = await load(tx.q, tx.threadId, tx.tenantId)
  const { board, gone } = S.toBoard(st, await S.extrasOf(tx.q, tx.threadId, tx.tenantId), { R, en: isEn(), people, set: true })
  const u = undoOn(board, detail, gone)
  return u.n ? S.writeBoard(tx, st, board, u.board, { userId, touched: u.touched }) : null
}
// {changeId} · {chipId}: a saved plan, whole — the owner's to take back, or anyone's who keeps the plan
export async function revert(userId, threadId, { changeId, chipId } = {}) {
  const w = await who(userId, threadId, { plan: true }), { rules: R } = await PG.goalsSkill()
  const id = chipId ? (await q(`select content->'projectChange'->>'changeId' as id from pro_messages where id::text=$1 and thread_id=$2 and kind='chip'`, [String(chipId), threadId]))[0]?.id : changeId
  const undone = await withProject(threadId, async (tx) => {
    if (!w.isOwner && !(await S.plans(tx.q, threadId, tx.tenantId, userId))) throw notPlanner()
    const ch = (await changesByIds(threadId, [id], tx.q)).find((c) => c.id === String(id))
    if (!ch) throw fail(404, L('바뀐 기록을 찾지 못했어요.', "This change couldn't be found."), 'not_found')
    if (ch.kind !== KIND) throw fail(400, L('되돌릴 수 없는 기록이에요.', "This entry can't be reverted."), 'not_revertable')
    if (ch.reverted) throw fail(409, L('이미 되돌렸어요.', 'Already undone.'), 'already')
    const detail = await undoIn(tx, ch.detail, { R, userId, people: w.people })
    if (!detail) throw fail(409, L('그 뒤에 다시 바뀌어서 되돌릴 것이 없어요.', 'It changed again since, so there is nothing to undo.'), 'changed_since')
    return (await logChange(tx, { subject: ch.subject, kind: 'revert', byKind: 'person', byUser: userId, summary: L(`되돌렸어요: ${ch.text.slice(0, 100)}`, `Undid: ${ch.text.slice(0, 100)}`), revertsId: ch.id, detail })).id
  })
  await PG.announce(w.ownerId, threadId, undone)
  return stateFor(w, threadId, { saved: { change: undone, ids: {}, leveled: [] } })
}

// ---------- 계획 관리를 맡기기 ----------
// {userIds}: everyone who keeps the plan from now on besides the owner — people in the project only
export async function setPlanners(userId, threadId, { userIds } = {}) {
  const w = await who(userId, threadId)
  if (!w.isOwner) throw fail(403, L('프로젝트 주인만 맡길 수 있어요.', "Only the project's owner can do this."), 'not_owner')
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).map(String))]
  if (!Array.isArray(userIds) || ids.some((id) => id === w.ownerId || !w.people.some((p) => p.id === id))) throw fail(400, L('이 프로젝트에 함께하는 사람에게만 맡길 수 있어요.', 'Only people in this project can be given the plan.'), 'bad_person')
  await withProject(threadId, (tx) => S.setPlanners(tx, ids, userId))
  await PG.announce(w.ownerId, threadId, null)
  return stateFor(w, threadId)
}
