// The name a file a browser task downloads reaches the person under (2026-12-09, a phone recording of a NotebookLM 「슬라이드 · 팟캐스트」
// task: 「여기도 다 다운로드.pdf로 이렇게 남고 … 여기에서 파일 명이 원래 여기에서 받았던 어떤 유니크한 명칭이 있을 거거든. 이런 것들을 유지해서
// 존중을 하여 유지해 주는 게 필요하지」 — the slides came as the browser's 「download.pdf」. Change openspec/changes/browser-download-names).
// A site often hands a file over under a name that says nothing of it (the browser's 「download.pdf」, 「download」), while the item on its
// screen has one — the notebook's title and what was made of it. Who knows which: the agent that pressed for the file, which reads that
// screen. So:
//   · what to call it — the agent says it with the press that downloads (click's file_name: the item as the page names it). Kept on the
//     task (declare) for the first file that comes after it (take), never longer than NAMED_MS, and replaced by its next press that names one
//   · whether the site's own name already says what the file is — a model reads the two names, the page and the file's kind (lib/judge.js,
//     the same judgment the other readings use), never a rule on the words: the site's name stays when it leans to it (SITE_BAR); the
//     agent's name goes in otherwise, and when the judgment does not come (the agent read it for this very file)
//   · the extension — what the bytes are (lib/fileSniff.js), else the site name's
//   · a press that named nothing: as before — the site's name, a name with no extension named after the page's title (titledName)
// Two files of one name in a conversation are kept apart (distinctName — 「… (2).pdf」); a file that came before is never renamed.
import { judge } from './judge.js'
import { L } from './lang.js'
import { sniffExt, nameByContent } from './fileSniff.js'
import { plainName, splitExt } from './fileNames.js'

// how long the agent's word on a press stays for a file to come — a site that makes the file first (an export) is slower than one that hands
// it over; the next press that names a file replaces it sooner
export const NAMED_MS = 2 * 60_000
// the site's own name stays when the judgment gives it at least this (and more than the agent's)
export const SITE_BAR = 0.5
export const JUDGE_MS = 6000
// (the longest a name the agent gives is taken — a file name, not a paragraph)
const NAME_MAX = 150

const nfc = (s) => String(s ?? '').normalize('NFC').trim()
const cap = (s, n) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n)

// The agent's press names the file it downloads (click's file_name): kept on the task until a file takes it
export function declare(task, name, { what = '', now = Date.now() } = {}) {
  const n = cap(name, 400)
  if (!task || !n) return
  task.fileNamed = { name: n, what: cap(what, 120), at: now }
}
// …and taken by the first file that comes within NAMED_MS of it (a file the site sends on its own later gets none)
export function take(task, now = Date.now()) {
  const d = task?.fileNamed
  if (!d) return null
  task.fileNamed = null
  return now - d.at <= NAMED_MS ? d : null
}

// The name the agent gave, as a file name: its own extension left out when that is the file's (the bytes' or the site's) — any other dot is
// part of the name (「보고서 v1.2」) — and the file's extension after it
export function agentName(raw, ext, siteExt = '') {
  // (a slash in a title — 「공정 / 품질 노트」 — is not a folder: a space, before the name is made a plain one)
  const n = plainName(cap(String(raw ?? '').replace(/[\\/]+/g, ' '), 400), NAME_MAX)
  if (!n) return ''
  const [stem, own] = splitExt(n)
  const mine = own && [ext, siteExt].filter(Boolean).some((e) => e.toLowerCase() === own.toLowerCase())
  const base = (mine ? stem : n).trim()
  if (!base) return ''
  return ext ? `${base}.${ext}` : base
}

// What the model reads: the task, the page, what was pressed, the file's kind and size, the two names (as data)
export const NAME_QUESTION = () => L('사람은 채팅의 파일 카드에서 이 이름만 보고 무슨 파일인지 알아야 한다. 어느 이름이 그 파일을 말해 주는가? 사이트가 준 이름이 이 파일만의 이름이면 그것을, 어느 파일에나 붙는 이름이거나 내용을 말해 주지 못하면 에이전트가 화면에서 읽은 이름을 고른다.',
  'The person has to tell what this file is from its name alone, on a file card in the chat. Which name says what this file is? Pick the name the site gave when it is this file\'s own name; pick the name the agent read on the screen when the site\'s name could be any file\'s or does not say what is in it.')
export function nameState({ goal = '', title = '', what = '', kind = '', size = 0, site = '', agent = '' }) {
  const kb = size ? (size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`) : ''
  return [
    goal && L(`작업: ${cap(goal, 300)}`, `Task: ${cap(goal, 300)}`),
    title && L(`페이지 제목: "${cap(title, 160)}"`, `Page title: "${cap(title, 160)}"`),
    what && L(`내려받으려고 누른 것: "${what}"`, `Pressed to download: "${what}"`),
    L(`받은 파일: ${kind || '형식 모름'}${kb ? ` · ${kb}` : ''}`, `The file: ${kind || 'unknown kind'}${kb ? ` · ${kb}` : ''}`),
    L(`사이트가 준 이름: "${site}"`, `The name the site gave: "${site}"`),
    L(`에이전트가 화면에서 읽은 이름: "${agent}"`, `The name the agent read on the screen: "${agent}"`),
  ].filter(Boolean).join('\n')
}
export const nameOptions = (site, agent) => [
  { key: 'site', label: L(`사이트가 준 이름 "${site}"`, `the name the site gave, "${site}"`) },
  { key: 'agent', label: L(`에이전트가 화면에서 읽은 이름 "${agent}"`, `the name the agent read on the screen, "${agent}"`) },
]

// → { name, by: 'site' | 'agent', judged?: {site, agent, via, ms} | {error} }
//   site: the name the browser gave · named: the agent's word on this file (take), or null · title: the page's title · data: the bytes ·
//   known(ext): an extension a card plays or opens · goal: the task's · ask: the judgment (tests give theirs) · titled(name, title): the
//   name a file with no extension gets (lib/browser.js titledName)
export async function nameDownload({ site, named = null, title = '', data, known = () => false, goal = '', ask = judge, titled = (n) => n, timeoutMs = JUDGE_MS }) {
  const siteName = String(site || '')
  const asBefore = async () => nameByContent(titled(siteName, title), data, known)
  if (!named?.name) return { name: await asBefore(), by: 'site' }
  const [, sext] = splitExt(siteName)
  const real = await sniffExt(data)
  const ext = real || sext.toLowerCase()
  const mine = agentName(named.name, ext, sext)
  // (nothing to choose between: the agent read the name the site gives)
  if (!mine || nfc(mine) === nfc(siteName)) return { name: await asBefore(), by: 'site' }
  const t0 = Date.now()
  try {
    const r = await ask({ state: nameState({ goal, title, what: named.what, kind: ext, size: data?.length || 0, site: siteName, agent: mine }),
      question: NAME_QUESTION(), options: nameOptions(siteName, mine), timeoutMs })
    const p = r?.probabilities || {}
    const judged = { site: Number(p.site) || 0, agent: Number(p.agent) || 0, via: r?.via || '', ms: Date.now() - t0 }
    if (judged.site >= SITE_BAR && judged.site > judged.agent) return { name: await asBefore(), by: 'site', judged }
    return { name: mine, by: 'agent', judged }
  } catch (e) {
    return { name: mine, by: 'agent', judged: { error: String(e?.message || e).slice(0, 80), ms: Date.now() - t0 } }
  }
}
