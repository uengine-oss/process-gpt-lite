// 목표 보드의 화면 — src/components/goals/board/ProjectBoard.vue 를 견본 보드(server/test/fixtures/goals-board.json)로, 서버 · DB · 로그인 없이 (change
// goals-board, 갈래 B; 스펙 project-goals 「목표 보드」 · 「계획 모드」). 이 파일이 시험 화면을 메모리에서 만들고(Vite build, write: false) 요청도 여기서 답한다.
// 저장 · 확인은 화면을 담는 쪽(ProjectGoalsSheet.vue)의 대역이 server/shared/boardOps.js 로 한다 — 서버와 같은 규칙이다.
//   F-GB-01 표: 관점 셋 · 줄 일곱 · 단계 카드 · 체크 · 이 프로젝트의 말 · 마일스톤 선 셋 · 과제별 위치 · 과제 하나의 보드, 글이 잘리거나 선에 가리지 않음
//   F-GB-02 카드 열기: 과제 · 근거 · 담당 · 날짜 · 알림, 주인의 확인, 열 수 없는 근거, 읽기만 하는 사람
//   F-GB-03 계획 고치기: 끌어 옮기기 · 선 옮기기 · 바뀔 것 · 오르내릴 단계 · 하나 되돌리기 · 취소 · 저장
//   F-GB-04 자판만으로: 카드 돌아다니기 · 옮기기 · 선 옮기기 · Escape
//   F-GB-06 겹쳐 고침 · 저장 실패 · propose() · pending() · 처음 정하기 전(draft)
//   F-GB-07 휴대폰 390: 옆으로 넘치지 않음 · 손가락으로 끌기 · 「옮기기」
//   F-GB-08 어두운 화면: 글이 배경보다 또렷함
//   F-GB-09 고치는 칸: 확인할 것 · 단계의 설명 · 과제 · 줄 이름 · 선 긋기
//   F-GB-10 끝까지 찬 보드: 긴 이름 · 120자 설명 · 과제 열둘 · 마일스톤 여섯도 넘치거나 겹치지 않음(PC · 390)
//   cd e2e && PGPT_URL=http://goals-board.test RT_WORKERS=1 npx playwright test --project=feature tests/feature/goals-board.spec.js
//   (GB_SHOTS=<폴더>: 사진을 남긴다 · GB_FONT=1: 사진의 글꼴을 CDN 에서 받는다)
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import vue from '@vitejs/plugin-vue'
import { derive } from '../../../server/shared/boardOps.js'

