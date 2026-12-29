'use strict'
// What an unattended run must not stop at (change local-agent-no-stall, 0.2.15 — 2026-12-29: a step's Claude Code waited on 「Choose the text
// style …」 for its person), with a stand-in Claude Code in a real PTY:
//   · its first-run screens: skipped with its own switch for this process (IS_DEMO) — the person's config is not written · not when it is
//     not signed in (or that could not be told), and not when the first run was done
//   · 「Make auto mode your default permission mode?」: the session's settings name the mode it starts in, so it does not ask
//   · the folder's trust: one value changed under Claude Code's own lock — other processes writing the same config at the same time lose nothing
//   · what the server chose on a screen (pty-input auto): only before the first message, never into a CLI that takes input
// Run: cd desktop && node --test test/firstRun.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawn } = require('node:child_process')
const S = require('../src/runner/session')
const { Runner } = require('../src/runner/runner')
const P = require('../src/runner/pty')
const { fakeBin, systemPath } = require('./helpers/fakeBin')

const ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-first-')))
// (Windows: a folder a just-ended CLI was in stays busy for a moment)
test.after(() => { try { fs.rmSync(ROOT, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }) } catch { /* left */ } })
const bin = path.join(ROOT, 'bin')
fakeBin(bin, 'claude', path.join(__dirname, 'fixtures', 'fake-tui.js'), 'claude')
const noPty = !P.load() && 'node-pty 없음'
const MODES = ['acceptEdits', 'auto', 'manual', 'plan']
const until = async (fn, ms = 15000) => { const t = Date.now(); for (;;) { const v = fn(); if (v) return v; if (Date.now() - t > ms) throw new Error('시간 안에 되지 않음'); await new Promise((r) => setTimeout(r, 40)) } }

let n = 0
function open({ conf = null, env = {}, ...o } = {}) {
  const base = path.join(ROOT, `run${++n}`)
  const work = path.join(base, 'data', 'w')
  const home = path.join(base, 'claude')
  fs.mkdirSync(work, { recursive: true }); fs.mkdirSync(home, { recursive: true })
  const file = path.join(home, '.claude.json')
  if (conf) fs.writeFileSync(file, JSON.stringify(conf))
  const logFile = path.join(base, 'cli.log')
  const s = new S.CliSession({ agent: 'claude-code', cwd: work, prompt: 'SAY :: 했어요', stateDir: path.join(base, 'state'), trustRoot: path.join(base, 'data'), searchPath: `${bin}${path.delimiter}${systemPath()}`,
    env: { CLAUDE_CONFIG_DIR: home, FAKE_CLI_LOG: logFile, ...env }, version: '2.1.358', permission: 'auto', offers: { permissionModes: MODES }, ...o })
  const log = () => { try { return fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) } catch { return [] } }
  const st = { s, log, base, home, file, conf: () => JSON.parse(fs.readFileSync(file, 'utf8')), ended: false }
  s.on('turn-end', () => { st.ended = true })
  s.start()
  return st
}

test('첫 실행 화면(테마 · 보안 안내)에 서지 않는다: 이 실행에만 건너뛰게 하고, 사람의 설정은 그대로', { skip: noPty }, async () => {
  const x = open({ conf: { hasCompletedOnboarding: false, theme: 'light-daltonized', userID: 'u1' }, env: { FAKE_TUI_FIRST_RUN: '1' }, loggedIn: true })
  try {
    await until(() => x.ended)
    assert.deepEqual(x.log().filter((l) => l.onboarding).map((l) => l.onboarding), ['skipped'])
    const c = x.conf()
    assert.equal(c.hasCompletedOnboarding, false, '끝냈다고 적지 않는다 — 제 터미널에서는 사람이 고른다')
    assert.equal(c.theme, 'light-daltonized')
    assert.equal(c.userID, 'u1')
    assert.ok(!fs.existsSync(path.join(x.home, 'settings.json')))
  } finally { x.s.kill() }
})

