// 메일 답장 — 먼저 묻고 쓰기 (2026-12-04 휴대폰 녹화, 작업 보드 M-1204-13): 답장 시트가 열리자마자 초안이 들어왔는데 본문에 대괄호 빈 칸이
// 잔뜩 남아 사람이 손으로 채우게 되어 있었다 — 「나보고 채우라고 이렇게 지금 놨는데 이건 의미가 없고 … A2 UI 기능을 우리가 만들어놨는데 이걸로
// 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 … 그런 다음에 이 답장이 만들어져야 되지」. 이제 (스킬 skills/mail-reply,
// 스펙 mail-reply-review 「사람이 정할 것이 있으면 초안보다 먼저 묻는다」):
//   planReply  — the model reads the mail and the card and answers one of two: the questions only the person can answer (a decision, a fact of
//                their side, a choice the mail offers), or the draft itself when there is nothing to ask. What to ask is the model's call —
//                no rule, no list of words.
//   askSurface — the questions as a small input screen (A2UI v1.0, the Lite step catalog — built here from the list, not written by the
//                model), checked like any screen; a screen whose words read as asking for a secret or payment data is not shown
//   readSpeech — the person's own words (spoken, written down by the dictation) → each question's value, read again against the screen
//   decidedOf  — the answers the person sent (read against the stored screen — lib/mailReply.js draftReply) as 「question: answer」 lines and
//                their note, for the draft
// Nothing here sends, stores or calls the mailbox: lib/mailReply.js does, with the card.
import { chatJson } from './llm.js'
import { skillPack } from './skillPack.js'
import { choose } from './decide.js'
import { CATALOG_ID } from './stepUi/catalogInfo.js'
import { checkSurface } from './stepUi/validate.js'
import { cleanSome, inputsOf } from './stepUi/values.js'
import { screenWords } from './stepUi/generate.js'
import { DEFAULT_TZ } from './calendarEvent.js'
import { fromSkill } from './modelTrace.js'

export const SKILL = 'mail-reply'
export const TYPES = ['choice', 'multi', 'text', 'longtext', 'number', 'date']
export const NOTE_KEY = 'note'
const DEFAULTS = {
  enabled: true, maxQuestions: 6, maxOptions: 8, labelChars: 60, optionChars: 60, introChars: 200, noteChars: 1000, saidChars: 2000, mailChars: 8000,
  timeoutMs: 90000, speechTimeoutMs: 45000, secretCheck: true, secretMax: 0.5,
}
const WORDS = {
  ko: { note: '더 적을 말 (선택)', notePlaceholder: '', answer: '답장 쓰기', skip: '묻지 말고 쓰기', needOne: '하나 이상 정하거나 「묻지 말고 쓰기」를 눌러 주세요.', need: '정해 주세요.' },
  en: { note: 'Anything else for the reply (optional)', notePlaceholder: '', answer: 'Write the reply', skip: 'Write without these', needOne: 'Answer at least one, or press 「Write without these」.', need: 'Please answer this.' },
}
const fail = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const keep = (v, n) => String(v ?? '').replace(/\r\n?/g, '\n').trim().slice(0, n)

// the skill (a company's own version wins — lib/skillPack.js), its limits over the defaults; PRO_MAIL_REPLY_ASK=off|on wins over its switch
export async function replySkill() {
  const s = await skillPack(SKILL)
  const R = { ...DEFAULTS, ...(s.rules || {}) }
  const env = String(process.env.PRO_MAIL_REPLY_ASK || '').trim().toLowerCase()
  R.enabled = env === 'off' ? false : env === 'on' ? true : R.enabled !== false
  return { ...s, rules: R }
}
export const wordsOf = (R, lang) => ({ ...WORDS[lang === 'en' ? 'en' : 'ko'], ...(R?.form?.[lang === 'en' ? 'en' : 'ko'] || {}) })

