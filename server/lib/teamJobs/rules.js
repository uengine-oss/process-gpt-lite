// 정기 작업 나누기의 규칙(순수 함수) — change team-shared-jobs, spec shared-team-jobs. DB 도 모델도 부르지 않는다(시험: test/teamJobs.test.js).
import crypto from 'node:crypto'
import { nextRun } from '../scheduler.js'
import { isHiddenTool } from '../agentMeta.js'
import { loginOf } from '../scheduleLogins.js'

export const REACHES = ['team', 'department', 'company']

// 제공자와 보는 사람의 관계(context/org.js relation)가 이 범위 안인가. 관리자 · 장이라고 더 보지 않는다
export function inReach(rel, reach) {
  if (!rel?.member || rel.self) return false
  return reach === 'company' ? true : reach === 'department' ? !!rel.sameDept : reach === 'team' ? !!rel.sameTeam : false
}

// 이 예약을 나눌 수 없는 까닭(정해진 낱말) 또는 null. room: 결과가 가는 방의 종류
export function whyNot(s, { room = 'chat' } = {}) {
  if (s?.process_id) return 'process'
  if (s?.params?.onto_event) return 'timer'
  if (s?.state?.once) return 'once'
  if (room !== 'chat') return 'project'
  // (로그인을 물은 적이 있는 예약 — 허락했든 아니든 — 은 개인 계정의 일로 읽힌 것이다)
  return loginOf(s) ? 'account' : null
}

// 실행이 쓴 도구 가운데 개인 계정의 것(이름은 서버 이름이 앞에 붙어 오기도 한다)
export const personalTools = (used, names) => [...new Set((used || []).filter(Boolean).map(String))].filter((t) => isHiddenTool(t, names))

const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim()
export const clip = (s, n) => { const t = squash(s); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
// 글자 그대로 보이는 자리(홈 카드 · 휴대폰 알림)의 짧은 글: 표의 선 같은 마크다운 기호를 걷는다(화면의 카드는 src/components/teamjobs/words.js preview)
export const brief = (s, n) => clip(String(s || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`#|>]+|-{3,}/g, ' '), n)
// 견준 글의 지문(내용은 남기지 않는다)
export const textFp = (s) => crypto.createHash('sha256').update(squash(s)).digest('hex').slice(0, 24)

// 5자리 cron 인가: 모든 자리가 읽히고 앞으로 한 번은 돈다
export function validCron(expr) {
  const f = String(expr || '').trim().split(/\s+/)
  if (f.length !== 5) return false
  const max = [59, 23, 31, 12, 6], min = [0, 0, 1, 1, 0]
  const ok = f.every((x, i) => x.split(',').every((p) => {
    const [range, step, extra] = p.split('/')
    if (extra !== undefined || (step !== undefined && !(/^\d+$/.test(step) && Number(step) > 0))) return false
    if (range === '*') return true
    const ends = range.split('-')
    return ends.length <= 2 && ends.every((v) => /^\d+$/.test(v) && Number(v) >= min[i] && Number(v) <= max[i]) && (ends.length < 2 || Number(ends[0]) <= Number(ends[1]))
  }))
  return ok && !!nextRun(f.join(' '))
}

// 구독자가 멈춘 자기 작업이 지난번에 센 뒤로 이 실행까지 돌았을 것인가 — 그때만 한 번 아낀 것으로 센다(더 잦은 제공 작업이 아낀 것을
// 부풀리지 않는다)
export function wouldHaveRun(cron, since, until) {
  try { const n = nextRun(cron, new Date(since)); return !!n && n.getTime() <= new Date(until).getTime() } catch { return false }
}

// 기여: 구독자 수, 전달 횟수, 대신 돌린 횟수, 아낀 비용(잰 것만), 아직 재지 못한 횟수
export function contribution({ subscribers = 0, rows = [] } = {}) {
  const saved = rows.filter((r) => r.saved)
  const known = saved.filter((r) => r.cost_usd != null)
  return { subscribers, delivered: rows.length, saved_runs: saved.length, saved_usd: known.reduce((n, r) => n + Number(r.cost_usd), 0), unmeasured: saved.length - known.length }
}
