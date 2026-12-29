// No model: what a reader would find in the made-up projects of rooms.mjs, by their fixed form only (a table's row with two dates, a bar's headings, a line that
// says what it is for). For counting calls without spending anything, and for the tests, which say what comes of these answers — not how well a model reads.
import { PICTURE_TASKS } from './rooms.mjs'

export const PICTURE_TEXT = `2027년 확대 일정\n\n| 일 | 시작 | 끝 |\n|---|---|---|\n${PICTURE_TASKS.map((r) => `| ${r.join(' | ')} |`).join('\n')}`
const DAY = /^\d{4}-\d{2}-\d{2}$/, none = { about: '', lead: '', starts: '', due: '', when: '', from: '' }
const later = (d, n) => new Date(Date.parse(d) + n * 86400_000).toISOString().slice(0, 10)
export function readAnswer(user) {
  const text = user.slice(user.indexOf('\n\n', user.indexOf('자료:')) + 2, user.lastIndexOf('\n\n답의 꼴')), found = []
  const add = (kind, quote, t, o = {}) => found.push({ ...none, kind, text: t.slice(0, 120), quote: quote.slice(0, 160), ...o })
  for (const raw of text.split('\n')) {
    const m = /^\[(m\d+) · ([^\]]*)\] (.*)$/.exec(raw), line = (m ? m[3] : raw).trim(), from = m?.[1] || '', cells = line.split('|').map((c) => c.trim()).filter(Boolean)
    const bar = /^■ (\d{4}-\d{2}-\d{2})[^~]*(?:~ (\d{4}-\d{2}-\d{2}))?/.exec(cells.at(-1) || '')
    if (bar && cells.length > 2) add('task', line, cells[1], { about: cells[0], starts: bar[1], due: later(bar[2] || bar[1], 6) })
    else if (cells.length >= 3 && DAY.test(cells.at(-1)) && DAY.test(cells.at(-2))) add('task', line, cells.at(cells.length > 4 ? 1 : 0), { about: cells.length > 4 ? cells[0] : '', lead: cells.length > 3 ? cells.at(-3) : '', starts: cells.at(-2), due: cells.at(-1) })
    else if (/사흘에서 10분|30건 이상|갱신하는 게 목표/.test(line)) add('aim', line, line, { from })
    else if (/도장은|자리는 정해졌어/.test(line)) add('done', line, line, { from })
    else if (/^\W*모의 감사는/.test(line)) add('date', line, '모의 감사를 한다', { due: /\d{4}-\d{2}-\d{2}/.exec(line)[0] })
    else if (/결정은 .*한다/.test(line)) add('role', line, line)
    else if (m && /초안을 만들어 줘|신청서 좀/.test(line)) add('task', line, line, { from })
  }
  return { found }
}
export function mergeAnswer(user) {
  const c = [...user.matchAll(/^(c[\d.]+) · (\S+(?: \S+)*?) · (.*) \(([^()]*)\)$/gm)].map(([, id, kind, body]) => ({ id, kind, body, text: body.split(' — ')[0].split(' · ')[0], about: /— ([^·]*)/.exec(body)?.[1].trim() || '', lead: /맡은 곳: ([^·]*)/.exec(body)?.[1].trim() || '', dated: /날짜: /.test(body) }))
  const names = [...new Set(c.filter((y) => y.kind === '할 일' && y.dated && y.about).map((y) => y.about))], steps = new Map(), aim = c.find((y) => y.kind === '이루려는 것')
  for (const y of c.filter((z) => z.dated)) { const s = steps.get(y.text) || { text: y.text, initiative: 0, lead: '', done: false, refs: [], dated: [] }; s.refs.push(y.id); s.dated.push(y.id); s.lead ||= y.lead; s.initiative ||= names.indexOf(y.about) + 1; steps.set(y.text, s) }
  const before = c.filter((y) => (y.kind === '할 일' && !y.dated) || y.kind === '이룬 것')
  return { purpose: { text: aim?.text || '', refs: aim ? [aim.id] : [] }, initiatives: names.map((title) => ({ title, about: `${title}을 이룬다`, lead: '', refs: c.filter((y) => y.about === title).map((y) => y.id), dated: [] })),
    prepare: before.length ? [{ text: before[0].text, done: before.some((y) => y.kind === '이룬 것'), refs: before.map((y) => y.id), dated: [] }] : [], steps: [...steps.values()], keep: c.filter((y) => y.kind === '역할').map((y) => y.id), drop: [] }
}
// the frame's places and the lines' checkpoints, by the numbers they were asked for (schema: the request's own)
export const placesOf = (schema) => (schema.properties.steps?.items.properties.step.enum || []).map((step, i) => ({ step, wire: 'result', level: 1 + (i % 4) }))
export function plannedLine(user, schema, was) {
  const levels = Object.keys(schema.properties.levels.properties), item = schema.properties.levels.properties[levels[0]].items
  if (!item.properties?.ref) return was
  const mine = [...user.matchAll(/^- ([sp]\d+) · (.*?)(?: — .*| · .*)? · l(\d+)/gm)].map(([, ref, text, l]) => ({ ref, text, l: `l${l}` }))
  return { ...was, levels: Object.fromEntries(levels.map((l) => [l, [...mine.filter((y) => y.l === l).map((y) => ({ text: y.text, ref: y.ref })), ...(was.levels[l] || []).slice(0, 1).map((y) => ({ text: y.text ?? y, ref: '' }))].map((y) => ({ ...(item.properties.milestone ? { milestone: '' } : {}), initiative: '', ...y }))])), abouts: Object.fromEntries(levels.map((l) => [l, `${l}에 이르렀다는 뜻`])) }
}