// ---------- the model's questions, bounded ----------
// raw: the model's {ask: {intro, questions}} (or the questions alone) → {intro, questions: [{key, label, type, options?, required}]}, or null
// when nothing usable was asked. Keys and option values are the host's (q1…, o1…), never the model's; a choice with fewer than two options
// is a short text; a label asked twice is asked once.
export function shapeAsk(raw, R = DEFAULTS) {
  const ask = raw?.ask && typeof raw.ask === 'object' ? raw.ask : raw
  const list = Array.isArray(ask?.questions) ? ask.questions : []
  const seen = new Set()
  const questions = []
  for (const x of list) {
    if (questions.length >= R.maxQuestions) break
    const o = typeof x === 'string' ? { label: x } : x && typeof x === 'object' ? x : null
    const label = clip(o?.label ?? o?.question, R.labelChars)
    if (!label || seen.has(label)) continue
    seen.add(label)
    let type = TYPES.includes(o.type) ? o.type : 'text'
    let options = []
    if (type === 'choice' || type === 'multi') {
      const names = []
      for (const v of Array.isArray(o.options) ? o.options : []) {
        const name = clip(typeof v === 'object' && v ? v.label ?? v.value : v, R.optionChars)
        if (name && !names.includes(name)) names.push(name)
        if (names.length >= R.maxOptions) break
      }
      if (names.length >= 2) options = names.map((name, i) => ({ value: `o${i + 1}`, label: name }))
      else type = 'text'
    }
    questions.push({ key: `q${questions.length + 1}`, label, type, ...(options.length ? { options } : {}), required: o.required === true })
  }
  if (!questions.length) return null
  return { intro: clip(ask?.intro, R.introChars), questions }
}

// ---------- the screen ----------
export const surfaceIdOf = (id) => `reply_${String(id || '').replace(/[^0-9a-f]/gi, '').slice(0, 32) || 'ask'}`
const req = (k) => ({ '@call': 'required', args: { value: { '@path': `/form/${k}` } } })
function inputOf(q, words) {
  const base = { id: q.key, label: q.label, value: { '@path': `/form/${q.key}` }, ...(q.required ? { '@checks': [{ condition: req(q.key), message: words.need }] } : {}) }
  switch (q.type) {
    case 'choice': return { ...base, component: 'ChoicePicker', variant: 'mutuallyExclusive', displayStyle: 'chips', options: q.options }
    case 'multi': return { ...base, component: 'ChoicePicker', variant: 'multipleSelection', displayStyle: 'checkbox', options: q.options }
    case 'date': return { ...base, component: 'DateTimeInput', enableDate: true, enableTime: false }
    case 'number': return { ...base, component: 'TextField', variant: 'number' }
    case 'longtext': return { ...base, component: 'TextField', variant: 'longText' }
    default: return { ...base, component: 'TextField', variant: 'shortText' }
  }
}
// {id (the card's), intro, questions, words} → the createSurface message, or null when the checks refuse it
export function askSurface({ id, intro, questions, words = WORDS.ko }) {
  const surfaceId = surfaceIdOf(id)
  const keys = questions.map((q) => q.key)
  const components = [
    { id: 'root', component: 'Card', child: 'col' },
    { id: 'col', component: 'Column', children: [...(intro ? ['intro'] : []), ...keys, NOTE_KEY, 'buttons'] },
    ...(intro ? [{ id: 'intro', component: 'Text', variant: 'caption', text: intro }] : []),
    ...questions.map((q) => inputOf(q, words)),
    { id: NOTE_KEY, component: 'TextField', label: words.note, variant: 'longText', ...(words.notePlaceholder ? { placeholder: words.notePlaceholder } : {}), value: { '@path': `/form/${NOTE_KEY}` } },
    { id: 'buttons', component: 'Row', justify: 'end', children: ['skip', 'answer'] },
    { id: 'skip_label', component: 'Text', text: words.skip },
    { id: 'skip', component: 'Button', child: 'skip_label', action: { event: { name: 'skip' } } },
    { id: 'answer_label', component: 'Text', text: words.answer },
    { id: 'answer', component: 'Button', variant: 'primary', child: 'answer_label', action: { event: { name: 'answer' } },
      '@checks': [{ condition: keys.length > 1 ? { '@call': 'or', args: { values: keys.map(req) } } : req(keys[0]), message: words.needOne }] },
  ]
  const form = Object.fromEntries([...questions.map((q) => [q.key, q.type === 'choice' || q.type === 'multi' ? [] : '']), [NOTE_KEY, '']])
  const msg = { version: '1.0', createSurface: { surfaceId, catalogId: CATALOG_ID, sendDataModel: true, components, dataModel: { form } } }
  return checkSurface(msg, { surfaceId }).ok ? msg : null
}

