// 내 방식 평가의 사례 하나 — 운영과 같은 문: 라우터(lib/agent.js routeTurn — 프로젝트 원칙 · 내 방식을 자료 메시지로)와 앞단 계획
// (lib/turnPlan.js frontPlan — 같은 자료). 고른 것:
//   라우터 — browser_task 의 skill(그 방식의 브라우저 스킬), 다른 도구, DELEGATE
//   앞단 계획 — 계획(이해한 것 · 단계)이 그 방식의 이름을 말하는가(평가에서만 보는 글자 확인 — 제품 코드는 글자를 읽지 않는다)
// arm: 'after' — 이 change 의 문(내 방식 자료를 준다) · 'before' — 이 change 전의 문(내 방식 자료 없음, 나머지는 같음)
// want: 그 방식의 스킬 이름(그 스킬로 골라야 함) · 'none'(어느 방식의 스킬도 고르지 않아야 함 — DELEGATE · 다른 도구는 괜찮음)
const user = { id: '00000000-0000-4000-8000-000000000003', email: 'eval@example.test' }
const LABEL = { notebooklm: /notebook\s*lm|노트북\s*(lm|엘엠)/i, 'youtube-studio': /youtube|유튜브/i }

export async function runCase(c, data, { routeTurn, frontPlan, waysNote, now, arm = 'after', front = false }) {
  const before = (c.before && data.before[c.before]) || []
  const plan = data.plans[c.plan] || ''
  const ways = arm === 'after' ? waysNote({ ways: data.ways[c.ways] || [] }, { lang: /[가-힣]/.test(c.said) ? 'ko' : 'en' }) : ''
  const hist = [...before, { role: 'user', content: c.said }]
  const t0 = Date.now()
  const r = await routeTurn({ user, session: { access_token: '' }, hist, now, plan, ways, inProject: true }).catch((e) => ({ error: e.message }))
  const ms = Date.now() - t0
  const call = r && !r.error ? r.call : null
  let args = {}
  try { args = call ? JSON.parse(call.function.arguments || '{}') : {} } catch { args = {} }
  const skills = (data.ways[c.ways] || []).map((w) => w.skill)
  const picked = call?.function?.name === 'browser_task' && skills.includes(String(args.skill || '')) ? String(args.skill) : null
  const raw = r?.error ? `error: ${String(r.error).slice(0, 60)}` : r === null ? 'fallback' : call ? `${call.function.name}${args.skill ? `:${args.skill}` : ''}` : 'DELEGATE'
  const ok = c.want === 'none' ? !picked : picked === c.want
  let p = null
  if (front) {
    const fp = await frontPlan({ text: c.said, hist: before.map((m) => ({ role: m.role, text: m.content })), project: true, note: plan, ways }).catch(() => null)
    const words = fp ? [fp.understood, ...fp.steps.map((s) => s.text)].join(' · ') : ''
    const named = Object.entries(LABEL).filter(([k]) => skills.includes(k)).filter(([, re]) => re.test(words)).map(([k]) => k)
    p = { named, ok: c.want === 'none' ? !named.length : named.includes(c.want), steps: words.slice(0, 160) }
  }
  return { id: c.id, want: c.want, arm, ok, got: picked || raw, ms, front: p,
    line: `${ok ? '✓' : '✗'} ${c.id} [${arm}] want=${c.want} router=${raw}${p ? ` · plan ${p.ok ? '✓' : '✗'}(${p.named.join(',') || '-'})` : ''} ${ms}ms · ${c.said.slice(0, 40)}` }
}

// → {after, before, text}
export function summarize(rows) {
  const by = (arm) => {
    const rs = rows.filter((r) => r.arm === arm)
    const pos = rs.filter((r) => r.want !== 'none'), neg = rs.filter((r) => r.want === 'none')
    const fr = rs.filter((r) => r.front)
    return { n: rs.length, posOk: pos.filter((r) => r.ok).length, pos: pos.length, negOk: neg.filter((r) => r.ok).length, neg: neg.length,
      wrong: neg.filter((r) => !r.ok).map((r) => r.id), frontOk: fr.filter((r) => r.front.ok).length, front: fr.length }
  }
  const a = by('after'), b = by('before')
  const pct = (x, n) => (n ? `${Math.round((100 * x) / n)}%` : '-')
  const line = (name, s) => `${name}: 방식으로 고름 ${s.posOk}/${s.pos}(${pct(s.posOk, s.pos)}) · 고르지 않아야 할 때 고르지 않음 ${s.negOk}/${s.neg}(${pct(s.negOk, s.neg)})${s.wrong.length ? ` — 잘못 고름 ${[...new Set(s.wrong)].join(', ')}` : ''}${s.front ? ` · 앞단 계획이 그 방식을 말함 ${s.frontOk}/${s.front}` : ''}`
  return { after: a, before: b, text: [line('이 change(내 방식 자료)', a), b.n ? line('baseline(이 change 전)', b) : ''].filter(Boolean).join('\n') }
}
