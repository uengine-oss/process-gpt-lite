// 스킬이 든 폴더 — the pure parts (openspec/changes/folder-as-skill): finding SKILL.md files by name and front matter shape (the server's
// lib/folders/skillOffer.js and the page's src/skillFind.js read them the same way), what a skill's calls of other skills come to
// (lib/folders/skillDeps.js — the model's reading is given here), and a ZIP opened in the page (src/skillZip.js).
//   FSK-U-01 SKILL.md 찾기: 맨 위 · 하위 여럿(.claude/skills/*) · 없음 · front matter 가 깨진 것(닫히지 않음 · description 없음 · 이름 못 씀)
//   FSK-U-02 같은 판단을 서버와 화면이: skillsOf(서버) = skillsIn(화면) — 이름 · 설명 · 문제 · 파일 수 · 스크립트 · 실행 설정
//   FSK-U-03 부르는 스킬 정리: 같은 폴더에 있음(here) · 이미 있음(have — 회사 · 내 스킬) · 없음(missing), 자기 자신 · 겹침은 뺌, 이름은 - _ 공백 · 대소문자 무시
//   FSK-U-04 판정 실패: 모델이 실패하거나 엉뚱한 답이면 state 'unknown'(「확인 못 함」) — 상대 경로 링크(구조)는 그래도 찾음
//   FSK-U-05 모델에게 주는 것: SKILL.md 본문과 후보 이름(자기 자신 빼고), 답의 이름 · 까닭을 다듬음
//   FSK-U-06 ZIP 풀기: 경로 탈출(.. · 절대 경로 · 드라이브)은 풀지 않음, 한 폴더로 묶인 ZIP 은 그 폴더, 아니면 ZIP 이름, 항목 크기 · 전체 크기 ·
//            지나친 압축률(ZIP 폭탄) · 잠긴 항목 · __MACOSX, cp949 이름
//   FSK-U-07 모델 호출 상한: 한 사람 · 한 회사의 1분 호출 수를 넘으면 모델을 부르지 않고 「확인 못 함」(구조로 찾은 링크는 그대로)
//   FSK-U-08 같은 함수 하나: 스킬 이름 규칙 · 이름 맞추기 · SKILL.md 판단은 서버의 한 곳(pcTools · skills · kit)을 함께 쓴다
//   node --test test/folderSkill.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import zlib from 'node:zlib'

const O = await import('../lib/folders/skillOffer.js')
const D = await import('../lib/folders/skillDeps.js')
const C = await import('../../src/skillFind.js')
const Z = await import('../../src/skillZip.js')

const MD = {
  quote: '---\nname: 견적서-쓰기\ndescription: 단가표로 가나정밀 견적서를 써요\n---\n# 견적서 쓰기\n1. 단가는 「단가표-찾기」 스킬로 찾아요.\n2. 양식.md 에 채워요.\n',
  price: '---\nname: 단가표-찾기\ndescription: >\n  품목 이름으로 단가표에서\n  단가를 찾아요\n---\n단가표.csv 를 읽어요.\n',
  open: '---\nname: 열린-머리\ndescription: 닫히지 않은 머리\n# 본문\n',
  nodesc: '---\nname: 설명-없음\n---\n본문\n',
  badname: '---\nname: "보고서 / 월간!"\ndescription: 이름에 쓸 수 없는 글자\n---\n',
  hooks: '---\nname: 배포\ndescription: 배포해요\nallowed-tools: Bash\nhooks:\n  PreToolUse: []\n---\n',
}
const tree = (files) => Object.entries(files).map(([path, text]) => ({ path, size: Buffer.byteLength(text), text }))
const reader = (entries) => async (p) => entries.find((e) => e.path === p)?.text ?? null
// the page's plan items: {rel, path, size, file}
const upOf = (entries) => entries.map((e) => ({ rel: e.path, path: e.path, size: e.size, file: new File([e.text], e.path.split('/').pop()) }))

