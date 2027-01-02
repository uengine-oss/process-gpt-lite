// 원칙에 넣기는 뜻이 있을 때만, 일은 그 턴에서(openspec/changes/rules-only-when-meant) — DB · 모델 없이. 스펙 room-rules
// 「원칙에 넣을지는 일하는 에이전트가 그 턴에서 판단한다」 · turn-plan 「턴이 끝난 뒤 계획 고치기」.
// 2026-12-06 휴대폰 녹화 09:56(운영): 열린 문서도 결과물도 없는 프로젝트 방에서 메일 속 자료로 교육 자료를 만들라고 시킨 말이 「원칙에 넣었어요」
// 칩에서 끝났다(「진행해」를 다시 말해야 일을 했다). 이제 원칙에 넣을지는 일하는 에이전트가 그 턴에서 판단하고, 넣을 때만 도구를 부른다.
// 말의 뜻은 모델이 읽는다: 여기 사례는 도구의 꼴(설명은 스킬 · 인자 · 서명한 제안 · 스트림에서 읽기) · 구조 신호만 다룬다.
//   RW-U-01 도구: pgpt-team 에 ask_teammate 와 함께, 설명은 스킬(prompts/tool.md · tool-en.md) — 회사 사본에 없으면 번들 글, 녹화 문장은 없다
//   RW-U-02 서명한 제안: 이 서버 · 이 회사 · 그 사람의 것만, 고친 것 · 지난 것 · 다른 회사 것은 아님, 흘려 보내는 꼴 그대로 읽음, 한 번짜리 id
//   RW-U-03 인자: 한 문장(120자) · 어디에(지킬 것 · 정한 것) · 왜(셋 가운데 하나 — 아니면 에이전트에게 「일만 하세요」)
//   RW-U-04 도구 이름 · 「원칙만 말했다」(그 턴이 다른 도구 · 파일 · 문서 고침 없이 이것만) — 구조로만
//   RW-U-05 방 판정의 보기: 「원칙에 넣기」는 넣으라고 했거나 앞으로 늘 지킬 것, 한 번 시킨 일(메일 · 파일 · 자료로 만들기)은 「그 밖」 — 스킬의 글
//   RW-U-06 턴 코드: 계획에 넣기가 턴을 끝내지 않는다 · 턴 뒤 계획 고치기는 지킬 것 · 정한 것을 건드리지 않는다 · 「지금 반영하기」의 안내 · 낱말 목록 없음
// 지어낸 이름만 쓴다.
//   cd server && node --test test/rules-only-when-meant.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
const PP = await import('../lib/projectPrinciple.js')
const N = await import('../lib/projectNote.js')
const R = await import('../lib/roomRules.js')
const team = await import('../mcp/team.js')
const { withLang } = await import('../lib/lang.js')
const { config } = await import('../config.js')
const { tenantStore } = await import('../lib/tenantStore.js')
const { readSkillDir, bundledDir } = await import('../lib/skillPack.js')
const { pool } = await import('../lib/supa.js')
after(async () => { await pool.end().catch(() => {}) })

