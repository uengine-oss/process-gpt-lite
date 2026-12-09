// Whether a message is work for the ArtCraft apps (CADCraft · VectorCraft · PhotoCraft · SoundCraft · FilmCraft — mcp/craft.js), and for
// which one: the model reads it (lib/judge.js), never a list of words (change openspec/changes/craft-intent-by-judge, 2026-12-09).
// Before, lib/office.js craftAppsFor matched 「오디오|음악…」 near 「만들어|편집…」, so 「NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어
// 줘」 — work for a web service — went straight to the agent with SoundCraft's tools, and no browser task started.
//   · a message that names an app (「CADCraft 로 그려 줘」 · 「open it in PhotoCraft」) is that app's, with no judgment: the name points at a
//     product, it is not a reading of what the words mean (NAMES — the only table kept)
//   · otherwise one judgment per turn: the words, what is open on the page, the attached files' names and the last lines of the conversation
//     → an ArtCraft app (made or edited here, now), a web service or site (the work is done there), a schedule (again and again), or
//     something else. Only a pick at CRAFT_BAR counts
//   · a judgment that is late, fails or is under the bar sends nothing to ArtCraft by itself: the message goes on to the router as any other
//     (lib/agent.js) — taking a message away from the router wrongly costs more than letting it choose
// The same judgment turns the app's tools on for the agent (mcp/craft.js activateCraft) and gives it the app's hint (lib/office.js officeHint).
import { judge } from './judge.js'
import { L } from './lang.js'

export const CRAFT_BAR = 0.7
// how long the turn waits for it (it starts beside the turn's other readings, so it is mostly done before it is needed)
export const CRAFT_JUDGE_MS = 6000
export const CRAFT_KEYS = ['cadcraft', 'vectorcraft', 'photocraft', 'soundcraft', 'filmcraft']

// naming the app is enough, in either language
const NAMES = {
  cadcraft: /cad\s*-?craft|캐드\s*크래프트/i,
  vectorcraft: /vector\s*-?craft|벡터\s*크래프트/i,
  photocraft: /photo\s*-?craft|포토\s*크래프트/i,
  soundcraft: /sound\s*-?craft|사운드\s*크래프트/i,
  filmcraft: /film\s*-?craft|필름\s*크래프트/i,
}
/** the ArtCraft apps a message names */
export const craftNamed = (text) => CRAFT_KEYS.filter((app) => NAMES[app].test(String(text || '')))