test('로그인하지 않았거나 알 수 없으면 건너뛰지 않는다(로그인 화면은 사람 몫) · 첫 실행을 마친 컴퓨터 · 사람이 제 값을 둔 때도 건드리지 않는다', () => {
  const home = path.join(ROOT, 'skip')
  fs.mkdirSync(home, { recursive: true })
  const env = { CLAUDE_CONFIG_DIR: home }
  const put = (c) => fs.writeFileSync(path.join(home, '.claude.json'), typeof c === 'string' ? c : JSON.stringify(c))
  assert.equal(S.skipsFirstRun({ env, loggedIn: true }), true, '설정 파일이 아직 없음')
  put({ hasCompletedOnboarding: false })
  assert.equal(S.skipsFirstRun({ env, loggedIn: true }), true)
  assert.equal(S.skipsFirstRun({ env, loggedIn: false }), false)
  assert.equal(S.skipsFirstRun({ env, loggedIn: null }), false)
  put({ hasCompletedOnboarding: true })
  assert.equal(S.skipsFirstRun({ env, loggedIn: true }), false)
  put('{ 반쯤 쓴')
  assert.equal(S.skipsFirstRun({ env, loggedIn: true }), false, '읽을 수 없으면 지금까지처럼')
})

test('시작하자마자 「auto 를 기본으로 할까요?」를 묻지 않게: 세션 설정의 defaultMode 가 명령줄의 방식과 같다 — 첫 메시지가 사라지지 않고 사람의 기본값도 그대로', { skip: noPty }, async () => {
  for (const [permission, mode] of [['auto', 'auto'], ['edits', 'acceptEdits'], ['ask', 'manual']]) {
    const x = open({ conf: { hasCompletedOnboarding: true }, env: { FAKE_TUI_DEFAULT_ASK: '1' }, permission, loggedIn: true })
    try {
      await until(() => x.ended)
      assert.equal(JSON.parse(fs.readFileSync(x.s.settingsFile, 'utf8')).permissions.defaultMode, mode)
      assert.ok(!x.log().some((l) => l.defaultAsk), permission)
      assert.ok(x.log().some((l) => /했어요/.test(l.received || '')), '첫 메시지가 들어감')
      assert.ok(!fs.existsSync(path.join(x.home, 'settings.json')), '사람의 기본값을 바꾸지 않음')
    } finally { x.s.kill() }
  }
})

test('폴더 신뢰: 다른 프로세스들이 같은 설정 파일을 쓰는 동안에도 서로의 값을 잃지 않는다', async () => {
  const home = path.join(ROOT, 'race'); const data = path.join(ROOT, 'race-data')
  fs.mkdirSync(home, { recursive: true })
  const file = path.join(home, '.claude.json')
  fs.writeFileSync(file, JSON.stringify({ hasCompletedOnboarding: true, theme: 'dark', projects: { '/other': { allowedTools: ['x'] } } }))
  // (as Claude Code writes it: its lock, the whole file read again under it, replaced)
  const script = path.join(ROOT, 'writer.js')
  fs.writeFileSync(script, `const fs=require('fs');const S=require(${JSON.stringify(path.join(__dirname, '../src/runner/session.js'))});
const [,, file, who, n]=process.argv;
for(let i=0;i<+n;i++){let ok;do{ok=S.withConfigLock(file,()=>{const c=JSON.parse(fs.readFileSync(file,'utf8'));c[who+'-'+i]=1;const e=Date.now()+1;while(Date.now()<e);const t=file+'.'+who;fs.writeFileSync(t,JSON.stringify(c));fs.renameSync(t,file);return true},{waitMs:8000})}while(!ok)}`)
  const N = 25
  const writers = ['a', 'b', 'c'].map((w) => new Promise((res, rej) => { const p = spawn(process.execPath, [script, file, w, String(N)], { stdio: ['ignore', 'ignore', 'inherit'] }); p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`writer ${c}`)))) }))
  const dirs = []
  for (let i = 0; i < N; i++) {
    const d = path.join(data, `w${i}`); fs.mkdirSync(d, { recursive: true }); dirs.push(fs.realpathSync(d))
    assert.equal(S.trustClaudeFolder(d, { root: data, env: { CLAUDE_CONFIG_DIR: home }, waitMs: 8000 }), true)
    await new Promise((r) => setTimeout(r, 4))
  }
  await Promise.all(writers)
  const c = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const d of dirs) assert.equal(c.projects[S.claudeKey(d)].hasTrustDialogAccepted, true)
  for (const w of ['a', 'b', 'c']) for (let i = 0; i < N; i++) assert.equal(c[`${w}-${i}`], 1, `${w}-${i}`)
  assert.deepEqual(c.projects['/other'], { allowedTools: ['x'] })
  assert.equal(c.theme, 'dark'); assert.equal(c.hasCompletedOnboarding, true)
  assert.deepEqual(fs.readdirSync(home).filter((f) => f !== '.claude.json'), [], '잠금 · 임시 파일이 남지 않음')
})

