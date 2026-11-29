'use strict'
// How the person's CLI asks before it acts in a run's terminal (0.2.12 — spec local-agents, 2026-11-29 「기본적으로 오토모드로 쉘을 띄울 때부터
// 띄울 수 없나?」): the desktop setting 「권한 확인」 (자동 · 편집만 허락 · 매번 묻기) and what the installed CLI offers, read from its own
// --help once per binary (src/runner/clis.js offersOf · permissionArgs):
//   · Claude Code's --permission-mode choices (2.1.332: "auto" · "manual"; older: no "auto", "default") · Codex's --approve-for-me (0.162.1)
//   · auto → `--permission-mode auto` / `--approve-for-me` only where offered, else as before (acceptEdits / nothing)
//   · the headless fixed command keeps acceptEdits and its short tool list whatever the setting
//   · Claude Code 2.1.332 records a bracketed paste as <pasted_content id="…">…</pasted_content>: the run's first message is still known
//     (the 「대화」 view's first item, and on a restart whether the CLI took it — LA-TERM-RESUME)
// Run: cd desktop && node --test test/permissionMode.test.js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const crypto = require('node:crypto')
const C = require('../src/runner/clis')
const { CliSession, tookFirst } = require('../src/runner/session')
const { Runner } = require('../src/runner/runner')
const P = require('../src/runner/pty')
const settings = require('../src/settings')
const { fakeBin, systemPath } = require('./helpers/fakeBin')

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-perm-'))
test.after(() => fs.rmSync(ROOT, { recursive: true, force: true }))

// Claude Code 2.1.332's own help on this Mac (2026-11-29), the lines around the option
const CLAUDE_NEW = `Usage: claude [options] [command] [prompt]

Options:
  --output-format <format>              Output format (only works with --print):
                                        "text" (default), "json" (single
                                        result), or "stream-json" (realtime
                                        streaming) (choices: "text", "json",
                                        "stream-json")
  --permission-mode <mode>              Permission mode to use for the session
                                        (choices: "acceptEdits", "auto",
                                        "bypassPermissions", "manual",
                                        "dontAsk", "plan")
  --permission-prompts <target>         Who answers permission prompts with
                                        --print: "host" (the SDK host or
                                        --permission-prompt-tool) or "none"
                                        (choices: "host", "none", default:
                                        "host")
`
const CLAUDE_OLD = `Options:
  --permission-mode <mode>         Permission mode to use for the session (choices: "acceptEdits", "bypassPermissions", "default", "plan")
  -p, --print                      Print response and exit (useful for pipes)
`
// a help that names the option only inside another one's description
const CLAUDE_NONE = `Options:
  --settings <file>                Settings to load (they may set --permission-mode as defaultMode)
                                   (choices: "a", "b")
`
const CODEX_NEW = `Options:
  -s, --sandbox <SANDBOX_MODE>
          Select the sandbox policy to use when executing model-generated shell commands

      --approve-for-me
          Route approval requests through automatic review using the workspace-write sandbox

      --dangerously-bypass-approvals-and-sandbox
          Skip all confirmation prompts and execute commands without sandboxing.
`
const CODEX_OLD = `Options:
  -a, --ask-for-approval <APPROVAL_POLICY>
          Configure when the model requires human approval before executing a command (not --approve-for-me)
`

test('도움말에서 읽기: Claude Code 의 --permission-mode 선택지 · Codex 의 --approve-for-me — 다른 옵션의 설명에 나온 이름은 아니다', () => {
  assert.deepEqual(C.permissionModesOf(CLAUDE_NEW), ['acceptEdits', 'auto', 'bypassPermissions', 'manual', 'dontAsk', 'plan'])
  assert.deepEqual(C.permissionModesOf(CLAUDE_OLD), ['acceptEdits', 'bypassPermissions', 'default', 'plan'])
  assert.equal(C.permissionModesOf(CLAUDE_NONE), null)
  assert.equal(C.permissionModesOf(''), null)
  assert.equal(C.permissionModesOf(CODEX_NEW), null)
  assert.equal(C.offersOption(CODEX_NEW, '--approve-for-me'), true)
  assert.equal(C.offersOption(CODEX_OLD, '--approve-for-me'), false)
  assert.equal(C.offersOption(CODEX_NEW, '--approve-for'), false, '이름의 앞부분만 같은 옵션은 아니다')
  // (Windows: CRLF)
  assert.deepEqual(C.permissionModesOf(CLAUDE_NEW.replace(/\n/g, '\r\n')), ['acceptEdits', 'auto', 'bypassPermissions', 'manual', 'dontAsk', 'plan'])
})

