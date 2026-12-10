// 지식 · 스킬 · 업무 키트 — 파일 구조로 유형을 정한다 (openspec/changes/knowledge-types — 스펙 knowledge-types 「새 지식을 등록하면 파일 구조로 유형을
// 정한다」, design 결정 2 · 12). 판정은 이름과 위치만 본다(server/lib/folders/knowledge-types.json — 화면도 같은 데이터로 판정한다).
//   KT-U-01 판정 표 — (가)~(타) 열두 구조의 유형, 찾은 근거(에이전트 · 스킬 · 명령의 수 · 맨 위 SKILL.md 경로)
//   KT-U-04 이미 있는 지식의 제안(suggestOf) — 색인된 경로로만: 키트 · 스킬 · 없음, 키트 신호가 먼저
//   KT-U-05 등록할 때의 설정(settingsFor) — kit 은 만들 때 지정 기록(auto), auto · skill 은 type_auto pending, GitHub 의 「지식으로 두기」는 type_kept
//   node --test test/knowledgeTypes.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.PRO_TENANT_ID = process.env.PRO_TENANT_ID || 'kt-unit'
const KT = await import('../lib/folders/knowledgeType.js')

// KT-U-01 — the spec's table, as the page's src/knowledgeType.js must answer it too (KT-U-02 — server/test/knowledgeTypeSame.test.js)
const TABLE = [
  ['가', ['회의록.docx', '단가표.xlsx'], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['나', ['SKILL.md', '양식.md', 'scripts/합계.py'], 'skill', { agents: 0, skills: 0, commands: 0 }, 'SKILL.md'],
  ['다', ['.claude/agents/견적-검토.md', '참고/단가표.xlsx'], 'kit', { agents: 1, skills: 0, commands: 0 }, null],
  ['라', ['SKILL.md', '.claude/skills/a/SKILL.md', '.claude/skills/b/SKILL.md'], 'kit', { agents: 0, skills: 2, commands: 0 }, 'SKILL.md'],
  ['마', ['CLAUDE.md', 'docs/안내.md'], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['바', ['스킬/회의록-정리/SKILL.md', 'README.md'], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['사', ['.Claude/Skills/x/skill.md'], 'kit', { agents: 0, skills: 1, commands: 0 }, null],
  ['아', ['.claude/settings.json', '메모.md'], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['자', [], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['차', ['skill.md ', '양식.md'], 'skill', { agents: 0, skills: 0, commands: 0 }, 'skill.md '],
  ['카', ['AGENTS.md', 'src/main.py'], 'knowledge', { agents: 0, skills: 0, commands: 0 }, null],
  ['타', ['CLAUDE.md', '.claude/commands/정리.md'], 'kit', { agents: 0, skills: 0, commands: 1 }, null],
]

test('KT-U-01 판정 표 — 업무 키트 > 스킬 > 지식, 근거까지', () => {
  for (const [id, paths, type, signals, skillMd] of TABLE) {
    const t = KT.typeOf(paths)
    assert.equal(t.type, type, `(${id}) ${paths.join(' · ')}`)
    assert.deepEqual(t.signals, signals, `(${id}) signals`)
    assert.equal(t.skillMd, skillMd, `(${id}) skillMd`)
  }
  // ({path} rows read the same as names; a nested commands folder counts; Codex · agents skill places are kit signals; the same path twice
  // counts twice only when it is listed twice — each listed path once)
  assert.equal(KT.typeOf([{ path: 'SKILL.md' }, { path: '참고.md' }]).type, 'skill')
  assert.deepEqual(KT.typeOf(['.claude/commands/영업/견적.md', '.codex/skills/x/SKILL.md', '.agents/skills/y/SKILL.md']).signals, { agents: 0, skills: 2, commands: 1 })
  // (not signals: an agents file one level down, a skill directly under .claude/skills, a SKILL.md deeper than one folder, rules · specs)
  assert.equal(KT.typeOf(['.claude/agents/sub/a.md', '.claude/skills/SKILL.md', '.claude/skills/a/b/SKILL.md', '.cursor/rules/x.mdc', 'openspec/specs/a/spec.md', 'GEMINI.md', '.mcp.json']).type, 'knowledge')
  // (the rules are data: the order decides between a kit and a skill)
  const swapped = { ...KT.RULES, order: ['skill', 'kit', 'knowledge'] }
  assert.equal(KT.typeOf(TABLE[3][1], swapped).type, 'skill')
  assert.deepEqual(KT.RULES.order, ['kit', 'skill', 'knowledge'])
})

test('KT-U-04 이미 있는 지식의 제안 — 색인된 경로(에이전트 자산 · 파일 목록)로만', () => {
  assert.equal(KT.suggestOf(['.claude/agents/a.md'], ['README.md']), 'kit')
  assert.equal(KT.suggestOf([], ['SKILL.md', '양식.md']), 'skill')
  assert.equal(KT.suggestOf(['.claude/skills/a/SKILL.md'], ['SKILL.md']), 'kit')
  assert.equal(KT.suggestOf([], ['README.md', 'CLAUDE.md']), null)
  assert.equal(KT.suggestOf([], []), null)
  // (the kit index stops at 500 rows — the file list's signal paths count as well)
  assert.equal(KT.suggestOf([], ['.claude/commands/a.md']), 'kit')
})

test('KT-U-05 등록할 때의 설정 — kit · auto · skill · knowledge', () => {
  const u = { id: 'u-1' }
  const kit = KT.settingsFor(u, 'kit')
  assert.equal(kit.template.by, 'u-1')
  assert.equal(kit.template.auto, true)
  assert.ok(kit.template.at)
  const auto = KT.settingsFor(u, 'auto', { via: 'github' })
  assert.deepEqual({ ...auto.type_auto, at: undefined }, { state: 'pending', want: 'auto', by: 'u-1', at: undefined, via: 'github' })
  assert.equal(KT.settingsFor(u, 'skill', { via: 'pc' }).type_auto.want, 'skill')
  assert.deepEqual(KT.settingsFor(u, 'knowledge'), {})
  assert.equal(KT.settingsFor(u, 'knowledge', { via: 'github' }).type_kept.by, 'u-1')
  assert.throws(() => KT.settingsFor(u, 'template'), (e) => e.status === 400 && e.code === 'bad_type')
})
