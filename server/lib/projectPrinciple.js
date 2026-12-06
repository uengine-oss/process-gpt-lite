// 원칙에 넣기는 일하는 에이전트가 한다 (2026-12-06 휴대폰 녹화 09:56, 운영 — openspec/changes/rules-only-when-meant): 프로젝트 방에서 메일에
// 든 자료를 바탕으로 가르칠 자료를 만들라고 시켰는데, 방 판정이 그 말을 「계획에 넣기」로 고르고 두 번째 판정(지금 할 일)이 열린 문서도 최근
// 결과물도 없는 그 말을 「앞으로 지킬 것만」으로 읽어 턴이 「원칙에 넣었어요」 칩에서 끝났다. 사람이 「진행해」라고 다시 말해야 일을 했다.
// 사용자: 「원칙에 반영하는 작업과 실제 그 업무를 수행하는 거는 또 다른 거지 … 원턴 한 번 턴에서 AI가 에이전트가 일을 하면서 판단하면 될 거야」.
// 이제 원칙에 넣을지는 일하는 에이전트가 그 턴 안에서 판단하고, 넣을 때는 이 도구를 부른다(일과 함께, 또는 원칙만 말했으면 이것만):
//   project_principle_add {text, to, why, replaces?}  — the agent's tool (mcp/team.js, pgpt-team: already on every company's common tool list). Its
//            description is the skill's (skills/project-plan prompts/tool.md · tool-en.md — when to call it: the person said to put it in, said
//            a standing rule, or the words carry a nuance to keep again and again; never for work asked once), so a company may change it.
//            The call writes nothing: it checks the words and hands back a signed offer (this person, this company, an hour, a one-time id).
//   fromOutput  — the turn that called it (lib/agent.js delegate) reads the offer back from the agent's stream and puts the item into its own
//            room's principles at once (lib/projectNote.js addPrinciple — the chip 「원칙에 넣었어요 · 되돌리기 · 원칙 보기」 beside the work).
//            No conversation lookup: the turn that streams the call is the room it is for, on whichever server the tool call landed.
//   onlyPrinciple — the turn did nothing else (no other tool, no file, no edit): the principle was all that was said, so the chip offers
//            「지금 반영하기」 when there is something to apply it to (the 12-05 button — lib/projectNote.js offerApply).
// Meaning is the agent's (the model's), never a pattern of words here.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { L } from './lang.js'
import { parseToolOutput } from './office.js'
import { planSkill, planPrompt, LISTS } from './projectNote.js'

export const TOOL = 'project_principle_add'
export const TO = ['constraints', 'decisions']
export const WHY = ['asked', 'standing', 'recurring']
export const SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string', description: '원칙에 남길 한 문장(120자 안) / the one sentence to keep (under 120 characters)' },
    to: { type: 'string', enum: TO, description: '방법 · 조건이면 constraints, 정한 것이면 decisions / constraints for a way or condition, decisions for a decision' },
    why: { type: 'string', enum: WHY, description: '분명히 넣으라고 함(asked) · 앞으로 늘 지킬 것(standing) · 되풀이할 뜻(recurring) / asked · standing · recurring' },
    replaces: { type: 'string', description: '지금 원칙의 한 항목을 바꾸는 말이면 그 항목의 글 그대로(선택) / the current item this one replaces, verbatim (optional)' },
  },
  required: ['text', 'why'],
}
// the tool as the agent sees it, its description the skill's (a company's copy without tool.md gets the bundled words)
export async function toolDef(lang = 'ko') {
  const sk = await planSkill().catch(() => null)
  return { name: TOOL, description: planPrompt(sk, 'tool', lang), inputSchema: SCHEMA }
}
// the tool by its name as deepagents streams it (bare — langchain-mcp-adapters passes MCP names through — or the pgpt-team server's prefixed
// one). A tool's name, not a person's words; the signature decides.
export const isPrincipleTool = (name) => /^(?:pgpt-team_{1,2})?project_principle_add$/.test(String(name || ''))

