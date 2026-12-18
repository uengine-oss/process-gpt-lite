// 폴더 휴지통 — 화면 (2026-11-30 사용자, 운영 Lite: 「만든 폴더를 삭제하는 기능이 없구만... 폴더내의 폴더만 지우는 옵션도 없고... 지우면 실제
// 지우지는 말고 휴지통으로 들어가고 30일...」 · 「휴지통 뒤지는 기능도 있어야 하고..」). 서버 lib/folders/trash.js · 시험 server/test/folderTrash.test.js.
//   F-TR-01 1280 · 폴더 전체: 폴더 화면 「⋯ → 폴더 지우기」 → 한 번 더 묻는 창(구성원에게서 사라짐 · 30일 · 되살림) → 「폴더 › 휴지통」에 남은 날과
//           함께 → 이름으로 찾기(없는 이름은 「없어요」) → 둘러보기 → 파일 미리 보기(휴지통 띠 · 읽기 전용) → 되살리기 → 폴더 목록에 다시, 편집자도
//           다시 봄(지운 동안은 못 봄)
//   F-TR-02 1280 · 하위 폴더: 폴더 줄의 휴지통 단추 → 묻는 창 → 「휴지통으로 옮겼어요 · 되살리기」 → 「⋯ → 이 폴더의 휴지통」 → 찾기 → 「안에 든 것」
//           → 파일 미리 보기(지우기 전 판) → 되살리기 → 「되살렸어요」 · 폴더에 다시
//   F-TR-03 390×844 · 같은 두 흐름을 휴대폰에서: 아래에서 올라오는 메뉴 · 묻는 창 · 둘러보기, 알약 줄은 옆으로 넘기고 줄이지 않음, 어느 장면에서도
//           옆으로 넘치지 않음
// 자기 스택(lib/localStack.js: 회사 trash-web 의 BFF + Vite, 8971 · 5371 부근의 빈 포트)을 띄우고 지운다. 모델은 부르지 않는다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run folder-trash -- npx playwright test --project=feature tests/feature/folder-trash.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/folder-trash/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'trash-web'
const NOWHERE = 'http://127.0.0.1:9'

