// 「폴더」를 「지식」으로 (스펙 knowledge-naming 「화면과 안내에서 공유 폴더는 「지식」이라고 부른다」 · top-tabs · folder-skills, change
// folders-to-knowledge). 사용자 2026-12-10: 「폴더라는 표현을 일괄 지식으로 바꾸자」 — 다시 물었을 때 직접 적은 답 「지식」.
//   F-KNW-01 PC 1280(밝은): 머리 탭 네 번째가 「지식」 · 처음 열면 「아직 지식이 없어요」 · 「새 지식」으로 「견적 자료」 만들기 · 「지식과 문서 찾기」
//            — 공유 폴더 뜻의 「폴더」가 화면에 없음
//   F-KNW-02 자세히 · 공유: 되돌아가기 「지식 목록」, ⋯ 메뉴 「이 지식의 휴지통」 · 「지식 지우기」, 공유 시트 「구성원·지식 관리」, 하위 폴더는 폴더
//   F-KNW-03 스킬 띠: SKILL.md 가 든 하위 폴더를 올리면 「스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?」 · 「이 지식은 묻지 않기」
//   F-KNW-04 휴대폰 390 · 밤: 같은 흐름, 「지식」 탭은 알약 안에서 잘리지 않음
//   F-KNW-05 영어(PC 1280 · 휴대폰 390): Knowledge · New knowledge · 띠 · 공유 시트, 공유 폴더 뜻의 folder 없음 · 영어 탭 폭을 잰다(top-tabs 단위 시험 값)
// 자기 스택(lib/localStack.js: 회사 knowledge-name 의 BFF + Vite, 8941 · 5341 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM). 모델 · 에이전트 · 회사 지도는
// 부르지 않는다(스킬 띠는 파일 이름으로 알아보는 것이라 모델이 필요 없다). 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/knowledge-name.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dataTab } from '../../lib/dataTab.js'

test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium' })
const TENANT = 'knowledge-name'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/changes/folders-to-knowledge/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 } }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
// what may say 폴더 on these screens: a real folder (a PC's, a sub-folder, a ZIP's) — knowledge-naming 「그대로 두는 것」
const REAL_FOLDER = [/내 PC 폴더/g, /하위 폴더/g, /폴더 올리기/g, /폴더째/g, /폴더처럼/g, /파일이나 폴더/g, /폴더는 올릴 내용/g]
const REAL_FOLDER_EN = [/folders? (from|on|of) (my|your) PC/gi, /sub-?folders?/gi, /upload (a )?folder/gi, /as a folder/gi, /files or folders/gi, /for a folder/gi, /the folders you pick/gi]