test('설정 → CLI 의 플래그: 자동은 그 CLI 가 내놓을 때만, 없으면 지금까지처럼(acceptEdits · 아무것도) — 매번 묻기는 manual · default · 없음', () => {
  const NEW = { permissionModes: C.permissionModesOf(CLAUDE_NEW) }
  const OLD = { permissionModes: C.permissionModesOf(CLAUDE_OLD) }
  const UNKNOWN = {}
  assert.deepEqual(C.permissionArgs('claude-code', 'auto', NEW), ['--permission-mode', 'auto'])
  assert.deepEqual(C.permissionArgs('claude-code', 'auto', OLD), ['--permission-mode', 'acceptEdits'])
  assert.deepEqual(C.permissionArgs('claude-code', 'auto', UNKNOWN), ['--permission-mode', 'acceptEdits'], '도움말을 읽지 못하면 지금까지처럼')
  assert.deepEqual(C.permissionArgs('claude-code', 'edits', NEW), ['--permission-mode', 'acceptEdits'])
  assert.deepEqual(C.permissionArgs('claude-code', 'ask', NEW), ['--permission-mode', 'manual'])
  assert.deepEqual(C.permissionArgs('claude-code', 'ask', OLD), ['--permission-mode', 'default'])
  assert.deepEqual(C.permissionArgs('claude-code', 'ask', UNKNOWN), [], '모르는 선택지는 넘기지 않는다(CLI 가 시작을 거절함)')
  // no setting, or one this app does not know: the default, auto
  for (const v of [undefined, null, '', 'bypassPermissions', 'yolo']) assert.deepEqual(C.permissionArgs('claude-code', v, NEW), ['--permission-mode', 'auto'])
  assert.deepEqual(C.permissionArgs('codex', 'auto', { approveForMe: true }), ['--approve-for-me'])
  assert.deepEqual(C.permissionArgs('codex', 'auto', { approveForMe: false }), [])
  assert.deepEqual(C.permissionArgs('codex', 'auto', {}), [])
  assert.deepEqual(C.permissionArgs('codex', 'edits', { approveForMe: true }), [])
  assert.deepEqual(C.permissionArgs('codex', 'ask', { approveForMe: true }), [])
  assert.deepEqual(C.PERMISSIONS, ['auto', 'edits', 'ask'])
})

test('헤드리스(예비 길)의 고정 명령은 설정과 상관없이 acceptEdits 와 좁은 도구 목록 그대로', () => {
  const a = C.command('claude-code', { session: crypto.randomUUID() }).args
  assert.equal(a[a.indexOf('--permission-mode') + 1], 'acceptEdits')
  assert.ok(a.includes('--allowed-tools') && a.includes('--disallowed-tools'))
  assert.ok(!a.includes('auto'))
  assert.ok(!C.command('codex', { cwd: ROOT }).args.includes('--approve-for-me'))
})

test('도움말은 실행 파일마다 한 번: 같은 경로 · 판이면 다시 묻지 않고, 판이 바뀌면 다시 — 실패한 도움말은 남기지 않는다', async () => {
  const bin = path.join(ROOT, 'cache', 'claude')
  fs.mkdirSync(path.dirname(bin), { recursive: true })
  fs.writeFileSync(bin, '#!/bin/sh\n', { mode: 0o755 })
  let calls = 0
  const runFn = async (p, args, o) => { calls++; assert.deepEqual(args, ['--help']); assert.ok(o.timeout <= 5000); return { code: 0, stdout: CLAUDE_NEW, stderr: '' } }
  const a = await C.offersOf('claude-code', bin, { version: '2.1.332', runFn })
  const b = await C.offersOf('claude-code', bin, { version: '2.1.332', runFn })
  assert.deepEqual(a, b)
  assert.equal(calls, 1)
  await C.offersOf('claude-code', bin, { version: '2.1.333', runFn })
  assert.equal(calls, 2, '새 판')
  // a help that timed out or crashed teaches nothing and is asked again
  let bad = 0
  const failing = async () => { bad++; return { code: 1, stdout: '', stderr: '' } }
  assert.deepEqual(await C.offersOf('codex', bin, { version: '0.1.0', runFn: failing }), {})
  assert.deepEqual(await C.offersOf('codex', bin, { version: '0.1.0', runFn: failing }), {})
  assert.equal(bad, 2)
  assert.deepEqual(await C.offersOf('openhands', bin, { runFn: failing }), {}, 'OpenHands 는 묻지 않음')
  assert.equal(bad, 2)
})

