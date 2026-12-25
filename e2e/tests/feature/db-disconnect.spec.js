// DB 연결이 한꺼번에 끊겨도 Lite 서버가 살아 있고, 다시 이어지면 화면이 그대로 동작한다(change db-disconnect-no-crash — 2026-12-17 녹화 중
// 개발 DB 연결이 한꺼번에 끊기자 BFF 가 처리되지 않은 pg 'error' 이벤트로 끝났다. 스펙 openspec/specs/db-resilience). 지어낸 사람: 정하윤 · 김서연 · 박도윤.
//   F-DBX-01 1280px: 단체방 이름을 저장하는 순간(그 요청은 pool.connect() 로 받은 연결로 트랜잭션 중 — 데이터베이스에서 행 잠금을 기다림) 이 BFF 의
//            DB 연결이 모두 끊김 → 그 요청만 「처리하지 못했어요.」, 서버는 살아 있음(/api/config · /api/me), 서버 기록에 [db] connection lost,
//            이름은 바뀌지 않음 → 다시 이어지면 같은 화면에서 저장이 됨 · 새로 고쳐도 목록 · 머리에 그 이름 · 페이지 오류 없음
//   F-DBX-02 휴대폰 390px 밤: 같은 흐름(⚙ → 이름 → 저장 중 끊김 → 「처리하지 못했어요.」 → 이어진 뒤 저장)
//   DBX_BEFORE=1: 고치기 전 코드에서 같은 장면 — 서버가 끊김과 함께 끝나는지(Unhandled 'error' event)를 확인하고 사진 f-dbx-00-before-* 만 남긴다
// 끊는 곳: 이 시험의 BFF 와 개발 DB 사이에 둔 자기 TCP 중계(lib/dbSwitch.js). 공용 DB(Supabase 컨테이너)는 끄지 않는다 — 데이터베이스는 이 BFF 의
// 연결이 닫히는 것만 본다. 자기 스택(lib/localStack.js — 회사 db-drop-ui, RT_API_FROM · RT_WEB_FROM 부터 빈 포트, 기본 8971 · 5371). 모델은 부르지 않는다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run dbx -- npx playwright test --project=feature tests/feature/db-disconnect.spec.js --workers=1
import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO, SERVER, waitFor } from '../../lib/localStack.js'
import { dbSwitch } from '../../lib/dbSwitch.js'

