// The company's ladder as one person may climb it now (change raise-model-and-learn, spec raise-model 「등급 사다리는 …」): the administrator's
// rungs (lib/modelRetry.js checkSettings), less the ones the gateway or the agent service does not have, from the rung the agent usually runs
// on upward, each with how much dearer it is and whether the person's seat has it. Model names never reach the page of anyone but an
// administrator.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { stepAllowed } from '../modelRetry.js'
import * as settings from '../modelRetrySettings.js'
import { serviceModels } from '../agentTools.js'
import { secretReady } from './ticket.js'

const TTL_MS = 60_000, FAIL_TTL_MS = 10_000
let cached = null // {at, ttl, value: Promise<Map|null>}
const num = (x) => (Number.isFinite(Number(x)) && Number(x) > 0 ? Number(x) : null)

// The gateway's models → Map(name → {provider, price}); price: what one token costs with three read for one written, or null when the
// gateway does not say. null: the list could not be read (nothing is taken as missing then).
async function readModels(fetcher = fetch) {
  const headers = config.llm.apiKey ? { Authorization: `Bearer ${config.llm.apiKey}` } : {}
  const get = async (path) => {
    const r = await fetcher(`${config.llm.baseUrl.replace(/\/+$/, '')}${path}`, { headers, signal: AbortSignal.timeout(8000) })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.json()
  }
  const [list, info] = await Promise.all([get('/models').catch(() => null), get('/model/info').catch(() => null)])
  if (!Array.isArray(list?.data) && !Array.isArray(info?.data)) return null
  const out = new Map()
  for (const m of list?.data || []) if (typeof m?.id === 'string') out.set(m.id, { provider: '', price: null })
  for (const m of info?.data || []) {
    if (typeof m?.model_name !== 'string') continue
    const i = m.model_info || {}
    const read = num(i.input_cost_per_token), write = num(i.output_cost_per_token)
    out.set(m.model_name, { provider: String(i.litellm_provider || ''), price: read && write ? (3 * read + write) / 4 : null })
  }
  return out
}
export function gatewayModels({ fresh = false } = {}) {
  if (fresh || !cached || Date.now() - cached.at >= cached.ttl) {
    const c = { at: Date.now(), ttl: TTL_MS, value: readModels().catch(() => null) }
    c.value.then((v) => { if (!v) c.ttl = FAIL_TTL_MS })
    cached = c
  }
  return cached.value
}
export const forgetModels = () => { cached = null }

// why raising is not there, as fixed words (the administrator's screen says them): secret · service · start · rungs · off
export function ladderFrom({ settings: s, gateway, service, seatTiers = null }) {
  const lacks = []
  if (!secretReady()) lacks.push('secret')
  if (!service?.on) lacks.push('service')
  const usable = (x) => x.on && x.model && (!gateway || gateway.has(x.model)) && (!service?.on || service.allowed.includes(x.model) || x.model === service.current)
  const steps = s.steps.filter(usable)
  const start = steps.findIndex((x) => x.model === service?.current)
  if (service?.on && start < 0) lacks.push('start')
  const up = start < 0 ? [] : steps.slice(start)
  if (up.length < 2 && !lacks.length) lacks.push('rungs')
  const base = gateway?.get(up[0]?.model)?.price || null
  const rungs = up.map((x) => {
    const price = gateway?.get(x.model)?.price || null
    return { key: x.key, name: x.name, model: x.model, tier: x.tier, external: x.external, provider: x.external ? x.provider || x.name : '',
      cost: base && price ? price / base : null, locked: !stepAllowed(x, seatTiers) }
  })
  return { on: s.raise?.enabled === true && !lacks.length, learn: s.raise?.learn === true, learnDay: s.raise?.learnDay, enabled: s.raise?.enabled === true, lacks, rungs, dayLimit: s.raise?.dayLimit, retentionDays: s.retentionDays }
}