test('폴더 신뢰: 잠금을 얻지 못하면 쓰지 않는다 · 죽은 프로세스가 남긴 오래된 잠금은 치운다 · 잠금 없이 끼어든 쓰기도 지킨다', () => {
  const home = path.join(ROOT, 'lock'); const data = path.join(ROOT, 'lock-data', 'w')
  fs.mkdirSync(home, { recursive: true }); fs.mkdirSync(data, { recursive: true })
  const file = path.join(home, '.claude.json'); const lock = `${file}.lock`
  const env = { CLAUDE_CONFIG_DIR: home }
  const trust = () => S.trustClaudeFolder(data, { root: path.dirname(data), env, waitMs: 120 })
  fs.writeFileSync(file, '{"a":1}')
  fs.mkdirSync(lock)
  assert.equal(trust(), false)
  assert.equal(fs.readFileSync(file, 'utf8'), '{"a":1}')
  assert.ok(fs.existsSync(lock), '남의 잠금은 그대로')
  const old = new Date(Date.now() - 60_000); fs.utimesSync(lock, old, old)
  // a writer without the lock comes in between our read and our rename
  const write = fs.writeFileSync; let once = true
  fs.writeFileSync = (f, ...r) => { write(f, ...r); if (once && String(f).includes('.pgl-')) { once = false; write(file, '{"a":1,"late":true}') } }
  try { assert.equal(trust(), true) } finally { fs.writeFileSync = write }
  const c = JSON.parse(fs.readFileSync(file, 'utf8'))
  assert.equal(c.late, true); assert.equal(c.a, 1)
  assert.equal(c.projects[S.claudeKey(fs.realpathSync(data))].hasTrustDialogAccepted, true)
  assert.ok(!fs.existsSync(lock))
  // (a config that cannot be read as JSON is not replaced)
  fs.writeFileSync(file, '{ 반쯤'); assert.equal(trust(), false); assert.equal(fs.readFileSync(file, 'utf8'), '{ 반쯤')
})

test('화면에서 고른 것(pty-input auto): 첫 메시지 전 화면에만 — 입력을 받기 시작한 CLI 와 남의 이름으로 온 것은 무시', { skip: noPty }, async () => {
  const dataDir = path.join(ROOT, 'press'); const home = path.join(ROOT, 'press-claude'); const logFile = path.join(ROOT, 'press.log')
  const cwd = path.join(dataDir, 'w'); fs.mkdirSync(cwd, { recursive: true }); fs.mkdirSync(home, { recursive: true })
  const r = new Runner({ dataDir, server: 'http://127.0.0.1:9', prefs: () => ({ enabled: true }), mode: 'auto', searchPath: `${bin}${path.delimiter}${systemPath()}`, caps: { 'claude-code': { installed: true, loggedIn: true, permissionModes: MODES } } })
  r.send = () => {}
  r.user = { id: 'me' }
  const s = r.openSession({ kind: 'step', ref: 'j', agent: 'claude-code', cwd, prompt: 'SLEEP 3000', stateDir: path.join(dataDir, 's'),
    env: { CLAUDE_CONFIG_DIR: home, FAKE_CLI_LOG: logFile, FAKE_TUI_SCREENS: JSON.stringify([{ text: "What's new", options: ['Show me', 'Continue'], at: 0 }]) } })
  const log = () => { try { return fs.readFileSync(logFile, 'utf8').trim().split('\n').map((l) => JSON.parse(l)) } catch { return [] } }
  const say = (data, o = {}) => r.handle({ type: 'pty-input', sid: s.id, data, byId: 'me', auto: true, ...o })
  try {
    await until(() => log().some((l) => l.shown))
    await say('\r', { byId: 'someone' })
    // (its person typed in this app's own window just now: the screen is theirs)
    r.sessions.get(s.id).typedAt = Date.now()
    await say('\r')
    await new Promise((d) => setTimeout(d, 200))
    assert.equal(log().some((l) => l.picked), false)
    r.sessions.get(s.id).typedAt = 0
    await say('\x1b[B'); await say('\r')
    await until(() => log().some((l) => l.picked))
    assert.equal(log().find((l) => l.picked).picked, 'Continue')
    await until(() => log().some((l) => l.received))
    assert.equal(r.sessions.get(s.id).typedAt, 0, '사람이 친 것으로 세지 않음')
    await say('ㅎㅎ')
    await new Promise((x) => setTimeout(x, 300))
    assert.ok(!log().some((l) => l.typed), '입력을 받는 CLI 에는 아무것도 가지 않음')
  } finally { s.kill() }
})
