// 재는 동안의 모델 중계(본: eval/raiseModel/proxy.mjs). 이 컴퓨터 안에서만 열리고, 키는 env 파일의 정해진 줄만 읽어 이 모듈 안에만 둔다.
// 화면 · 결과 · 재는 프로세스의 환경에 넘기지 않고, 서비스가 오류 글에 키 조각을 넣어 돌려줘도 지운다. 돈 · 횟수 · 시간 상한에 닿으면 429 로 막는다.
import fs from 'node:fs'
import http from 'node:http'

const WANT = /^\s*(PRO_LLM_BASE_URL|PRO_LLM_API_KEY|PRO_LLM_MODEL|PRO_LLM_FAST_MODEL|OPENAI_API_KEY|OPENAI_BASE_URL)\s*=\s*(.*?)\s*$/
export function readEnv(file) {
  const e = {}
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { const m = WANT.exec(line); if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '') }
  return { base: (e.PRO_LLM_BASE_URL || e.OPENAI_BASE_URL || (e.OPENAI_API_KEY ? 'https://api.openai.com/v1' : '')).replace(/\/$/, ''), key: e.PRO_LLM_API_KEY || e.OPENAI_API_KEY || '', model: e.PRO_LLM_MODEL || '', fast: e.PRO_LLM_FAST_MODEL || '' }
}

// upstream: {base, key} · models: 보내도 되는 모델의 이름들 · prices: {모델: [입력, 출력]} 달러/100만 토큰 · scripted(body, res): 키 없이 도는 대본의 답
export async function startProxy({ upstream, models, prices = {}, defaultPrice = [5, 25], maxUsd, maxCalls, until, port = 0, scripted = null }) {
  const calls = []
  let usd = 0, held = 0, why = ''
  const secrets = [upstream?.key, upstream?.base, upstream?.base && new URL(upstream.base).host].filter(Boolean)
  const clean = (s) => secrets.reduce((t, x) => t.split(x).join('***'), String(s)).replace(/\bsk-[\w*.-]{4,}/g, '***').replace(/[\w-]{4,}\*{3,}[\w-]*/g, '***')
  const stopped = () => (why ||= usd >= maxUsd ? '비용 상한' : calls.length >= maxCalls ? '횟수 상한' : Date.now() > until ? '시간 상한' : '')
  const server = http.createServer(async (req, res) => {
    const send = (code, x) => { if (res.destroyed || res.headersSent) return; res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(typeof x === 'string' ? x : JSON.stringify(x)) }
    const parts = []
    for await (const c of req) parts.push(c)
    const path = /\/(chat\/completions|responses)$/.exec(String(req.url).split('?')[0])?.[1]
    let b
    try { b = JSON.parse(Buffer.concat(parts).toString()) } catch { return send(400, { error: { message: 'bad json' } }) }
    if (stopped()) return send(429, { error: { message: `eval limit: ${why}`, code: 'eval_limit' } })
    const row = { model: String(b.model || ''), path, at: Date.now(), end: null, in: 0, out: 0 }
    calls.push(row)
    if (scripted) { scripted(b, res); row.end = Date.now(); return }
    if (!path || !models.includes(row.model)) { row.end = Date.now(); row.status = 404; return send(404, { error: { message: `no route for ${row.model}`, code: 'model_not_found' } }) }
    // (답이 올 때까지는 어림한 비용을 잡아 둔다: 나란히 도는 호출이 상한을 함께 넘지 않는다)
    const [pi, po] = prices[row.model] || defaultPrice, size = JSON.stringify(b).length, guess = (size / 3 * pi + 2000 * po) / 1e6
    if (usd + held + guess > maxUsd) { why ||= '비용 상한'; calls.pop(); return send(429, { error: { message: `eval limit: ${why}`, code: 'eval_limit' } }) }
    held += guess
    const gone = new AbortController()
    res.on('close', () => { if (!res.writableEnded) gone.abort() })
    let text = ''
    try {
      const r = await fetch(`${upstream.base}/${path}`, { method: 'POST', signal: AbortSignal.any([gone.signal, AbortSignal.timeout(180_000)]), headers: { Authorization: `Bearer ${upstream.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
      row.status = r.status
      if (!r.ok) { text = clean(await r.text()); row.error = text.slice(0, 300); send(r.status, text) } else {
        res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' })
        const dec = new TextDecoder()
        for await (const c of r.body) { text += dec.decode(c, { stream: true }); res.write(c) }
        res.end()
      }
    } catch { row.error = gone.signal.aborted ? 'caller stopped' : 'upstream did not answer'; if (!res.headersSent) send(502, { error: { message: row.error } }); else res.destroy() }
    held -= guess
    // (쓴 양: 답에 적힌 것, 없으면 글자 수로 넉넉히 어림한다. 도중에 끊긴 호출도 센다)
    const seen = (names) => Math.max(0, ...names.flatMap((n) => [...text.matchAll(new RegExp(`"${n}"\\s*:\\s*(\\d+)`, 'g'))].map((m) => Number(m[1])))), refused = row.status >= 400
    row.in = seen(['prompt_tokens', 'input_tokens']) || (refused ? 0 : Math.ceil(size / 3)); row.out = seen(['completion_tokens', 'output_tokens']) || (refused ? 0 : Math.ceil(text.length / 20))
    row.end = Date.now(); usd += (row.in * pi + row.out * po) / 1e6
  })
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, '127.0.0.1', ok) })
  return { url: `http://127.0.0.1:${server.address().port}/v1`, port: server.address().port, calls, usd: () => usd, stopped, clean, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