// → the ladder; a seat that cannot be read throws (the caller then raises nothing — RM-22)
export async function ladderFor(tenant, userId, { query = q } = {}) {
  const s = await settings.settingsOf(query, tenant)
  if (!s.raise?.enabled || !secretReady()) return ladderFrom({ settings: s, gateway: null, service: null })
  const [gateway, service, seatTiers] = await Promise.all([gatewayModels(), serviceModels(), userId ? settings.seatTiersOf(tenant, userId) : null])
  return ladderFrom({ settings: s, gateway, service, seatTiers })
}
// is raising turned on in this company at all (asked on every agent turn: kept a few seconds)
const onAt = new Map()
export async function raiseOn(tenant) {
  if (!secretReady()) return null
  const hit = onAt.get(tenant)
  if (hit && Date.now() - hit.at < 5000) return hit.value
  const value = await ladderFor(tenant, null).then((l) => (l.on ? l : null)).catch(() => null)
  onAt.set(tenant, { at: Date.now(), value })
  return value
}
export const forgetOn = (tenant) => { onAt.delete(tenant) }

// ---------- the administrator's screen ----------
export async function adminView(s) {
  const [gateway, service] = await Promise.all([gatewayModels(), serviceModels().catch(() => null)])
  const l = ladderFrom({ settings: s, gateway, service })
  return {
    models: gateway ? [...gateway].map(([id, m]) => ({ id, provider: m.provider, price: m.price,
      ...(service?.on ? { agent: service.allowed.includes(id) || id === service.current } : {}) })).sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity) || a.id.localeCompare(b.id)) : null,
    lacks: l.lacks, current: service?.current || null, raiseOn: l.on,
    // (the first proposal, for a company that never chose: this install's fast, usual and front models, once each)
    suggest: [...new Set([service?.current, config.llm.fastModel, config.llm.model].filter(Boolean))].filter((m) => !gateway || gateway.has(m)),
  }
}

// Before settings are kept: a rung's model must be one the gateway gives, and with raising turned on each rung's model answers one real
// request through the agent, using a tool (probe). A mark (tested) stays while the model stays. → the steps to keep; throws 400 with every
// rung that did not pass.
export async function verifySteps(s, before, { probe }) {
  const on = s.steps.filter((x) => x.on && x.model)
  const gateway = s.enabled || s.raise.enabled ? await gatewayModels({ fresh: true }) : null
  const bad = (m) => Object.assign(new Error(m), { status: 400 })
  const gone = gateway ? on.filter((x) => !gateway.has(x.model)) : []
  if (gone.length) throw bad(`${gone.map((x) => x.name).join(' · ')}의 모델이 게이트웨이 목록에 없어요.`)
  const was = new Map((before?.steps || []).filter((x) => x.tested && x.model).map((x) => [x.model, x.tested]))
  if (!s.raise.enabled) return s.steps.map((x) => ({ ...x, ...(was.has(x.model) ? { tested: was.get(x.model) } : {}) }))
  const service = await serviceModels({ fresh: true })
  const { lacks } = ladderFrom({ settings: s, gateway, service })
  if (lacks.length) throw bad(LACKS[lacks[0]](service?.current))
  const tried = await Promise.all(on.map(async (x) => (was.has(x.model) ? { key: x.key, at: was.get(x.model) } : probe(x.model).then((r) => ({ key: x.key, name: x.name, at: r.ok ? new Date().toISOString() : null, why: r.why }),
    (e) => ({ key: x.key, name: x.name, at: null, why: String(e.message).slice(0, 120) })))))
  const failed = tried.filter((t) => !t.at)
  if (failed.length) throw bad(`써 보기에 실패했어요 — ${failed.map((t) => `${t.name}: ${t.why || '도구를 부르지 못했어요'}`).join(' / ')}`)
  return s.steps.map((x) => { const t = tried.find((y) => y.key === x.key); return t ? { ...x, tested: t.at } : x })
}
export const LACKS = {
  secret: () => '서버에 등급 표의 비밀(PRO_AGENT_MODEL_SECRET)이 없어요. 운영 담당자에게 알려 주세요.',
  service: () => '에이전트 서비스가 아직 모델 고르기를 받지 않아요. 에이전트 서비스를 새 판으로 바꾸고 허용할 모델을 정해야 해요.',
  start: (m) => `에이전트가 평소 쓰는 모델${m ? `(${m})` : ''}이 등급에 없어요. 그 모델을 넣어 주세요.`,
  rungs: () => '에이전트가 평소 쓰는 모델보다 높은 등급이 하나는 있어야 해요. 에이전트 서비스가 허용한 모델인지 확인해 주세요.',
}
