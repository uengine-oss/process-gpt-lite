// 자리 비움 대신 답의 자료 — 어느 프로젝트를 고를 수 있나, 묻는 사람과 함께 있는 프로젝트는 무엇인가, 그 프로젝트의 무엇을 조각으로 주나.
// 묻는 사람의 권한은 요청마다 새로 본다(lib/projectMembers.js projectFor: 주인, 또는 수락한 구성원이고 지금 팀원). 자료는 그 프로젝트의
// 원칙(lib/projectNote.js — 목적 · 결과물 · 결정 · 지킬 것)과 마일스톤(lib/projectMilestones.js)뿐이고, 둘 다 그 프로젝트 구성원이 이미
// 볼 수 있는 것이다. 주인의 메모는 주인이 대신 답에 쓰라고 직접 쓴 글이다. 조각마다 출처(source · project)를 달고, 거르기는
// core.keepMaterial 이 한 번 더 한다.
import { q } from '../supa.js'
import { L } from '../lang.js'

const UUID = /^[0-9a-f-]{36}$/i
const PM = () => import('../projectMembers.js')

// the projects a person may allow: their own, and the ones they accepted (and are still on the team for) → [{id, title, mine}]
export async function choosable(userId) {
  const own = await q(`select id::text as id, title from pro_threads where user_id=$1 and kind='project' order by updated_at desc limit 200`, [userId])
  const member = await (await PM()).memberProjects(userId).catch((e) => { console.warn('[away] member projects', e.message); return [] })
  const out = own.map((t) => ({ id: t.id, title: t.title || L('이름 없는 프로젝트', 'Untitled project'), mine: true }))
  for (const t of member) if (t?.id && !out.some((o) => o.id === String(t.id))) out.push({ id: String(t.id), title: t.title || L('이름 없는 프로젝트', 'Untitled project'), mine: false })
  return out
}

// (the owner's allowed projects ∩ the ones the asker is in now): each one the owner can still open and the asker too → [{id, title, ownerId}]
export async function sharedProjects(ownerId, askerId, projectIds = []) {
  const { projectFor } = await PM()
  const out = []
  for (const id of [...new Set((projectIds || []).map(String))].filter((x) => UUID.test(x))) {
    const t = await projectFor(String(ownerId), id).catch(() => null)
    if (!t || t.kind !== 'project') continue
    const a = await projectFor(String(askerId), id).catch(() => null)
    if (a) out.push({ id, title: t.title || '', ownerId: String(t.user_id) })
  }
  return out
}
// the owner's own allowed projects that are still theirs to allow (the settings screen, the preview)
export async function stillMine(ownerId, projectIds = []) {
  const { projectFor } = await PM()
  const out = []
  for (const id of [...new Set((projectIds || []).map(String))].filter((x) => UUID.test(x))) {
    const t = await projectFor(String(ownerId), id).catch(() => null)
    if (t && t.kind === 'project') out.push({ id, title: t.title || '', ownerId: String(t.user_id) })
  }
  return out
}

const KIND = () => ({ intent: L('원칙 · 목적', 'Principle · purpose'), deliverables: L('원칙 · 결과물', 'Principle · deliverable'), decisions: L('원칙 · 결정', 'Principle · decision'),
  constraints: L('원칙 · 지킬 것', 'Principle · rule'), due: L('마일스톤 · 마감', 'Milestone · due'), event: L('마일스톤 · 일정', 'Milestone · event'), note: L('메모', 'Note') })

// the fragments of these projects (each labelled with its project) and the owner's note (one per line, labelled as the note) —
// deps: {noteRow, rowOf} for tests
export async function materialFor(shared, note = '', { noteLines = 10 } = {}, deps = {}) {
  const noteRow = deps.noteRow || (await import('../projectNote.js')).noteRow
  const rowOf = deps.rowOf || (await import('../projectMilestones.js')).rowOf
  const K = KIND()
  const out = []
  for (const p of shared || []) {
    const n = (await noteRow(p.ownerId, p.id).catch(() => null))?.note
    if (n) {
      if (n.intent) out.push({ source: 'plan', project: p.id, projectName: p.title, kind: K.intent, text: n.intent, ref: `plan:${p.id}:intent` })
      for (const list of ['deliverables', 'decisions', 'constraints']) {
        ;(n[list] || []).forEach((x, i) => { const text = typeof x === 'string' ? x : x?.text; if (text) out.push({ source: 'plan', project: p.id, projectName: p.title, kind: K[list], text, ref: `plan:${p.id}:${list}:${i}` }) })
      }
    }
    const ms = (await rowOf(p.ownerId, p.id).catch(() => null))?.list?.items || []
    for (const it of ms) {
      const when = it.end && it.end !== it.date ? `${it.date} ~ ${it.end}` : it.date
      out.push({ source: 'milestone', project: p.id, projectName: p.title, kind: K[it.kind === 'due' ? 'due' : 'event'], text: `${it.title} — ${when}`, ref: `milestone:${p.id}:${it.id}` })
    }
  }
  String(note || '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, noteLines)
    .forEach((text, i) => out.push({ source: 'note', project: null, projectName: '', kind: K.note, text, ref: `note:${i + 1}` }))
  return out
}
