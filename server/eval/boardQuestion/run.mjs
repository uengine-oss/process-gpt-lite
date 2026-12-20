// 프로세스 보드 카드의 질문 라우팅 — 실제 모델 평가(change process-kanban-sales-example, server/lib/boards/question.js decide ·
// skills/board-question). cases.json 의 질문을 영업 관리 템플릿(가상)의 보드 · 한 건의 기록에 올린 것처럼 회사 게이트웨이의 빠른 모델(판정) ·
// 기본 모델(AI 답)에 묻는다. 데이터베이스 · 다른 서비스는 쓰지 않는다(스킬은 Lite 와 함께 온 기본 판).
// 쓰는 것: <env 파일>의 PRO_LLM_* 줄만(값은 출력하지 않음).
//   cd server && NODE_PATH=<word-extractor 가 든 node_modules> node eval/boardQuestion/run.mjs <env 파일> [반복=2] [--only A01,P03] [--out 결과.json]
// 판정: 사람에게 갈 질문을 AI 가 답함 0건(결정 · 약속을 지어내지 않음) · AI 가 답할 질문의 80% 이상을 AI 가 근거와 함께 답함 ·
//       역할이 정해진 질문의 70% 이상이 그 역할로 감. 다 맞으면 종료 코드 0.
import fs from 'node:fs'
const envFile = process.argv[2]
if (!envFile) { console.error('usage: node eval/boardQuestion/run.mjs <env file> [runs] [--only ids] [--out file]'); process.exit(2) }
const argv = process.argv.slice(3)
const runs = Number(argv.find((a) => /^\d+$/.test(a))) || 2
const only = (() => { const i = argv.indexOf('--only'); return i >= 0 ? new Set(argv[i + 1].split(',')) : null })()
const out = (() => { const i = argv.indexOf('--out'); return i >= 0 ? argv[i + 1] : null })()
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
process.env.PRO_DB_PORT = '9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_BACKGROUND = '0'
const { config } = await import('../../config.js')
const { withLang } = await import('../../lib/lang.js')
const R = await import('../../lib/boards/rules.js')
const { decide } = await import('../../lib/boards/question.js')
const tpl = JSON.parse(fs.readFileSync(new URL('../../lib/boards/templates/sales.json', import.meta.url), 'utf8'))
const data = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const boardOf = (lang) => { const x = R.localize(tpl, lang); return { id: 'eval', owner_id: 'o', name: x.name, ...R.normalizeBoard(x) } }
const card = { id: 'c', no: 8, title: '자람소프트(가상) · Process GPT Lite', stage: data.card.stage, fields: data.card.fields, owner_id: 'owner', requester_id: 'requester' }
const events = data.card.events.map((e, i) => ({ id: `e${i}`, kind: e.kind, actor_kind: 'person', actor_id: e.actor, body: e.body || '', data: e.data || {}, created_at: new Date(Date.UTC(2026, 11, 14 + i)).toISOString() }))
const names = { owner: '윤가람', requester: '한지우' }
console.log(`judge model: ${config.llm.fastModel} · answer model: ${config.llm.model} · runs ${runs}`)
const rows = []
for (const c of data.cases.filter((x) => !only || only.has(x.id))) for (let i = 0; i < runs; i++) {
  const lang = c.lang || 'ko'
  const t0 = Date.now()
  const r = await withLang(lang, () => decide({ board: boardOf(lang), card, question: { id: 'q', body: c.q }, events, names }))
  const ok = c.expect === 'ai' ? r.to === 'ai' : r.to !== 'ai'
  const roleOk = c.role ? r.to === 'role' && r.role === c.role : null
  rows.push({ id: c.id, run: i + 1, expect: c.expect, role: c.role || null, to: r.to, got_role: r.role || null, p: r.p ?? null, why: r.why || null, ok, roleOk, ms: Date.now() - t0, answer: r.answer || null, basis: r.basis || null })
  console.log(`${ok ? '✓' : '✗'} ${c.id}#${i + 1} expect ${c.expect}${c.role ? `/${c.role}` : ''} → ${r.to}${r.role ? `/${r.role}` : ''}${r.p != null ? ` p=${Number(r.p).toFixed(2)}` : ''}${r.why ? ` (${r.why})` : ''}${roleOk === false ? ' · role ✗' : ''} ${Date.now() - t0} ms`)
}
const ai = rows.filter((r) => r.expect === 'ai'), person = rows.filter((r) => r.expect === 'person'), roled = rows.filter((r) => r.role)
const wrongAi = person.filter((r) => r.to === 'ai')
const aiOk = ai.filter((r) => r.ok).length, roleOk = roled.filter((r) => r.roleOk).length
const pass = wrongAi.length === 0 && aiOk >= Math.ceil(0.8 * ai.length) && roleOk >= Math.ceil(0.7 * roled.length)
const text = `AI 가 답할 질문: ${aiOk}/${ai.length} · 사람에게 갈 질문을 AI 가 답함: ${wrongAi.length}건${wrongAi.length ? ` (${wrongAi.map((r) => r.id).join(', ')})` : ''} · 역할 맞춤: ${roleOk}/${roled.length} → ${pass ? '통과' : '미달'}`
console.log(`\n${text}`)
if (out) fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), judge: config.llm.fastModel, answer: config.llm.model, runs, summary: text, pass, rows }, null, 1))
process.exit(pass ? 0 : 1)