let S = null
let GR = null
let slug = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8941), webFrom: Number(process.env.RT_WEB_FROM || 5341), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[knowledge-name] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const s of slug ? [slug] : []) await S.api(GR.token, `/folders/${s}/trash`, { method: 'POST', body: {} }).catch(() => {})
  await S.q(`delete from pro_folder_members where folder_id in (select id from pro_folders where tenant_id=$1)`, [TENANT]).catch(() => {})
  await S.q(`delete from pro_folders where tenant_id=$1`, [TENANT]).catch(() => {})
  if (GR) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [GR.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, opts, { theme = 'light', lang = 'ko', at = '/chat' } = {}) {
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang } })
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await dataTab(ctx)
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GR.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function shot(p, name) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const tabLabels = (p) => p.locator('header.top nav.seg button[data-tab]').evaluateAll((bs) => bs.map((b) => b.textContent.trim()))
// the page's own words (not what a person typed: names of knowledge items are data)
const pageText = (p) => p.evaluate(() => {
  const skip = (el) => el.closest('[data-no-i18n], textarea, input, .hn')
  const out = []
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = w.nextNode(); n; n = w.nextNode()) if (n.parentElement && !skip(n.parentElement) && n.parentElement.offsetParent !== null) out.push(n.nodeValue)
  for (const el of document.querySelectorAll('[title], [placeholder], [aria-label]')) if (el.offsetParent !== null) out.push(el.getAttribute('title') || '', el.getAttribute('placeholder') || '', el.getAttribute('aria-label') || '')
  return out.join('\n')
})
const sharedFolderWords = (t, lang) => {
  let s = t
  for (const re of lang === 'en' ? REAL_FOLDER_EN : REAL_FOLDER) s = s.replace(re, '')
  return lang === 'en' ? (s.match(/[^\n]{0,30}\bfolders?\b[^\n]{0,30}/gi) || []) : (s.match(/[^\n]{0,30}폴더[^\n]{0,30}/g) || [])
}
const enc = (s) => new TextEncoder().encode(s)
async function upload(p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${slug}/files?path=${encodeURIComponent(p)}`, { method: 'POST', body: enc(body), headers: { Authorization: `Bearer ${GR.token}`, 'Content-Type': 'text/markdown' } })
  if (!r.ok) throw new Error(`upload ${p}: ${r.status} ${await r.text()}`)
}

test('F-KNW-01 PC 1280: 머리 탭 「지식」 · 빈 목록 · 「새 지식」으로 만들기 · 「지식과 문서 찾기」', async ({ browser }) => {
  const p = await open(browser, DESK)
  await expect(p.locator('header.top nav.seg')).toBeVisible({ timeout: 30_000 })
  await expect.poll(() => tabLabels(p), { timeout: 15_000 }).toEqual(['채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'])
  await shot(p, 'f-knw-01-tabs-1280')
  await p.locator('header.top nav.seg button[data-tab="folders"]').click()
  await expect(p).toHaveURL(/\/folders$/)
  await expect(p.locator('[data-test="folder-list"] h1')).toHaveText('지식')
  await expect(p.getByText('아직 지식이 없어요')).toBeVisible({ timeout: 15_000 })
  await expect(p.getByRole('button', { name: '새 지식' }).first()).toBeVisible()
  expect(sharedFolderWords(await pageText(p), 'ko')).toEqual([])
  await shot(p, 'f-knw-01-empty-1280')
  await p.getByRole('button', { name: '새 지식' }).first().click()
  await expect(p.locator('form.box header b')).toHaveText('새 지식')
  await p.locator('form.box input.fld').first().fill('견적 자료')
  await p.locator('form.box input.fld').nth(1).fill('가나정밀 견적서 양식 · 단가표')
  await shot(p, 'f-knw-01-new-1280')
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/[^/]+$/, { timeout: 15_000 })
  slug = decodeURIComponent(new URL(p.url()).pathname.split('/').pop())
  await p.goto('/folders')
  await expect(p.locator('[data-test="folder-list"]')).toContainText('견적 자료')
  await expect(p.locator('input[placeholder^="지식과 문서 찾기"]')).toBeVisible()
  expect(sharedFolderWords(await pageText(p), 'ko')).toEqual([])
  await shot(p, 'f-knw-01-list-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KNW-02 자세히 · ⋯ 메뉴 · 공유 시트 — 하위 폴더는 폴더', async ({ browser }) => {
  await upload('안내/견적 안내.md', '# 견적 안내\n\n단가는 단가표를 따릅니다.\n')
  const p = await open(browser, DESK, { at: `/folders/${encodeURIComponent(slug)}` })
  await expect(p.locator('h1 .hn')).toHaveText('견적 자료', { timeout: 20_000 })
  await expect(p.locator('button.back')).toHaveAttribute('title', '지식 목록')
  await expect(p.getByText('안내', { exact: true }).first()).toBeVisible()
  expect(sharedFolderWords(await pageText(p), 'ko')).toEqual([])
  await shot(p, 'f-knw-02-detail-1280')
  await p.locator('[data-test="folder-more"]').click()
  const menu = p.locator('[data-test="folder-more-menu"]')
  await expect(menu.locator('[data-test="folder-open-trash"]')).toContainText('이 지식의 휴지통')
  await expect(menu.locator('[data-test="folder-open-trash"] small')).toHaveText('지운 파일 · 하위 폴더 — 미리 보기 · 되살리기')
  await expect(menu.locator('[data-test="folder-delete"]')).toContainText('지식 지우기')
  await shot(p, 'f-knw-02-menu-1280')
  await p.keyboard.press('Escape')
  await p.locator('.mveil').click({ position: { x: 5, y: 5 } }).catch(() => {})
  await p.getByRole('button', { name: '공유' }).click()
  await expect(p.locator('.box header b')).toContainText('공유 — 견적 자료')
  await expect(p.locator('.box select.sel').first()).toContainText('구성원·지식 관리')
  await expect(p.locator('.box p.fine')).toContainText('구성원이 아니면 지식도')
  await shot(p, 'f-knw-02-share-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KNW-03 스킬 띠: 「스킬이 포함된 지식입니다」 · 「이 지식은 묻지 않기」', async ({ browser }) => {
  await upload('스킬/견적서-쓰기/SKILL.md', '---\nname: 견적서-쓰기\ndescription: 가나정밀 견적서를 회사 양식으로 써요.\n---\n# 견적서 쓰기\n\n1. 고객 · 품목 · 수량을 확인해요.\n')
  const p = await open(browser, DESK, { at: `/folders/${encodeURIComponent(slug)}` })
  const band = p.locator('[data-test="skill-offer"]')
  await expect(band).toBeVisible({ timeout: 30_000 })
  await expect(band).toContainText('스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?')
  await expect(band).toContainText('이 지식은 묻지 않기')
  await expect(band.locator('[data-test="skill-offer-item"]')).toHaveCount(1)
  await shot(p, 'f-knw-03-band-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KNW-04 휴대폰 390 · 밤: 탭 · 목록 · 자세히 · 스킬 띠', async ({ browser }) => {
  const p = await open(browser, PHONE, { theme: 'dark' })
  await expect.poll(() => tabLabels(p), { timeout: 20_000 }).toEqual(['홈', '채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'])
  const tab = p.locator('header.top nav.seg button[data-tab="folders"]')
  await tab.click()
  await expect(p).toHaveURL(/\/folders$/)
  // the tab is inside the pill once picked (not cut at its edge)
  await expect(p.locator('[data-test="folder-list"] h1')).toHaveText('지식', { timeout: 20_000 })
  // (the pill scrolls the picked tab in, smoothly)
  await expect.poll(() => p.evaluate(() => {
    const n = document.querySelector('header.top nav.seg').getBoundingClientRect()
    const b = document.querySelector('header.top nav.seg button[data-tab="folders"]').getBoundingClientRect()
    return b.left >= n.left - 1 && b.right <= n.right + 1
  }), { timeout: 5000 }).toBe(true)
  await expect(p.locator('[data-test="folder-list"]')).toContainText('견적 자료')
  expect(sharedFolderWords(await pageText(p), 'ko')).toEqual([])
  await shot(p, 'f-knw-04-list-390-dark')
  await p.goto(`/folders/${encodeURIComponent(slug)}`)
  await expect(p.locator('[data-test="skill-offer"]')).toContainText('스킬이 포함된 지식입니다', { timeout: 30_000 })
  await shot(p, 'f-knw-04-detail-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KNW-05 영어 화면(PC 1280 · 휴대폰 390): Knowledge · New knowledge · 띠 · 공유 시트, 공유 폴더 뜻의 folder 없음', async ({ browser }) => {
  const p = await open(browser, DESK, { lang: 'en' })
  await expect.poll(() => tabLabels(p), { timeout: 20_000 }).toEqual(['Chat', 'Projects', 'Team', 'Knowledge', 'Processes', 'Data'])
  // the English tab widths, for the top bar's unit test (server/test/topBarFit.test.js — measured like the change header-tabs-no-overlap did)
  const widths = await p.evaluate(() => {
    const n = document.querySelector('header.top nav.seg')
    return { pill: Math.round(n.scrollWidth * 10) / 10, tabs: [...n.querySelectorAll('button[data-tab]')].map((b) => [b.textContent.trim(), Math.round(b.getBoundingClientRect().width * 10) / 10]) }
  })
  fs.writeFileSync(path.join(SHOTS, 'f-knw-05-tab-widths.json'), JSON.stringify(widths, null, 1) + '\n')
  console.log('[knowledge-name] en tab widths', JSON.stringify(widths))
  await shot(p, 'f-knw-05-tabs-1280-en')
  await p.locator('header.top nav.seg button[data-tab="folders"]').click()
  await expect(p.locator('[data-test="folder-list"] h1')).toHaveText('Knowledge')
  await expect(p.getByRole('button', { name: 'New knowledge' }).first()).toBeVisible()
  expect(sharedFolderWords(await pageText(p), 'en')).toEqual([])
  await shot(p, 'f-knw-05-list-1280-en')
  await p.goto(`/folders/${encodeURIComponent(slug)}`)
  const band = p.locator('[data-test="skill-offer"]')
  await expect(band).toContainText('This knowledge holds skills. Register them?', { timeout: 30_000 })
  await p.getByRole('button', { name: 'Share' }).click()
  await expect(p.locator('.box select.sel').first()).toContainText('Manage members and knowledge')
  expect(sharedFolderWords(await pageText(p), 'en')).toEqual([])
  await shot(p, 'f-knw-05-detail-1280-en')
  await p.context().close()
  const m = await open(browser, PHONE, { lang: 'en', at: '/folders' })
  await expect(m.locator('[data-test="folder-list"] h1')).toHaveText('Knowledge', { timeout: 20_000 })
  expect(sharedFolderWords(await pageText(m), 'en')).toEqual([])
  await shot(m, 'f-knw-05-list-390-en')
  await m.context().close()
})