test('FSK-U-01 SKILL.md 찾기 — 맨 위 · 하위 여럿 · 없음 · 깨진 front matter', async () => {
  const top = tree({ 'SKILL.md': MD.quote, '양식.md': '# 양식\n', 'scripts/fill.py': 'print(1)\n' })
  const [one] = await O.skillsOf(top, reader(top))
  assert.equal(one.dir, '')
  assert.equal(one.name, '견적서-쓰기')
  assert.equal(one.description, '단가표로 가나정밀 견적서를 써요')
  assert.equal(one.problem, null)
  assert.equal(one.files, 3)
  assert.deepEqual(one.scripts, ['scripts/fill.py'])

  const bundle = tree({ 'README.md': '# 팀 스킬\n', '.claude/skills/견적서-쓰기/SKILL.md': MD.quote, '.claude/skills/단가표-찾기/SKILL.md': MD.price,
    '.claude/skills/단가표-찾기/단가표.csv': '품목,단가\n', '.claude/skills/배포/skill.md': MD.hooks, '.claude/skills/배포/deploy.sh': 'echo\n' })
  const many = await O.skillsOf(bundle, reader(bundle))
  assert.deepEqual(many.map((s) => s.dir), ['.claude/skills/견적서-쓰기', '.claude/skills/단가표-찾기', '.claude/skills/배포'])
  assert.equal(many[1].description, '품목 이름으로 단가표에서 단가를 찾아요', 'a YAML block description')
  assert.equal(many[1].files, 2)
  assert.deepEqual(many[2].runs, ['hooks', 'allowed-tools'], 'front matter keys that run things')
  assert.deepEqual(many[2].scripts, ['deploy.sh'])
  assert.ok(O.isSkillMd('.claude/skills/배포/skill.md') && O.isSkillMd('a/SKILL.md. ') && !O.isSkillMd('SKILL.md.bak') && !O.isSkillMd('docs/SKILLS.md'))

  const none = tree({ 'README.md': '# 그냥 폴더\n', 'docs/skill-guide.md': '스킬 쓰는 법\n' })
  assert.deepEqual(await O.skillsOf(none, reader(none)), [])

  const broken = tree({ 'a/SKILL.md': MD.open, 'b/SKILL.md': MD.nodesc, 'c/SKILL.md': '그냥 글\n', '보고서 / 월간!/SKILL.md': MD.badname, 'd/SKILL.md': MD.badname })
  const bad = Object.fromEntries((await O.skillsOf(broken, reader(broken))).map((s) => [s.dir, s]))
  assert.equal(bad.a.problem, 'no_front', 'opened and never closed')
  assert.equal(bad.b.problem, 'no_description')
  assert.equal(bad.c.problem, 'no_front')
  assert.equal(bad.d.problem, null, 'a front matter name it cannot take: the folder\'s name')
  assert.equal(bad.d.name, 'd')
  assert.equal(bad['보고서 / 월간!'].problem, 'bad_name', 'neither name can be a skill\'s')
})

test('FSK-U-02 서버와 화면이 같은 것을 찾는다', async () => {
  const files = tree({ '견적 키트/SKILL.md': MD.quote, '견적 키트/양식.md': '# 양식\n', '견적 키트/bin/run.exe': 'MZ', 'x/SKILL.md': MD.nodesc, 'y/SKILL.md': MD.hooks })
  const server = await O.skillsOf(files, reader(files))
  const page = await C.skillsIn(upOf(files))
  const pick = (l) => l.map(({ dir, name, description, problem, files: n, bytes, scripts, runs }) => ({ dir, name, description, problem, n, bytes, scripts, runs }))
  assert.deepEqual(pick(page), pick(server))
  assert.deepEqual(C.filesOf(upOf(files), '견적 키트').map((f) => f.path).sort(), ['SKILL.md', 'bin/run.exe', '양식.md'])
  // no limit of a skill's own (skill-size-no-limit): 9 MB goes; over one upload's limits (the rules' — small here) said before anything goes up
  const big = [{ rel: 'SKILL.md', path: 'SKILL.md', size: 10, file: new File([MD.quote], 'SKILL.md') }, { rel: 'big.bin', path: 'big.bin', size: 9 * 1024 * 1024, file: new File(['x'], 'big.bin') }]
  assert.equal((await C.skillsIn(big, { headMaxFiles: 20000, pushMaxBytes: 200 * 1024 * 1024 }))[0].problem, null)
  assert.equal((await C.skillsIn(big, { headMaxFiles: 20000, pushMaxBytes: 8 * 1024 * 1024 }))[0].problem, 'too_big')
})

