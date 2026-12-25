// What the agenda's judgments share (출장 준비 — lib/agenda/trip.js, 길 안내 — lib/agenda/place.js, spec openspec/specs/agenda-reminders ·
// openspec/specs/context-app-links):
//   weighOptions — a weight for every option: the first token's odds (lib/decide.js oddsOf, at most 8 s), else the model weighs every option
//                  in JSON (lib/judge.js judge {all}) → {p, by: 'logprob' | 'llm' | …, model} (p rounded, every option there) or null when
//                  nothing could be read. The server's rules act on p; no word is read here.
//   limiter      — a few judgments at a time in one server process (run(fn, max)), the ones started in the background tracked (track(job)) so a
//                  test can wait for them (idle())
import { oddsOf } from '../decide.js'
import { judge } from '../judge.js'

const r3 = (x) => Math.round(Number(x) * 1000) / 1000
const roundAll = (p, options) => Object.fromEntries(options.map((o) => [o.key, r3(Math.max(0, Number(p?.[o.key]) || 0))]))

// tag: what the warning says it was (「trip」 · 「place」); oddsMs: how long the first token may take (≤ 8 s), timeoutMs: the JSON answer
export async function weighOptions({ state, question, options, timeoutMs = 12000, oddsMs = 8000, odds = oddsOf, weigh = judge, tag = 'judge' }) {
  const fromOdds = await odds(state, question, options, { timeoutMs: Math.min(oddsMs, 8000) }).catch(() => null)
  if (fromOdds?.probabilities) return { p: roundAll(fromOdds.probabilities, options), by: 'logprob', model: fromOdds.model || null }
  try {
    const j = await weigh({ state, question, options, all: true, timeoutMs })
    if (j?.probabilities) return { p: roundAll(j.probabilities, options), by: j.via || 'llm', model: j.model || null }
  } catch (e) { console.warn(`[agenda] ${tag}`, String(e.message).slice(0, 120)) }
  return null
}

export function limiter() {
  const inflight = new Set()
  const waiters = []
  let running = 0
  return {
    async run(fn, max) {
      const n = Math.max(1, Number(max) || 1)
      while (running >= n) await new Promise((r) => waiters.push(r))
      running++
      try { return await fn() } finally { running--; waiters.shift()?.() }
    },
    track(job) { inflight.add(job); job.finally(() => inflight.delete(job)); return job },
    async idle() { while (inflight.size) await Promise.allSettled([...inflight]) },
    get busy() { return running },
  }
}
