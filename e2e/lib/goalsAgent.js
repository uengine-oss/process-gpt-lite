// A stand-in for the agent service (deepagents) for the goals screens: it does what the skill asks of an agent (skills/project-goals/prompts/agent.md) through Lite's own
// tools at /mcp/folders, signed in as the person, in that work's own conversation — so everything but the thinking is the real way (server lib/projectGoalAgent.js). What it
// "thinks" is the test's: { quotes, first, frame, line, before }. In Korean and in English alike: it goes by the tools and the numbers, not by the words around them.
//   quotes: words that stand in the material — noted wherever a piece holds them (or { quote, kind, text, starts, due … }: noted as that) · sort(list): what of goals_sort is not the plain one
//   first(text) · frame(text) · line(row, text): the answer of a step, from what the tools gave for it (null of line: this row does not come)
//   before(step, row, text): step open (the turn begins) · read (row: the piece) · first · frame · row — waited for before it goes on; throw there: the model failed (told as the service tells it)
//   other(body): what it says in any other conversation
import http from 'node:http'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { SERVER } from './localStack.js'

const need = createRequire(path.join(SERVER, 'package.json')), open = (m) => import(pathToFileURL(need.resolve(m)).href)
const uniq = (x) => [...new Set(x)], ids = (text, re) => uniq([...text.matchAll(re)].map((m) => m[1]))
// the number the words stand under in a text of numbered parts (the last place they stand in: a digest tells its findings first, their number after them, and the words
// themselves under their numbers at its end)
export const refOf = (text, words) => { const at = text.lastIndexOf(words); return at < 0 ? '' : [...text.slice(0, at).matchAll(/\[(plan|card|mail|c\d+\.\d+|[mtf]\d+)\b/g)].at(-1)?.[1] || '' }
const pinned = (x, text) => (Array.isArray(x) ? x.map((y) => pinned(y, text)) : x && typeof x === 'object' ? { ...Object.fromEntries(Object.entries(x).map(([k, v]) => [k, pinned(v, text)])), ...(x.quote ? { from: refOf(text, x.quote) || x.from || '' } : {}) } : x)

// one row of a whole draft ({ wires: { <key>: { about, levels: [[check]] } }, evidence }) as goals_row takes it
export const rowIn = (whole, row) => (whole.wires[row] ? { levels: whole.wires[row].levels.map((checks, i) => ({ level: i + 1, about: '', checks: checks.map((c) => ({ text: c.text ?? c, milestone: c.milestone || '', initiative: '', ref: '' })) })),
  evidence: (whole.evidence || []).filter((e) => e.wire === row).map(({ wire: _, ...e }) => e) } : null)

export async function startGoalsAgent({ tools, quotes, first, frame, line, sort = null, before = async () => {}, other = () => 'OK', log = [] }) {
  const { Client } = await open('@modelcontextprotocol/sdk/client/index.js'), { StreamableHTTPClientTransport } = await open('@modelcontextprotocol/sdk/client/streamableHttp.js')
  const running = new Map()   // conversation → its controller
  async function work(b, signal) {
    const run = /\(run\): (\S+)/.exec(b.message)[1], kind = /\(kind\): (\S+)/.exec(b.message)?.[1], again = running.get(b.conversation_id).turns > 1
    const client = new Client({ name: 'goals-e2e', version: '1' })
    await client.connect(new StreamableHTTPClientTransport(new URL(tools()), { requestInit: { headers: { Authorization: `Bearer ${b.user_jwt}`, 'X-Conversation-Id': b.conversation_id } } }))
    const tool = async (name, args = {}) => {
      if (signal.aborted) throw new Error('stopped')
      const r = await client.callTool({ name, arguments: { run, ...args } }), out = r.content[0].text
      log.push({ name, args, error: !!r.isError })
      if (r.isError) throw new Error(out)
      return out
    }
    const whole = async (name, args) => { let s = ''; for (let page = 1, n = 1; page <= n; page++) { const t = await tool(name, { ...args, page }), m = /^\[\D*(\d+)\D+(\d+)\D*\]\n/.exec(t); if (m && page === 1) n = Number(m[2]); s += m ? t.slice(m[0].length) : t } return s }
    // (told what is wrong with it: the same again — it is taken then for what stands)
    const hand = async (name, args) => { const r = await tool(name, args); return /^\{"again":true/.test(r) ? tool(name, args) : r }
    try {
      await before('open')
      const now = await whole('goals_open'), step = /(?:지금 할 것|now): (\w*)/.exec(now)?.[1]
      if (step === 'read') {
        await Promise.all(ids(now, /^- (r\d+) · /gm).map(async (piece) => {
          const text = await tool('goals_read', { piece })
          await before('read', piece, text)
          const found = quotes().map((w) => (typeof w === 'string' ? { quote: w } : w)).filter((w) => text.includes(w.quote)).map((w) => ({ kind: 'aim', text: w.quote, about: '', lead: '', starts: '', due: '', when: '', from: refOf(text, w.quote), ...w }))
          await tool('goals_note', { piece, found })
        }))
        const list = await whole('goals_step', { step: 'sort' }), c = ids(list, /^(c\d+\.\d+) · /gm)
        await hand('goals_sort', { purpose: { text: c.length ? quotes().find((w) => list.includes(w)) : '', refs: c.slice(0, 1) }, initiatives: [], prepare: [], steps: [], keep: c, drop: [], skip: [], more: false, ...sort?.(list) })
      }
      if (kind === 'reread') return
      if (kind === 'start') {
        const text = await whole('goals_step', { step: 'first' })
        await before('first')
        return void await hand('goals_first', pinned(first(text), text))
      }
      if (step !== 'rows') {
        const text = await whole('goals_step', { step: 'frame' })
        await before('frame')
        const { custom, wires, evidence: _, ...f } = frame(text)
        f.targets = (f.targets || []).map((t) => ({ milestone: t.milestone, levels: Array.isArray(t.levels) ? t.levels : Object.entries(t.levels).map(([wire, level]) => ({ wire, level })) }))
        await hand('goals_frame', pinned({ stakeholders: [], steps: [], ...f, custom: custom || { title: '', view: 'customer', about: '', levels: [], sources: [] }, wires: Object.entries(wires).map(([wire, w]) => ({ wire, about: w.about || wire, sources: w.sources || [] })) }, text))
      }
      const rows = (/: ([^:\n]*)$/.exec((await whole('goals_step', { step: 'rows' })).trimEnd())?.[1] || '').split(', ').filter((r) => /^\w+$/.test(r))
      await Promise.all(rows.map(async (row) => {
        const text = await whole('goals_step', { step: 'rows', row })
        if (!again) await before('row', row, text)
        const x = line(row, text)
        if (x) await hand('goals_row', { row, ...pinned({ evidence: [], ...x }, text) })
      }))
    } finally { await client.close().catch(() => {}) }
  }
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => { raw += d }).on('end', async () => {
      const b = (() => { try { return JSON.parse(raw) } catch { return {} } })(), json = (x) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)) }
      if (req.url === '/mcp/common') return json({ servers: ['pgpt-folders'], capabilities: ['allowed_tool_servers', 'allowed_tools'], max_list_names: 50 })
      if (req.url.startsWith('/chat/stop')) { const r = running.get(b.conversation_id); r?.ac.abort(); return json({ stopped: !!r }) }
      if (!req.url.startsWith('/chat/stream')) return json([])
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const send = (x) => res.write(`data: ${JSON.stringify(x)}\n\n`)
      if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
      if (!/\(run\): \S/.test(b.message || '')) { await new Promise((ok) => { setTimeout(ok, 200) }); send({ type: 'done', content: other(b) }); return res.end() }
      const ac = new AbortController(), was = running.get(b.conversation_id)
      running.set(b.conversation_id, { ac, turns: (was?.turns || 0) + 1 })
      res.on('close', () => ac.abort())
      try { await work(b, ac.signal); send({ type: 'done', content: '끝' }) } catch (e) { if (!ac.signal.aborted) send({ type: 'error', message: String(e.message).slice(0, 200) }) }
      res.end()
    })
  })
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok) })
  return { url: `http://127.0.0.1:${server.address().port}`, server, log }
}