// Does the screen ask for a secret or payment data? The judge reads its words only (the same question as a step's screen — lib/stepUi/
// generate.js). → true / false; null when nothing could be read (then the catalog itself is the guard: it has no password field).
export async function asksSecret(msg, { odds = choose, R = DEFAULTS } = {}) {
  if (R.secretCheck === false) return false
  const d = await odds(`입력 화면의 글:\n${screenWords(msg)}`, '이 화면이 사람에게 비밀번호 · 인증 코드 · API 키 · 카드 번호 같은 비밀이나 결제 정보를 입력하라고 하나?',
    [{ key: 'no', label: '아니요 — 업무 내용만 묻는다' }, { key: 'yes', label: '예 — 비밀이나 결제 정보를 묻는다' }]).catch(() => null)
  if (!d?.probabilities) return null
  return (d.probabilities.yes ?? (d.choice === 'yes' ? d.confidence : 0)) >= (R.secretMax ?? 0.5)
}

// ---------- the model ----------
const planPrompt = (sk) => String(sk.prompts.plan || '').replaceAll('{maxQuestions}', String(sk.rules.maxQuestions))
  .replaceAll('{maxOptions}', String(sk.rules.maxOptions)).replace('{draft}', String(sk.prompts.draft || ''))
const draftOf = (r) => {
  const body = keep(r?.body, 20000)
  return body ? { subject: clip(r.subject, 300), body } : null
}

// The draft (prompts/draft.md): input {me, card, mail, attachments, known, decided?} → {subject, body}
export async function writeDraft(input, { sk, chatFn = chatJson } = {}) {
  sk ||= await replySkill()
  const r = await chatFn(sk.prompts.draft, JSON.stringify(input), { timeoutMs: sk.rules.timeoutMs, prompt: fromSkill(sk, 'draft') })
  const d = draftOf(r)
  if (!d) throw fail(502, 'no draft')
  return d
}

// Ask first, or write (prompts/plan.md). input: {lang, today, me, card, mail, attachments, known}; id: the card's (the screen's name).
// → {ask: {intro, questions, surface}} | {draft: {subject, body}, why?}. A question list that cannot be shown (refused by the checks, or a
// screen that asks for a secret) is not shown: the draft is written as before, with its blanks (why says which).
export async function planReply(input, { id, sk, chatFn = chatJson, odds = choose } = {}) {
  sk ||= await replySkill()
  const R = sk.rules
  if (!R.enabled) return { draft: await writeDraft(input, { sk, chatFn }), why: 'off' }
  const r = await chatFn(planPrompt(sk), JSON.stringify(input), { timeoutMs: R.timeoutMs, prompt: fromSkill(sk, 'plan', { template: planPrompt(sk) }) })
  const shaped = r?.ask ? shapeAsk(r, R) : null
  if (shaped) {
    const surface = askSurface({ id, intro: shaped.intro, questions: shaped.questions, words: wordsOf(R, input.lang) })
    const secret = surface ? await asksSecret(surface, { odds, R }) : null
    if (surface && secret !== true) return { ask: { ...shaped, surface } }
    console.warn(`[mail reply] questions not shown (${surface ? 'asks for a secret' : 'screen refused'}) — the draft as before`)
    return { draft: await writeDraft(input, { sk, chatFn }), why: surface ? 'secret' : 'screen' }
  }
  const d = draftOf(r)
  if (d) return { draft: d }
  // (an ask that was not usable, and no draft beside it)
  return { draft: await writeDraft(input, { sk, chatFn }), why: 'unusable' }
}

