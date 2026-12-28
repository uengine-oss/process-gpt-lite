// No model at all: an OpenAI-shaped address on this machine that answers with made-up words of a usual length, in the parts it is asked for. For counting — how
// many calls a draft makes and how much is sent with each — without spending anything.
import http from 'node:http'
import { partOf } from '../../test/fixtures/goalsModel.mjs'
import { readAnswer, mergeAnswer, placesOf, plannedLine, PICTURE_TEXT } from './fakeReader.mjs'

const KEYS = ['opportunity', 'stakeholders', 'requirements', 'result', 'work', 'team', 'way'], KPI = { name: '', unit: '', base: null, target: null, now: null, direction: 'up' }
export function startFakeModel({ log = [] } = {}) {
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => { raw += d }).on('end', () => {
      const b = JSON.parse(raw), said = b.messages.at(-1).content, user = typeof said === 'string' ? said : said.map((p) => p.text || '').join('\n'), shape = b.response_format?.json_schema
      // (the material a line is given: the newest numbers the frame was shown, as many as it may name)
      const seen = [...user.matchAll(/^\[([mft]\d+)\b/gm)].map((m) => m[1]).slice(-8)
      const check = '구매팀장과 영업팀이 부품 세 가지의 견적 기준을 함께 정하고 적어 두었어요'
      const whole = { found: true, goals: ['하루 안에 견적을 회신한다', '단가 오류를 줄인다', '영업팀이 직접 고쳐 내보낸다'].map((title, i) => ({ id: `g${i + 1}`, title, wire: 'result', milestone: '', kpi: KPI, from: '', quote: '' })),
        wires: Object.fromEntries(KEYS.map((k) => [k, { about: '이 프로젝트에서 이 줄이 뜻하는 것을 적은 한 문장이에요', sources: seen, levels: Array.from({ length: 6 }, () => [check, check, check]) }])),
        custom: { title: '결정권자의 만족', view: 'customer', about: '결정하는 사람이 만족하는지', sources: seen, levels: ['들음', '써 봄', '권함'].map((name) => ({ name, checks: [check, check] })) }, stakeholders: [{ role: '구매팀장', wants: '빠른 회신', key: true }], targets: [], evidence: [] }
      // (words that are really there: a goal without them is not taken)
      const at = user.match(/^\[(m\d+)\b[^\]]*\]\s*(.+)$/m), m1 = { from: at?.[1] || '', quote: (at?.[2] || '').slice(-14).trim() }
      const first = { purpose: { text: '고객을 기다리게 하지 않는다', ...m1, question: '' }, goals: whole.goals.map((g) => ({ title: g.title, ...m1, success: { text: '', from: '', quote: '', question: '무엇을 보면 알 수 있나요?' }, kpi: KPI })), asks: [{ id: 'success', answer: '', from: '', quote: '', question: '무엇을 보면 알 수 있나요?', hint: '' }] }
      const label = shape?.name.replace('goals_', ''), part = () => partOf(whole, shape.name, shape.schema)
      const x = !shape ? null : label === 'read' ? readAnswer(user) : label === 'merge' ? mergeAnswer(user) : label === 'judge' ? { ends: 'result' } : label.startsWith('start') ? first
        : label.startsWith('frame') && shape.schema.properties.steps ? { ...part(), steps: placesOf(shape.schema) } : label.startsWith('wire_') ? plannedLine(user, shape.schema, part()) : part()
      const content = shape ? JSON.stringify(x) : typeof said === 'string' ? JSON.stringify(first) : PICTURE_TEXT, inChars = b.messages.slice(0, -1).reduce((n, m) => n + m.content.length, 0) + user.length
      log.push({ name: shape?.name || (typeof said === 'string' ? undefined : 'picture'), ms: 0, inChars, outChars: content.length, maxTokens: b.max_tokens })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok) => { server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}/v1`, log, stop: () => server.close() })) })
}