test('FSK-U-03 부르는 스킬 — 같은 폴더 · 이미 있음 · 없음', () => {
  const calls = [{ name: '단가표 찾기', why: '단가는 「단가표-찾기」 스킬로' }, { name: 'PDF-만들기', why: 'PDF 로' }, { name: '메일-보내기', why: '메일로 보내요' },
    { name: '견적서-쓰기', why: '자기 자신' }, { name: 'pdf_만들기', why: '같은 이름 다른 표기' }]
  const out = D.classify(calls, { self: '견적서-쓰기', here: ['견적서-쓰기', '단가표-찾기'], have: [{ name: 'PDF-만들기', visibility: 'tenant' }, { name: '메일_보내기', visibility: 'private' }] })
  assert.deepEqual(out.map((c) => [c.name, c.state, c.where || null]), [['단가표-찾기', 'here', null], ['PDF-만들기', 'have', 'company'], ['메일_보내기', 'have', 'mine']])
  assert.deepEqual(D.classify([{ name: '단가표-찾기', why: '' }], { self: 'x', here: [], have: [] }).map((c) => c.state), ['missing'])
  // a relative link to a sibling's SKILL.md is structure
  assert.deepEqual(D.linkedSkills('자세한 건 [단가표](../단가표-찾기/SKILL.md) 와 ../pdf%20tool/skill.md 참고. ./여기/SKILL.md 는 아님'), ['단가표-찾기', 'pdf tool'])
})

test('FSK-U-04 판정 실패면 「확인 못 함」 — 등록은 막지 않는다', async () => {
  const md = `${MD.quote}\n자세한 건 ../단가표-찾기/SKILL.md\n`
  const fail = await D.depsOf({ md, self: '견적서-쓰기', here: ['단가표-찾기'], have: [] }, { ask: async () => { throw new Error('the model timed out') } })
  assert.equal(fail.state, 'unknown')
  assert.match(fail.error, /timed out/)
  assert.deepEqual(fail.calls.map((c) => [c.name, c.state]), [['단가표-찾기', 'here']], 'the link (structure) still found')
  const odd = await D.depsOf({ md: MD.quote, self: '견적서-쓰기', here: [], have: [] }, { ask: async () => ({ answer: '단가표-찾기' }) })
  assert.equal(odd.state, 'unknown', 'an answer without calls is no judgment')
  const ok = await D.depsOf({ md: MD.quote, self: '견적서-쓰기', here: [], have: [{ name: '단가표-찾기', visibility: 'tenant' }] }, { ask: async () => ({ calls: [{ name: '단가표-찾기', why: '단가는 「단가표-찾기」 스킬로 찾아요' }] }) })
  assert.equal(ok.state, 'ok')
  assert.deepEqual(ok.calls.map((c) => [c.name, c.state, c.where]), [['단가표-찾기', 'have', 'company']])
})

test('FSK-U-05 모델에게 주는 것 · 받은 답', async () => {
  let seen = null
  const r = await D.askModel({ md: MD.quote, self: '견적서-쓰기', candidates: [{ name: '견적서-쓰기' }, { name: '단가표-찾기', description: '품목 단가' }, { name: '' }] },
    { ask: async (sys, user) => { seen = { sys, user }; return { calls: [{ name: '  단가표-찾기 ', why: 'x'.repeat(400) }, { name: '' }, { why: 'no name' }] } } })
  assert.match(seen.user, /This skill: 견적서-쓰기/)
  assert.match(seen.user, /- 단가표-찾기 — 품목 단가/)
  assert.doesNotMatch(seen.user, /^- 견적서-쓰기$/m, 'itself is not a candidate')
  assert.match(seen.user, /단가는 「단가표-찾기」 스킬로 찾아요/, 'the SKILL.md itself')
  assert.match(seen.sys, /Answer JSON only/)
  assert.deepEqual(r.calls.map((c) => c.name), ['단가표-찾기'])
  assert.ok(r.calls[0].why.length <= 200)
})