const ROOT = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '')
const SHOTS = process.env.GB_SHOTS || ''
const ORIGIN = 'http://goals-board.test'
const SAMPLE = JSON.parse(fs.readFileSync(path.join(ROOT, 'server/test/fixtures/goals-board.json'), 'utf8'))
const DESK = { width: 1366, height: 900 }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const ENTRY = `
import { createApp, h, ref, shallowRef } from 'vue'
import '${ROOT}/src/styles/base.css'
import SheetShell from '${ROOT}/src/components/goals/SheetShell.vue'
import ProjectBoard from '${ROOT}/src/components/goals/board/ProjectBoard.vue'
import { applyOps, derive, findCheck } from '${ROOT}/server/shared/boardOps.js'
const cfg = window.__cfg, copy = (x) => JSON.parse(JSON.stringify(x))
let n = 0
const board = shallowRef(cfg.board), busy = ref(false), failed = ref(null), pb = ref(null), sent = []
const put = (b, saved) => { board.value = { ...derive(copy(b)), rev: 'rev-' + (++n), ...(saved ? { saved } : { saved: undefined }) } }
const later = (fn) => { busy.value = true; failed.value = null; setTimeout(() => { fn(); busy.value = false }, 40) }
window.__gb = { sent, put, now: () => copy(board.value), propose: (o) => pb.value.propose(o), pending: () => pb.value.pending(), next: null }
const on = {
  onSave: (ops) => { sent.push(['save', copy(ops)]); later(() => { const f = window.__gb.next; window.__gb.next = null
    if (f) { if (f.board) put(f.board); failed.value = f.failed; return }
    const r = applyOps(board.value, ops); put(r.board, { change: 'c', ids: {}, leveled: r.leveled }) }) },
  onCheck: (x) => { sent.push(['check', x]); later(() => { const b = copy(board.value), c = findCheck(b, x.check).check; c.state = ['confirm', 'check'].includes(x.action) ? 'done' : 'open'; if (c.state === 'done') c.who = b.people[0].id; put(b) }) },
  onSource: (x) => sent.push(['source', copy(x)]), onDirty: (x) => sent.push(['dirty', x]), onClose: () => sent.push(['close']) }
const inside = () => h(ProjectBoard, { ref: pb, board: board.value, mode: cfg.mode || 'live', busy: busy.value, failed: failed.value, ...on })
createApp({ render: () => (cfg.bare ? h('div', { style: 'height:100%;overflow:auto;padding:16px;background:var(--surface-secondary)' }, [inside()]) : h(SheetShell, { title: '목표', lead: '퍼센트가 아니라, 무엇까지 갖췄는지로 봐요', w: 1320 }, inside)) }).mount('#app')
`
const files = new Map()
test.beforeAll(async () => {
  const id = 'virtual:goals-board'
  const r = await build({ root: ROOT, configFile: false, envFile: false, logLevel: 'error', publicDir: false,
    plugins: [{ name: 'entry', resolveId: (x) => (x === id ? `\0${id}` : null), load: (x) => (x === `\0${id}` ? ENTRY : null) }, vue()],
    build: { write: false, minify: false, rollupOptions: { input: id } } })
  for (const f of r.output) files.set(`/${f.fileName}`, f)
})
const copy = (x) => JSON.parse(JSON.stringify(x))
async function open(page, { board = SAMPLE, theme = 'light', ...cfg } = {}) {
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(e.message))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && /Vue warn/.test(m.text())) page.errors.push(m.text()) })
  await page.addInitScript((c) => { window.__cfg = c }, { board, ...cfg })
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url())
    if (url.origin !== ORIGIN) return process.env.GB_FONT ? route.continue() : route.abort()
    if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="ko" data-theme="${theme}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      ${[...files.keys()].filter((f) => f.endsWith('.css')).map((f) => `<link rel="stylesheet" href="${f}">`).join('')}<div id="app"></div>${[...files.values()].filter((f) => f.isEntry).map((f) => `<script type="module" src="/${f.fileName}"></script>`).join('')}</html>` })
    const f = files.get(url.pathname)
    return f ? route.fulfill({ contentType: f.type === 'chunk' ? 'text/javascript' : 'text/css', body: f.code ?? f.source }) : route.fulfill({ status: 404 })
  })
  await page.goto(`${ORIGIN}/`)
  await expect(page.getByTestId('project-board')).toBeVisible()
  await page.waitForTimeout(process.env.GB_FONT ? 900 : 350)
}
const shot = async (page, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const card = (page, wire, n) => page.locator(`[data-cell="${wire}|${n}"]`)
const cell = (page, wire, n) => page.locator(`[data-drop="${wire}|${n}"]`)
const sent = (page, kind) => page.evaluate((k) => window.__gb.sent.filter((x) => x[0] === k).map((x) => x[1]), kind)
const pending = (page) => page.evaluate(() => window.__gb.pending())
// where a milestone's line runs beside a row: its x there, by the level whose right edge it stands at
const lineAt = (page, ms, wire) => page.evaluate(([m, w]) => {
  const p = document.querySelector(`[data-test="board-line"][data-id="${m}"] .str`), cells = [...document.querySelectorAll(`[data-row="${w}"] [data-drop]`)].map((c) => c.getBoundingClientRect()), o = p.ownerSVGElement.getBoundingClientRect()
  const y = (cells[0].top + cells[0].bottom) / 2 - o.top, len = p.getTotalLength()
  for (let i = 0; i <= len; i += 1) { const q = p.getPointAtLength(i); if (Math.abs(q.y - y) < 1) return cells.filter((c) => c.right - o.left <= q.x).length }
  return 0
}, [ms, wire])
// no words run out of their box, none is under a line, nothing is wider than the screen
const tidy = (page) => page.evaluate(() => {
  const bad = [], root = document.querySelector('[data-test="project-board"]')
  if (root.scrollWidth > root.clientWidth + 1) bad.push(`board ${root.scrollWidth} > ${root.clientWidth}`)
  if (document.documentElement.scrollWidth > innerWidth) bad.push('page')
  const words = []
  for (const cd of root.querySelectorAll('.cd, .rb, .cp, .tab, .ms, .fg')) {
    if (cd.scrollWidth > cd.clientWidth + 1 && !cd.matches('.fg')) bad.push(`wide: ${cd.textContent.trim().slice(0, 30)}`)
    const box = cd.getBoundingClientRect(), walk = document.createTreeWalker(cd, NodeFilter.SHOW_TEXT)
    for (let t; (t = walk.nextNode());) { if (!t.data.trim()) continue; const r = document.createRange(); r.selectNodeContents(t); const clip = cd.querySelector('.c2')?.contains(t) ? cd.querySelector('.c2').getBoundingClientRect() : null; for (const q of r.getClientRects()) { if (clip && q.top > clip.bottom - 4) continue; words.push({ q, t: t.data.trim(), rb: !!cd.closest('.rh') }); if (q.left < box.left - 1 || q.right > box.right + 1 || q.bottom > box.bottom + 1.5) bad.push(`out: ${t.data.trim().slice(0, 30)}`) } }
  }
  for (const c2 of root.querySelectorAll('.c2')) if (c2.scrollHeight > c2.clientHeight + 1) bad.push(`cut: ${c2.textContent.slice(0, 30)}`)
  const nar = root.classList.contains('nar')
  for (const p of root.querySelectorAll('.ln-s .str')) {
    const o = p.ownerSVGElement.getBoundingClientRect(), len = p.getTotalLength()
    for (let i = 0; i <= len; i += 2) { const s = p.getPointAtLength(i), x = s.x + o.left, y = s.y + o.top; const hit = words.find((w) => !(nar && w.rb) && x > w.q.left && x < w.q.right && y > w.q.top && y < w.q.bottom); if (hit) { bad.push(`line over: ${hit.t}`); break } }
  }
  return [...new Set(bad)]
})
function full() {
  const b = copy(SAMPLE), long = '세 센터의 입고 담당자와 재고 담당자가 같은 화면을 보며 하루에 들어온 모든 상자를 멈추지 않고 검수하고 그 결과를 고객사 담당에게 그날 안에 알릴 수 있다는 것을 두 주 동안 확인했다'
  b.initiatives = Array.from({ length: 12 }, (_, i) => ({ ...b.initiatives[i % 3], id: `i${i}`, title: i % 2 ? `${i + 1}번 과제` : `협력사와 함께하는 창고 전환 준비 과제 ${i + 1} — 이름이 긴 것` }))
  b.milestones.push(...[4, 5, 6].map((m) => ({ id: `m${m}`, title: `전 센터 확대 적용과 운영 이관 ${m}차`, date: `2027-0${m}-15`, end: null, done: false })))
  for (const m of [4, 5, 6]) b.targets[`m${m}`] = Object.fromEntries(b.wires.map((w) => [w.id, w.levels.length]))
  b.wires.forEach((w, x) => w.levels.forEach((l) => { l.about = long; l.checks = b.initiatives.map((i, k) => ({ id: `${l.id}-${k}`, text: long.slice(0, 60), initiative: i.id, assignee: { text: '물류혁신추진팀 입고 담당' }, starts: '2027-01-04', due: '2027-04-30', state: l.n <= (k + x) % 5 ? 'done' : 'open' })) }))
  return derive(b)
}
async function dragMouse(page, from, to) {
  const a = await from.boundingBox(), z = await to.boundingBox()
  await page.mouse.move(a.x + Math.min(40, a.width / 2), a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + 60, a.y + a.height / 2 + 12, { steps: 3 })
  await page.mouse.move(z.x + z.width / 2, z.y + z.height - 6, { steps: 8 })
}

test.use({ testIdAttribute: 'data-test' })
test.describe('목표 보드', () => {
  test.use({ viewport: DESK })
  test.afterEach(({ page }) => { expect(page.errors || []).toEqual([]) })

  test('F-GB-01 관점 셋 · 줄 일곱 · 단계 · 마일스톤 선 · 과제별 보드', async ({ page }) => {
    await open(page)
    await expect(page.getByRole('rowgroup')).toHaveCount(3)
    await expect(page.locator('[data-row]')).toHaveCount(7)
    await expect(page.getByTestId('board-card')).toHaveCount(SAMPLE.wires.reduce((n, w) => n + w.levels.length, 0))
    await expect(page.locator('[data-drop][data-state="reached"]')).toHaveCount(SAMPLE.wires.reduce((n, w) => n + w.level, 0))
    await expect(card(page, 'result', 2)).toContainText('한 센터에서 끝까지 보여 줄 수 있다')
    await expect(page.locator('[data-row="result"] [data-test="board-row"]')).toContainText('프로덕트(시스템 · 서비스)')
    await expect(page.locator('[data-row="result"] [data-test="board-row"]')).toContainText('1단계 남음')
    await expect(page.getByTestId('board-line')).toHaveCount(3)
    for (const [ms, t] of Object.entries(SAMPLE.targets)) for (const [w, n] of Object.entries(t)) expect(await lineAt(page, ms, w), `${ms} ${w}`).toBe(n)
    await expect(page.locator('body')).not.toContainText('%')
    expect(await tidy(page)).toEqual([])
    await shot(page, 'desktop-board')
    // the lines, one at a time
    await page.locator('[data-test="board-milestone"][data-id="ms-demo"]').click()
    await expect(page.getByTestId('board-line')).toHaveCount(2)
    await expect(page.locator('[data-row="result"] [data-test="board-row"]')).toContainText('2단계 남음')
    await page.locator('[data-test="board-milestone"][data-id="ms-demo"]').click()
    // one initiative's own board
    await page.locator('[data-test="board-tab"][data-id="in"]').click()
    await expect(page.getByTestId('board-initiative-about')).toContainText('카메라로 상자를 읽어 검수 시간을 줄인다')
    await expect(page.locator('[data-row="result"]')).toHaveAttribute('data-level', '2')
    await expect(card(page, 'result', 3)).toContainText('하루 입고량 1,200상자를 멈추지 않고 읽는다')
    await card(page, 'result', 3).click()
    await expect(page.getByTestId('board-check')).toHaveCount(1)
    expect(await tidy(page)).toEqual([])
    await shot(page, 'desktop-initiative')
  })

  test('F-GB-02 카드를 열어 확인할 것을 보고 주인이 확인한다', async ({ page }) => {
    await open(page)
    await card(page, 'result', 2).click()
    const c = page.locator('.pn [data-chk="result-2-3"]')
    await expect(c).toContainText('문의 응대')
    // (what unfolds in the table has words of the screen: the English translator must reach them)
    expect(await page.getByTestId('board-panel').evaluate((x) => !!x.closest('[data-no-i18n]'))).toBe(false)
    await expect(c.getByTestId('board-check-assignee')).toHaveText('고객팀')
    await expect(c.getByTestId('board-check-days')).toHaveText('2. 2.(화)까지')
    await expect(c.getByTestId('board-check-warning')).toContainText('「1차 시연」(1. 29.(금))보다 늦어요')
    await expect(c.getByTestId('board-source').first()).toContainText('추진 계획서.docx · 3쪽')
    expect(await tidy(page)).toEqual([])
    await shot(page, 'desktop-card')
    await c.getByTestId('board-source-go').first().click()
    expect((await sent(page, 'source'))[0].name).toBe('추진 계획서.docx')
    await c.getByTestId('board-confirm').click()
    await expect(page.locator('[data-row="result"]')).toHaveAttribute('data-level', '2')
    expect(await sent(page, 'check')).toEqual([{ check: 'result-2-3', action: 'confirm' }])
    await expect(c).toContainText('정하윤 님이 확인')
    // the row itself: every milestone, every initiative
    await card(page, 'result', 0).click()
    await expect(page.getByTestId('board-row-target')).toHaveCount(3)
    await expect(page.getByTestId('board-row-part')).toHaveCount(4)
  })

  test('F-GB-02 함께하는 사람은 읽기만 하고, 열 수 없는 문서는 이름도 보이지 않는다', async ({ page }) => {
    const b = copy(SAMPLE)
    b.canEdit = b.canPlan = false
    for (const w of b.wires) for (const l of w.levels) for (const c of l.checks) for (const k of ['from', 'evidence']) if (c[k]) c[k] = { file: 'hidden', ownerOnly: true }
    await open(page, { board: b })
    await expect(page.getByTestId('board-plan')).toHaveCount(0)
    await card(page, 'result', 2).click()
    await expect(page.getByTestId('board-source-shut').first()).toBeVisible()
    await expect(page.getByTestId('board-panel')).not.toContainText('추진 계획서')
    await expect(page.getByTestId('board-confirm')).toHaveCount(0)
    await expect(page.getByTestId('board-source-go')).toHaveCount(0)
  })

  test('F-GB-03 끌어 옮기고, 선을 옮기고, 한 번에 저장한다', async ({ page }) => {
    await open(page)
    await page.getByTestId('board-plan').click()
    await expect(page.getByTestId('board-chip').first()).toBeVisible()
    expect(await tidy(page)).toEqual([])
    await dragMouse(page, page.locator('[data-test="board-chip"][data-chk="opportunity-2-1"]'), cell(page, 'opportunity', 3))
    await expect(cell(page, 'opportunity', 3)).toHaveClass(/lit/)
    await shot(page, 'desktop-drag')
    await page.mouse.up()
    await expect(cell(page, 'opportunity', 3).locator('[data-chk="opportunity-2-1"]')).toHaveAttribute('data-test', 'board-chip')
    await expect(page.getByTestId('board-leveled')).toContainText('기회: 「해결책이 필요함」에서 「찾음」으로 내려가요')
    // a line, by its handle
    const h = page.locator('[data-handle="ms-demo|result"]')
    await h.evaluate((x) => x.scrollIntoView({ block: 'center' }))
    const a = await h.boundingBox(), z = await cell(page, 'result', 3).boundingBox()
    await page.mouse.move(a.x + 6, a.y + 12); await page.mouse.down(); await page.mouse.move(z.x + z.width + 4, a.y + 14, { steps: 6 }); await page.mouse.up()
    await expect(h).toHaveAttribute('aria-valuenow', '3')
    await expect.poll(() => lineAt(page, 'ms-demo', 'result')).toBe(3)
    await page.getByTestId('board-changes-open').click()
    await expect(page.getByTestId('board-changes').locator('li')).toHaveCount(2)
    expect(await tidy(page)).toEqual([])
    await shot(page, 'desktop-plan')
    expect(await sent(page, 'dirty')).toEqual([true])
    expect(await sent(page, 'save')).toEqual([])
    // one of them taken back, then all dropped, then saved
    await page.getByTestId('board-change-drop').first().click()
    await expect(cell(page, 'opportunity', 2).locator('[data-chk="opportunity-2-1"]')).toBeVisible()
    await page.getByTestId('board-save').click()
    await expect(page.getByTestId('board-bar')).toHaveCount(0)
    expect(await sent(page, 'save')).toEqual([[{ op: 'set_target', milestone: 'ms-demo', wire: 'result', level: 3 }]])
    expect(await sent(page, 'dirty')).toEqual([true, false])
    expect(await lineAt(page, 'ms-demo', 'result')).toBe(3)
    await page.getByTestId('board-plan').click()
    await page.locator('[data-handle="ms-demo|result"]').focus()
    await page.keyboard.press('ArrowLeft')
    await page.getByTestId('board-cancel').click()
    await expect(page.getByTestId('board-cancel')).toHaveText('모두 버리기')
    await page.getByTestId('board-cancel').click()
    await expect.poll(() => lineAt(page, 'ms-demo', 'result')).toBe(3)
    expect(await sent(page, 'save')).toHaveLength(1)
  })

  test('F-GB-04 자판만으로', async ({ page }) => {
    await open(page, { bare: true })
    await card(page, 'opportunity', 1).focus()
    for (const k of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight']) await page.keyboard.press(k)
    await expect(card(page, 'result', 2)).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('board-level')).toContainText('보여 줄 수 있음')
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('board-level')).toHaveCount(0)
    await expect(card(page, 'result', 2)).toBeFocused()
    // (one stop for Tab over all the cards)
    await expect(page.locator('[data-cell][tabindex="0"]')).toHaveCount(1)
    await page.getByTestId('board-plan').focus()
    await page.keyboard.press('Enter')
    await card(page, 'result', 2).focus()
    await page.keyboard.press('Enter')
    const grip = page.locator('.pn [data-chk="result-2-3"] [data-grip]')
    await grip.focus()
    await page.keyboard.press('ArrowUp')
    await expect(grip).toBeFocused()
    await page.keyboard.press('ArrowRight')
    await expect(page.getByTestId('board-level')).toContainText('쓸 수 있음')
    await expect(grip).toBeFocused()
    await expect(page.getByTestId('board-said')).toContainText('「문의 하나에 재고를 찾아 답한다」 옮김')
    expect(await pending(page)).toHaveLength(1)
    // a line: → a level on, ↓ the next row
    const h = page.locator('[data-handle="ms-pilot|opportunity"]')
    await h.focus()
    await page.keyboard.press('ArrowRight')
    await expect(h).toHaveAttribute('aria-valuetext', '5. 풀림')
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('[data-handle="ms-pilot|stakeholders"]')).toBeFocused()
    expect(await pending(page)).toHaveLength(2)
  })

  test('F-GB-06 그사이 바뀐 보드 · 저장 실패 · propose', async ({ page }) => {
    await open(page)
    await page.evaluate(() => window.__gb.propose([{ op: 'set_target', milestone: 'ms-demo', wire: 'way', level: 4 }, { op: 'edit_check', check: 'result-4-1', text: '설치 안내서가 있다' }, { op: 'remove_check', check: 'none' }]))
    await expect(page.getByTestId('board-note')).toContainText('2가지를 더했어요')
    await expect(page.getByTestId('board-left-out')).toContainText('이미 없어요')
    expect(await pending(page)).toHaveLength(2)
    await expect(page.getByTestId('board-bar')).toContainText('바뀔 것 2가지')
    // stale: someone took that checkpoint out meanwhile
    await page.evaluate(() => { const b = window.__gb.now(); const l = b.wires.find((w) => w.id === 'result').levels[3]; l.checks = []; window.__gb.next = { board: b, failed: { code: 'stale', at: null, message: '그사이 바뀌었어요.' } } })
    await page.getByTestId('board-save').click()
    await expect(page.getByTestId('board-error')).toHaveText('그사이 바뀌었어요.')
    await expect(page.getByTestId('board-note')).toContainText('고친 것 1개를 새 보드에 다시 적용했어요')
    await expect(page.getByTestId('board-left-out')).toContainText('고침: 설치 안내서가 있다')
    expect(await pending(page)).toEqual([{ op: 'set_target', milestone: 'ms-demo', wire: 'way', level: 4 }])
    // refused at one op: what was changed stays, that one is shown
    await page.evaluate(() => { window.__gb.next = { failed: { code: 'no_milestone', at: 0, message: '그 마일스톤은 이미 없어요.' } } })
    await page.getByTestId('board-save').click()
    await expect(page.getByTestId('board-changes').locator('li.bad')).toHaveCount(1)
    // someone else's change comes by itself
    await page.evaluate(() => { const b = window.__gb.now(); b.wires[0].levels[0].about = '새 말'; window.__gb.put(b) })
    await expect(card(page, 'opportunity', 1)).toContainText('새 말')
    expect(await pending(page)).toHaveLength(1)
    await page.getByTestId('board-save').click()
    await expect(page.getByTestId('board-bar')).toHaveCount(0)
    expect(await pending(page)).toEqual([])
  })

  test('F-GB-06 처음 정하기 전: 언제나 고칠 수 있고 확인 · 저장은 없다', async ({ page }) => {
    const b = copy(SAMPLE)
    for (const w of b.wires) for (const l of w.levels) for (const c of l.checks) if (c.state === 'done') c.state = 'open'
    for (const w of b.wires) { w.level = 0; for (const l of w.levels) l.reached = false; for (const p of w.parts) p.level = 0 }
    await open(page, { board: b, mode: 'draft' })
    await expect(page.getByTestId('board-save')).toHaveCount(0)
    await page.locator('[data-handle="ms-demo|result"]').focus()
    await page.keyboard.press('ArrowRight')
    expect(await pending(page)).toHaveLength(1)
    await card(page, 'result', 2).click()
    await expect(page.getByTestId('board-confirm')).toHaveCount(0)
    await expect(page.getByTestId('board-check-edit').first()).toBeVisible()
  })

  test('F-GB-09 확인할 것 · 설명 · 과제 · 줄 이름 · 선 긋기', async ({ page }) => {
    const b = copy(SAMPLE)
    b.milestones.push({ id: 'ms-new', title: '운영 이관', date: '2027-04-30', end: null, done: false })
    await open(page, { board: b })
    await page.getByTestId('board-plan').click()
    await page.locator('[data-test="board-line-new"][data-id="ms-new"]').click()
    await expect(page.getByTestId('board-line')).toHaveCount(4)
    await card(page, 'result', 3).click()
    await page.getByTestId('board-about-edit').click()
    await page.getByTestId('board-about-text').fill('시범 센터가 주말에도 쓸 수 있다')
    await page.getByTestId('board-about-done').click()
    await expect(card(page, 'result', 3)).toContainText('주말에도')
    await page.getByTestId('board-check-add').click()
    await page.getByTestId('board-check-text').fill('야간 입고도 검수한다')
    await page.getByTestId('board-check-initiative').selectOption('in')
    await page.getByTestId('board-check-who').selectOption({ label: '윤가람' })
    await page.getByTestId('board-check-due').fill('2027-02-20')
    await shot(page, 'desktop-form')
    await page.getByTestId('board-check-done').click()
    const added = page.locator('.pn [data-test="board-check"]').last()
    await expect(added).toContainText('야간 입고도 검수한다')
    await expect(added).toContainText('윤가람')
    await added.getByTestId('board-check-edit').click()
    await page.getByTestId('board-check-starts').fill('2027-02-25')
    await page.getByTestId('board-check-done').click()
    await expect(page.getByTestId('board-error')).toHaveText('끝나는 날이 시작하는 날보다 빨라요.')
    await page.getByTestId('board-check-starts').fill('2027-02-10')
    await page.getByTestId('board-check-done').click()
    await expect(page.getByTestId('board-error')).toHaveCount(0)
    await added.getByTestId('board-check-move').click()
    await page.getByTestId('board-move-wire').selectOption('team')
    await page.getByTestId('board-move-level').selectOption('4')
    await page.getByTestId('board-move-go').click()
    await expect(page.getByTestId('board-level')).toContainText('잘 굴러감')
    await expect(page.getByTestId('board-level')).toContainText('야간 입고도 검수한다')
    await card(page, 'result', 0).click()
    await page.getByTestId('board-row-name').fill('창고 서비스')
    await page.getByTestId('board-row-rename').click()
    await expect(card(page, 'result', 0)).toContainText('창고 서비스')
    await page.locator('[data-test="board-row-target"][data-id="ms-new"] select').selectOption('5')
    await shot(page, 'desktop-row')
    await page.getByTestId('board-initiatives-open').click()
    await page.getByTestId('board-initiative-add').click()
    await page.getByTestId('board-initiative-title').fill('반품 처리')
    await page.getByTestId('board-initiative-who').selectOption('~')
    await page.getByTestId('board-initiative-who-text').fill('반품팀')
    await page.getByTestId('board-initiative-done').click()
    await expect(page.getByTestId('board-tab')).toHaveCount(5)
    await page.getByTestId('board-initiative').first().getByTestId('board-initiative-remove').click()
    await expect(page.getByTestId('board-tab')).toHaveCount(4)
    expect(await tidy(page)).toEqual([])
    await shot(page, 'desktop-initiatives')
    const ops = await pending(page)
    expect(ops.map((o) => o.op).filter((o) => o !== 'set_target').sort()).toEqual(['add_check', 'add_initiative', 'describe_level', 'edit_check', 'move_check', 'remove_initiative', 'rename_wire'])
    await page.getByTestId('board-save').click()
    await expect(page.getByTestId('board-bar')).toHaveCount(0)
  })

  test('F-GB-10 끝까지 찬 보드도 넘치거나 겹치지 않는다', async ({ page }) => {
    await open(page, { board: full() })
    // (a card shows four lines of its words; all of them are in the open card)
    const seen = async () => (await tidy(page)).filter((x) => !x.startsWith('cut:'))
    expect(await seen()).toEqual([])
    for (const id of ['m4', 'm5', 'm6']) await page.locator(`[data-test="board-milestone"][data-id="${id}"]`).click()
    await expect(page.getByTestId('board-line')).toHaveCount(6)
    expect(await seen()).toEqual([])
    await page.getByTestId('board-plan').click()
    await card(page, 'result', 2).click()
    expect(await seen()).toEqual([])
    await shot(page, 'desktop-full')
  })

  for (const theme of ['light', 'dark']) test(`F-GB-08 글이 배경보다 또렷하다 (${theme})`, async ({ page }) => {
    await open(page, { theme })
    await card(page, 'result', 2).click()
    if (theme === 'dark') await shot(page, 'desktop-dark')
    const low = await page.evaluate(() => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
      const rgba = (c) => { cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const d = cv.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255] }
      const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1)
      const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
      const bg = (el) => { const l = []; for (let x = el; x; x = x.parentElement) { const c = rgba(getComputedStyle(x).backgroundColor); if (c[3]) l.push(c); if (c[3] > 0.99) break } return l.reverse().reduce((a, c) => over(c, a), [255, 255, 255, 1]) }
      const out = [], w = document.createTreeWalker(document.querySelector('[data-test="project-board"]'), NodeFilter.SHOW_TEXT)
      for (let t; (t = w.nextNode());) {
        const el = t.parentElement
        if (!t.data.trim() || el.closest('.sr, option') || !el.offsetParent) continue
        const b = bg(el), f = over(rgba(getComputedStyle(el).color), b), [a, z] = [lum(f), lum(b)].sort((x, y) => y - x), r = (a + 0.05) / (z + 0.05)
        if (r < 4.5) out.push(`${r.toFixed(2)} ${t.data.trim().slice(0, 24)} .${el.className}`)
      }
      return [...new Set(out)]
    })
    expect(low).toEqual([])
  })
})

