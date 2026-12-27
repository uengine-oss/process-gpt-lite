// 시험이 쓰는 모델 중계: 이 프로세스 안에서만 열리고, 모델 이름 앞의 「main:」 · 「alt:」로 어느 env 파일의 서비스로 보낼지 정한다.
// 키는 env 파일에서 정해진 줄만 읽어 이 모듈 안에만 두고, 출력 · 결과 파일 · 하위 프로세스에 넘기지 않는다.
// 부른 수 · 토큰 · 걸린 시간 · 끝난 까닭을 세고, 돈 · 횟수 상한에 닿으면 429 로 막는다(시험이 스스로 멈춘다).
import fs from 'node:fs'
import http from 'node:http'

const WANT = /^\s*(PRO_LLM_BASE_URL|PRO_LLM_API_KEY|PRO_LLM_MODEL|PRO_LLM_FAST_MODEL|PRO_LLM_FRONT_MODEL|OPENAI_API_KEY|OPENAI_BASE_URL)\s*=\s*(.*?)\s*$/
export function readEnv(file) {
  const e = {}
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) { const m = WANT.exec(line); if (m) e[m[1]] = m[2].replace(/^["']|["']$/g, '') }
  return { base: (e.PRO_LLM_BASE_URL || e.OPENAI_BASE_URL || (e.OPENAI_API_KEY ? 'https://api.openai.com/v1' : '')).replace(/\/$/, ''), key: e.PRO_LLM_API_KEY || e.OPENAI_API_KEY || '',
    models: { agent: e.PRO_LLM_MODEL || '', fast: e.PRO_LLM_FAST_MODEL || '', front: e.PRO_LLM_FRONT_MODEL || '' } }
}

// ups: { main: {base, key}, alt?: {base, key} } · prices: { model: [in, out] } 달러 / 100만 토큰 · scripted: 키 없이 도는 대본 모델
export async function startProxy({ ups, prices = {}, defaultPrice = [3, 15], maxUsd = 5, maxCalls = 2000, scripted = null }) {
  const calls = []
  let usd = 0, stopped = '', slowFiles = 0
  const fileJudge = (b) => /(이 작업이 사이트에 올려야 하는 파일|Which of these files is the one this task)/.test(b.messages?.[1]?.content || '')
  const kindOf = (b) => {
    const s = String(b.messages?.[0]?.content || '')
    if (b.tools?.length) return 'agent'
    if (/^You (classify|weigh) one/.test(s)) return /What does this action do/.test(b.messages[1]?.content || '') ? 'judge:effect' : /Is this action within/.test(b.messages[1]?.content || '') ? 'judge:intent' : 'judge:other'
    return 'other'
  }
  const server = http.createServer((req, res) => {
    const parts = []
    req.on('data', (c) => parts.push(c))
    req.on('end', async () => {
      const t0 = Date.now()
      const send = (code, x) => { if (res.destroyed) return; res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(typeof x === 'string' ? x : JSON.stringify(x)) }
      let b
      try { b = JSON.parse(Buffer.concat(parts).toString()) } catch { return send(400, { error: { message: 'bad json' } }) }
      const named = String(b.model || ''), kind = kindOf(b)
      const row = { kind, model: named, at: t0 }
      calls.push(row)
      if (slowFiles && fileJudge(b)) { row.slowed = slowFiles; await new Promise((go) => setTimeout(go, slowFiles)) }
      if (scripted) { const a = await scripted(b, kind); row.ms = Date.now() - t0; row.finish = a.finish_reason || 'stop'; return send(200, { choices: [{ message: { role: 'assistant', content: null, ...a.message }, finish_reason: a.finish_reason || 'stop' }] }) }
      if (stopped || usd >= maxUsd || calls.length > maxCalls) { stopped ||= usd >= maxUsd ? 'usd' : 'calls'; row.error = `limit:${stopped}`; return send(429, { error: { message: `eval limit reached (${stopped})` } }) }
      const m = /^(main|alt):(.+)$/.exec(named) || [null, 'main', named]
      const up = ups[m[1]]
      const gone = new AbortController()
      res.on('close', () => { if (!res.writableEnded) { row.gone = true; gone.abort() } })
      try {
        const r = await fetch(`${up.base}/chat/completions`, { method: 'POST', signal: gone.signal, headers: { Authorization: `Bearer ${up.key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ ...b, model: m[2] }) })
        const text = await r.text()
        row.ms = Date.now() - t0
        row.status = r.status
        let d = null
        try { d = JSON.parse(text) } catch { /* not JSON */ }
        row.in = d?.usage?.prompt_tokens || 0; row.out = d?.usage?.completion_tokens || 0; row.finish = d?.choices?.[0]?.finish_reason || null
        if (d?.usage?.completion_tokens_details?.reasoning_tokens) row.think = d.usage.completion_tokens_details.reasoning_tokens
        const [pi, po] = prices[m[2]] || defaultPrice
        usd += (row.in * pi + row.out * po) / 1e6
        send(r.status, text)
      } catch (e) { row.ms = Date.now() - t0; row.error = gone.signal.aborted ? 'the caller gave up' : 'upstream'; send(502, { error: { message: 'upstream did not answer' } }) }
    })
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/v1`, calls, usd: () => usd, stopped: () => stopped, slow: (ms) => { slowFiles = Number(ms) || 0 }, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
