// --dry 의 대본 모델: 물은 말을 보고 정답이 되는 조회 계획(D14)을 스스로 낸다. 돈이 들지 않고, 계획을 세운 뒤의 길(검사 · 견주기 · 셈 · 답)이 맞는지 본다.
// 저장 방식에 닿는 이름은 모두 여기에만 있다. 「건」 · 「단계」의 칸 이름(COL)과 답의 겉모양(said)은 lib/sor/origin.js · ask.js 의 것과 같아야 한다.
const COL = { process: 'process', state: 'state', step: 'step', stayed: 'stayed_days' }, OPEN = 'open', DONE = 'done', NOW = 'now'
const said = (x) => JSON.stringify(x.say ? { say: x.say } : x.plan.read ? x.plan : { plan: x.plan })

// 질문의 번호 → 계획. 글을 읽어야 하는 것은 무엇을 읽어 정할지(read)와 그 값을 쓰는 계획을 함께 낸다
export function plansOf(defs) {
  const at = (flow, step, key) => ({ column: `@def/${defs[flow]}/${step}/${key}` }), of = (flow) => ({ column: COL.process, op: 'is', value: `@def/${defs[flow]}` }), count = [{ op: 'count' }]
  const amount = at('repair', 'quote', 'amount'), asked = at('buy', 'request', 'amount'), krw = { ...at('buy', 'request', 'currency'), op: 'is', value: 'KRW' }, sum = (x) => [{ op: 'sum', ...x }], calc = (op, xs, more = {}) => ({ calc: { op, of: xs, ...more } })
  const now = { column: COL.state, op: 'is', value: NOW }, done = { column: COL.state, op: 'is', value: DONE }, open = { column: COL.state, op: 'is', value: OPEN }, name = [{ column: 'name' }]
  const need = `@def/${defs.need}/receive/need`, why = `@def/${defs.buy}/request/why`, yes = [{ column: 'read', op: 'is', value: true }], is = (name, from) => ({ name, kind: 'checkbox', rule: `${name}이면 예`, from: [from] })
  const reading = (flow, read, more) => ({ read, plan: { table: 'cases', where: [of(flow), ...(read.kind === 'checkbox' ? yes : [])], ...more } })
  return {
    'text-1': reading('need', is('보안에 관한 요구', need), { measures: count }),
    'text-2': reading('need', { name: '요구의 종류', kind: 'choice', choices: ['보안', '속도', '화면', '그 밖'], rule: '무엇에 관한 요구인지', from: [need] }, { measures: count, group: [{ column: 'read' }] }),
    'text-3': reading('need', is('다른 시스템과 잇는 요구', need), { measures: count }),
    'text-4': reading('buy', is('망가져서 새로 삼', why), { measures: count }),
    'list-4': reading('need', is('보안에 관한 요구', need), { list: name }),
    'trap-4': reading('need', is('화면에 관한 요구', need), { measures: count }),
    'state-1': { table: 'steps', measures: count, where: [of('repair'), now], group: [{ column: COL.step }] },
    'state-2': { table: 'steps', measures: count, where: [of('need'), now], group: [{ column: COL.step }] },
    'state-3': { table: 'cases', measures: count, where: [of('buy'), done] },
    'state-4': { table: 'cases', measures: count, group: [{ column: COL.process }] },
    'field-1': { table: 'cases', measures: sum(amount), where: [of('repair')] },
    'field-2': { table: 'cases', measures: sum(asked), where: [of('buy')], group: [at('buy', 'request', 'currency')] },
    'field-3': { table: 'cases', measures: sum(asked), where: [of('buy'), krw, { ...at('buy', 'request', 'asked_on'), op: 'this_month' }] },
    'field-4': { table: 'cases', measures: count, where: [of('need')], group: [at('need', 'settle', 'result')] },
    'calc-1': { table: 'cases', measures: count, where: [of('buy'), krw], group: [{ calc: { op: 'band', of: asked, edges: [100_000, 1_000_000] } }] },
    'calc-2': { table: 'cases', measures: [{ op: 'avg', ...calc('days', [at('repair', 'report', 'received'), at('repair', 'fix', 'done_at')]) }], where: [of('repair')] },
    'calc-3': { table: 'cases', measures: count, where: [of('repair'), { ...calc('compare', [at('repair', 'fix', 'done_at'), at('repair', 'report', 'due')], { is: 'gt' }), op: 'is', value: true }] },
    'calc-4': { table: 'cases', measures: sum(calc('first', [at('buy', 'approve', 'approved'), asked])), where: [of('buy'), krw] },
    'list-1': { table: 'steps', list: [{ column: 'name' }, { column: COL.step }], where: [now, { column: COL.stayed, op: 'gt', value: 10 }] },
    'list-2': { table: 'cases', list: [...name, amount], where: [of('repair'), { ...amount, op: 'gt', value: 5_000_000 }] },
    'list-3': { table: 'cases', list: name, where: [of('need')] },
    'scope-1': { table: 'cases', measures: count, where: [open] },
    'scope-2': { table: 'steps', measures: count, where: [now, { column: COL.step, op: 'is', value: `@def/${defs.buy}/approve` }] },
    'scope-3': { table: 'cases', measures: sum(asked) }, 'scope-4': { table: 'cases', measures: sum(amount) },
    'trap-1': { table: 'cases', measures: count, where: [of('repair')] },
    'trap-2': { table: 'cases', measures: sum(amount), where: [of('repair')] },
  }
}
const textOf = (c) => (typeof c === 'string' ? c : (c || []).map((p) => p.text || '').join(''))
// asking(): 지금 묻는 질문(같은 글이 두 범위에 있어도 가른다) · plans: 위의 것 · before: 지금의 채팅을 잴 때는 처리 방법 판단에 「에이전트에게 맡김」이라고 답한다
export function script({ asking, plans, facts = [], before = false }) {
  // 글을 읽는 호출: 지어낸 사실에서 같은 글을 찾아 그 답을 준다(모델의 판단을 재지 않는다. 줄 서기 · 읽기 · 셈이 도는지 본다)
  const KIND = { security: '보안', speed: '속도', screen: '화면' }, WANT = { 'text-1': 'security', 'text-3': 'link', 'list-4': 'security', 'trap-4': 'screen' }
  const judged = (q, x) => ({ cases: x.cases.map((c) => {
    const t = c.texts.map((y) => y.text).join('\n'), f = facts.find((y) => [y.values.receive?.need, y.values.request?.why].some((s) => s && t.includes(s)))
    return { n: c.n, at: c.texts[0]?.at, value: !f ? null : q.id === 'text-2' ? KIND[f.kind] || '그 밖' : q.id === 'text-4' ? !!f.broken : f.kind === WANT[q.id] }
  }) })
  const reply = (b) => {
    if (b.logprobs) return { content: 'B' }
    if (before) return { content: b.response_format ? JSON.stringify({ answer: '대본의 답이에요.' }) : 'DELEGATE' }
    const q = asking(); let x = null; try { x = JSON.parse(textOf(b.messages.at(-1)?.content)) } catch { /* 글로 된 물음 */ }
    if (q && x?.cases) return { content: JSON.stringify(judged(q, x)) }
    if (!q || !textOf(b.messages.at(-1)?.content).includes(q.text)) return { content: '{}' }
    return { content: said(plans[q.id] ? { plan: plans[q.id] } : { say: '회사의 건과 자료로는 답할 수 없어요.' }) }
  }
  return (b, res) => {
    const m = { role: 'assistant', ...reply(b) }, usage = { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }, first = b.logprobs ? { logprobs: { content: [{ token: m.content, logprob: -0.05, top_logprobs: [{ token: m.content, logprob: -0.05 }] }] } } : {}
    if (!b.stream) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ id: 'dry', object: 'chat.completion', model: b.model, choices: [{ index: 0, message: m, finish_reason: 'stop', ...first }], usage })) }
    res.writeHead(200, { 'Content-Type': 'text/event-stream' })
    for (const [delta, end] of [[{ role: 'assistant', content: m.content }, null], [{}, 'stop']]) res.write(`data: ${JSON.stringify({ id: 'dry', object: 'chat.completion.chunk', model: b.model, choices: [{ index: 0, delta, finish_reason: end }] })}\n\n`)
    res.end('data: [DONE]\n\n')
  }
}