// ---------- a small ZIP writer (crafted names and sizes) ----------
function zip(entries) {
  const locals = [], centrals = []
  let off = 0
  for (const e of entries) {
    const name = Buffer.isBuffer(e.name) ? e.name : Buffer.from(e.name, 'utf8')
    const data = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data ?? '', 'utf8')
    const method = e.method ?? 8
    const body = method === 8 ? zlib.deflateRawSync(data) : data
    const size = e.size ?? data.length
    const flags = (e.utf8 === false ? 0 : 0x800) | (e.locked ? 1 : 0)
    const lh = Buffer.alloc(30)
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flags, 6); lh.writeUInt16LE(method, 8)
    lh.writeUInt32LE(0, 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(size, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28)
    const ch = Buffer.alloc(46)
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flags, 8); ch.writeUInt16LE(method, 10)
    ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(size, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42)
    locals.push(lh, name, body)
    centrals.push(ch, name)
    off += 30 + name.length + body.length
  }
  const cd = Buffer.concat(centrals)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16)
  return Buffer.concat([...locals, cd, end])
}
const zipFile = (entries, name = '견적서-쓰기.zip') => new File([zip(entries)], name)

test('FSK-U-06 ZIP 풀기 — 경로 탈출 · 크기 · 압축률 · 잠김 · 이름', async () => {
  // one folder at the top: that is the folder
  const a = await Z.readZip(zipFile([{ name: '견적서-쓰기/SKILL.md', data: MD.quote }, { name: '견적서-쓰기/양식.md', data: '# 양식\n' }, { name: '견적서-쓰기/', data: '', method: 0 },
    { name: '__MACOSX/견적서-쓰기/._SKILL.md', data: 'x' }, { name: '견적서-쓰기/.DS_Store', data: 'x' }]))
  assert.deepEqual(a.roots, [{ name: '견적서-쓰기', dir: true }])
  assert.deepEqual(a.files.map((f) => f.rel).sort(), ['견적서-쓰기/SKILL.md', '견적서-쓰기/양식.md'])
  assert.equal(await a.files.find((f) => f.rel.endsWith('SKILL.md')).file.text(), MD.quote)
  // files at the ZIP's top: a folder of the ZIP's name
  const b = await Z.readZip(zipFile([{ name: 'SKILL.md', data: MD.quote }, { name: 'docs/양식.md', data: '# 양식\n', method: 0 }], '단가 스킬.zip'))
  assert.deepEqual(b.roots, [{ name: '단가 스킬', dir: true }])
  assert.deepEqual(b.files.map((f) => f.rel).sort(), ['단가 스킬/SKILL.md', '단가 스킬/docs/양식.md'])
  // a path that leaves the folder is never unpacked
  const c = await Z.readZip(zipFile([{ name: 'x/SKILL.md', data: MD.quote }, { name: '../../.ssh/authorized_keys', data: 'k' }, { name: '/etc/passwd', data: 'p' },
    { name: 'C:\\Windows\\evil.bat', data: 'b' }, { name: 'x/../../up.txt', data: 'u' }, { name: 'x\\..\\..\\win.txt', data: 'w' }]))
  assert.deepEqual(c.files.map((f) => f.rel), ['x/SKILL.md'])
  assert.deepEqual(c.pruned.map((p) => p.group), ['unsafe', 'unsafe', 'unsafe', 'unsafe', 'unsafe'])
  assert.equal(Z.safePath('a/./b'), null)
  assert.equal(Z.safePath('a//b'), 'a/b')
  // sizes: one entry over its limit, a ZIP bomb's ratio, a declared size that is a lie, the whole over its limit
  const lim = { files: 10, bytes: 64 * 1024, entryBytes: 32 * 1024, ratio: 200 }
  const zeros = Buffer.alloc(40 * 1024)
  const d = await Z.readZip(zipFile([{ name: 's/SKILL.md', data: MD.quote }, { name: 's/big.bin', data: zeros }, { name: 's/lie.txt', data: 'short', size: 9 }]), lim)
  assert.deepEqual(d.pruned.map((p) => [p.rel, p.group]), [['s/big.bin', 'large']])
  assert.deepEqual(d.unreadable, ['s/lie.txt'])
  const bomb = Buffer.alloc(3 * 1024 * 1024)
  const e = await Z.readZip(zipFile([{ name: 's/SKILL.md', data: MD.quote }, { name: 's/bomb.txt', data: bomb }]), { ...Z.ZIP_LIMITS })
  assert.deepEqual(e.pruned.map((p) => [p.rel, p.group]), [['s/bomb.txt', 'bomb']])
  await assert.rejects(Z.readZip(zipFile([{ name: 's/a.bin', data: Buffer.alloc(30 * 1024), method: 0 }, { name: 's/b.bin', data: Buffer.alloc(30 * 1024), method: 0 }, { name: 's/c.bin', data: Buffer.alloc(30 * 1024), method: 0 }]), lim), /너무 커요/)
  // a locked entry, a compression it does not read: said, not unpacked
  const f = await Z.readZip(zipFile([{ name: 's/SKILL.md', data: MD.quote }, { name: 's/secret.txt', data: 'x', locked: true }, { name: 's/x.bz', data: 'x', method: 12 }]))
  assert.deepEqual(f.unreadable.sort(), ['s/secret.txt', 's/x.bz'])
  // a Korean Windows ZIP's names (cp949, no UTF-8 flag)
  const cp949 = Buffer.from([0xb0, 0xdf, 0xc0, 0xfb, 0xbc, 0xad]) // 「견적서」
  const g = await Z.readZip(zipFile([{ name: Buffer.concat([cp949, Buffer.from('/SKILL.md')]), data: MD.quote, utf8: false }]))
  assert.deepEqual(g.files.map((x) => x.rel), ['견적서/SKILL.md'])
  await assert.rejects(Z.readZip(new File([Buffer.from('not a zip at all')], 'x.zip')), /ZIP 파일이 아니거나/)
})

