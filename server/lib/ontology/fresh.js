// 「새로 발견」(2026-12-04 녹화 지적 8 — 「새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고, 계약처리 프로세스가 보입니다」): a process that
// reached 제안(suggested) within the last FRESH_DAYS days. When a process first became 제안 is read from the company graph's own valid time —
// the time its nodes are stamped with (build.js writes a count with its effective date, the first count back to the weeks before; a process
// made by words or sent from a project is stamped when it was made — editmap.js createSaid, the same moment as its 「새 프로세스」 row): a
// process that is 제안 now and was not 제안 as of FRESH_DAYS ago reached it since. Whether a person has opened it yet is the screen's (kept on
// their device — src/components/ontology/fresh.js); the map only says which are fresh.
import { cypher } from './store.js'

export const FRESH_DAYS = 14
const DAY = 86_400_000

// the moment the window starts (ISO), from `now` (ms or Date)
export const freshSince = (now = Date.now(), days = FRESH_DAYS) => new Date(new Date(now).getTime() - days * DAY).toISOString()

// processes now [{key, status, kind}] · then: Map(key → status as of the window's start) → the keys of the fresh ones (pure): 제안 now, not 제안
// then (not on the map then, or at another stage — 관찰 raised to 제안). A routine is not a discovered process.
export function freshKeys(processes = [], then = new Map()) {
  const out = new Set()
  for (const p of processes) {
    if (!p?.key || p.kind === 'routine' || p.status !== 'suggested') continue
    if (then.get(p.key) !== 'suggested') out.add(p.key)
  }
  return out
}

// the statuses as of the window's start (one statement at that valid time) → Map(key → status). read (tests): the Cypher function
export async function statusesAt(at, read = cypher) {
  const rows = await read('MATCH (b:Process) RETURN b.key AS key, b.status AS status', {}, { validAt: at })
  return new Map(rows.map((r) => [r.key, r.status]))
}

// the map's processes with `fresh: true` on the ones that are (the map of now only — a past map has no 「새로」)
export async function markFresh(processes, { now = Date.now(), read = cypher } = {}) {
  const then = await statusesAt(freshSince(now), read)
  const keys = freshKeys(processes, then)
  return processes.map((p) => (keys.has(p.key) ? { ...p, fresh: true } : p))
}

// one process: is it fresh now (the card of a process sent from a project says 「새로 발견」 only then — lib/projectMining.js)
export async function freshKey(key, { now = Date.now(), read = cypher } = {}) {
  const [r] = await read('MATCH (b:Process {key:$key}) RETURN b.key AS key, b.status AS status, b.kind AS kind', { key })
  if (!r) return false
  const [t] = await read('MATCH (b:Process {key:$key}) RETURN b.status AS status', { key }, { validAt: freshSince(now) })
  return freshKeys([r], new Map(t ? [[key, t.status]] : [])).has(key)
}
