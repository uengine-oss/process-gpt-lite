// 모델 게이트웨이의 내부 오류를 사람 말로 · 한 번 더 다른 길로 (2026-12-19 change person-habits-across-projects).
// 2026-12-19 휴대폰 녹화(23:01): the answer of a project room showed the company model gateway's own error as it came — 「…InternalServerError:
// OpenAIException - Internal server error: CUDA out of memory. Tried to allocate 466.00 MiB. GPU 0 has a total capacity of … Received Model
// Group=<회사 모델> Available Model Group Fallbacks=None … 'code': '500'}}」 — with a link preview of the address inside it. Where it came
// from: the agent service's run (deepagents) ended on an error of its own model call through the gateway (LiteLLM → the company's model on
// its GPU, out of memory on a long request); its stream's `error` event was added to the answer word for word (lib/agent.js delegate).
//
// What kind of failure it was is read from the error's shape — the HTTP status it names, the error class the OpenAI client and the gateway give
// it — the way an error code is read (format, never the meaning of words a person wrote):
//   gateway   the model server failed: a 5xx, the server's own error class (its GPU out of memory too), a dropped connection — passing
//   busy      too many requests (429, a rate limit)                                                                         — passing
//   timeout   the model did not answer in time                                                                              — passing
//   too_long  more than the model takes at once (its context window)                                                       — passing, told to send less
//   refused   the key or the plan does not allow the model (401 · 403)                                                      — not passing
//   other     anything else (a failure of the agent service itself)                                                         — not passing
// The person sees plain words (personText); the run journal keeps the kind, the status and the error's first line with addresses and
// tokens taken out (masked). A passing failure is sent once more, told to take another way (retryNote — lib/agent.js delegate).
import { L } from './lang.js'
import { maskToken } from './runJournal.js'

export const KINDS = ['gateway', 'busy', 'timeout', 'too_long', 'refused', 'other']
const PASSING = new Set(['gateway', 'busy', 'timeout', 'too_long'])

// the HTTP status an error names: the OpenAI client's 「Error code: 500」, the gateway's JSON 「'code': '500'」 / 「"code": 500」, a status_code field,
// this server's own 「deepagents 502」
function statusOf(s) {
  const m = /\berror code:?\s*(\d{3})\b/i.exec(s) || /['"]code['"]\s*:\s*['"]?(\d{3})\b/.exec(s) || /\bstatus_code[=:\s]+(\d{3})\b/.exec(s) || /^deepagents (\d{3})\b/.exec(s)
  const n = m ? Number(m[1]) : 0
  return n >= 400 && n <= 599 ? n : 0
}
// the error classes the OpenAI client (openai-python · openai-node), the gateway (litellm.*) and the model server (torch's OutOfMemoryError)
// name their failures by, and the OpenAI error codes (rate_limit_exceeded · context_length_exceeded …) — names, as error codes are; never the
// words of a message
const CLASS = [
  ['too_long', /\b(ContextWindowExceededError|context_length_exceeded)\b/],
  ['refused', /\b(AuthenticationError|PermissionDeniedError|BudgetExceededError|model_access_denied)\b/],
  ['busy', /\b(RateLimitError|rate_limit_exceeded)\b/],
  ['timeout', /\b(APITimeoutError|ReadTimeout|ConnectTimeout|StreamChunkTimeout)\b/],
  ['gateway', /\b(InternalServerError|ServiceUnavailableError|BadGatewayError|APIConnectionError|ServerDisconnected|RemoteProtocolError|OutOfMemoryError)\b/],
]
const byStatus = (n) => (n === 429 ? 'busy' : n === 401 || n === 403 ? 'refused' : n === 408 || n === 504 ? 'timeout' : n === 413 ? 'too_long' : n >= 500 ? 'gateway' : '')

