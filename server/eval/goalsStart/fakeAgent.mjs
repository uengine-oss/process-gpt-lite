// No deep agent: what one that follows prompts/agent.md does, step by step, with the real tools (lib/projectGoalAgent.js — called straight, or as given: via). What it "thinks"
// is asked of call(system, text, { schema: { name, schema } }) — a test's stand-in for the model, given one part at a time as the tools hand it out.
// on: { read(piece, text), note(piece, found), tool(name, args, answer) } — a test's own hand in it · parallel: pieces read side by side
import * as P from '../../lib/projectGoalParts.js'
import * as M from '../../lib/projectReadMerge.js'
import { callGoals } from '../../lib/projectGoalAgent.js'
import { readSchema } from '../../lib/projectRead.js'
import { goalsSkill, promptOf } from '../../lib/projectGoals.js'

const sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms) }), uniq = (x) => [...new Set(x)], all = (text, re) => uniq([...text.matchAll(re)].map((m) => m[1]))
export class Refused extends Error {}
export function fakeAgent(call, { on = {}, parallel = 4, log = [], via = null, row: mine = '', handRows = null } = {}) {
  const turn = async ({ userId, conv, message, signal, onEvent }) => {
    const run = /\(run\): (\S+)/.exec(message)[1], sk = await goalsSkill(), R = sk.rules
    const tool = async (name, args = {}) => {
      if (signal.aborted) throw new Refused('stopped')
      const r = await (via ? via(name, { run, ...args }) : callGoals({ id: userId }, name, { run, ...args }, { conv })), out = r.content[0].text
      log.push({ name, args, out, error: !!r.isError })
      await on.tool?.(name, args, out)
      if (r.isError) throw Object.assign(new Refused(out), { tool: name })
      return out[0] === '{' ? JSON.parse(out) : out
    }
    const paged = async (name, args) => {
      let text = ''
      for (let page = 1, n = 1; page <= n; page++) { const s = await tool(name, { ...args, page }), m = /^\[(\d+)\/(\d+)쪽\]\n/.exec(s); if (m) n = Number(m[2]); text += m ? s.slice(m[0].length).replace(/\n\[이어서 page \d+ 을 부른다\]$/, '') : s }
      return text
    }
    const think = (label, text, schema) => call(promptOf(sk, label === 'new' ? 'merge-new' : label.split('_')[0]), `${text}\n\n답의 꼴: 도구의 칸`, { schema: { name: `goals_${label}`, schema } })
    // (told what is wrong with it: the same again — taken then for what stands)
    const hand = async (name, args) => { const r = await tool(name, args); return r.again ? tool(name, args) : r }
    try {
      if (mine) return await writeRows([mine])
      const open = /지금 할 것: /.test(message) ? message.slice(message.search(/^프로젝트 이름: /m)) : await paged('goals_open'), step = /지금 할 것: (\S+)/.exec(open)[1], kind = /\(kind\): (\S+)/.exec(message)?.[1]
      // (short material came with the request: noted at once, and put in order from the numbers the notes give back)
      const here = [...open.matchAll(/^## 조각 (\[(r\d+)\][\s\S]*?)(?=^## (?:조각 \[r\d+\]|정리의 쓰는 법))/gm)], given = step === 'read' && (here.length || open.includes('자료에서 찾은 것(번호'))
      let next = step === 'first' || step === 'frame' ? open : ''
      if (given) {
        const found = (await Promise.all(here.map(async ([, text, piece]) => { await on.read?.(piece, text); const { found: f } = await think('read', `자료: ${text}`, readSchema()); const r = await tool('goals_note', { piece, found: (await on.note?.(piece, f)) ?? f }); return r.found || [] }))).flat()
        const list = `${open.slice(open.lastIndexOf('자료에서 찾은 것(번호'))}\n${found.join('\n')}`
        next = await hand('goals_sort', { ...await think('merge', list, M.mergeSchema()), skip: [], more: false })
      } else if (step === 'read') {
        const todo = [...open.matchAll(/^- (r\d+) · (.*)$/gm)].filter((m) => !/· 읽음\(\d+\)$/.test(m[2])).map((m) => m[1])
        const one = async () => {
          for (let piece; (piece = todo.shift());) {
            let text
            try { text = await tool('goals_read', { piece }) } catch (e) { if (!(e instanceof Refused) || signal.aborted) throw e; todo.length = 0; return }
            await on.read?.(piece, text)
            const { found } = await think('read', `자료: ${text}`, readSchema())
            await tool('goals_note', { piece, found: (await on.note?.(piece, found)) ?? found })
          }
        }
        await Promise.all(Array.from({ length: parallel }, one))
        next = await hand('goals_sort', { ...await think('merge', await paged('goals_step', { step: 'sort' }), M.mergeSchema()), skip: [], more: false })
      }
      const after = step !== 'read' ? step : /^받았다\. 이어서: (\S+)/.exec(typeof next === 'string' ? next : '')?.[1] || /지금 할 것: (\S+)/.exec(await paged('goals_open'))[1]
      if (after === 'first') await hand('goals_first', await think('start', typeof next === 'string' && next ? next : await paged('goals_step', { step: 'first' }), P.startSchema(R)))
      if (after === 'match') await hand('goals_match', await think('new', await paged('goals_step', { step: 'match' }), { type: 'object' }))
      if (after === 'frame') {
        const text = next || await paged('goals_step', { step: 'frame' }), at = text.indexOf('다가오는 마일스톤'), schema = P.frameSchema(R, { confirmed: all(text, /^- (g\d+): /gm).length, ms: all(text.slice(at), /^(k\d+) · \d/gm), items: all(text, /^- ([sp]\d+) · /gm) })
        const j = await think('frame', text, schema)
        await hand('goals_frame', { ...j, wires: Object.entries(j.wires || {}).map(([wire, w]) => ({ wire, ...w })) })
      }
      if (['frame', 'rows'].includes(after)) {
        const rows = /남은 줄: (.*)/.exec(await paged('goals_open'))[1].split(', ').filter((k) => k !== '없음')
        if (handRows) await handRows(rows)
        else await writeRows(rows)
      }
      onEvent({ type: 'token', content: '끝' })
      async function writeRows(rows) {
        const one = async () => {
          for (let row; (row = rows.shift());) {
            const whole = await paged('goals_step', { step: 'rows', row }), text = whole.slice(whole.indexOf('goals_row 도구의 칸')), own = text.slice(text.lastIndexOf('이번에 쓸 줄')), planned = own.includes('이 줄에 놓을 일(')
            const names = all(text, /^- (k\d+) · \d/gm), dated = [...own.matchAll(/^l(\d+) .* — (?:(k\d+) · .*까지|마지막 마일스톤 뒤.*)$/gm)], n = dated.length || own.split('\n')[1].split(' → ').length
            const may = names.length ? Array.from({ length: n }, (_, i) => (dated.length ? [dated[i][2]].filter(Boolean) : names)) : null
            const plan = planned ? { initiatives: all(own, /^- (i\d+) · /gm), items: all(own, /^- ([sp]\d+) · /gm) } : null
            const j = await think(`wire_${row}`, text, P.wireSchema({ levels: Array.from({ length: n }, (_, i) => `${i + 1}`) }, 1, n, may, plan)).catch((e) => { if (e instanceof Refused) throw e; return null })
            if (!j) continue
            const levels = Object.entries(j.levels || {}).map(([l, checks]) => ({ level: Number(l.slice(1)), about: j.abouts?.[l] || '', checks: checks.map((c) => ({ milestone: '', initiative: '', ref: '', ...(typeof c === 'string' ? { text: c } : c) })) }))
            await hand('goals_row', { row, levels, evidence: j.evidence || [] }).catch((e) => { if (signal.aborted) throw e })
          }
        }
        await Promise.all(Array.from({ length: parallel }, one))
      }
    } catch (e) {
      if (signal.aborted) return
      if (!(e instanceof Refused)) onEvent({ type: 'error', message: `모델: ${e.message}` })
      await sleep(5)
    }
  }
  const stopped = []
  return { turn, stop: async ({ conv }) => { stopped.push(conv); return true }, stopped, log }
}
