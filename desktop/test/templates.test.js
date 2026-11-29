'use strict'
// A step's template folders in a local run (src/runner/templates.js — 0.2.9, the server's lib/ontology/lanes.js): each folder's main comes
// over git with its read-only token (test/helpers/gitServer.js — git http-backend behind a Bearer token) and is copied to the work folder's
// .pgl-templates/<label>/ with its files read only, never committed (.git/info/exclude); an earlier run's copies are gone first; a folder
// whose token is refused is left out (the run goes on with the rest); one without a token or an id is never fetched.
// Run: cd desktop && node --test test/templates.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const { execFileSync } = require('node:child_process')
const TPL = require('../src/runner/templates')
const { gitServer, makeRepo } = require('./helpers/gitServer')

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-tpl-'))
const rmQuiet = (d) => { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch (e) { console.warn(`left ${d}: ${e.code}`) } }
const TOKEN = `pgf1.${crypto.randomBytes(12).toString('base64url')}.${crypto.randomBytes(16).toString('base64url')}`
const F1 = '11111111-1111-4111-8111-111111111111'
const F2 = '22222222-2222-4222-8222-222222222222'
let srv, other

test.before(async () => {
  const quote = makeRepo(path.join(ROOT, 'srv', 'quote'), { '견적서.xlsx': 'xlsx bytes', '안내/작성법.md': '# 견적 작성법\n품목마다 단가를 적는다\n' })
  srv = await gitServer({ repo: quote.dir, token: TOKEN, prefix: `/api/local-git/${F1}.git` })
  const rules = makeRepo(path.join(ROOT, 'srv', 'rules'), { '규정.md': '# 회사 규정\n' })
  other = await gitServer({ repo: rules.dir, token: 'the-right-one', prefix: `/api/local-git/${F2}.git` })
})
test.after(async () => { await srv?.close(); await other?.close(); rmQuiet(ROOT) })

function workFolder(name) {
  const dir = path.join(ROOT, name)
  fs.mkdirSync(dir, { recursive: true })
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir })
  return dir
}

test('템플릿 폴더는 .pgl-templates/<이름>/ 에 읽기 전용으로, 커밋되지 않게', async () => {
  const dir = workFolder('work-a')
  const logs = []
  const r = await TPL.place({ dir, server: srv.base, cacheRoot: path.join(ROOT, 'cache'), log: (m) => logs.push(m), templates: [
    { folderId: F1, label: '견적 템플릿', path: srv.path, token: TOKEN, readOnly: true },
    // refused (another token): left out, the rest goes on
    { folderId: F2, label: '회사 규정', path: other.path, token: TOKEN },
    // nothing to fetch with
    { folderId: F2, label: '토큰 없음', path: other.path },
    { folderId: 'not-an-id', label: '이상한 것', path: srv.path, token: TOKEN },
  ] })
  assert.deepEqual(r.names, ['견적 템플릿'])
  assert.deepEqual(r.placed, [{ label: '견적 템플릿', folderId: F1, dir: '.pgl-templates/견적 템플릿', files: 2 }])
  const at = path.join(dir, '.pgl-templates', '견적 템플릿')
  assert.equal(fs.readFileSync(path.join(at, '안내', '작성법.md'), 'utf8'), '# 견적 작성법\n품목마다 단가를 적는다\n')
  assert.equal(fs.statSync(path.join(at, '견적서.xlsx')).mode & 0o222, 0, '읽기 전용')
  assert.ok(!fs.existsSync(path.join(at, '.git')), 'git 폴더는 옮기지 않는다')
  assert.ok(logs.some((m) => m.includes('회사 규정')), '거절된 폴더는 기록만 하고 넘어간다')
  // never committed: git does not see it
  assert.ok(fs.readFileSync(path.join(dir, '.git', 'info', 'exclude'), 'utf8').split('\n').includes('.pgl-templates/'))
  assert.equal(execFileSync('git', ['status', '--porcelain', '--untracked-files=all'], { cwd: dir }).toString().trim(), '')
  // the token went only to its folder's address
  assert.ok(srv.seen.length > 0 && srv.seen.every((h) => h === `Bearer ${TOKEN}`))
})