// An error of the agent's run (its stream's `error` event, or an agent service's answer) → { kind, status, cls } — '' parts when not known
export function agentErrorOf(raw) {
  const s = String(raw ?? '')
  const status = statusOf(s)
  const hit = CLASS.find(([, re]) => re.test(s))
  const cls = (hit && hit[1].exec(s)?.[1]) || ''
  const kind = hit?.[0] || byStatus(status) || 'other'
  return { kind, status: status || null, cls: String(cls).slice(0, 40) }
}
export const passing = (e) => PASSING.has(e?.kind)
// is it the model's (the gateway's) failure at all — not one of the agent service's own
export const modelSide = (e) => !!e && e.kind !== 'other'

// What the person reads in place of the raw error (retried: it was sent once more and failed again)
export function personText(e, { retried = false } = {}) {
  const what = {
    gateway: L('회사 AI 모델 서버가 이 요청을 처리하다 오류를 냈어요(서버 쪽 문제예요).', "The company's AI model server hit an error while working on this request (a problem on the server's side)."),
    busy: L('회사 AI 모델에 요청이 몰려 잠시 받지 못했어요.', "The company's AI model was too busy to take the request just now."),
    timeout: L('회사 AI 모델이 제때 답하지 않았어요.', "The company's AI model did not answer in time."),
    too_long: L('한 번에 모델이 읽을 수 있는 양보다 많은 자료를 보내려 했어요.', 'More material was sent at once than the model can read.'),
    refused: L('이 계정 · 요금제로는 지금 이 모델을 쓸 수 없어요. 설정 › 사용량·요금제를 확인해 주세요.', 'This model is not available to your account or plan right now. See Settings › Usage & plan.'),
    other: L('에이전트가 일하다 오류로 멈췄어요.', 'The agent stopped on an error while working.'),
  }[KINDS.includes(e?.kind) ? e.kind : 'other']
  const next = e?.kind === 'refused' ? ''
    : retried ? L(' 다른 방법으로 한 번 더 해 봤지만 같은 문제로 멈췄어요. 잠시 뒤 다시 보내 주세요. 계속되면 관리자에게 「모델 서버 오류」라고 알려 주세요.',
      " I tried once more another way, but it stopped the same way. Please send it again in a while; if it keeps happening, tell your administrator it is a model server error.")
      : passing(e) ? L(' 잠시 뒤 다시 보내 주세요.', ' Please send it again in a while.')
      : L(' 같은 요청을 다시 보내 주세요.', ' Please send the same request again.')
  return `${what}${next}`
}
// the turn's live line while it is sent once more
export const retryingText = () => L('모델 서버 오류 — 다른 방법으로 다시 하는 중', 'Model server error — trying again another way')
// What the agent is told when its run is sent once more (data about what happened, and the other way to take — never the raw error)
export function retryNote(e) {
  const why = e?.kind === 'too_long' ? 'the request carried more than the model takes at once'
    : e?.kind === 'busy' ? 'the model was too busy to take it' : e?.kind === 'timeout' ? 'the model did not answer in time'
      : 'the company\'s model server failed on it (for example, out of memory on a very long request)'
  return `(Lite: the previous attempt at this request stopped partway — ${why}. Go on with the same request from where it stopped, another way: `
    + 'do not send the same large material to the model in one call again — read it in parts or summarise it first, and where the person\'s usual way '
    + 'or a tool does this work (their ways above, a browser skill), use it. Do not mention this note to the person.)'
}

// The error's first line for the run journal and the server log: addresses (links, hosts with a port, IP addresses) and anything that reads as
// a token or a key taken out (lib/runJournal.js maskToken) — the journal is the person's to read (「어떻게 했나요」), and the gateway's
// addresses are the company's inside: cut whole, not to their site as a route error's first line is (lib/runJournal.js firstLine)
const URL_RE = /\b(?:https?|wss?):\/\/[^\s"'<>)\]]+/gi
const IP_RE = /\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g
const HOST_PORT = /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*:\d{2,5}\b/gi
export function masked(raw, n = 200) {
  const s = maskToken(String(raw ?? '').replace(/\s+/g, ' ').trim())
  return s.replace(URL_RE, '[address]').replace(IP_RE, '[address]').replace(HOST_PORT, '[address]').slice(0, n)
}