let S, OWNER, EDITOR
test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_TR_API_PORT || 8971), webFrom: Number(process.env.RT_TR_WEB_PORT || 5371), env: {
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '' } })
  OWNER = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  EDITOR = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '서하린')
  await S.join(OWNER); await S.join(EDITOR)
})
test.afterAll(async () => {
  if (!S) return
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  // (the company row the sign-in made)
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// a folder of 정하윤 (서하린 its editor) with these files, through the folder API
async function folderWith(name, files) {
  const f = await S.api(OWNER.token, '/folders', { method: 'POST', body: { name, description: '한빛상사 회귀 시험 폴더' } })
  await S.api(OWNER.token, `/folders/${f.slug}/members`, { method: 'POST', body: { type: 'user', id: EDITOR.id, role: 'editor' } })
  for (const [p, body] of Object.entries(files)) {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${f.slug}/files?path=${encodeURIComponent(p)}`, { method: 'POST', headers: { Authorization: `Bearer ${OWNER.token}`, 'Content-Type': 'application/octet-stream' }, body })
    if (!r.ok) throw new Error(`upload ${p}: ${r.status} ${await r.text()}`)
  }
  return f
}
async function open(browser, opts, who = OWNER) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(who.session)])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  const go = p.goto.bind(p)
  p.goto = async (u, o) => { const r = await go(u, o); await expect(p.locator('html')).toHaveAttribute('data-theme', 'light', { timeout: 20_000 }); return r }
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideways = async (p, where = '') => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), `sideways ${where}`).toBeLessThanOrEqual(1)
const listed = async (who, slug) => (await S.api(who.token, '/folders')).some((x) => x.slug === slug)

// ---------- the whole folder ----------
async function wholeFolder(p, { phone = false, tag }) {
  const name = `한빛상사 견적 모음 ${tag}`
  const f = await folderWith(name, { '견적/2026 견적서.md': '# 2026 견적서\n\n한빛상사 단가 · 납기 14일\n', '안내.md': '# 안내\n' })
  expect(await listed(EDITOR, f.slug)).toBe(true)
  await p.goto(`/folders/${f.slug}`)
  await p.locator('[data-test="folder-more"]').click()
  const del = p.locator('[data-test="folder-delete"]')
  await expect(del).toContainText('지식 지우기')
  await expect(del).toContainText('휴지통에 30일')
  if (phone) await noSideways(p, 'menu')
  await shot(p, `f-tr-${tag}-01-folder-menu`)
  await del.click()
  const ask = p.locator('[data-test="confirm-sheet"]')
  await expect(ask).toContainText(`‘${name}’ 지식을 휴지통으로 옮길까요?`)
  await expect(ask).toContainText('구성원 2명 모두의 목록')
  await expect(ask).toContainText('30일 동안 휴지통에서 구성원 · 설정 · 이력 그대로 되살릴 수 있고')
  if (phone) await noSideways(p, 'confirm')
  await shot(p, `f-tr-${tag}-02-folder-confirm`)
  await ask.locator('[data-test="confirm-ok"]').click()
  // the trash tab, with the folder, who and how long it stays
  await expect(p).toHaveURL(/\/folders\?tab=trash/)
  const row = p.locator(`[data-test="trash-folder"][data-id="${f.id}"]`)
  await expect(row).toBeVisible()
  await expect(row).toContainText(name)
  await expect(row).toContainText('정하윤')
  await expect(row.locator('[data-test="trash-left"]')).toHaveText('30일 남음')
  await expect(p.locator('[data-test="trash-intro"]')).toContainText('30일 동안 여기 있어요')
  expect(await listed(EDITOR, f.slug)).toBe(false)
  expect(await listed(OWNER, f.slug)).toBe(false)
  if (phone) await noSideways(p, 'trash')
  await shot(p, `f-tr-${tag}-03-trash-tab`)
  // search by name: a name that is not there, then this one
  await p.locator('[data-test="trash-search"]').fill('없는 이름')
  await expect(row).toHaveCount(0)
  await expect(p.locator('[data-test="trash-empty"]')).toContainText('찾는 이름이 휴지통에 없어요')
  await p.locator('[data-test="trash-search"]').fill('견적 모음')
  await expect(row).toBeVisible()
  await shot(p, `f-tr-${tag}-04-trash-search`)
  // browse its files, open one (read only)
  await row.locator('[data-test="trash-folder-browse"]').click()
  const sheet = p.locator('[data-test="trash-browse"]')
  await expect(sheet.locator('[data-test="trash-browse-file"]')).toHaveCount(2)
  if (phone) await noSideways(p, 'browse')
  await shot(p, `f-tr-${tag}-05-trash-browse`)
  await sheet.locator('[data-test="trash-browse-file"][data-file="견적/2026 견적서.md"]').click()
  const prev = p.locator('[data-test="file-preview-sheet"]')
  await expect(prev.locator('[data-test="trash-band"]')).toContainText('휴지통에 있는 파일')
  await expect(prev).toContainText('한빛상사 단가 · 납기 14일')
  if (phone) await noSideways(p, 'preview')
  await shot(p, `f-tr-${tag}-06-trash-preview`)
  await prev.locator('button[title="닫기"]').click()
  await expect(prev).toHaveCount(0)
  // back
  await sheet.locator('[data-test="trash-browse-restore"]').click()
  await expect(p.locator('[data-test="trash-toast"]')).toContainText(`‘${name}’ 지식을 되살렸어요`)
  await expect(row).toHaveCount(0)
  expect(await listed(EDITOR, f.slug)).toBe(true)
  await shot(p, `f-tr-${tag}-07-restored`)
  await p.locator('[data-test="trash-toast-open"]').click()
  await expect(p).toHaveURL(new RegExp(`/folders/${f.slug}$`))
  await expect(p.locator('[data-test="folder-file"][data-file="안내.md"]')).toBeVisible()
  return f
}

// ---------- a sub-folder ----------
async function subFolder(p, { phone = false, tag }) {
  const f = await folderWith(`한빛상사 제안서 ${tag}`, { '자료/1차 초안.md': '# 1차 초안\n\n지우기 전 판의 내용\n', '자료/표.csv': 'a,b\n1,2\n', '목차.md': '# 목차\n' })
  await p.goto(`/folders/${f.slug}`)
  const dir = p.locator('[data-test="folder-dir"][data-dir="자료"]')
  await expect(dir).toBeVisible()
  await dir.locator('[data-test="folder-dir-delete"]').click()
  const ask = p.locator('[data-test="confirm-sheet"]')
  await expect(ask).toContainText('‘자료’ 폴더를 휴지통으로 옮길까요?')
  await expect(ask).toContainText('파일 2개')
  if (phone) await noSideways(p, 'dir confirm')
  await shot(p, `f-tr-${tag}-11-dir-confirm`)
  await ask.locator('[data-test="confirm-ok"]').click()
  await expect(p.locator('[data-test="folder-trash-note"]')).toContainText('휴지통으로 옮겼어요 — ‘자료’ 폴더 · 파일 2개')
  await expect(p.locator('[data-test="folder-trash-undo"]')).toBeVisible()
  await expect(dir).toHaveCount(0)
  await shot(p, `f-tr-${tag}-12-dir-trashed`)
  // this folder's own trash
  await p.locator('[data-test="folder-more"]').click()
  await p.locator('[data-test="folder-open-trash"]').click()
  await expect(p).toHaveURL(new RegExp(`tab=trash&folder=${f.slug}`))
  await expect(p.locator('[data-test="trash-only"]')).toContainText(`‘한빛상사 제안서 ${tag}’ 지식의 휴지통`)
  await p.locator('[data-test="trash-search"]').fill('자료')
  const item = p.locator(`[data-test="trash-group"][data-slug="${f.slug}"] [data-test="trash-item"][data-path="자료"]`)
  await expect(item).toBeVisible()
  await expect(item).toContainText('폴더 · 파일 2개')
  await expect(item).toContainText('정하윤')
  await expect(item.locator('[data-test="trash-left"]')).toHaveText('30일 남음')
  await item.locator('[data-test="trash-item-open"]').click()
  const files = p.locator('[data-test="trash-item-file"]')
  await expect(files).toHaveCount(2)
  if (phone) await noSideways(p, 'folder trash')
  await shot(p, `f-tr-${tag}-13-folder-trash`)
  await p.locator('[data-test="trash-item-file"][data-file="자료/1차 초안.md"]').click()
  const prev = p.locator('[data-test="file-preview-sheet"]')
  await expect(prev.locator('[data-test="trash-band"]')).toContainText('지우기 전 판')
  await expect(prev).toContainText('지우기 전 판의 내용')
  if (phone) await noSideways(p, 'item preview')
  await shot(p, `f-tr-${tag}-14-item-preview`)
  await prev.locator('button[title="닫기"]').click()
  await item.locator('[data-test="trash-item-restore"]').click()
  await expect(p.locator('[data-test="trash-toast"]')).toContainText('되살렸어요 — 폴더 ‘자료’ (파일 2개)')
  await expect(item).toHaveCount(0)
  await shot(p, `f-tr-${tag}-15-item-restored`)
  await p.locator('[data-test="trash-only-folder"]').click()
  await expect(p.locator('[data-test="folder-dir"][data-dir="자료"]')).toBeVisible()
  // a file's delete goes to the trash too, and 「되살리기」 right after brings it back
  await p.locator('[data-test="folder-file"][data-file="목차.md"] [data-test="folder-file-delete"]').click()
  await p.locator('[data-test="confirm-sheet"] [data-test="confirm-ok"]').click()
  await expect(p.locator('[data-test="folder-file"][data-file="목차.md"]')).toHaveCount(0)
  await p.locator('[data-test="folder-trash-undo"]').click()
  await expect(p.locator('[data-test="folder-file"][data-file="목차.md"]')).toBeVisible()
  return f
}

test('F-TR-01 1280 · 폴더 전체: 지우기 → 휴지통 → 찾기 → 둘러보기 · 미리 보기 → 되살리기', async ({ browser }) => {
  const p = await open(browser, DESK)
  await wholeFolder(p, { tag: 'desk' })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-TR-02 1280 · 하위 폴더: 지우기 → 이 폴더의 휴지통 → 찾기 → 미리 보기 → 되살리기, 파일은 바로 되살리기', async ({ browser }) => {
  const p = await open(browser, DESK)
  await subFolder(p, { tag: 'desk' })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-TR-03 390×844 · 휴대폰에서 두 흐름 — 아래에서 올라오는 창, 옆으로 넘치지 않음', async ({ browser }) => {
  const p = await open(browser, PHONE)
  // the pill row 지식 · 스킬 · 업무 키트 · 휴지통 keeps its pills whole (knowledge-types: 「업무 키트」 between 스킬 and 휴지통)
  await p.goto('/folders?tab=trash')
  const pills = p.locator('.tabs .seg button')
  await expect(pills).toHaveCount(4)
  for (let i = 0; i < 4; i++) expect((await pills.nth(i).boundingBox()).width).toBeGreaterThan(48)
  await noSideways(p, 'trash tab')
  await wholeFolder(p, { phone: true, tag: 'phone' })
  await subFolder(p, { phone: true, tag: 'phone' })
  expect(p.errors).toEqual([])
  await p.context().close()
})
