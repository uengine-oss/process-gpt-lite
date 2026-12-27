// 정기 작업 나누기의 모델 판정 둘(기준은 스킬 shared-job — 회사 판이 이긴다). 뜻은 모델이 정하고, 답하지 못하면 안전한 쪽이다:
// 같은 일이 아니다 · 개인 계정의 일이다. 하루 상한은 부르기 전에 한 번에 뺀다(여러 서버가 함께 세도 넘지 않는다).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { chatJson } from '../llm.js'
import { judgeModel, schemaFor } from '../judge.js'
import { skillPack } from '../skillPack.js'
import { asJob } from '../usage.js'
import { vectors, cosine, embeddingsOn } from '../context/embed.js'
import { clip } from './rules.js'

export const SKILL = 'shared-job'
export const DEFAULTS = { candidates: 5, candidatesPlain: 20, minSimilar: 0.55, perPersonDay: 10, perCompanyDay: 200, timeoutMs: 15000, textChars: 600 }
export async function pack() { const s = await skillPack(SKILL); return { ...s, rules: { ...DEFAULTS, ...s.rules } } }
const T = () => config.tenantId

const SAME = { name: 'same_job', schema: { type: 'object', additionalProperties: false, required: ['same'], properties: { same: { type: 'array', items: { type: 'integer' } } } } }
const PERSONAL = { name: 'personal_job', schema: { type: 'object', additionalProperties: false, required: ['personal'], properties: { personal: { type: 'boolean' } } } }
async function ask(system, user, schema, timeoutMs, call = chatJson) {
  const model = judgeModel()
  return call(system, user, { ...(model ? { model } : {}), ...(schemaFor(model) ? { schema } : {}), temperature: 0, think: false, maxTokens: 400, timeoutMs })
}

// 오늘 몫을 하나 쓴다 → 써도 되나. 회사 몫과 사람 몫을 한 문장으로 — 사람 몫이 다 찼으면 회사 몫도 쓰지 않는다
export async function takeTurn(userId, rules, { query = q } = {}) {
  const one = (who, max) => query(`insert into pro_job_judge_days as d (tenant_id, user_id, day, n) select $1, $2, (now() at time zone 'Asia/Seoul')::date, 1 where $3::int > 0
      on conflict (tenant_id, user_id, day) do update set n = d.n + 1 where d.n < $3::int returning n`, [T(), who, max]).then((r) => r.length > 0)
  if (!(await one(String(userId), rules.perPersonDay))) return false
  return one('*', rules.perCompanyDay)
}

// 모델에 물을 후보로 좁힌다: 임베딩이 있으면 가까운 것 몇 개, 없으면 앞에서부터
export async function narrow(mine, others, rules, { embed = embeddingsOn() ? vectors : null } = {}) {
  if (!others.length) return []
  if (embed) {
    try {
      const [m, ...vs] = await embed([mine, ...others.map((o) => o.text)])
      return others.map((o, i) => ({ o, s: cosine(m, vs[i]) })).filter((x) => x.s >= rules.minSimilar).sort((a, b) => b.s - a.s).slice(0, rules.candidates).map((x) => x.o)
    } catch (e) { console.warn('[team-jobs] narrow', String(e.message).slice(0, 80)) }
  }
  return others.slice(0, rules.candidatesPlain)
}

// → 같은 일인 후보의 번호 집합, 답하지 못했으면 null(남기지 않고 다음에 다시)
export async function sameJobs(userId, mine, cands, { skill = null, call } = {}) {
  const k = skill || await pack()
  const n = k.rules.textChars
  const user = `내 정기 작업:\n${clip(mine, n)}\n\n팀원의 정기 작업:\n${cands.map((c, i) => `${i + 1}. ${clip(c.text, n)}`).join('\n')}`
  const r = await asJob('job_match', () => ask(k.prompts.same, user, SAME, k.rules.timeoutMs, call), { userId: String(userId) }).catch((e) => { console.warn('[team-jobs] same', String(e.message).slice(0, 80)); return null })
  return Array.isArray(r?.same) ? new Set(r.same.map(Number).filter((x) => x >= 1 && x <= cands.length).map((x) => x - 1)) : null
}

// → true · false, 답하지 못했으면 null
export async function isPersonal(userId, { name, work, params }, { skill = null, call } = {}) {
  const k = skill || await pack()
  const user = `작업 이름: ${clip(name, 120)}\n할 일: ${clip(work, 1500)}${params && Object.keys(params).length ? `\n입력: ${clip(JSON.stringify(params), 600)}` : ''}`
  const r = await asJob('job_share_check', () => ask(k.prompts.personal, user, PERSONAL, k.rules.timeoutMs, call), { userId: String(userId) }).catch((e) => { console.warn('[team-jobs] personal', String(e.message).slice(0, 80)); return null })
  return typeof r?.personal === 'boolean' ? r.personal : null
}