test('detect: 가짜 CLI 의 도움말로 auto · --approve-for-me 를 알고(느려지지 않음), 예전 판은 없음', async () => {
  const fresh = path.join(ROOT, 'bin-new')
  fakeBin(fresh)
  const t = Date.now()
  const caps = await C.detect({ searchPath: [fresh, ...systemPath()].join(path.delimiter) })
  assert.ok(Date.now() - t < 6000, `detect took ${Date.now() - t} ms`)
  assert.ok(caps['claude-code'].permissionModes.includes('auto'))
  assert.equal(caps.codex.approveForMe, true)
  // the same binaries again: from the cache (the fake logs each --help it answers)
  const log = path.join(ROOT, 'help.log')
  const was = process.env.FAKE_CLI_LOG
  process.env.FAKE_CLI_LOG = log
  try {
    await C.detect({ searchPath: [fresh, ...systemPath()].join(path.delimiter) })
    const helps = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').split('\n').filter((l) => l.includes('"help":true')).length : 0
    assert.equal(helps, 0, '이미 읽은 실행 파일의 도움말은 다시 돌리지 않음')
    // an older CLI (another binary): no auto mode, no --approve-for-me
    const older = path.join(ROOT, 'bin-old')
    fakeBin(older)
    process.env.FAKE_CLI_HELP = 'old'
    const o = await C.detect({ searchPath: [older, ...systemPath()].join(path.delimiter) })
    assert.ok(!o['claude-code'].permissionModes.includes('auto'))
    assert.ok(o['claude-code'].permissionModes.includes('default'))
    assert.equal(o.codex.approveForMe, false)
  } finally {
    delete process.env.FAKE_CLI_HELP
    if (was === undefined) delete process.env.FAKE_CLI_LOG; else process.env.FAKE_CLI_LOG = was
  }
})

test('세션의 명령: Claude Code 는 --permission-mode auto(없으면 acceptEdits), Codex 는 --approve-for-me 를 -C 앞에', () => {
  const env = { CLAUDE_CONFIG_DIR: path.join(ROOT, 'claude-config'), CODEX_HOME: path.join(ROOT, 'codex-home') }
  const cwd = path.join(ROOT, 'work')
  fs.mkdirSync(cwd, { recursive: true })
  const make = (agent, o, n) => {
    const S = new CliSession({ agent, cwd, stateDir: path.join(ROOT, 'state', n), pty: {}, ...o })
    fs.mkdirSync(S.stateDir, { recursive: true })
    S.env = env
    S.realCwd = fs.realpathSync(cwd)
    return S
  }
  const modes = C.permissionModesOf(CLAUDE_NEW)
  const flag = (a) => a[a.indexOf('--permission-mode') + 1]
  assert.equal(flag(make('claude-code', { offers: { permissionModes: modes } }, 'a').claudeArgs().args), 'auto', '설정이 없으면 자동')
  assert.equal(flag(make('claude-code', { permission: 'edits', offers: { permissionModes: modes } }, 'b').claudeArgs().args), 'acceptEdits')
  assert.equal(flag(make('claude-code', { permission: 'ask', offers: { permissionModes: modes } }, 'c').claudeArgs().args), 'manual')
  assert.equal(flag(make('claude-code', { permission: 'auto', offers: { permissionModes: C.permissionModesOf(CLAUDE_OLD) } }, 'd').claudeArgs().args), 'acceptEdits')
  assert.equal(flag(make('claude-code', {}, 'e').claudeArgs().args), 'acceptEdits', '모르는 CLI 는 지금까지처럼')
  const cx = make('codex', { permission: 'auto', offers: { approveForMe: true } }, 'f').codexArgs().args
  assert.ok(cx.indexOf('--approve-for-me') >= 0 && cx.indexOf('--approve-for-me') < cx.indexOf('-C'))
  assert.ok(!make('codex', { permission: 'edits', offers: { approveForMe: true } }, 'g').codexArgs().args.includes('--approve-for-me'))
  const resumed = make('codex', { permission: 'auto', resume: crypto.randomUUID(), offers: { approveForMe: true } }, 'h').codexArgs().args
  assert.equal(resumed[0], 'resume')
  assert.ok(resumed.includes('--approve-for-me'), '이어서 하는 세션에도(codex resume 이 받는 옵션)')
})

test('runner: 사람의 설정과 그 CLI 가 내놓는 것을 세션에 넘긴다', { skip: !P.load() && 'node-pty 없음' }, () => {
  const dataDir = path.join(ROOT, 'runner')
  let pref = 'ask'
  const r = new Runner({ dataDir, server: 'http://127.0.0.1:9', prefs: () => ({ enabled: true, ask: false, permission: pref }), mode: 'auto',
    caps: { 'claude-code': { installed: true, version: '2.1.332', permissionModes: C.permissionModesOf(CLAUDE_NEW) }, codex: { installed: true, approveForMe: true } } })
  const cwd = path.join(dataDir, 'w')
  fs.mkdirSync(cwd, { recursive: true })
  const S = r.openSession({ kind: 'dev', ref: 'x', agent: 'claude-code', cwd, stateDir: path.join(dataDir, 's'), start: false })
  assert.equal(S.permission, 'ask')
  assert.deepEqual(S.offers.permissionModes, C.permissionModesOf(CLAUDE_NEW))
  pref = undefined
  const X = r.openSession({ kind: 'dev', ref: 'y', agent: 'codex', cwd, stateDir: path.join(dataDir, 's2'), start: false })
  assert.equal(C.permissionOf(X.permission), 'auto')
  assert.equal(X.offers.approveForMe, true)
  r.sessions.clear()
})

