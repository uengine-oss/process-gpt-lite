// The deep agent's own model, played: an OpenAI-shaped chat/completions address that answers each request of the agent service with the next tool call, and is given the tool's
// answer in the request after it. The work itself is fakeAgent.mjs's; as the skill says (prompts/agent.md), many pieces are handed in bundles to other agents with the service's own
// task tool. So the whole way — the service, its tool server, its sub-agents, the tools, the job — is run without spending anything (read.mjs --model fake --deepagents …).
import http from 'node:http'
import { fakeAgent } from './fakeAgent.mjs'
import { readSchema } from '../../lib/projectRead.js'

const BUNDLE = 3, words = (m) => (typeof m?.content === 'string' ? m.content : (m?.content || []).map((p) => p.text || '').join('\n'))
export function startAgentModel(call) {
  const works = new Map(), count = { requests: 0, handed: 0 }   // (works: by the key in the request — each is one agent's one turn)
  let n = 0
  // what one agent does: use([[name, args]…]) — the tool calls of one answer → the tools' words
  async function script(message, use) {
    const run = /\(run\): (\S+)/.exec(message)[1], one = async (name, args) => (await use([[name, { run, ...args }]]))[0], mine = /^조각: (.*)$/m.exec(message)?.[1].split(', '), row = /^줄: (.*)$/m.exec(message)?.[1]
    if (mine) {
      const [, ...texts] = await use([['goals_step', { run, step: 'read' }], ...mine.map((piece) => ['goals_read', { run, piece }])])
      const found = await Promise.all(texts.map((text) => call('', `자료: ${text}\n\n답의 꼴: 도구의 칸`, { schema: { name: 'goals_read', schema: readSchema() } })))
      await use(mine.map((piece, i) => ['goals_note', { run, piece, found: found[i].found }]))
      return
    }
    const open = message, todo = /지금 할 것: read/.test(open) && !/^## 조각 /m.test(open) ? [...open.matchAll(/^- (r\d+) · (.*)$/gm)].filter((m) => !m[2].includes('· 읽음(')).map((m) => m[1]) : []
    const handed = todo.length > 0
    if (handed) {
      const bundles = []
      while (todo.length) bundles.push(todo.splice(0, BUNDLE))
      count.handed += bundles.length
      await use(bundles.map((b, i) => ['task', { subagent_type: 'general-purpose', description: `(run): ${run}\n조각: ${b.join(', ')}\n묶음 ${i + 1}` }]))
    }
    const handRows = row ? null : async (rows) => { count.handed += rows.length; await use(rows.map((r) => ['task', { subagent_type: 'general-purpose', description: `(run): ${run}\n줄: ${r}` }])) }
    await fakeAgent(call, { row, handRows, via: async (name, args) => { const [text] = await use([[name, args]]); return { content: [{ text }], isError: /^(Error|오류)/.test(text) } }, parallel: 1 }).turn({ message: !handed ? message : message.slice(0, message.indexOf('프로젝트 이름: ')), signal: new AbortController().signal, onEvent: () => {} })
  }
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => { raw += d }).on('end', async () => {
      const b = JSON.parse(raw), said = b.messages.filter((m) => m.role === 'user').map(words), message = said.at(-1) || ''
      count.requests += 1
      let say = { content: '제목' }
      if (/\(run\): \S/.test(message) && b.tools?.length) {
        const key = `${said.length}:${message}`, first = !works.has(key), w = works.get(key) || {}
        if (first) {
          works.set(key, w)
          const next = () => { w.said = new Promise((ok) => { w.say = ok }) }
          next()
          // (what is asked for together goes out in one answer)
          let asked = []
          const flush = () => {
            if (w.wait || !asked.length) return
            const now = asked, all = now.flatMap((a) => a.calls)
            asked = []
            w.wait = { calls: all, ok: (texts) => { next(); for (const a of now) a.ok(a.calls.map((c) => texts[all.indexOf(c)])); if (asked.length) setTimeout(flush, 30) } }
            w.say({ tool_calls: all.map((c, index) => ({ index, ...c })) })
          }
          script(message, (calls) => new Promise((ok) => {
            asked.push({ ok, calls: calls.map(([name, args]) => ({ id: `call_${++n}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) })
            setTimeout(flush, 30)
          })).then(() => w.say({ content: '끝' }), (e) => w.say({ content: `오류 ${e.message}` }))
        }
        const got = new Map(b.messages.filter((m) => m.role === 'tool').map((m) => [m.tool_call_id, words(m)]))
        if (w.wait?.calls.every((c) => got.has(c.id))) { const { calls, ok } = w.wait; w.wait = null; ok(calls.map((c) => got.get(c.id))) }
        say = await w.said
      }
      const base = { id: 'x', created: 1, model: b.model }, finish_reason = say.tool_calls ? 'tool_calls' : 'stop', usage = { prompt_tokens: Math.round(raw.length / 3), completion_tokens: 20, total_tokens: 0 }
      if (!b.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ...base, object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: null, ...say }, finish_reason }], usage })) }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      for (const x of [{ choices: [{ index: 0, delta: { role: 'assistant', content: null, ...say }, finish_reason: null }] }, { choices: [{ index: 0, delta: {}, finish_reason }] }, { choices: [], usage }]) res.write(`data: ${JSON.stringify({ ...base, object: 'chat.completion.chunk', ...x })}\n\n`)
      res.end('data: [DONE]\n\n')
    })
  })
  return new Promise((ok) => { server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}/v1`, count, stop: () => server.close() })) })
}
