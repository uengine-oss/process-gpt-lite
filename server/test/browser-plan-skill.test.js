// 브라우저 작업의 계획은 그 작업이 맡은 스킬의 본문을 읽고 세운다 (변경 openspec/changes/notebooklm-sources-from-project-docs, 스펙 browser-handoff
// 「브라우저 작업의 계획은 맡은 스킬을 읽고 세운다」). 2026-12-20 PO 피드백: 「노트북엘엠에 소스로 넣을때부터 본뮨 내용의 링크를 쪼개어 하나씩 넣을
// 목록화를 그 사이에 한번 해줬어야하는 단계로 인식했느냐」 · 「스킬화를 통하여 … 관련한 유형의 작업을 위한 스킬 찾기를 우선하는 기본적인 틀」.
// 예전에는 계획이 목표만 읽었고, 스킬 본문은 움직이는 모델이 처음 read_skill 로 읽었다 — 스킬이 아는 「일의 꼴」(사이트 앞에 필요한 단계)이
// 작업 카드의 단계에 닿지 않았다.
//   BP-01 스킬을 맡은 작업: 계획 모델이 그 스킬의 이름 · 이름표 · 본문을 목표 다음에 받는다 — 스킬이 없으면 아무것도 더하지 않는다
//   BP-02 실제 NotebookLM 스킬의 「링크를 모아 둔 문서로 노트북을 만들 때」(왜 · 어떻게 · 언제 아닌가)가 계획에 닿는다 — 다른 사이트 스킬엔 없다
//   BP-03 본문은 한도까지만, 계획 모델의 답(JSON)은 그대로 단계가 된다 · 계획 호출은 판정처럼 effort low · 1,500 토큰(BP-01)
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.PRO_JUDGE_URL = ''
process.env.PRO_JUDGE_LLM = '0'
const B = await import('../lib/browser.js')
const { browserSkill } = await import('../lib/browserSkills.js')

const asked = []
const ask = async (o) => { asked.push(o); return { content: JSON.stringify({ title: '노트북 만들기', steps: ['a', 'b', 'c'] }) } }
const userOf = (o) => o.messages.find((m) => m.role === 'user').content

test('BP-01 스킬을 맡은 작업의 계획은 그 스킬의 본문을 목표 다음에 받는다 — 스킬이 없으면 더하지 않는다', async () => {
  asked.length = 0
  const sk = { name: 'demo-site', label: '데모 사이트' }
  const p = await B.plan('데모 사이트에서 보고서 만들기', '', '', sk, { ask, body: '## 이 사이트의 일\n1. 먼저 목록을 만든다' })
  assert.deepEqual(p, { title: '노트북 만들기', steps: ['a', 'b', 'c'] })
  // the call is asked as the judgments are: effort low, a short answer (the plan is a small JSON)
  assert.equal(asked[0].effort, 'low')
  assert.equal(asked[0].maxTokens, 1500)
  assert.equal(asked[0].json, true)
  const u = userOf(asked[0])
  assert.ok(u.startsWith('데모 사이트에서 보고서 만들기\n\nThe browser skill this task uses — demo-site (데모 사이트): how work on this site is done. Plan the steps by it, including any step it says the work needs before or between the site\'s own steps:\n## 이 사이트의 일\n1. 먼저 목록을 만든다'), u)
  // no skill: the goal alone (and the background · habits as before)
  await B.plan('그냥 웹에서 찾기', '', '', null, { ask })
  assert.equal(userOf(asked[1]), '그냥 웹에서 찾기')
  // a skill whose body cannot be read adds nothing either
  assert.equal(B.skillPlanNote({ name: 'none-such' }, ''), '')
})

test('BP-02 실제 NotebookLM 스킬의 「링크를 모아 둔 문서」 절이 계획에 닿는다 — 다른 사이트 스킬에는 없다', async () => {
  asked.length = 0
  const nb = browserSkill('notebooklm')
  assert.ok(nb, 'notebooklm skill')
  await B.plan('「연구 동향 정리.md」 의 참고 자료로 NotebookLM 노트북 만들기', '', '', nb, { ask })
  const u = userOf(asked[0])
  for (const part of ['## 링크를 모아 둔 문서로 노트북을 만들 때', '### 왜', '### 어떻게 — 계획에 넣을 단계', '1. **목록 만들기**', '2. **목록 알리기(넣기 전에)**', '3. **하나씩 넣기**', '2(목록 알리기)는 사이트 일을 시작하기 전의 한 단계로 남긴다', '### 언제 아닌가 — 문서 자체를 올릴 때']) assert.ok(u.includes(part), part)
  // the description — what the router and the agent see before any body — says it too
  assert.match(nb.description, /링크를 모아 둔 문서는 통째로 올리지 않고 링크를 목록으로 만들어 하나씩 웹사이트 소스로 넣는다/)
  const drive = browserSkill('google-drive')
  await B.plan('드라이브에 파일 올리기', '', '', drive, { ask })
  assert.ok(!userOf(asked[1]).includes('링크를 모아 둔 문서'), '드라이브 스킬의 계획엔 NotebookLM 의 단계가 없다')
})

test('BP-03 본문은 한도까지만', () => {
  const note = B.skillPlanNote({ name: 'x' }, 'ㄱ'.repeat(B.PLAN_SKILL_CHARS + 500))
  assert.ok(note.length < B.PLAN_SKILL_CHARS + 300)
})
