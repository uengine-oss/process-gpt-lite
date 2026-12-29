// 시험이 쓰는 모델 중계(eval/raiseModel): 이 프로세스 안에서만 열린다. 모델 이름으로 어느 env 파일의 서비스에 보낼지 정한다.
// 키는 env 파일에서 정해진 줄만 읽어 이 모듈 안에만 둔다. 화면 · 결과 · 하위 프로세스에 넘기지 않고, 서비스가 오류 글에 키 조각을 넣어 돌려줘도 지운다.
// /chat/completions 와 /responses 를 흘려보내며(stream) 부른 수와 토큰을 세고, 돈 · 횟수 · 시간 상한에 닿으면 429 로 막는다.
import fs from 'node:fs'
import http from 'node:http'

const WANT = /^\s*(PRO_LLM_BASE_URL|PRO_LLM_API_KEY|PRO_LLM_MODEL|PRO_LLM_FAST_MODEL|OPENAI_API_KEY|OPENAI_BASE_URL)\s*=\s*(.*?)\s*$/
export function readEnv(file) {
  const e = {}
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { const m = WANT.exec(line); if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '') }
  return { base: (e.PRO_LLM_BASE_URL || e.OPENAI_BASE_URL || (e.OPENAI_API_KEY ? 'https://api.openai.com/v1' : '')).replace(/\/$/, ''), key: e.PRO_LLM_API_KEY || e.OPENAI_API_KEY || '',
    model: e.PRO_LLM_MODEL || '', fast: e.PRO_LLM_FAST_MODEL || '' }
}

// routes: {모델 이름: {base, key}} · prices: {모델: [입력, 출력]} 달러/100만 토큰 · scripted(body, path) → 키 없이 도는 대본의 답
export async function startProxy({ routes, prices = {}, defaultPrice = [5, 25], maxUsd, maxCalls, until, scripted = null }) {
  const calls = []
  let usd = 0, held = 0, why = ''
  const secrets = [...new Set(Object.values(routes).flatMap((r) => [r.key, r.base, r.base && new URL(r.base).host]).filter(Boolean))]
  const clean = (s) => secrets.reduce((t, x) => t.split(x).join('***'), String(s)).replace(/\bsk-[\w*.-]{4,}/g, '***').replace(/[\w-]{4,}\*{3,}[\w-]*/g, '***')
  const stopped = () => (why ||= usd >= maxUsd ? '비용 상한' : calls.length >= maxCalls ? '횟수 상한' : Date.now() > until ? '시간 상한' : '')
  const server = http.createServer(async (req, res) => {
    const send = (code, x) => { if (res.destroyed || res.headersSent) return; res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(typeof x === 'string' ? x : JSON.stringify(x)) }
    const parts = []
    for await (const c of req) parts.push(c)
    const path = /\/(chat\/completions|responses)$/.exec(String(req.url).split('?')[0])?.[1]
    let b
    try { b = JSON.parse(Buffer.concat(parts).toString()) } catch { return send(400, { error: { message: 'bad json' } }) }
    const row = { model: String(b.model || ''), path, at: Date.now() }
    if (stopped()) return send(429, { error: { message: `eval limit: ${why}`, code: 'eval_limit' } })
    calls.push(row)
    if (scripted) return scripted(b, path, res)
    const up = routes[row.model]
    if (!up || !path) return send(404, { error: { message: `no route for ${row.model}`, code: 'model_not_found' } })
    // (나란히 도는 호출이 상한을 함께 넘지 않게, 답이 올 때까지는 어림한 비용을 잡아 둔다)
    const [pi, po] = prices[row.model] || defaultPrice
    const guess = (JSON.stringify(b).length / 3 * pi + 2000 * po) / 1e6
    if (usd + held + guess > maxUsd) { why ||= '비용 상한'; return send(429, { error: { message: `eval limit: ${why}`, code: 'eval_limit' } }) }
    held += guess
    const gone = new AbortController()
    res.on('close', () => { if (!res.writableEnded) gone.abort() })
    let text = ''
    try {
      const r = await fetch(`${up.base}/${path}`, { method: 'POST', signal: AbortSignal.any([gone.signal, AbortSignal.timeout(180_000)]), headers: { Authorization: `Bearer ${up.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(b) })
      row.status = r.status
      if (!r.ok) { text = clean(await r.text()); row.error = text.slice(0, 300); send(r.status, text) } else {
        res.writeHead(r.status, { 'Content-Type': r.headers.get('content-type') || 'application/json' })
        const dec = new TextDecoder()
        for await (const c of r.body) { text += dec.decode(c, { stream: true }); res.write(c) }
        res.end()
      }
    } catch (e) { row.error = gone.signal.aborted ? 'caller stopped' : 'upstream did not answer'; if (!res.headersSent) send(502, { error: { message: row.error } }); else res.destroy() }
    held -= guess
    // (쓴 양: 답에 적힌 것, 없으면 글자 수로 넉넉히 어림한다. 도중에 끊긴 호출도 센다)
    const seen = (names) => Math.max(0, ...names.flatMap((n) => [...text.matchAll(new RegExp(`"${n}"\\s*:\\s*(\\d+)`, 'g'))].map((m) => Number(m[1]))))
    const refused = row.status >= 400
    row.in = seen(['prompt_tokens', 'input_tokens']) || (refused ? 0 : Math.ceil(JSON.stringify(b).length / 3))
    row.out = seen(['completion_tokens', 'output_tokens']) || (refused ? 0 : Math.ceil(text.length / 20))
    row.ms = Date.now() - row.at
    usd += (row.in * pi + row.out * po) / 1e6
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/v1`, calls, usd: () => usd, stopped, clean, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