test('FSK-U-07 모델 호출 상한 — 넘으면 부르지 않고 「확인 못 함」', async () => {
  const t0 = 1_000_000
  for (let i = 0; i < D.PER_PERSON; i++) assert.equal(D.allow(['u:x:a', 't:x'], t0 + i), true)
  assert.equal(D.allow(['u:x:a', 't:x'], t0 + 100), false, 'the 21st call in a minute')
  assert.equal(D.allow(['u:x:b', 't:x'], t0 + 100), true, 'someone else in the company still may')
  assert.equal(D.allow(['u:x:a', 't:x'], t0 + 61_000), true, 'a minute later')
  // a company's own limit
  for (let i = 0; i < 5; i++) assert.equal(D.allow([`u:y:${i}`, 't:y'], t0, [20, 5]), true)
  assert.equal(D.allow(['u:y:9', 't:y'], t0, [20, 5]), false)
  // over the limit: no model call, 「확인 못 함」, the link still found
  let asked = 0
  const who = { user: 'limited', tenant: 'lim' }
  for (let i = 0; i < D.PER_PERSON; i++) D.allow([`u:${who.tenant}:${who.user}`, `t:${who.tenant}`])
  const r = await D.depsOf({ md: `${MD.quote}\n../단가표-찾기/SKILL.md\n`, self: '견적서-쓰기', here: ['단가표-찾기'], have: [] }, { who, ask: async () => { asked++; return { calls: [] } } })
  assert.equal(asked, 0)
  assert.equal(r.state, 'unknown')
  assert.equal(r.error, 'limit')
  assert.deepEqual(r.calls.map((c) => c.state), ['here'])
})

test('FSK-U-08 같은 규칙은 한 곳 — 스킬 이름 · 이름 맞추기 · SKILL.md', async () => {
  const P = await import('../lib/localAgents/pcTools.js')
  const SKL = await import('../lib/skills.js')
  const SKF = await import('../lib/folders/skills.js')
  const KIT = await import('../lib/folders/kit.js')
  assert.equal(O.skillName, P.skillName)
  assert.equal(O.skillName, SKL.skillName)
  assert.equal(O.isSkillMd, KIT.isSkillMd)
  assert.equal(SKF.nameKey('PDF 만들기'), SKF.nameKey('pdf_만들기'))
  assert.equal(O.skillName('견적서 쓰기'), '견적서-쓰기')
  assert.equal(O.skillName('보고서 / 월간!'), null)
})
