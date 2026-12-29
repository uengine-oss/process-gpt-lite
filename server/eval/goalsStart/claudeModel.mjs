// The model for the measurement: an OpenAI-shaped address on this machine whose answers come from the `claude` command line this person is signed
// in to (no key is read or needed). Each call is logged: how long, how many tokens. The command
// takes no token limit and no JSON schema: an answer that used more than the call's max_tokens (its thinking counted) is given back as cut off, and the shape is
// the one written in the text. The time holds the command's own start (startMs ≈ 1–2 s).
// usd: the most all its calls may cost together — a call that could go past it is refused (EACH: what one is taken to cost while it runs)
// · replay: { <the schema's name>: the answer }, given back instead of asking, so that two runs differ only in what is being compared.
import http from 'node:http'
import { spawn } from 'node:child_process'
import os from 'node:os'

const EACH = 0.1
export function startClaudeModel({ model = 'sonnet', effort = '', log = [], usd = Infinity, replay = {} } = {}) {
  let running = 0
  const server = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (d) => { raw += d }).on('end', () => {
      const b = JSON.parse(raw || '{}'), t0 = Date.now()
      const text = (m) => (typeof m.content === 'string' ? m.content : (m.content || []).map((p) => p.text || '').join('\n'))
      const system = b.messages.filter((m) => m.role === 'system').map(text).join('\n\n'), user = b.messages.filter((m) => m.role !== 'system').map(text).join('\n\n')
      const name = b.response_format?.json_schema?.name, asked = { name, at: new Date(t0).toISOString(), maxTokens: b.max_tokens, temperature: b.temperature, system, user }
      const send = (code, x) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)) }
      if (replay[name]) { log.push({ ...asked, ms: 0, inChars: 0, replayed: true, answer: replay[name] }); return send(200, { choices: [{ message: { role: 'assistant', content: replay[name] }, finish_reason: 'stop' }] }) }
      if (log.reduce((a, c) => a + (c.usd || 0), 0) + (running + 1) * EACH > usd) { log.push({ ...asked, ms: 0, inChars: 0, refused: true }); return send(500, { error: { message: 'the measurement reached its limit' } }) }
      running += 1
      const { ANTHROPIC_API_KEY: _k, ...env } = process.env
      const p = spawn('claude', ['-p', '--model', model, ...(effort ? ['--effort', effort] : []), '--tools', '', '--system-prompt', system, '--setting-sources', '', '--strict-mcp-config', '--no-session-persistence', '--max-budget-usd', '0.5', '--output-format', 'json'], { cwd: os.tmpdir(), env })
      let out = '', over = false
      p.stdout.on('data', (d) => { out += d })
      res.on('close', () => { if (!res.writableEnded) { over = true; log.push({ ...asked, ms: Date.now() - t0, cut: true, inChars: system.length + user.length }); p.kill() } })
      p.on('close', () => {
        running -= 1
        if (over) return
        let j = null
        try { j = JSON.parse(out) } catch { /* said below */ }
        if (Array.isArray(j)) j = j.find((x) => x.type === 'result')
        const u = j?.usage || {}
        const cut = (u.output_tokens || 0) > (b.max_tokens || Infinity)
        log.push({ ...asked, answer: j?.result, ms: Date.now() - t0, apiMs: j?.duration_api_ms, inChars: system.length + user.length, in: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0), out: u.output_tokens, usd: j?.total_cost_usd, over: cut, model: Object.keys(j?.modelUsage || {}).join('+') })
        if (!j || j.is_error) return send(500, { error: { message: String(j?.result || 'claude did not answer').slice(0, 200) } })
        send(200, { choices: [{ message: { role: 'assistant', content: cut ? '' : j.result }, finish_reason: cut ? 'length' : 'stop' }], usage: { completion_tokens: u.output_tokens } })
      })
      p.stdin.end(user)
    })
  })
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${server.address().port}/v1`, log, stop: () => server.close() })))
}