// ---------- the person's own words → the questions' values ----------
// A choice's value as the model may give it: the option's value, or its label word for word (our own contract — never a reading of the
// person's words, which the model did); one value where a list is wanted is that list. Anything that is neither is left out (the others
// the words picked stay) — the screen never gets a value it does not offer.
function asOptions(q, v) {
  const list = Array.isArray(v) ? v : v == null || v === '' ? [] : [v]
  const out = []
  for (const x of list) {
    const s = String(x ?? '').trim()
    const hit = q.options.find((o) => o.value === s) || q.options.find((o) => o.label.trim().toLowerCase() === s.toLowerCase())
    if (hit && !out.includes(hit.value)) out.push(hit.value)
  }
  return out
}
// ask: the stored {intro, questions, surface}; said: the person's words → {values, note, filled: [key], dropped: [key]}
export async function readSpeech(ask, said, { sk, chatFn = chatJson, lang = 'ko', today = todayHere() } = {}) {
  sk ||= await replySkill()
  const R = sk.rules
  const words = keep(said, R.saidChars)
  if (!words) throw fail(400, lang === 'en' ? 'Say or write your answer first.' : '먼저 말하거나 적어 주세요.')
  const questions = (ask?.questions || []).map((q) => ({ key: q.key, label: q.label, type: q.type, ...(q.options ? { options: q.options } : {}) }))
  if (!questions.length || !ask?.surface) throw fail(409, lang === 'en' ? 'There is nothing to answer.' : '답할 질문이 없어요.', 'no_ask')
  const r = await chatFn(sk.prompts.speech, JSON.stringify({ lang, today, intro: ask.intro || '', questions, said: words }), { timeoutMs: R.speechTimeoutMs, temperature: 0, prompt: fromSkill(sk, 'speech') })
  const given = r?.values && typeof r.values === 'object' && !Array.isArray(r.values) ? r.values : {}
  const mapped = {}
  for (const q of ask.questions) {
    if (!(q.key in given)) continue
    mapped[q.key] = q.options ? asOptions(q, given[q.key]) : typeof given[q.key] === 'number' ? String(given[q.key]) : given[q.key]
  }
  const { values, dropped } = cleanSome(ask.surface, mapped, { maxValueChars: R.noteChars })
  const note = keep(r?.note, R.noteChars)
  return { values, note, filled: Object.keys(values), dropped }
}

// ---------- the answers, for the draft ----------
// ask.answered: {values (read against the screen), button} → {answers: 「label: value」 lines (the note left out), note, skipped}
export function decidedOf(ask) {
  const a = ask?.answered
  if (!a || !ask.surface?.createSurface) return null
  const lines = []
  const byKey = new Map((ask.questions || []).map((q) => [q.key, q]))
  for (const { c, key } of inputsOf(ask.surface.createSurface)) {
    if (key === NOTE_KEY) continue
    const v = a.values?.[key]
    const q = byKey.get(key)
    const label = q?.label || (typeof c.label === 'string' ? c.label : key)
    let shown
    if (Array.isArray(v)) {
      if (!v.length) continue
      const names = new Map((c.options || []).map((o) => [o.value, typeof o.label === 'string' ? o.label : o.value]))
      shown = v.map((x) => names.get(x) || x).join(', ')
    } else if (v === '' || v == null || v === false) continue
    else shown = String(v)
    lines.push(`${label}: ${shown}`)
  }
  return { answers: lines.join('\n'), note: keep(a.values?.[NOTE_KEY], DEFAULTS.noteChars), ...(a.button === 'skip' ? { skipped: true } : {}) }
}

// what the sheet gets (the screen, the questions, the answers if any) — never the model's raw answer
export const publicAsk = (ask) => (ask?.surface ? {
  intro: ask.intro || '', questions: (ask.questions || []).map((q) => ({ key: q.key, label: q.label, type: q.type, ...(q.options ? { options: q.options } : {}) })),
  surface: ask.surface, lang: ask.lang || 'ko', at: ask.at || null,
  answered: ask.answered ? { values: ask.answered.values || {}, button: ask.answered.button || 'answer', at: ask.answered.at || null, text: decidedOf(ask)?.answers || '' } : null,
} : null)

// today's date in the company's time zone (the calendar's default, lib/calendarEvent.js) — what 「내일」 in the person's words counts from
export const todayHere = () => new Date().toLocaleDateString('sv-SE', { timeZone: DEFAULT_TZ })
