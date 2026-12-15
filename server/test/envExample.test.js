// 설정 값은 설명서에 (아키텍처 점검 V-44 · 규칙 U3 「설정 값과 설계 기록은 문서에」, change arch-env-docs):
// 서버 코드가 읽는 PRO_* 환경 변수는 모두 server/.env.example 에 기본값과 함께 한 줄(`PRO_X=…`, 주석 줄이어도 됨)로 있어야 한다.
// 설치 설명서(install/README.md)의 표에 적은 PRO_* 는 Compose 설치(install/docker-compose.yml)로도 넘어가야 하고, 그 `.env` 키는
// install/.env.example 에 있어야 한다. 코드는 읽지 않는다 — 파일 글자만 본다(이름 모으기는 단순한 글자 패턴).
//   node --test test/envExample.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const SERVER = path.join(path.dirname(fileURLToPath(import.meta.url)), '..')
const REPO = path.join(SERVER, '..')
const NAME = /\bPRO_[A-Z0-9_]*[A-Z0-9]\b/g
const read = (p) => fs.readFileSync(p, 'utf8')

// 서버가 실제로 도는 코드: server/ 바로 아래 .js · lib · routes · mcp · workers(작업 파드 — 앱 서버와 같은 설정을 읽는다). 시험(test) · 개발 스크립트(scripts) · 평가(eval) · 고정 자료(fixtures)
// · SQL · node_modules 는 서버가 읽는 설정이 아니다.
const CODE_DIRS = ['lib', 'routes', 'mcp', 'workers']
function codeFiles() {
  const out = fs.readdirSync(SERVER).filter((f) => /\.(m?js|cjs)$/.test(f)).map((f) => path.join(SERVER, f))
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'node_modules') continue
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/\.(m?js|cjs)$/.test(e.name)) out.push(p)
    }
  }
  for (const d of CODE_DIRS) walk(path.join(SERVER, d))
  return out
}
// 이름 → 처음 나온 파일(실패 메시지용)
function codeNames() {
  const names = new Map()
  for (const f of codeFiles()) for (const n of read(f).match(NAME) || []) if (!names.has(n)) names.set(n, path.relative(REPO, f))
  return names
}
// `PRO_X=` 꼴로 적힌 이름(주석 줄의 `# PRO_X=값` 포함). 설명 글 속에 이름만 나온 것은 적힌 것으로 치지 않는다.
const assigned = (text) => new Set([...text.matchAll(/\b(PRO_[A-Z0-9_]*[A-Z0-9])=/g)].map((m) => m[1]))

// 일부러 .env.example 에 싣지 않는 것 — 모두 시험이 이 컴퓨터의 가짜 서버를 가리킬 때만 쓰는 주소 · 허용 목록이다.
// 운영에서 바꾸면 Google 토큰 · 클라이언트 비밀값이나 서버의 요청이 다른 곳으로 가므로 설명서에 싣지 않는다(코드 주석도 「tests only」).
const NOT_DOCUMENTED = {
  PRO_GOOGLE_AUTH_URL: 'Google OAuth 주소 — 시험의 가짜 Google(127.0.0.1)만 (config.js: The endpoints move only for tests)',
  PRO_GOOGLE_TOKEN_URL: '같은 까닭 — 바꾸면 클라이언트 비밀값이 다른 곳으로 간다',
  PRO_GOOGLE_USERINFO_URL: '같은 까닭',
  PRO_GOOGLE_GMAIL_URL: '같은 까닭 — 사람의 Gmail 토큰이 실린다',
  PRO_GOOGLE_GMAIL_UPLOAD_URL: '같은 까닭',
  PRO_GOOGLE_CALENDAR_URL: '같은 까닭',
  PRO_GOOGLE_SHEETS_URL: '같은 까닭',
  PRO_GOOGLE_DRIVE_URL: '같은 까닭',
  PRO_GOOGLE_DRIVE_UPLOAD_URL: '같은 까닭',
  PRO_GMAIL_API: 'Gmail 주소 — 시험의 가짜 Gmail 만(lib/mailSelf.js · ontology/history.js)',
  PRO_AVATAR_HOSTS: 'Google 프로필 사진을 받아 올 호스트 — 시험의 가짜 그림 서버만. 넓히면 서버가 다른 주소의 그림을 받아 온다',
  PRO_BG_COMMONS_API: '오늘의 배경 사진 사이트 주소 — 시험의 가짜 사이트만, 게이트웨이 뒤(운영)에서는 무시',
  PRO_BG_UNSPLASH_API: '같은 까닭',
  PRO_BG_PEXELS_API: '같은 까닭',
  PRO_LINK_PREVIEW_ALLOW_HOSTS: '링크 카드가 읽어도 되는 로컬 주소 — 시험만(tests only), 게이트웨이 뒤에서는 무시. 운영에서 켜면 내부망을 읽게 된다',
  PRO_PUSH_ALLOW_ORIGINS: '웹 푸시를 보내도 되는 주소 — 시험의 가짜 푸시 서비스만(tests only). 운영에서 켜면 서버가 아무 주소로나 요청한다',
  PRO_FOLDERS_GITHUB_STANDIN: 'GitHub 대신 받을 루프백 http 주소 — 시험의 가짜 GitHub 만',
}