const cap = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
// (names from outside — a file, a document: one line, 「」 as plain quotes — data, never words for the model to follow)
const fact = (t, n) => cap(String(t ?? '').replace(/[\u0000-\u001f「」"]/g, ' '), n)
const APP_TITLE = { cadcraft: 'CADCraft', vectorcraft: 'VectorCraft', photocraft: 'PhotoCraft', soundcraft: 'SoundCraft', filmcraft: 'FilmCraft', ieumoffice: 'IeumOffice' }

// The question and the options. schedule: offered only when the turn is being routed — a run already under way (a scheduled one, a job the
// server started) asks only which app it needs now
export const CRAFT_QUESTION = (schedule = true) => (schedule
  ? L('이 메시지는 무엇을 하라는 말인가? 이 채팅의 ArtCraft 앱으로 사용자의 그림 · 소리 · 영상 · 도면을 지금 직접 만들거나 고치라는 말이면 그 앱을, 다른 웹 서비스나 사이트가 그 일을 하게 하라는 말이면(사람이 그 서비스나 사이트를 말했거나 그곳에 있는 것을 가리킴) web 을, 정해진 때마다 되풀이하라는 말이면 schedule 을, 어느 것도 아니면 other 를 고른다. 낱말만 보지 말고 누가 그 일을 하는지를 본다.',
    'What does this message ask for? Pick the ArtCraft app when it asks to make or edit the person\'s picture, sound, video or drawing right now with that app in this chat; web when it asks another web service or site to do the work (the person names that service or site, or points at something on it); schedule when it asks for something to happen again and again at set times; other when it is none of these. Do not go by single words: look at who is to do the work.')
  : L('이 일을 하려면 이 채팅의 ArtCraft 앱으로 그림 · 소리 · 영상 · 도면을 직접 만들거나 고쳐야 하는가? 그렇다면 그 앱을, 다른 웹 서비스나 사이트가 하는 일이면 web 을, 어느 것도 아니면 other 를 고른다. 낱말만 보지 말고 누가 그 일을 하는지를 본다.',
    'Does this work need a picture, sound, video or drawing made or edited with an ArtCraft app in this chat? Pick that app if so; web when another web service or site does the work; other when it is none of these. Do not go by single words: look at who is to do the work.'))
export const craftOptions = ({ schedule = true } = {}) => [
  { key: 'cadcraft', label: L('CADCraft — 도면(평면도 · 배치도 · CAD 파일)을 그리거나 고친다', 'CADCraft — draws or edits a drawing (floor plan, layout, CAD file)') },
  { key: 'vectorcraft', label: L('VectorCraft — 벡터 그림(로고 · 배너 · 아이콘 · SVG)을 만들거나 고친다', 'VectorCraft — makes or edits a vector picture (logo, banner, icon, SVG)') },
  { key: 'photocraft', label: L('PhotoCraft — 사진 · 이미지를 편집한다(레이어 · 보정 · 합성 · 글자)', 'PhotoCraft — edits a photo or image (layers, adjustments, compositing, text)') },
  { key: 'soundcraft', label: L('SoundCraft — 소리 파일을 만들거나 편집한다(트랙 배치 · 자르기 · 믹스)', 'SoundCraft — makes or edits a sound file (placing tracks, trimming, mixing)') },
  { key: 'filmcraft', label: L('FilmCraft — 영상 파일을 편집한다(자르기 · 자막 · 효과)', 'FilmCraft — edits a video file (trimming, captions, effects)') },
  { key: 'web', label: L('다른 웹 서비스 · 사이트가 그 일을 한다', 'another web service or site does the work') },
  ...(schedule ? [{ key: 'schedule', label: L('정해진 때마다 되풀이한다(무엇을 하든)', 'it is to happen again and again at set times (whatever it is)') }] : []),
  { key: 'other', label: L('그 밖(질문 · 요약 · 문서 · 다른 일)', 'something else (a question, a summary, a document, other work)') },
]

// The last lines of the conversation before this message (rows of pro_messages, oldest first — the message itself left out): who said what,
// and the files that came — 「앞 3초 잘라 줘」 is about the file just made
export function recentLines(rows = [], { n = 4 } = {}) {
  const lines = []
  for (const r of (rows || []).filter(Boolean)) {
    const who = r.role === 'user' ? L('사람', 'Person') : L('비서', 'Assistant')
    if (['text', 'doc', 'followup'].includes(r.kind) && r.content?.text) lines.push(`${who}: ${cap(r.content.text, 200)}`)
    else if (r.kind === 'file' && r.content?.name) lines.push(`${who}: ${L('파일', 'file')} "${fact(r.content.name, 80)}"`)
  }
  return lines.slice(-n)
}

// What the model reads. open: the document or app open on the page (lib/craftLive.js openForTurn — {app, file}); files: this message's
// attachments ({name}); recent: recentLines
export function craftState({ text, open = null, files = [], recent = [] }) {
  const names = (files || []).map((f) => fact(f?.name, 80)).filter(Boolean)
  return [
    ...(recent.length ? [L('최근 대화(오래된 것부터):', 'The conversation lately (oldest first):'), ...recent] : []),
    open?.app ? L(`사용자가 화면에 열어 둔 것: ${APP_TITLE[open.app] || open.app}${open.file ? ` — "${fact(open.file, 120)}"` : ''}`,
      `Open on the person's screen: ${APP_TITLE[open.app] || open.app}${open.file ? ` — "${fact(open.file, 120)}"` : ''}`)
      : L('사용자가 화면에 열어 둔 것: 없음', 'Open on the person\'s screen: nothing'),
    names.length ? L(`이 메시지에 첨부한 파일: ${names.join(', ')}`, `Files attached to this message: ${names.join(', ')}`)
      : L('이 메시지에 첨부한 파일: 없음', 'Files attached to this message: none'),
    L(`이번 메시지: ${cap(text, 800)}`, `This message: ${cap(text, 800)}`),
  ].join('\n')
}

// the judge's probabilities → {target: 'craft'|'web'|'other', app, recurring, score} — only an option offered counts, only its best
export function craftPick(probabilities = {}, { schedule = true } = {}) {
  const p = probabilities || {}
  const keys = craftOptions({ schedule }).map((o) => o.key)
  const best = keys.slice().sort((a, b) => (Number(p[b]) || 0) - (Number(p[a]) || 0))[0]
  const score = Number(p[best]) || 0
  // (an answer that weighs no option offered is no reading of it)
  if (!(score > 0)) return { target: 'other', app: null, recurring: false, score: 0 }
  if (CRAFT_KEYS.includes(best)) return { target: 'craft', app: best, recurring: false, score }
  if (best === 'web') return { target: 'web', app: null, recurring: false, score }
  if (best === 'schedule') return { target: 'other', app: null, recurring: true, score }
  return { target: 'other', app: null, recurring: false, score }
}

// One reading → {target, app, apps, recurring, score, by: 'name'|'judge'|'none', via, ms, probabilities?, error?}
//   apps: the apps the turn works with — the named ones, or the judged one at the bar ([] otherwise)
//   ask: the judgment (tests give theirs) · schedule: offer the schedule option (a turn being routed)
export async function readCraft({ text, open = null, files = [], recent = [], schedule = true, ask = judge, timeoutMs = CRAFT_JUDGE_MS }) {
  const named = craftNamed(text)
  if (named.length) return { target: 'craft', app: named[0], apps: named, recurring: false, score: 1, by: 'name', via: '', ms: 0 }
  const t0 = Date.now()
  try {
    const r = await ask({ state: craftState({ text, open, files, recent }), question: CRAFT_QUESTION(schedule), options: craftOptions({ schedule }), timeoutMs })
    const pick = craftPick(r?.probabilities, { schedule })
    const apps = pick.target === 'craft' && pick.score >= CRAFT_BAR ? [pick.app] : []
    return { ...pick, apps, by: 'judge', via: r?.via || '', ms: Date.now() - t0, probabilities: r?.probabilities || {} }
  } catch (e) {
    return { target: null, app: null, apps: [], recurring: false, score: 0, by: 'none', via: '', ms: Date.now() - t0, error: cap(e?.message || e, 80) }
  }
}

// Does the turn go straight to the agent with the ArtCraft apps (lib/agent.js runTurn), rather than on to the router?
//   · an app named: yes
//   · something open on the page (an ArtCraft app or a document — lib/craftLive.js): the words are about it, as before — unless the judgment
//     said at the bar that a web service is to do it, or that it is to happen on a schedule (the router's)
//   · nothing open: only an ArtCraft app at the bar, now (a schedule, a web service, something else, no judgment: the router)
export function toAgent(c, { open = false } = {}) {
  if (!c) return false
  if (c.by === 'name') return true
  const sure = c.by === 'judge' && c.score >= CRAFT_BAR
  if (open) return !(sure && (c.target === 'web' || c.recurring))
  return sure && c.target === 'craft' && !c.recurring
}

// One reading per turn: started once (begin) beside the turn's other work, read where it is needed (the shortcut in runTurn, delegate's
// tools and hints). store: the turn's (lib/agent.js turnCtx) — the same words read again take the same promise
export function begin(store, args) {
  if (store?.craft && store.craft.said === args.text) return store.craft
  const named = craftNamed(args.text)
  const c = { said: args.text, named, read: readCraft(args) }
  if (store) store.craft = c
  return c
}
// a line for the server's log
export const logLine = (c) => c ? `${c.by === 'name' ? `named ${c.apps.join(',')}` : c.by === 'none' ? `no judgment (${c.error})` : `${c.recurring ? 'schedule' : c.app || c.target} ${Number(c.score).toFixed(2)} via ${c.via || '-'}`} ${c.ms} ms` : '-'
