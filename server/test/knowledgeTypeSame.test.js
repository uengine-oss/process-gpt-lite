// 화면과 서버가 같은 답을 낸다 (openspec/changes/knowledge-types — 스펙 knowledge-types KT-U-02, design 결정 2 · 3). 화면(src/knowledgeType.js —
// 끌어다 놓은 폴더 · 내 PC 폴더의 미리 보기)과 서버(lib/folders/knowledgeType.js — 첫 내용 · 제안)는 같은 데이터(lib/folders/knowledge-types.json,
// 화면은 GET /api/folders/upload-rules 의 types 로 받는다)로 판정하고, 같은 파일 구조에 같은 유형 · 같은 근거(에이전트 · 스킬 · 명령의 수, 맨 위
// SKILL.md 의 경로)를 낸다.
//   KT-U-02 KT-U-01 의 열두 구조와 몇 가지 더 — 두 판정이 같다
//   node --test test/knowledgeTypeSame.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

process.env.PRO_TENANT_ID = process.env.PRO_TENANT_ID || 'kt-same'
const SERVER = await import('../lib/folders/knowledgeType.js')
const PAGE = await import('../../src/knowledgeType.js')
// (what upload-rules sends as types: the data file itself)
const TYPES = JSON.parse(fs.readFileSync(new URL('../lib/folders/knowledge-types.json', import.meta.url), 'utf8'))

// KT-U-01 — the spec's table (server/test/knowledgeTypes.test.js holds the server's own answers)
const TABLE = [
  ['가', ['회의록.docx', '단가표.xlsx'], 'knowledge'],
  ['나', ['SKILL.md', '양식.md', 'scripts/합계.py'], 'skill'],
  ['다', ['.claude/agents/견적-검토.md', '참고/단가표.xlsx'], 'kit'],
  ['라', ['SKILL.md', '.claude/skills/a/SKILL.md', '.claude/skills/b/SKILL.md'], 'kit'],
  ['마', ['CLAUDE.md', 'docs/안내.md'], 'knowledge'],
  ['바', ['스킬/회의록-정리/SKILL.md', 'README.md'], 'knowledge'],
  ['사', ['.Claude/Skills/x/skill.md'], 'kit'],
  ['아', ['.claude/settings.json', '메모.md'], 'knowledge'],
  ['자', [], 'knowledge'],
  ['차', ['skill.md ', '양식.md'], 'skill'],
  ['카', ['AGENTS.md', 'src/main.py'], 'knowledge'],
  ['타', ['CLAUDE.md', '.claude/commands/정리.md'], 'kit'],
]
// (more of the same kind: nested commands, Codex · agents skill places, two spellings of the top SKILL.md, names with trailing dots,
// places that are no signal — an agents file one level down, a skill straight under .claude/skills, a SKILL.md two folders down, rules,
// specs, instruction files, run settings)
const MORE = [
  ['.claude/commands/영업/견적.md', '.codex/skills/x/SKILL.md', '.agents/skills/y/SKILL.md'],
  ['skill.md', 'SKILL.md', '참고.md'],
  ['.claude./agents/검토.md.', 'Skill.MD.'],
  ['.claude/agents/sub/a.md', '.claude/skills/SKILL.md', '.claude/skills/a/b/SKILL.md', '.cursor/rules/x.mdc', 'openspec/specs/a/spec.md', 'GEMINI.md', '.mcp.json'],
  ['.CODEX/SKILLS/z/skill.md', 'docs/SKILL.md'],
]

test('KT-U-02 화면과 서버가 같은 답을 낸다 — 유형 · 근거(에이전트 · 스킬 · 명령의 수, 맨 위 SKILL.md)', () => {
  assert.deepEqual(TYPES, SERVER.RULES, 'the page is sent the data file the server reads')
  for (const [id, paths, type] of TABLE) {
    const server = SERVER.typeOf(paths)
    const page = PAGE.typeOf(paths, TYPES)
    assert.deepEqual(page, server, `(${id}) ${paths.join(' · ')}`)
    assert.equal(page.type, type, `(${id}) type`)
  }
  for (const paths of MORE) assert.deepEqual(PAGE.typeOf(paths, TYPES), SERVER.typeOf(paths), paths.join(' · '))
  // ({path} rows read the same as names — the page's preview rows; the server reads its index's rows so)
  for (const [, paths] of TABLE) assert.deepEqual(PAGE.typeOf(paths.map((path) => ({ path })), TYPES), SERVER.typeOf(paths.map((path) => ({ path }))))
  // (the rules are data: another order decides the same way on both sides)
  const swapped = { ...TYPES, order: ['skill', 'kit', 'knowledge'] }
  for (const [, paths] of TABLE) assert.deepEqual(PAGE.typeOf(paths, swapped), SERVER.typeOf(paths, swapped))
  // (no rules sent — an older server: the page judges nothing — a knowledge)
  assert.deepEqual(PAGE.typeOf(['SKILL.md', '.claude/agents/a.md'], null), { type: 'knowledge', signals: { agents: 0, skills: 0, commands: 0 }, skillMd: null })
})

test('KT-U-02 근거 줄의 묶음 — 수가 0인 묶음은 뺀다', () => {
  assert.deepEqual(PAGE.signalParts(PAGE.typeOf(['.claude/agents/a.md', '.claude/skills/x/SKILL.md', '.claude/skills/y/SKILL.md', 'CLAUDE.md'], TYPES).signals), ['에이전트 1', '스킬 2'])
  assert.deepEqual(PAGE.signalParts(PAGE.typeOf(['CLAUDE.md', '.claude/commands/정리.md'], TYPES).signals), ['명령 1'])
  assert.deepEqual(PAGE.signalParts({ agents: 0, skills: 0, commands: 0 }), [])
})