// ---------- the offer (signed: only this server's tool puts a principle into a room; one item per offer) ----------
// (a key derived from the server's secret with a label of its own — the secret itself never signs, as lib/askTeammate.js offerKey)
const offerKey = () => {
  if (!config.serviceKey) throw new Error('no secret to sign the principle with')
  return crypto.createHmac('sha256', String(config.serviceKey)).update('pgpt-lite/project-principle/v1').digest()
}
const mac = (key, body) => crypto.createHmac('sha256', key).update(`pp1.${body}`).digest('base64url')
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export const OFFER_TTL_S = 3600
export function signOffer(claims, { key = offerKey(), now = Date.now(), ttlS = OFFER_TTL_S } = {}) {
  const body = Buffer.from(JSON.stringify({ v: 1, t: String(config.tenantId || ''), jti: crypto.randomUUID(), ...claims, exp: Math.floor(now / 1000) + ttlS })).toString('base64url')
  return `pp1.${body}.${mac(key, body)}`
}
/** the offer's claims {u, x: text, to, w: why, r?: the item it replaces, jti}, or null (altered, expired, another company's, not the shape) */
export function verifyOffer(token, { key = null, now = Date.now() } = {}) {
  const m = /^pp1\.([A-Za-z0-9_-]{10,4000})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ''))
  if (!m) return null
  try { key ||= offerKey() } catch { return null }
  const want = Buffer.from(mac(key, m[1]), 'base64url'), got = Buffer.from(m[2], 'base64url')
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null
  let c
  try { c = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8')) } catch { return null }
  if (!c || c.v !== 1 || !c.u || !String(c.x || '').trim() || !TO.includes(c.to) || !WHY.includes(c.w) || !UUID.test(String(c.jti || '')) || !Number.isFinite(c.exp)) return null
  if (c.r != null && typeof c.r !== 'string') return null
  if (c.exp * 1000 <= now || String(c.t) !== String(config.tenantId || '')) return null
  return c
}

const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
// the tool's arguments → {text, to, why, replaces?} (the shape only — whether to call it at all was the agent's judgment), or an error for the agent
// (replaces: the words of an item now in the principles that this one takes the place of — 「오디오는 이제 영어로」 over 「오디오는 한국어로」;
// matched against the list as it is when the item goes in, lib/projectNote.js addPrinciple — no such item: the new one is added)
export function shape(args = {}) {
  const text = clip(args.text, LISTS.constraints[1])
  if (!text) throw new Error(L('원칙에 남길 한 문장(text)을 주세요.', 'Give the one sentence to keep (text).'))
  const why = WHY.includes(args.why) ? args.why : null
  if (!why) throw new Error(L('왜 원칙인지(why)를 asked · standing · recurring 가운데 하나로 주세요. 셋 가운데 어느 것도 아니면 원칙에 넣지 말고 일만 하세요.',
    'Give why it is a principle (why): one of asked, standing, recurring. When it is none of them, add nothing and just do the work.'))
  const replaces = clip(args.replaces, LISTS.constraints[1])
  return { text, to: args.to === 'decisions' ? 'decisions' : 'constraints', why, ...(replaces && replaces !== text ? { replaces } : {}) }
}
/** project_principle_add as the signed-in person → what the agent reads back (one line of JSON) */
export function offerFor(user, args = {}) {
  let s
  try { s = shape(args) } catch (e) { return { ok: false, error: e.message } }
  const offer = signOffer({ u: String(user.id), x: s.text, to: s.to, w: s.why, ...(s.replaces ? { r: s.replaces } : {}) })
  return {
    ok: true,
    project_principle: { offer, text: s.text, to: s.to, why: s.why, ...(s.replaces ? { replaces: s.replaces } : {}) },
    note: L('이 프로젝트의 원칙에 넣도록 했어요. 채팅에 「원칙에 넣었어요」 칩이 떠요(이미 있거나 목록이 가득 찼으면 칩이 그렇게 알려요). 지금 할 일이 있으면 그 일을 이어서 끝까지 하세요. 원칙만 말한 것이면 열린 문서나 결과물은 그대로 두고, 원칙에 넣었다고 짧게 답하세요.',
      "It goes into this project's principles: the chat shows the chip \"Added to the principles\" (or says it was already there, or that the list is full). If there is work to do now, go on and finish it. If only a principle was said, leave the open document and the outputs as they are and answer briefly that it was added."),
  }
}

// ---------- reading the agent's stream (lib/agent.js) ----------
/** a tool result of project_principle_add → its verified offer for this person, or null */
export function fromOutput(raw, userId) {
  const o = parseToolOutput(raw)
  const c = verifyOffer(o?.project_principle?.offer)
  return c && String(c.u) === String(userId) ? c : null
}
// The turn did nothing but put a principle in (structure only — the tools it called, the files it posted, an edit of the open document): what
// the person said was a principle only, so its chip offers 「지금 반영하기」 where there is something to apply it to.
// tools: the names of the tools the turn called, its bookkeeping (to-do list, think steps) left out by the caller
export const onlyPrinciple = ({ tools = [], files = 0, edited = false }) => !edited && !files && [...tools].every(isPrincipleTool)
// what a turn started from 「지금 반영하기」 tells the agent with the words (the person's press, said as a fact — not a reading of their words)
export const applyNote = () => L('(사람이 이 말을 원칙에 넣은 칩에서 「지금 반영하기」를 눌렀어요. 원칙은 이미 들어가 있어요 — 원칙에 다시 넣지 말고, 이 말을 열린 문서에, 열린 문서가 없으면 이 방의 최근 결과물에 지금 반영해 주세요.)',
  '(The person pressed "Apply now" on the chip that put these words into the principles. The principle is already there — do not add it again; apply these words now to the open document, or to the room\'s latest outputs when none is open.)')