test.describe('목표 보드 · 휴대폰', () => {
  test.use(PHONE)
  test.afterEach(({ page }) => { expect(page.errors || []).toEqual([]) })
  // one finger, as the browser sends it
  async function finger(page) {
    const s = await page.context().newCDPSession(page)
    const send = (type, x, y) => s.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    return { down: (x, y) => send('touchStart', x, y), move: (x, y) => send('touchMove', x, y), up: () => send('touchEnd') }
  }

  test('F-GB-07 390px 에서 읽고, 손가락과 「옮기기」로 옮긴다', async ({ page }) => {
    await open(page)
    await expect(page.locator('[data-row]')).toHaveCount(7)
    await expect(page.getByTestId('board-line')).toHaveCount(3)
    for (const [ms, t] of Object.entries(SAMPLE.targets)) for (const [w, n] of Object.entries(t)) expect(await lineAt(page, ms, w), `${ms} ${w}`).toBe(n)
    expect(await tidy(page)).toEqual([])
    await shot(page, 'phone-board')
    await card(page, 'result', 2).tap()
    await expect(page.getByTestId('board-level')).toContainText('한 센터에서 끝까지 보여 줄 수 있다')
    expect(await tidy(page)).toEqual([])
    await shot(page, 'phone-card')
    await page.getByTestId('board-level-close').tap()
    await page.getByTestId('board-plan').tap()
    await card(page, 'result', 2).tap()
    const f = await finger(page), g = page.locator('.pn [data-chk="result-2-3"] [data-grip]')
    await g.scrollIntoViewIfNeeded()
    const a = await g.boundingBox()
    await f.down(a.x + 18, a.y + 18)
    await f.move(a.x + 24, a.y + 4)
    // (held near the top, the sheet scrolls until the row's cards are there)
    for (let i = 0; i < 60; i += 1) { const z = await cell(page, 'result', 3).boundingBox(); if (z && z.y > 190) break; await f.move(200, 150 + (i % 2)); await page.waitForTimeout(40) }
    const z = await cell(page, 'result', 3).boundingBox()
    await f.move(z.x + z.width / 2, z.y + z.height / 2)
    await expect(cell(page, 'result', 3)).toHaveClass(/lit/)
    await shot(page, 'phone-drag')
    await f.up()
    expect(await pending(page)).toEqual([{ op: 'move_check', check: 'result-2-3', wire: 'result', level: 3 }])
    await page.locator('.pn [data-chk="result-2-2"]').getByTestId('board-check-move').tap()
    await page.getByTestId('board-move-level').selectOption('4')
    await page.getByTestId('board-move-go').tap()
    await expect(page.getByTestId('board-level')).toContainText('내보낼 준비 됨')
    // a line's handle under a finger
    const h = page.locator('[data-handle="ms-demo|requirements"]')
    await h.scrollIntoViewIfNeeded()
    const p = await h.boundingBox(), t = await cell(page, 'requirements', 5).boundingBox()
    await f.down(p.x + 6, p.y + 10); await f.move(p.x + 20, p.y + 10); await f.move(t.x + t.width, p.y + 10); await f.up()
    await expect(h).toHaveAttribute('aria-valuenow', '5')
    expect(await tidy(page)).toEqual([])
    await shot(page, 'phone-plan')
  })

  test('F-GB-10 끝까지 찬 보드도 넘치거나 겹치지 않는다', async ({ page }) => {
    await open(page, { board: full() })
    // (a card shows four lines of its words; all of them are in the open card)
    const seen = async () => (await tidy(page)).filter((x) => !x.startsWith('cut:'))
    expect(await seen()).toEqual([])
    for (const id of ['m4', 'm5', 'm6']) await page.locator(`[data-test="board-milestone"][data-id="${id}"]`).click()
    await expect(page.getByTestId('board-line')).toHaveCount(3)
    expect(await seen()).toEqual([])
    await page.getByTestId('board-plan').click()
    await card(page, 'result', 2).click()
    expect(await seen()).toEqual([])
    await shot(page, 'phone-full')
  })

  test('F-GB-08 휴대폰의 어두운 화면', async ({ page }) => {
    await open(page, { theme: 'dark' })
    expect(await tidy(page)).toEqual([])
    await shot(page, 'phone-dark')
  })
})