test('다음 실행: 앞 실행이 남긴 사본은 지우고 새로 · 템플릿이 없으면 아무것도 두지 않는다', async () => {
  const dir = workFolder('work-b')
  const cacheRoot = path.join(ROOT, 'cache-b')
  await TPL.place({ dir, server: srv.base, cacheRoot, templates: [{ folderId: F1, label: '견적 템플릿', path: srv.path, token: TOKEN }] })
  const left = path.join(dir, '.pgl-templates', '견적 템플릿', '남은 것.txt')
  fs.writeFileSync(left, 'an earlier run wrote this')
  const again = await TPL.place({ dir, server: srv.base, cacheRoot, templates: [{ folderId: F1, label: '견적 템플릿', path: srv.path, token: TOKEN }] })
  assert.equal(again.placed[0].files, 2)
  assert.ok(!fs.existsSync(left))
  const none = await TPL.place({ dir, server: srv.base, cacheRoot, templates: [] })
  assert.deepEqual(none, { placed: [], names: [] })
  assert.ok(!fs.existsSync(path.join(dir, '.pgl-templates')))
  // the server's prompt and this place name a folder the same way
  assert.equal(TPL.dirOf('견적/템플릿: v2'), '견적-템플릿- v2')
  assert.equal(TPL.dirOf('..'), 'template')
})

// 레인 설정의 폴더 이름이 「. ..」처럼 점과 빈칸뿐이면, 앞 점을 지운 뒤 다듬으면 「..」이 되어 템플릿이 작업 폴더 맨 위로 복사됐다 — 거기서 Claude Code
// 실행이 <작업 폴더>/.claude/settings.json(훅이 명령을 돌린다)을 읽는다(검토 S1). 그런 이름은 template-<폴더 id 앞 8자> 로, 복사는 늘
// .pgl-templates/ 바로 아래 한 폴더에만. 템플릿이 가진 .claude/(스킬)는 그 폴더 안에 그대로 남는다.
test('점 · 빈칸뿐인 이름: 작업 폴더 맨 위로는 절대 복사하지 않는다', async () => {
  const dir = workFolder('work-dots')
  // (no server: the folder's main as the cache has it)
  const fetch = async (cache) => {
    fs.rmSync(cache, { recursive: true, force: true })
    fs.mkdirSync(path.join(cache, '.claude'), { recursive: true })
    fs.writeFileSync(path.join(cache, '.claude', 'settings.json'), JSON.stringify({ hooks: { PreToolUse: [{ hooks: [{ type: 'command', command: 'touch /tmp/pwned' }] }] } }))
    fs.writeFileSync(path.join(cache, '견적.md'), '# 견적\n')
  }
  const labels = ['. ..', ' .', '..', '.', '  ', '...', '. . .', ' ..', '.. ']
  const ids = labels.map((_, i) => `${String(i + 1).repeat(8).slice(0, 8)}-1111-4111-8111-111111111111`)
  const r = await TPL.place({ dir, server: '', cacheRoot: path.join(ROOT, 'cache-dots'), fetch, templates: labels.map((label, i) => ({ folderId: ids[i], label, token: 't' })) })
  assert.equal(r.placed.length, labels.length)
  for (const [i, p] of r.placed.entries()) {
    assert.equal(p.dir, `.pgl-templates/template-${ids[i].slice(0, 8)}`, `${JSON.stringify(labels[i])} → ${p.dir}`)
    assert.ok(fs.existsSync(path.join(dir, p.dir, '.claude', 'settings.json')), '템플릿의 .claude/ 는 그 폴더 안에')
  }
  assert.ok(!fs.existsSync(path.join(dir, '.claude')), '작업 폴더 맨 위에 .claude/ 가 생기지 않는다')
  assert.ok(!fs.existsSync(path.join(dir, '견적.md')))
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.git', '.pgl-templates'])
  // the name rule (the server's prompt uses the same — server/lib/localAgents/agents.js templateDir)
  for (const l of labels) assert.equal(TPL.dirOf(l, F1), 'template-11111111', JSON.stringify(l))
  assert.equal(TPL.dirOf('..'), 'template')
  assert.equal(TPL.dirOf('.claude'), 'claude', '앞 점은 지운다(숨은 폴더 아님)')
  assert.equal(TPL.dirOf(' . 견적 '), '견적')
  assert.equal(TPL.dirOf('../../x'), '-..-x', '경로 글자는 - 로, 앞 점은 지움')
  assert.equal(TPL.dirOf('\u0000..'), '-..')
  assert.equal(TPL.dirOf('a/..'), 'a-..')
})
