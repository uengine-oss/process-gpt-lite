// 정기 작업 나누기의 규칙(lib/teamJobs/rules.js · judge.js — change team-shared-jobs, spec shared-team-jobs)
import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../lib/teamJobs/rules.js'
import * as J from '../lib/teamJobs/judge.js'
import { jobUnit, shortlist, hitOut } from '../lib/context/repeat.js'
import { readSkillDir, bundledDir } from '../lib/skillPack.js'

const rel = (o) => ({ member: true, self: false, sameTeam: false, sameDept: false, lead: null, admin: false, ...o })
test('TJ-U-01 범위: 팀 · 부서 · 회사, 조직도 밖은 언제나 아니다 — 장이나 관리자라고 더 보지 않는다', () => {
  assert.equal(R.inReach(rel({ sameTeam: true, sameDept: true }), 'team'), true)
  assert.equal(R.inReach(rel({ sameDept: true }), 'team'), false)
  assert.equal(R.inReach(rel({ sameDept: true }), 'department'), true)
  assert.equal(R.inReach(rel({}), 'department'), false)
  assert.equal(R.inReach(rel({}), 'company'), true)
  assert.equal(R.inReach(rel({ admin: true, lead: 'market' }), 'team'), false)
  for (const reach of R.REACHES) assert.equal(R.inReach({ member: false }, reach), false)
  assert.equal(R.inReach(rel({ sameTeam: true }), 'everyone'), false, '모르는 범위는 닫힌다')
})
test('TJ-U-02 나눌 수 없는 작업: 프로세스 · 지도 타이머 · 한 번만 · 프로젝트로 보내는 것 · 로그인을 물은 적이 있는 것', () => {
  assert.equal(R.whyNot({}), null)
  assert.equal(R.whyNot({ process_id: 'p' }), 'process')
  assert.equal(R.whyNot({ params: { onto_event: 'e' } }), 'timer')
  assert.equal(R.whyNot({ state: { once: true } }), 'once')
  assert.equal(R.whyNot({}, { room: 'project' }), 'project')
  for (const status of ['asked', 'granted', 'declined', 'revoked']) assert.equal(R.whyNot({ state: { login: { status } } }), 'account')
})
test('TJ-U-03 개인 계정의 도구: 서버 이름이 앞에 붙어도 알아보고, 공개 도구는 아니다', () => {
  const names = ['gmail_search', 'slack_read_channel']
  assert.deepEqual(R.personalTools(['google__gmail_search', 'web_search', null, 'slack_read_channel'], names), ['google__gmail_search', 'slack_read_channel'])
  assert.deepEqual(R.personalTools(['youtube_search', 'browser_task'], names), [])
})
test('TJ-U-04 cron 은 다섯 자리가 모두 읽혀야 한다', () => {
  for (const c of ['0 8 * * *', '*/30 9-18 * * 1-5', '0 9 1,15 * *']) assert.equal(R.validCron(c), true, c)
  for (const c of ['', '0 8 * *', '60 8 * * *', '0 24 * * *', '0 8 0 * *', '0 8 * * 7', '*/0 * * * *', '0 8 * * MON', "0 8 * * *'; drop", '0 8 31 2 *', '9-3 * * * *']) assert.equal(R.validCron(c), false, c)
})
test('TJ-U-05 아낀 것: 멈춘 내 작업이 그 사이에 돌았을 때만 한 번 — 더 잦은 제공 작업이 부풀리지 않는다', () => {
  // 내 작업은 매일 8시(KST), 제공 작업은 매시간
  const day = (h) => new Date(Date.UTC(2026, 0, 5, h - 9))
  assert.equal(R.wouldHaveRun('0 8 * * *', day(7), day(8)), true)
  assert.equal(R.wouldHaveRun('0 8 * * *', day(8), day(9)), false)
  assert.equal(R.wouldHaveRun('0 8 * * *', day(8), new Date(day(8).getTime() + 86400000)), true)
  assert.equal(R.wouldHaveRun('nonsense', day(7), day(8)), false)
})
test('TJ-U-06 기여: 재지 못한 비용은 0 으로 넣지 않고 따로 센다', () => {
  const c = R.contribution({ subscribers: 3, rows: [{ saved: true, cost_usd: 0.2 }, { saved: true, cost_usd: null }, { saved: false, cost_usd: 9 }] })
  assert.deepEqual(c, { subscribers: 3, delivered: 3, saved_runs: 2, saved_usd: 0.2, unmeasured: 1 })
})
const { rules } = readSkillDir(bundledDir(J.SKILL))
const skill = { rules, prompts: { same: 'S', personal: 'P' } }
test('TJ-U-07 판정: 모델이 답하지 못하면 모르는 것으로 두고(남기지 않는다), 후보에 없는 번호는 버린다', async () => {
  const cands = [{ text: 'a' }, { text: 'b' }]
  assert.deepEqual([...await J.sameJobs('u', 'm', cands, { skill, call: async () => ({ same: [2, 7, 0] }) })], [1])
  assert.equal(await J.sameJobs('u', 'm', cands, { skill, call: async () => { throw new Error('down') } }), null)
  assert.equal(await J.sameJobs('u', 'm', cands, { skill, call: async () => ({}) }), null)
  assert.equal(await J.isPersonal('u', { name: 'n', work: 'w' }, { skill, call: async () => ({ personal: 'no' }) }), null)
  assert.equal(await J.isPersonal('u', { name: 'n', work: 'w' }, { skill, call: async () => ({ personal: false }) }), false)
})
test('TJ-U-08 좁히기: 임베딩은 후보만 줄이고, 없거나 멈추면 정한 수까지 그대로 견준다', async () => {
  const others = Array.from({ length: 30 }, (_, i) => ({ text: String(i) }))
  const near = async (xs) => xs.map((x, i) => (i === 0 || Number(x) < 7 ? [1, 0] : [0, 1]))
  assert.equal((await J.narrow('m', others, rules, { embed: near })).length, rules.candidates)
  assert.equal((await J.narrow('m', others, rules, { embed: null })).length, rules.candidatesPlain)
  assert.equal((await J.narrow('m', others, rules, { embed: async () => { throw new Error('down') } })).length, rules.candidatesPlain)
})
test('TJ-U-10 홈 카드의 글에는 표의 선과 마크다운 기호가 없다', () => {
  assert.equal(R.brief('**오늘**\n\n| 순위 | 곡 |\n|---|---|\n| 1 | [새벽 산책](https://x.test/a) |', 300), '오늘 순위 곡 1 새벽 산책')
  assert.equal(R.brief('가'.repeat(400), 300).length, 300)
})
test('TJ-U-09 같은 요청 카드: 나누는 작업은 답 보기 · 요청하기 없이 구독할 것만 나간다', () => {
  const u = { ...jobUnit({ share: 's1', title: '음원 순위', owner: 'a', owner_name: '가', text: '음원 순위', at: new Date() }), score: 0.7 }
  assert.deepEqual(shortlist([u, { ...u, score: 0.3 }]), [u])
  const h = hitOut(u)
  assert.equal(h.share, 's1'); assert.equal(h.can_request, null); assert.equal(h.prompt, undefined)
})
