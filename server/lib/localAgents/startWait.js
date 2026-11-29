// What a CLI waits for before its first message (design docs/local-agents/design.md §5.13): the relay (relay.js) saw a terminal that is
// open, has not taken the run's first message, and has been quiet for a moment — Claude Code's first-run theme choice, its security
// notes, a consent dialog — and asks the model, once per distinct screen, what the screen waits for (one short line for the person) and
// which one key lets the CLI go on. Nothing here reads the screen's words with rules: the model reads it (the judge — lib/judge.js — with
// its instructions in its own call), and the key is one of a fixed list (KEYS); the person presses it (the owner only), never the server.
// The screen text comes from the skill's prompt local-start-wait (a company may word it its own way); the question, the keys and what the
// line should say are here.
import { judge, judgeAvailable } from '../judge.js'
import { asUser, L } from '../lang.js'
import { withTenant } from '../tenant.js'
import { josa } from '../josa.js'

// the keys the card may offer (the run card's 「대화」 sends the same input frames as the terminal's key bar)
export const KEYS = ['enter', 'up', 'down', 'esc', 'tab', '1', '2', '3', '4', 'y', 'n']
const OPTIONS = [
  { key: 'enter', label: 'Enter — accept what is highlighted or selected, or go on where the screen says to press Enter' },
  { key: 'up', label: 'Up arrow — move the highlight one item up' },
  { key: 'down', label: 'Down arrow — move the highlight one item down' },
  { key: 'esc', label: 'Esc — close, cancel or skip what is shown' },
  { key: 'tab', label: 'Tab — the screen asks for Tab' },
  { key: '1', label: 'The key 1 — pick item 1 of a numbered list' },
  { key: '2', label: 'The key 2 — pick item 2 of a numbered list' },
  { key: '3', label: 'The key 3 — pick item 3 of a numbered list' },
  { key: '4', label: 'The key 4 — pick item 4 of a numbered list' },
  { key: 'y', label: 'The key y — answer yes to a y/n question' },
  { key: 'n', label: 'The key n — answer no to a y/n question' },
  { key: 'none', label: 'No key — the screen does not wait for a key: the CLI is still starting or working, or its own message box is ready for a message' },
]
const QUESTION = 'A command-line coding agent was started in a terminal to take a message, but it has not taken it yet and its screen has not changed '
  + 'for a few seconds. Which one key should the person press so it goes on starting, keeping its defaults (the choice that changes the least)? '
  + 'If the screen waits for no key, pick none.'
const SAY = 'One short sentence (at most 80 characters) for the person who runs it, in Korean in 해요체: what this screen waits for and what the key '
  + 'you picked does — e.g. 「Claude Code 를 처음 켤 때 고르는 화면 테마예요. Enter 를 누르면 기본 테마로 시작해요」. If it waits for no key, say what the screen shows.'
const FALLBACK = '[CLI 가 첫 메시지 전에 멈춘 화면] {person} 님의 컴퓨터에서 {agent}{ga} 터미널로 켜졌는데, 첫 메시지를 아직 받지 않았고 화면이 몇 초째 그대로예요.\n\n[지금 화면]\n{screen}'
const LABEL = { 'claude-code': 'Claude Code', codex: 'Codex' }

async function stateOf({ agent, person, text }) {
  let tpl = ''
  try { tpl = await (await import('../ontology/discovery.js')).prompt('local-start-wait') } catch { /* the code's own words */ }
  const name = LABEL[agent] || agent || 'CLI'
  const v = { agent: name, ga: josa(name, '이', '가'), person: person || L('사용자', 'the user'), screen: text }
  return String(tpl || FALLBACK).replace(/\{(\w+)\}/g, (m, k) => v[k] ?? m)
}

// → {key, p, explain} (key: one of KEYS or 'none'; p: how sure; explain: the model's line) — or null when no model can be asked. In the
// owner's tenant and language (the line is theirs to read; their model key pays for it).
export async function judgeScreen({ text, agent, userId, tenant, person = '' }) {
  if (!judgeAvailable()) return null
  const run = async () => {
    const r = await judge({ state: await stateOf({ agent, person, text }), question: QUESTION, options: OPTIONS, say: SAY })
    const [key, p] = Object.entries(r?.probabilities || {}).sort((a, b) => b[1] - a[1])[0] || ['', 0]
    return { key, p, explain: r?.say || null, via: r?.via || null, ms: r?.ms ?? null }
  }
  return withTenant(tenant, () => (userId ? asUser(userId, run) : run()))
}