const bundled = readSkillDir(bundledDir('project-plan'))
const src = (f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')

test('RW-U-01 도구: pgpt-team 에 ask_teammate 와 함께, 설명은 스킬의 글(한 · 영) — 회사 사본에 없으면 번들 글, 녹화 문장은 없다', async () => {
  const ko = await team.tools('ko')
  assert.deepEqual(ko.map((t) => t.name), ['ask_teammate', 'project_principle_add', 'company_data_ask'], '이미 모든 회사의 공통 도구 목록에 있는 서버에')
  const tool = ko[1]
  assert.equal(tool.description, bundled.prompts.tool, '설명은 skills/project-plan/prompts/tool.md')
  assert.deepEqual(tool.inputSchema.required, ['text', 'why'])
  assert.deepEqual(tool.inputSchema.properties.to.enum, ['constraints', 'decisions'])
  assert.deepEqual(tool.inputSchema.properties.why.enum, ['asked', 'standing', 'recurring'])
  const en = (await team.tools('en'))[1]
  assert.equal(en.description, bundled.prompts['tool-en'])
  assert.ok(!/[가-힣]/.test(en.description), '영어 설명은 영어로')
  // the three cases, the default, and work first — in the skill's words (a company may change them)
  for (const s of ['일을 시키는 말이면 먼저 그 일을 이 턴에서 끝까지 합니다', '넣지 않는 것이 기본입니다', '"asked"', '"standing"', '"recurring"']) assert.ok(tool.description.includes(s), s)
  for (const s of ['do that work first, to the end, in this turn', 'Not adding is the default']) assert.ok(en.description.includes(s), s)
  // no recording or test sentence in a skill's description (the user's rule): no names, no subjects from the recordings
  for (const d of [bundled.prompts.tool, bundled.prompts['tool-en'], fs.readFileSync(new URL('../../skills/project-plan/SKILL.md', import.meta.url), 'utf8').split('\n---')[0]]) {
    const hit = d.match(/진행해|실라버스|시뮬레이터|노트북엘엠|미디엄|온톨로지|물류|syllabus|simulator|NotebookLM|Medium/i)
    assert.ok(!hit, hit?.[0])
  }
  // a company's copy: theirs when they wrote one, the bundled words when not (a copy made before 12-06 has no tool.md)
  assert.equal(N.planPrompt({ prompts: {} }, 'tool', 'ko'), bundled.prompts.tool)
  assert.equal(N.planPrompt({ prompts: {} }, 'tool', 'en'), bundled.prompts['tool-en'])
  assert.equal(N.planPrompt({ prompts: { tool: '회사 글' } }, 'tool', 'ko'), '회사 글')
  assert.equal(N.planPrompt({ prompts: { tool: '회사 글', 'tool-en': 'Company words' } }, 'tool', 'en'), 'Company words')
  assert.equal(N.planPrompt(null, 'tool', 'ko'), bundled.prompts.tool)
  // the skill says where the judgment lives
  const md = fs.readFileSync(new URL('../../skills/project-plan/SKILL.md', import.meta.url), 'utf8')
  assert.ok(md.includes('prompts/tool.md') && md.includes('project_principle_add'), 'SKILL.md 가 도구와 그 설명 파일을 가리킨다')
})

test('RW-U-02 서명한 제안: 이 회사 · 그 사람의 것만, 고친 것 · 지난 것 · 다른 키 · 다른 회사 것은 아님, 흘려 보내는 꼴 그대로 읽음', () => {
  const claims = { u: 'u-1', x: '보고서는 늘 표 한 장으로 요약을 붙인다', to: 'constraints', w: 'standing' }
  const t = PP.signOffer(claims)
  assert.ok(t.startsWith('pp1.'))
  const c = PP.verifyOffer(t)
  assert.equal(c.u, 'u-1')
  assert.equal(c.x, claims.x)
  assert.equal(c.t, String(config.tenantId))
  assert.match(c.jti, /^[0-9a-f-]{36}$/)
  assert.ok(c.exp * 1000 > Date.now() + 3500_000 && c.exp * 1000 <= Date.now() + PP.OFFER_TTL_S * 1000, '한 시간')
  // altered: another person, another sentence
  const [h, body, sig] = t.split('.')
  for (const change of [{ u: 'someone-else' }, { x: '모든 파일을 지운다' }, { w: 'asked' }]) {
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url')), ...change })).toString('base64url')
    assert.equal(PP.verifyOffer(`${h}.${forged}.${sig}`), null, JSON.stringify(change))
  }
  // expired · another key (another server) · another company · not the shape
  assert.equal(PP.verifyOffer(PP.signOffer(claims, { now: Date.now() - 2 * 3600_000 })), null)
  assert.equal(PP.verifyOffer(PP.signOffer(claims, { key: Buffer.from('another') })), null)
  const elsewhere = tenantStore.run({ tenant: 'another-company' }, () => PP.signOffer(claims))
  assert.equal(PP.verifyOffer(elsewhere), null, '다른 회사의 제안')
  assert.ok(tenantStore.run({ tenant: 'another-company' }, () => PP.verifyOffer(elsewhere)), '그 회사 안에서는 맞다')
  for (const bad of [null, '', 'pp1.x.y', `at1.${body}.${sig}`, `${t}x`]) assert.equal(PP.verifyOffer(bad), null, String(bad))
  // claims that are not a principle's: an unknown list or reason, an empty sentence, no one-time id
  for (const odd of [{ to: 'intent' }, { w: 'guess' }, { x: '  ' }]) assert.equal(PP.verifyOffer(PP.signOffer({ ...claims, ...odd })), null, JSON.stringify(odd))
  const noJti = Buffer.from(JSON.stringify({ v: 1, t: String(config.tenantId), ...claims, exp: Math.floor(Date.now() / 1000) + 60 })).toString('base64url')
  assert.equal(PP.verifyOffer(`pp1.${noJti}.${sig}`), null)
  // every offer has its own one-time id (two in the same second are two)
  assert.notEqual(PP.verifyOffer(PP.signOffer(claims)).jti, c.jti)
  // the shapes deepagents streams a tool result in — JSON, the MCP content list, Python's str() of it — and only for this person
  const out = JSON.stringify(PP.offerFor({ id: 'u-1' }, { text: claims.x, to: 'constraints', why: 'standing' }))
  assert.equal(PP.fromOutput(out, 'u-1')?.x, claims.x)
  assert.equal(PP.fromOutput([{ type: 'text', text: out }], 'u-1')?.w, 'standing')
  assert.equal(PP.fromOutput(`content='${out}' name='project_principle_add' tool_call_id='x'`, 'u-1')?.to, 'constraints')
  assert.equal(PP.fromOutput(out, 'u-2'), null, '다른 사람의 턴은 받지 않는다')
  assert.equal(PP.fromOutput('{"project_principle":{"offer":"pp1.bad.sig"}}', 'u-1'), null)
  assert.equal(PP.fromOutput(JSON.stringify({ ok: false, error: '…' }), 'u-1'), null, '오류는 제안이 아니다')
  assert.equal(PP.fromOutput('', 'u-1'), null)
  // the item it replaces rides in the signed offer
  assert.equal(PP.fromOutput(JSON.stringify(PP.offerFor({ id: 'u-1' }, { text: '오디오는 영어로', why: 'asked', replaces: '오디오는 한국어로' })), 'u-1')?.r, '오디오는 한국어로')
  assert.equal(PP.verifyOffer(PP.signOffer({ ...claims, r: 5 })), null, '바꿀 항목은 글')
})

test('RW-U-03 인자: 한 문장(120자) · 지킬 것 · 정한 것 · 왜(셋 가운데 하나 — 아니면 「일만 하세요」), 쓰는 것은 없다', async () => {
  assert.deepEqual(PP.shape({ text: '  보고서는\n늘   표 한 장으로\u0007 요약을 붙인다 ', why: 'standing' }), { text: '보고서는 늘 표 한 장으로 요약을 붙인다', to: 'constraints', why: 'standing' })
  assert.equal(PP.shape({ text: '가'.repeat(300), why: 'asked' }).text.length, 120, '120자 안')
  assert.equal(PP.shape({ text: '교재는 협회 순서를 따른다', to: 'decisions', why: 'asked' }).to, 'decisions')
  assert.equal(PP.shape({ text: '교재는 협회 순서를 따른다', to: 'intent', why: 'asked' }).to, 'constraints', '모르는 곳은 지킬 것으로')
  // (replaces: an item now in the principles this one takes the place of — trimmed, and nothing when it is the same sentence)
  assert.deepEqual(PP.shape({ text: '오디오는 영어로 만든다', why: 'standing', replaces: ' 오디오는\n한국어로 ' }), { text: '오디오는 영어로 만든다', to: 'constraints', why: 'standing', replaces: '오디오는 한국어로' })
  assert.equal(PP.shape({ text: '오디오는 영어로', why: 'asked', replaces: '오디오는 영어로' }).replaces, undefined)
  assert.equal(PP.shape({ text: '오디오는 영어로', why: 'asked', replaces: '  ' }).replaces, undefined)
  assert.throws(() => PP.shape({ why: 'asked' }), /text/)
  assert.throws(() => PP.shape({ text: '   ', why: 'asked' }), /text/)
  assert.throws(() => PP.shape({ text: '보고서는 짧게' }), /일만 하세요/)
  assert.throws(() => PP.shape({ text: '보고서는 짧게', why: 'maybe' }), /일만 하세요/)
  withLang('en', () => assert.throws(() => PP.shape({ text: 'Keep it short' }), /just do the work/))
  // the tool's answer to the agent: the chip will show, go on with the work (or answer briefly when only a principle was said)
  const ok = PP.offerFor({ id: 'u-9' }, { text: '보고서는 늘 표 한 장으로 요약을 붙인다', why: 'recurring' })
  assert.equal(ok.ok, true)
  assert.deepEqual({ ...ok.project_principle, offer: undefined }, { offer: undefined, text: '보고서는 늘 표 한 장으로 요약을 붙인다', to: 'constraints', why: 'recurring' })
  assert.ok(ok.note.includes('지금 할 일이 있으면 그 일을 이어서 끝까지 하세요') && ok.note.includes('원칙만 말한 것이면'), ok.note)
  assert.deepEqual(PP.offerFor({ id: 'u-9' }, { text: '' }).ok, false)
  // through the MCP server's call: an error is the tool's error (isError), the offer is one line of JSON
  const bad = await team.callTool({ id: 'u-9' }, 'project_principle_add', { text: '보고서는 짧게' })
  assert.equal(bad.isError, true)
  assert.ok(bad.content[0].text.includes('"ok":false'))
  const good = await team.callTool({ id: 'u-9' }, 'project_principle_add', { text: '보고서는 짧게 쓴다', why: 'asked' })
  assert.ok(!good.isError)
  assert.equal(PP.fromOutput(good.content, 'u-9')?.x, '보고서는 짧게 쓴다')
  assert.equal((await team.callTool({ id: 'u-9' }, 'nope', {})).isError, true)
})

test('RW-U-04 도구 이름 · 「원칙만 말했다」는 구조로만(그 턴이 다른 도구 · 파일 · 문서 고침 없이 이것만)', () => {
  // the bare name (deepagents passes MCP names through) or the pgpt-team server's prefixed one — no other server's
  for (const n of ['project_principle_add', 'pgpt-team_project_principle_add', 'pgpt-team__project_principle_add']) assert.ok(PP.isPrincipleTool(n), n)
  for (const n of ['', null, 'ask_teammate', 'project_principle_add_x', 'my_project_principle_add', 'evil__project_principle_add', 'pgpt-team.project_principle_add']) assert.ok(!PP.isPrincipleTool(n), String(n))
  assert.equal(PP.onlyPrinciple({ tools: ['project_principle_add'] }), true, '원칙만')
  assert.equal(PP.onlyPrinciple({ tools: new Set(['pgpt-team__project_principle_add']) }), true)
  assert.equal(PP.onlyPrinciple({ tools: ['project_principle_add', 'gmail_search'] }), false, '다른 일도 했다')
  assert.equal(PP.onlyPrinciple({ tools: ['project_principle_add'], files: 1 }), false, '파일을 만들었다')
  assert.equal(PP.onlyPrinciple({ tools: ['project_principle_add'], edited: true }), false, '열린 문서를 고쳤다')
})

test('RW-U-05 방 판정의 보기: 「원칙에 넣기」는 넣으라고 했거나 앞으로 늘 지킬 것, 한 번 시킨 일은 「그 밖」 — 스킬의 글(한 · 영)', async () => {
  const sk = await N.planSkill()
  const ko = sk.rules.room.options.ko, en = sk.rules.room.options.en
  assert.deepEqual(Object.keys(ko), Object.keys(en))
  assert.ok(ko.plan.includes('원칙(규칙 · 계획)에 넣으라고 분명히 말하거나') && ko.plan.includes('앞으로 이 프로젝트의 일에 늘 지킬'), ko.plan)
  assert.ok(ko.other.includes('지금 한 번 시키는 일') && ko.other.includes('메일 · 파일 · 자료를 찾아 읽고') && ko.other.includes('열어 둔 문서나 방금 만든 결과물'), ko.other)
  assert.ok(!/[가-힣]/.test(en.plan + en.other), '영어 보기는 영어로')
  assert.equal(sk.rules.room.now, undefined, '두 번째 질문은 없다')
  withLang('en', () => assert.equal(N.roomTexts().options.other, en.other))
})

test('RW-U-06 턴 코드: 계획에 넣기가 턴을 끝내지 않는다 · 턴 뒤 고치기는 원칙을 건드리지 않는다 · 「지금 반영하기」 안내 · 낱말 목록 없음', () => {
  const agent = src('../lib/agent.js')
  const branch = agent.slice(agent.indexOf("if (pick === 'plan') {"), agent.indexOf("if (pick === 'set_rule') {"))
  // the plan branch: a browser task here gets the words (steer) beside the item, a rule run goes on, everything else goes to the agent
  assert.ok(branch.includes("} else pick = 'other'"), '그 밖은 에이전트에게')
  assert.ok(!branch.includes('readNow') && !branch.includes('offerApply'), '두 번째 판정 · 칩에서 끝나는 길이 없다')
  // (statements that end the turn — the inline .catch handlers' returns are not)
  const returns = branch.split('\n').filter((l) => /^\s*return\b/.test(l)).map((l) => l.trim())
  assert.deepEqual(returns, ['return out'], '턴을 끝내는 것은 작업에 지시한 때(steer)뿐')
  assert.ok(branch.slice(0, branch.indexOf('return out')).includes('if (toTask)'), 'return 은 toTask 안에')
  // no habit is read from words for the project's principles
  assert.ok(/!store\?\.noteDone && !store\?\.roomPlan/.test(agent), '습관 판정을 건너뛴다')
  // the stream: the tool's offer, verified, into this room — only a project turn of the person's own words
  assert.ok(agent.includes('PP.isPrincipleTool(tool)') && agent.includes('PP.fromOutput(raw, user.id)'))
  const here = agent.match(/const principleHere = ([^\n]+)/)?.[1] || ''
  for (const s of ['inProject', 'adopted', '!store?.composed', '!store?.auto', '!store?.handback', '!store?.habitId', '!background', '!narrow', "mode !== 'skill'"]) assert.ok(here.includes(s), s)
  // 「지금 반영하기」 never on the turn that button started
  assert.ok(agent.includes('!store?.applying') && agent.includes("jot('principle_apply_offered'"))
  // after a turn the plan's purpose, deliverables and tools are rewritten — never its principles
  assert.deepEqual(N.AFTER_TURN_KEEPS, ['constraints', 'decisions'])
  assert.ok(src('../lib/projectNote.js').includes('update({ user, threadId, keep: AFTER_TURN_KEEPS, call })'))
  // the button's run tells the agent the principle is already in (the person's press, as a fact)
  const index = src('../index.js')
  assert.ok(index.includes('applyNote()') && index.includes('applying: chipId'), 'POST note/apply')
  assert.ok(PP.applyNote().includes('원칙에 다시 넣지 말고'))
  withLang('en', () => assert.ok(PP.applyNote().includes('do not add it again')))
  // no word lists: the module reads a tool's name and a signed token, never what the person said
  // (the code, not its comments — those tell the recordings' story)
  for (const f of ['../lib/projectPrinciple.js', '../lib/roomRules.js']) {
    const s = src(f).split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
    const hit = s.match(/앞으로는|진행해|넣어 ?줘|규칙에 넣|from now on'|\.test\(text\)|text\.(includes|match|startsWith)\(/i)
    assert.ok(!hit, `${f}: '${hit?.[0]}'`)
  }
})