test('데스크톱 설정 「권한 확인」: 기본은 자동, 모르는 값도 자동, 다시 켜도 남음', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-perm-set-'))
  try {
    settings.init(dir)
    assert.equal(settings.runnerPrefs().permission, 'auto')
    settings.set({ runnerPrefs: { ...settings.runnerPrefs(), permission: 'edits' } })
    settings.init(dir)
    assert.equal(settings.runnerPrefs().permission, 'edits', '앱을 다시 켜도')
    for (const v of ['yolo', '', null, undefined, 1]) assert.equal(settings.permissionPrefOf(v), 'auto')
    assert.deepEqual(settings.PERMISSION_PREFS, ['auto', 'edits', 'ask'])
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

// ---- Claude Code 2.1.332 keeps a bracketed paste as <pasted_content id="…">…</pasted_content> in its session jsonl (2026-11-29 녹화) ----
const FIRST = '[이 대화의 앞부분 — 최근 2개]\n- 나: 이 방의 PDF 를 NotebookLM 에 올려 줘\n\n[작업 폴더] 지금 폴더는 「내 PC 에이전트 작업」 폴더와 맞춰져 있어요.\n\n[장진영 님의 메시지]\n다시 해 봐'
const wrapped = (t, id = '16b5') => `<pasted_content id="${id}">\n${t}\n</pasted_content>`

test('붙여 넣은 첫 메시지가 <pasted_content> 에 싸여 기록돼도 「대화」의 첫 항목으로 안다', () => {
  const S = new CliSession({ agent: 'claude-code', cwd: ROOT, stateDir: path.join(ROOT, 'state-first'), prompt: FIRST, pty: {} })
  const out = []
  S.on('tx', (items) => out.push(...items))
  S.records([{ id: 'c1', t: 'user', text: '/cost', cmd: true }, { id: 'u1', t: 'user', text: wrapped(FIRST) }, { id: 'u2', t: 'user', text: wrapped(FIRST) }])
  assert.equal(out.find((x) => x.id === 'u1').first, true)
  assert.equal(out.find((x) => x.id === 'u2').first, undefined, '첫 항목은 한 번만')
  assert.equal(out.find((x) => x.id === 'c1').first, undefined)
})

test('LA-TERM-RESUME: 다시 켠 앱이 CLI 기록에서 첫 메시지를 찾는다 — <pasted_content> 에 싸여 있어도(다시 넣지 않음)', () => {
  const env = { CLAUDE_CONFIG_DIR: path.join(ROOT, 'claude-resume') }
  const id = crypto.randomUUID()
  const f = path.join(env.CLAUDE_CONFIG_DIR, 'projects', '-x', `${id}.jsonl`)
  fs.mkdirSync(path.dirname(f), { recursive: true })
  fs.writeFileSync(f, `${JSON.stringify({ type: 'user', message: { role: 'user', content: '<command-name>/cost</command-name>' } })}\n`)
  assert.deepEqual(tookFirst({ agent: 'claude-code', cli: id, env, from: 0, texts: [FIRST] }), { took: 'not', exists: true })
  fs.appendFileSync(f, `${JSON.stringify({ type: 'user', message: { role: 'user', content: wrapped(FIRST, 'a1') } })}\n`)
  assert.deepEqual(tookFirst({ agent: 'claude-code', cli: id, env, from: 0, texts: [FIRST] }), { took: 'took', exists: true })
  // (as content blocks too)
  const id2 = crypto.randomUUID()
  const f2 = path.join(env.CLAUDE_CONFIG_DIR, 'projects', '-x', `${id2}.jsonl`)
  fs.writeFileSync(f2, `${JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: wrapped(FIRST) }] } })}\n`)
  assert.deepEqual(tookFirst({ agent: 'claude-code', cli: id2, env, from: 0, texts: [FIRST] }), { took: 'took', exists: true })
  // another message that merely contains a wrapper is still not the first one
  fs.writeFileSync(f2, `${JSON.stringify({ type: 'user', message: { role: 'user', content: wrapped('다른 말') } })}\n`)
  assert.deepEqual(tookFirst({ agent: 'claude-code', cli: id2, env, from: 0, texts: [FIRST] }), { took: 'not', exists: true })
})