test.describe.configure({ mode: 'serial' })
const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
const SHOTS = process.env.DBX_SHOTS || path.join(REPO, 'openspec/specs/db-resilience/e2e/results')
const BEFORE = process.env.DBX_BEFORE === '1'
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'db-drop-ui'
const FAIL = '처리하지 못했어요.'
let S, SW, config, HY, SY, DY

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  ;({ config } = await import(path.join(SERVER, 'config.js')))
  SW = await dbSwitch({ host: config.db.host, port: config.db.port, from: 15432 })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8971, webFrom: Number(process.env.RT_WEB_FROM) || 5371,
    env: { PRO_DB_HOST: SW.host, PRO_DB_PORT: String(SW.port), PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_JUDGE_URL: '' } })
  HY = await S.person(`pro-rt-${TENANT}-a@people-mail.test`, '정하윤')
  SY = await S.person(`pro-rt-${TENANT}-b@people-mail.test`, '김서연')
  DY = await S.person(`pro-rt-${TENANT}-c@people-mail.test`, '박도윤')
  for (const p of [HY, SY, DY]) await S.join(p)
  await cleanRooms()
})
async function cleanRooms() {
  for (const sql of ['delete from chats where tenant_id=$1', 'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)',
    `delete from notifications where tenant_id=$1 and type in ('team','chat')`, 'delete from chat_rooms where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
}
test.afterAll(async () => {
  SW?.restore()
  if (S) {
    await cleanRooms().catch(() => {})
    // the test's accounts: their rows here and the accounts themselves (only these three addresses)
    const ids = [HY, SY, DY].filter(Boolean).map((p) => p.id)
    for (const [sql, args] of [['delete from pro_team_members where tenant_id=$1', [TENANT]], ['delete from pro_profile where user_id::text = any($1)', [ids]],
      ['delete from users where tenant_id=$1', [TENANT]], ['delete from auth.users where id::text = any($1)', [ids]],
      ['delete from tenants where id=$1', [TENANT]]]) await S.q(sql, args).catch(() => {})
    await S.stop()
  }
  await SW?.close()
})

async function page(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    // (the weather card's place: a made-up city, never this machine's)
    localStorage.setItem('pgpt-pro-place', JSON.stringify({ lat: 36.35, lon: 127.38, place: 'Gana City, KR', approx: true }))
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(450); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
async function openRoom(p, title, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) {
    await p.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
    await p.locator('button.msgs').click()
  } else await p.locator('button.msg-btn').click()
  await p.locator('.ms').waitFor()
  await p.locator('[data-test="msg-chip-all"]').click()
  await p.locator('.ms .th').filter({ has: p.locator('.nm b', { hasText: new RegExp(`^${title}$`) }) }).first().click()
  await p.locator('.ms .cmp textarea').waitFor()
}
const head = (p) => p.locator('[data-test="msg-thread-head"] > b')
const say = (who, room, text) => S.api(who.token, `/team/threads/${room}/messages`, { method: 'POST', body: { text } })
// the BFF answers (no database needed) / answers for a person (the database through the switch)
const bffUp = async () => (await fetch(`http://127.0.0.1:${S.apiPort}/api/config`).catch(() => null))?.ok === true
const meOk = async (who) => (await fetch(`http://127.0.0.1:${S.apiPort}/api/me`, { headers: { Authorization: `Bearer ${who.token}` } }).catch(() => null))?.ok === true

// The room's row taken by the test's own connection (straight to the database, not through the switch): the rename's transaction waits on
// it — a connection held from the pool with a query under way when the switch drops everything. → release()
async function lockRoom(id) {
  const c = new pg.Client(config.db)
  c.on('error', () => {})
  await c.connect()
  await c.query('begin')
  await c.query('select 1 from chat_rooms where id=$1 for update', [id])
  return async () => { await c.query('rollback').catch(() => {}); await c.end().catch(() => {}) }
}
const renameWaiting = async () => (await S.q(`select count(*)::int as n from pg_stat_activity where state='active' and wait_event_type='Lock'
                                               and query like 'update chat_rooms set name=%'`))[0].n > 0

// one run of the scene on a screen: name typed → saved while the database drops this BFF's connections → (the fix) that request fails alone,
// the server lives → connected again, saved
async function scene(p, { id, name, tag, phone = false }) {
  const tap = (l) => (phone ? l.tap() : l.click())
  await tap(p.locator('[data-test="room-settings-open"]'))
  const sheet = p.locator('[data-test="room-settings-sheet"]')
  await expect(sheet).toBeVisible()
  await sheet.locator('[data-test="room-name"]').fill(name)
  const release = await lockRoom(id)
  const logsAt = S.logs.length
  try {
    await tap(sheet.locator('[data-test="room-name-save"]'))
    await waitFor(renameWaiting, 15_000, 'the rename waiting on the row')
    expect(SW.open).toBeGreaterThan(0)
    const dropped = SW.cut()
    expect(dropped).toBeGreaterThan(0)
  } finally { await release() }
  const log = () => S.logs.slice(logsAt).join('')
  if (BEFORE) {
    // the code before the fix: the server ends with the drop
    await waitFor(async () => !(await bffUp()), 15_000, 'the BFF to end')
    expect(log()).toMatch(/Unhandled 'error' event|Connection terminated unexpectedly/)
    await shot(p, `f-dbx-00-before-${tag}a-cut`)
    SW.restore()
    await tap(sheet.locator('[data-test="room-name-save"]'))
    await p.waitForTimeout(1500)
    await shot(p, `f-dbx-00-before-${tag}b-restored`)
    expect(await bffUp()).toBe(false)
    fs.writeFileSync(path.join(SHOTS, `f-dbx-00-before-${tag}-bff.txt`), log().replace(/\x1b\[[0-9;]*m/g, '').replace(/\/Users\/[^/\s]+/g, '~').slice(-6000))
    return
  }
  // that request alone failed, the screen says so plainly; the server lives and says the drop in its log
  await expect(p.locator('.ms p.err[role="alert"]')).toHaveText(FAIL)
  await expect(sheet).toBeVisible()
  expect(await bffUp()).toBe(true)
  await waitFor(() => /\[db\] connection lost/.test(log()), 10_000, 'the drop in the server log')
  expect(log()).not.toMatch(/Unhandled 'error' event/)
  expect((await S.q('select name from chat_rooms where id=$1', [id]))[0].name).toBeNull()
  // while the database is still away: a person's request fails, the server still answers
  expect(await meOk(HY)).toBe(false)
  expect(await bffUp()).toBe(true)
  await shot(p, `f-dbx-${tag}a-cut`)
  // connected again: the same screen saves, nothing restarted
  SW.restore()
  await waitFor(() => meOk(HY), 20_000, 'the server answering again')
  await tap(sheet.locator('[data-test="room-name-save"]'))
  await expect(sheet).toHaveCount(0)
  await expect(head(p)).toHaveText(name)
  await expect(p.locator('[data-test="msg-rename"]').filter({ hasText: `대화방 이름을 「${name}」` })).toHaveCount(1)
  expect((await S.q('select name from chat_rooms where id=$1', [id]))[0].name).toBe(name)
  await shot(p, `f-dbx-${tag}b-restored`)
}

test('F-DBX-01 1280px — 이름을 저장하는 순간 DB 연결이 모두 끊겨도 그 요청만 실패하고 서버는 살아 있다, 다시 이어지면 같은 화면에서 저장', async ({ browser }) => {
  const { id } = await S.api(HY.token, '/team/threads', { method: 'POST', body: { members: [SY.id, DY.id] } })
  await say(SY, id, '3분기 견적 세 곳 비교해 볼까요?')
  await say(HY, id, '좋아요, 표로 정리할게요.')
  const p = await page(browser, HY, DESK)
  await openRoom(p, '김서연, 박도윤')
  await scene(p, { id, name: '3분기 견적 검토', tag: '01' })
  if (BEFORE) return
  // a new page after it all: the list and the head have the name, nothing broke on the page
  await p.reload()
  await openRoom(p, '3분기 견적 검토')
  await expect(head(p)).toHaveText('3분기 견적 검토')
  await shot(p, 'f-dbx-01c-reload')
  expect(p.errors).toEqual([])
  expect(SW.cuts).toBe(1)
})

test('F-DBX-02 휴대폰 390px 밤 — 같은 흐름: 저장 중 끊김 → 「처리하지 못했어요.」 → 이어진 뒤 저장', async ({ browser }) => {
  test.skip(BEFORE, 'the server ended in F-DBX-01')
  const { id } = await S.api(DY.token, '/team/threads', { method: 'POST', body: { members: [HY.id, SY.id] } })
  await say(HY, id, '휴대폰에서 방 이름 바꿔 볼게요.')
  const p = await page(browser, DY, PHONE, { theme: 'dark' })
  await openRoom(p, '정하윤, 김서연', { phone: true })
  await scene(p, { id, name: '주간 보고', tag: '02', phone: true })
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(p.errors).toEqual([])
})