test('서버 코드가 읽는 PRO_* 는 모두 server/.env.example 에 기본값과 함께 있다(일부러 뺀 것은 까닭과 함께 위 목록에)', () => {
  const names = codeNames()
  assert.ok(names.size > 100, `코드에서 PRO_* 를 거의 못 찾았다(${names.size}) — 찾는 폴더가 바뀌었나`)
  const doc = assigned(read(path.join(SERVER, '.env.example')))
  const missing = [...names].filter(([n]) => !doc.has(n) && !(n in NOT_DOCUMENTED)).map(([n, f]) => `${n} (${f})`)
  assert.deepEqual(missing, [], `server/.env.example 에 없는 PRO_*: 기본값과 한 줄 설명을 붙여 넣거나(비밀값은 「설정 필요」만), 일부러 빼면 NOT_DOCUMENTED 에 까닭과 함께\n  ${missing.join('\n  ')}`)
})

test('일부러 뺀 목록은 지금도 코드에 있고 .env.example 에는 없다(목록이 낡지 않게)', () => {
  const names = codeNames()
  const doc = assigned(read(path.join(SERVER, '.env.example')))
  for (const [n, why] of Object.entries(NOT_DOCUMENTED)) {
    assert.ok(why.trim(), `${n}: 까닭이 비었다`)
    assert.ok(names.has(n), `${n}: 코드가 더는 읽지 않는다 — 목록에서 지운다`)
    assert.ok(!doc.has(n), `${n}: .env.example 에 있다 — 목록에서 지운다`)
  }
})

test('server/.env.example · install/docker-compose.yml 의 PRO_* 는 서버 코드가 읽는 이름이다(오타 · 낡은 이름 없음)', () => {
  const names = codeNames()
  const stale = [...assigned(read(path.join(SERVER, '.env.example')))].filter((n) => !names.has(n))
  assert.deepEqual(stale, [], `server/.env.example 에만 있는 이름: ${stale.join(', ')}`)
  const compose = new Set(read(path.join(REPO, 'install', 'docker-compose.yml')).match(NAME) || [])
  const staleCompose = [...compose].filter((n) => !names.has(n))
  assert.deepEqual(staleCompose, [], `install/docker-compose.yml 에만 있는 이름: ${staleCompose.join(', ')}`)
})

test('설치 설명서 표의 PRO_* 는 Compose 로도 넘어가고(같은 .env 키 · 같은 기본값), 그 .env 키는 install/.env.example 에 있다', () => {
  const composeText = read(path.join(REPO, 'install', 'docker-compose.yml'))
  const compose = new Set(composeText.match(NAME) || [])
  // 서버 환경 변수 ← Compose 의 .env 키와 기본값:  PRO_X: ${KEY:-기본}
  const passed = [...composeText.matchAll(/^\s+(PRO_[A-Z0-9_]+):\s*\$\{([A-Z][A-Z0-9_]*)(?::-([^}]*))?\}/gm)]
  const keyOf = new Map(passed.map((m) => [m[1], m[2]]))
  const defaultOf = new Map(passed.map((m) => [m[1], m[3] ?? null]))
  const envExample = read(path.join(REPO, 'install', '.env.example'))
  const listed = new Set([...envExample.matchAll(/^#?\s*([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]))
  const rows = read(path.join(REPO, 'install', 'README.md')).split('\n').filter((l) => l.startsWith('|'))
  const notPassed = new Set()
  const wrongKey = []
  const wrongDefault = []
  for (const row of rows) {
    for (const n of row.match(NAME) || []) if (!compose.has(n)) notPassed.add(n)
    // 「| `KEY` | `PRO_X` | `기본` … |」 — 설명서가 적은 .env 키가 Compose 에서 그 변수로 이어지고, 기본값 칸이 값으로 시작하면 Compose 의 기본값과 같은가
    // (「켬(`1`)」 · 「(빈 값)」처럼 글로 시작하는 칸은 값을 견주지 않는다)
    const m = row.match(/^\|\s*`([A-Z][A-Z0-9_]*)`\s*\|\s*`(PRO_[A-Z0-9_]+)`\s*\|\s*([^|]*)\|/)
    if (!m) continue
    if (keyOf.get(m[2]) !== m[1]) wrongKey.push(`${m[1]} → ${m[2]} (Compose: ${keyOf.get(m[2]) || '없음'})`)
    const shown = m[3].trim().match(/^`([^`]*)`/)
    if (shown && keyOf.get(m[2]) === m[1] && defaultOf.get(m[2]) !== shown[1]) wrongDefault.push(`${m[2]}: 설명서 ${shown[1]} · Compose ${defaultOf.get(m[2])}`)
  }
  assert.deepEqual([...notPassed], [], `설명서 표에는 있지만 install/docker-compose.yml 이 넘기지 않는 PRO_*: ${[...notPassed].join(', ')}`)
  assert.deepEqual(wrongKey, [], `설명서의 .env 키와 Compose 가 다르다:\n  ${wrongKey.join('\n  ')}`)
  assert.deepEqual(wrongDefault, [], `설명서의 기본값과 Compose 의 기본값이 다르다:\n  ${wrongDefault.join('\n  ')}`)
  const unlisted = [...keyOf.values()].filter((k) => !listed.has(k))
  assert.deepEqual(unlisted, [], `Compose 가 서버 PRO_* 로 넘기는데 install/.env.example 에 없는 키: ${unlisted.join(', ')}`)
})
