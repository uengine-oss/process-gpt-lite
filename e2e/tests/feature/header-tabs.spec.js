// 머리줄 탭 알약과 오른쪽 단추가 겹치지 않는다 (스펙 openspec/specs/top-tabs 「머리줄의 탭과 단추는 어느 폭에서도 겹치지 않는다」, 화면
// components/TopBar.vue · src/topBarFit.js). 2026-12-09: 태블릿 세로(768)와 가로 800 에서 「프로세스」 탭이 오른쪽 「메시지」 단추 밑으로 반쯤
// 들어가, 800 에서 탭 가운데를 누르면 메신저가 열렸다(F-LLT-03 이 `msg-btn … intercepts pointer events` 로 찾음). 탭 알약은 가운데(채팅 칸의
// 가운데)에 놓였고 그 옆 단추의 자리를 몰랐다.
//   F-HTO-00 측정: 폭 760~1100(20px 간격) × 한 · 영 — 알약 · 탭과 단추(Home · 접힌 목록 · 메시지 · 검색 · 프로필)의 상자가 겹치지 않고, 보이는 탭의
//            왼쪽 · 가운데 · 오른쪽 점이 모두 그 탭이다(표: results/hto-measure-<label>.txt)
//   F-HTO-01 태블릿 세로 768 · 터치: 겹치지 않음 · 탭마다 가운데를 누르면 그 화면(「프로세스」 → 프로세스 목록) · 「메시지」 → 메신저
//   F-HTO-02 가로 800(사용자 상황): 같음
//   F-HTO-03 가로 900 · 1000: 같음
//   F-HTO-04 영문 768 · 800 · 900 · 1000: 같음 — 자리가 모자라면 글자 크기는 그대로, 알약이 옆으로 밀림(마지막 탭이 살짝 잘려 보임)
//   F-HTO-05 접힌 목록 단추(가로 1000 · 문서를 옆에 연 프로젝트, 한 · 영): 왼쪽 「≡ 프로젝트」 단추와도 겹치지 않음
//   F-HTO-06 회귀: PC 1280 은 알약이 전과 같은 가운데 · 밀리지 않음, 휴대폰 390 은 전과 같은 알약(홈 첫 탭 · 72px 안쪽 · 옆으로 밀림)
//   F-HTO-07 밤 테마(가로 800): 겹치지 않음 · 켜진 탭의 글자가 읽힘
// 자기 스택(lib/localStack.js: 회사 header-tabs-ui 의 BFF + Vite, 8981 · 5381 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 모델 ·
// 에이전트 · 오피스 호스트 · 회사 지도(Ontological)는 부르지 않는다(「프로세스」는 프로세스 보드 목록 /boards 를 연다). 사람 · 회사는 지어낸 것(윤가람 ·
// 가나정밀). HTO_LABEL=before 로 돌리면 측정 표를 hto-measure-before.* 로 남긴다(고치기 전 코드).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/header-tabs.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dataTab } from '../../lib/dataTab.js'
import { XLSX, MIME } from '../../lib/seed.js'

const TENANT = 'header-tabs-ui'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/specs/top-tabs/e2e/results')
const LABEL = process.env.HTO_LABEL || 'after'
const HEIGHT = { 390: 844, 768: 1024, 800: 500, 900: 600, 1000: 750, 1280: 800 }
// a phone · a tablet (a finger, no hover) up to 1024, a PC above
const deviceAt = (w, h = HEIGHT[w] || 800) => (w <= 1024 ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } : { viewport: { width: w, height: h } })
// what each tab opens (a company without the map store: 「프로세스」 → the process list)
const OPENS = { chat: '/chat', project: '/projects', team: '/team-activity', folders: '/folders', routine: '/boards', data: '/data' }
const LABELS = { ko: ['채팅', '프로젝트', '팀', '지식', '프로세스', '데이터'], en: ['Chat', 'Projects', 'Team', 'Knowledge', 'Processes', 'Data'] }
// (not serial: each test opens its own pages, so one failing — the code before this change — does not skip the rest)
test.use({ channel: 'chromium' })

let S = null
let GR = null
let xlsx = null
let pid = null
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8981), webFrom: Number(process.env.RT_WEB_FROM || 5381), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[header-tabs] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // a project with a short talk, and a document to open beside it (F-HTO-05)
  const [r] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1,'project','가나정밀 3분기 납품 일정') returning id`, [GR.id])
  pid = r.id
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [pid, { text: '3분기 납품 일정을 정리해 줘' }])
  const buf = await XLSX([['주차', '품목', '수량'], ['1주', '브래킷 A', 120], ['2주', '브래킷 B', 80]])
  const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', body: buf,
    headers: { Authorization: `Bearer ${GR.token}`, 'Content-Type': MIME.xlsx, 'X-File-Name': encodeURIComponent('가나정밀 납품 일정.xlsx') } })
  if (!up.ok) throw new Error(`upload: ${up.status} ${await up.text()}`)
  xlsx = await up.json()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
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

async function open(browser, opts, { theme = 'light', lang = 'ko' } = {}) {
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang } })
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await dataTab(ctx)
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-chat-thread-list', '0')
  }, [JSON.stringify(GR.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const nav = (p) => p.locator('header.top nav.seg')
const tab = (p, id) => nav(p).locator(`button[data-tab="${id}"]`)
const labels = (p) => nav(p).locator('button[data-tab]').evaluateAll((bs) => bs.map((b) => b.textContent.trim()))
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function shot(p, name) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const store = (p, fn, arg) => p.evaluate(([f, a]) => {
  const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  // eslint-disable-next-line no-new-func
  return new Function('app', 'a', `return (${f})(app, a)`)(app, a)
}, [String(fn), arg])
// the page is laid out: fonts in, the bar's labels in the screen's language, nothing moving
async function settled(p, lang) {
  await expect(nav(p)).toBeVisible({ timeout: 30_000 })
  await p.evaluate(() => document.fonts?.ready)
  await expect.poll(() => labels(p), { timeout: 15_000 }).toEqual(expect.arrayContaining(LABELS[lang]))
  await calm(p)
}

// The top bar as laid out: the pill (its box on the screen — what it clips — and whether it scrolls), each tab (its box and the part of it the
// pill shows) and what takes a finger at three points of that visible part (its left end, its middle, its right end), and every button
// of the bar (Home, a folded list's 「≡ …」, 메시지, 검색, 프로필).
function bar(p) {
  return p.evaluate(() => {
    const h = document.querySelector('header.top')
    const n = h?.querySelector('nav.seg')
    if (!n) return null
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom } }
    const name = (el) => {
      if (!el) return 'none'
      if (el.closest('nav.seg')) return el.closest('button[data-tab]') ? `tab:${el.closest('button[data-tab]').dataset.tab}` : 'pill'
      if (el.closest('.msg-btn')) return 'msg'
      // (the search button: a round magnifier at every width since change landscape-search-icon — components/SearchButton.vue)
      if (el.closest('[data-test="topbar-search"]')) return 'search'
      if (el.closest('.avatar')) return 'avatar'
      if (el.closest('[data-testid="left-fold"]')) return 'fold'
      if (el.closest('header.top > .home')) return 'home'
      return `other:${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`
    }
    const nb = box(n)
    const tabs = [...n.querySelectorAll('button[data-tab]')].map((b) => {
      const x = box(b)
      const vl = Math.max(x.l, nb.l), vr = Math.min(x.r, nb.r)
      const y = (x.t + x.b) / 2
      const hit = (px) => name(document.elementFromPoint(px, y))
      const shown = vr - vl
      return { id: b.dataset.tab, label: b.textContent.trim(), ...x, vl, vr, shown, full: shown >= x.r - x.l - 0.5,
        font: parseFloat(getComputedStyle(b).fontSize), hits: shown > 8 ? [hit(vl + 4), hit((vl + vr) / 2), hit(vr - 4)] : [] }
    })
    const fold = document.querySelector('[data-testid="left-fold"]')
    const btns = [
      ['home', h.querySelector(':scope > .home')], ['fold', fold], ['msg', h.querySelector('.right .msg-btn')],
      ['search', h.querySelector('.right [data-test="topbar-search"]')], ['avatar', h.querySelector('.right .avatar')],
    ].filter(([, el]) => el && el.getBoundingClientRect().width > 0).map(([k, el]) => ({ name: k, ...box(el) }))
    return { w: innerWidth, narrow: h.classList.contains('narrow'), pill: { ...nb, sw: n.scrollWidth, cw: n.clientWidth, scroll: n.scrollWidth > n.clientWidth + 1 }, tabs, btns }
  })
}
// how far two boxes on the bar's row cross (0: apart)
const cross = (a, b) => (a.t < b.b - 0.5 && b.t < a.b - 0.5 ? Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) : 0)
// what is wrong with the bar: the pill or a tab's visible part under a button, a visible tab's point taken by something else
function faults(m) {
  const out = []
  for (const b of m.btns) {
    const c = cross(m.pill, b)
    if (c > 0.5) out.push(`알약이 ${b.name} 과 ${c.toFixed(0)}px 겹침`)
  }
  for (const t of m.tabs) {
    for (const b of m.btns) {
      const c = cross({ ...t, l: t.vl, r: t.vr }, b)
      if (c > 0.5) out.push(`${t.label} 이 ${b.name} 밑에 ${c.toFixed(0)}px`)
    }
    for (const [i, h] of t.hits.entries()) if (h !== `tab:${t.id}`) out.push(`${t.label} ${['왼쪽', '가운데', '오른쪽'][i]}을 누르면 ${h}`)
  }
  return out
}
async function expectClear(p, what) {
  const m = await bar(p)
  expect(m, `${what}: 머리줄`).toBeTruthy()
  expect(faults(m), `${what}: 겹침 · 가로챔`).toEqual([])
  return m
}

// A finger on each tab's middle, in order: where the tab is not wholly in the pill (a pill that scrolls) the person first slides it into
// view; then its middle opens it — the address and the lit tab (「프로세스」 most of all: on 768 · 800 its middle was the 「메시지」 button's)
async function tapEach(p, what) {
  for (const id of ['project', 'team', 'folders', 'routine', 'data', 'chat']) {
    await calm(p)
    let m = await bar(p)
    let t = m.tabs.find((x) => x.id === id)
    if (!t.full) {
      await tab(p, id).evaluate((b) => b.scrollIntoView({ inline: 'center', block: 'nearest' }))
      await calm(p)
      m = await bar(p)
      t = m.tabs.find((x) => x.id === id)
    }
    expect(faults(m), `${what}: ${id} 누르기 전`).toEqual([])
    const x = (t.vl + t.vr) / 2, y = (t.t + t.b) / 2
    await p.touchscreen.tap(x, y)
    await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000, message: `${what}: ${t.label} 가운데(${x.toFixed(0)}, ${y.toFixed(0)})를 누르면 ${OPENS[id]}` }).toBe(OPENS[id])
    await expect(tab(p, id), `${what}: ${t.label} 이 켜짐`).toHaveClass(/\bon\b/, { timeout: 15_000 })
    await expect(p.locator('[data-test="messenger"]'), `${what}: ${t.label} 을 눌렀는데 메신저가 열림`).toHaveCount(0)
  }
}
// 「메시지」 still opens the messenger, and puts it away again
async function messenger(p, what) {
  const b = await p.locator('header.top .msg-btn').boundingBox()
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2)
  await expect(p.locator('[data-test="messenger"]'), `${what}: 「메시지」 → 메신저`).toBeVisible({ timeout: 15_000 })
  await p.keyboard.press('Escape')
  await expect(p.locator('[data-test="messenger"]')).toHaveCount(0, { timeout: 10_000 }).catch(async () => {
    await p.locator('[data-test="messenger"]').click({ position: { x: 5, y: 5 } }).catch(() => {})
  })
}

// every 20px from 760 to 1100, and a tablet held upright (768)
const WIDTHS = [...Array.from({ length: 18 }, (_, i) => 760 + i * 20), 768].sort((a, b) => a - b)
test('F-HTO-00 측정 — 폭 760~1100(20px 간격) × 한 · 영: 알약 · 탭이 단추 밑에 들어가지 않고, 보이는 탭은 어디를 눌러도 그 탭', async ({ browser }) => {
  test.setTimeout(480_000)
  const rows = []
  const bad = []
  for (const lang of ['ko', 'en']) {
    const p = await open(browser, { viewport: { width: 1100, height: 800 }, hasTouch: true, isMobile: true }, { lang })
    await p.goto('/chat')
    await settled(p, lang)
    for (const w of WIDTHS) {
      await p.setViewportSize({ width: w, height: w === 768 ? 1024 : 800 })
      await p.waitForTimeout(250)
      await calm(p)
      const m = await bar(p)
      const f = faults(m)
      rows.push({ w, lang, ...m, faults: f })
      if (f.length) bad.push(`${w} ${lang}: ${f.join(' · ')}`)
    }
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  // the table (design.md · record.md)
  const px = (v) => Math.round(v)
  const lines = [`# 머리줄 탭 알약 · 단추 측정 (${LABEL}) — 회사 ${TENANT}, /chat, 터치`, '',
    '| 폭 | 언어 | 알약 [왼, 오른] | 알약 폭 / 탭 폭 합 | 스크롤 | 오른쪽 묶음 [메시지 왼쪽, 프로필 오른쪽] | 탭 밑에 든 단추(px) | 탭 가운데를 누르면 |',
    '|---|---|---|---|---|---|---|---|']
  for (const r of rows) {
    const msg = r.btns.find((b) => b.name === 'msg')
    const av = r.btns.find((b) => b.name === 'avatar')
    const under = r.tabs.flatMap((t) => r.btns.map((b) => [t, b, cross({ ...t, l: t.vl, r: t.vr }, b)]).filter(([, , c]) => c > 0.5).map(([t, b, c]) => `${t.label}↔${b.name} ${px(c)}`))
    const taken = r.tabs.filter((t) => t.hits[1] && t.hits[1] !== `tab:${t.id}`).map((t) => `${t.label} → ${t.hits[1]}`)
    lines.push(`| ${r.w}${r.narrow ? ' (휴대폰)' : ''} | ${r.lang} | [${px(r.pill.l)}, ${px(r.pill.r)}] | ${px(r.pill.cw)} / ${px(r.pill.sw)} | ${r.pill.scroll ? '예' : ''} | [${msg ? px(msg.l) : '—'}, ${av ? px(av.r) : '—'}] | ${under.join(' · ') || '—'} | ${taken.join(' · ') || '그 탭'} |`)
  }
  fs.writeFileSync(path.join(SHOTS, `hto-measure-${LABEL}.txt`), lines.join('\n') + '\n')
  fs.writeFileSync(path.join(SHOTS, `hto-measure-${LABEL}.json`), JSON.stringify(rows.map((r) => ({ w: r.w, lang: r.lang, narrow: r.narrow, pill: r.pill,
    tabs: r.tabs.map(({ id, label, l, r: rr, vl, vr, font, hits }) => ({ id, label, l, r: rr, vl, vr, font, hits })), btns: r.btns, faults: r.faults })), null, 1))
  expect(bad, '겹치거나 가로챈 폭').toEqual([])
})

for (const [id, w, name] of [['F-HTO-01', 768, '태블릿 세로 768'], ['F-HTO-02', 800, '가로 800(사용자 상황)']]) {
  test(`${id} ${name} · 터치: 탭과 단추가 겹치지 않고, 탭마다 가운데를 누르면 그 화면(「프로세스」 → 프로세스), 「메시지」 → 메신저`, async ({ browser }) => {
    const p = await open(browser, deviceAt(w))
    await p.goto('/chat')
    await settled(p, 'ko')
    const m = await expectClear(p, `${w}`)
    // Korean fits whole here: every tab wholly in the pill, the labels at their size
    expect(m.tabs.every((t) => t.full), `${w}: 탭이 모두 보임`).toBe(true)
    expect(m.tabs.map((t) => t.font)).toEqual(m.tabs.map(() => 15))
    await shot(p, `hto-${id.slice(-2)}-${w}-chat`)
    await tapEach(p, `${w}`)
    await p.goto('/routines')
    await settled(p, 'ko')
    await expectClear(p, `${w} 프로세스 화면`)
    await shot(p, `hto-${id.slice(-2)}-${w}-process`)
    await messenger(p, `${w}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-HTO-03 가로 900 · 1000 · 터치: 겹치지 않음 · 탭마다 가운데를 누르면 그 화면 · 「메시지」 → 메신저', async ({ browser }) => {
  for (const w of [900, 1000]) {
    const p = await open(browser, deviceAt(w))
    await p.goto('/chat')
    await settled(p, 'ko')
    await expectClear(p, `${w}`)
    await shot(p, `hto-03-${w}-chat`)
    await tapEach(p, `${w}`)
    await messenger(p, `${w}`)
    expect(p.errors, `${w}`).toEqual([])
    await p.context().close()
  }
})

test('F-HTO-04 영문 768 · 800 · 900 · 1000: 겹치지 않음 · 글자 크기는 그대로, 모자라면 알약이 옆으로 밀림 · 탭마다 가운데를 누르면 그 화면', async ({ browser }) => {
  for (const w of [768, 800, 900, 1000]) {
    const p = await open(browser, deviceAt(w), { lang: 'en' })
    await p.goto('/chat')
    await settled(p, 'en')
    const m = await expectClear(p, `${w} en`)
    expect(m.tabs.map((t) => t.font), `${w} en: 글자를 줄이지 않음`).toEqual(m.tabs.map(() => 15))
    if (m.pill.scroll) {
      // the pill slides: the last tab in view shows cut (so it says "slide"), never squeezed — 「Processes」 here, 「Data」 is past the edge
      const last = m.tabs.filter((t) => t.shown > 0).at(-1)
      expect(last.id, `${w} en`).toBe('routine')
      expect(last.shown, `${w} en: 보이는 마지막 탭이 잘려 보임`).toBeGreaterThan(8)
      expect(last.full).toBe(false)
      await expect(nav(p), `${w} en: 오른쪽이 흐려짐`).toHaveClass(/\bmore-r\b/)
    }
    if (w === 800 || w === 768) await shot(p, `hto-04-${w}-en-chat`)
    await tapEach(p, `${w} en`)
    if (w === 800) await shot(p, 'hto-04-800-en-chat-again')
    await messenger(p, `${w} en`)
    expect(p.errors, `${w} en`).toEqual([])
    await p.context().close()
  }
})

test('F-HTO-05 접힌 목록 단추(가로 1000 · 문서를 옆에 연 프로젝트, 한 · 영): 「≡ 프로젝트」 · 탭 알약 · 오른쪽 단추가 겹치지 않음', async ({ browser }) => {
  for (const lang of ['ko', 'en']) {
    const p = await open(browser, deviceAt(1000), { lang })
    await p.goto(`/projects/${pid}`)
    await settled(p, lang)
    await store(p, (app, a) => app.setOfficeDoc(a), { url: xlsx.url, name: '가나정밀 납품 일정.xlsx' })
    await expect(p.locator('[data-test="office-sheet"]')).toHaveClass(/\bside\b/, { timeout: 20_000 })
    await expect(p.locator('[data-testid="left-fold"]')).toBeVisible({ timeout: 15_000 })
    await calm(p)
    const m = await expectClear(p, `1000 ${lang} + 문서`)
    expect(m.btns.map((b) => b.name)).toContain('fold')
    await shot(p, `hto-05-1000-doc-${lang}`)
    // the folded list's button still lays the list over the chat
    await p.locator('[data-testid="left-fold"]').tap()
    await expect(p.locator('aside.plist')).toHaveClass(/\bover\b/, { timeout: 10_000 })
    expect(p.errors, lang).toEqual([])
    await p.context().close()
  }
})

test('F-HTO-06 회귀 — PC 1280: 알약은 전과 같은 가운데 · 밀리지 않음, 휴대폰 390: 홈부터 · 72px 안쪽 · 옆으로 밀리는 알약 그대로', async ({ browser }) => {
  let p = await open(browser, deviceAt(1280))
  await p.goto('/chat')
  await settled(p, 'ko')
  let m = await expectClear(p, '1280')
  // the pill sits over the chat's middle as before (MainView --chat-center: the page's middle here) and all of it shows
  expect(Math.abs((m.pill.l + m.pill.r) / 2 - 640), '1280: 가운데').toBeLessThanOrEqual(1)
  expect(m.pill.scroll).toBe(false)
  await shot(p, 'hto-06-1280-chat')
  for (const id of ['project', 'team', 'folders', 'routine', 'data', 'chat']) {
    await tab(p, id).click()
    await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000 }).toBe(OPENS[id])
  }
  // a wide page with the left column open (Home beside the chat at 1440): the pill over the chat's middle, right of the column, as before
  await p.setViewportSize({ width: 1440, height: 900 })
  await store(p, (app) => { app.dockOpen = true })
  await calm(p)
  m = await expectClear(p, '1440 + Home')
  expect(Math.abs((m.pill.l + m.pill.r) / 2 - (420 + (1440 - 420) / 2)), '1440: 채팅 칸의 가운데').toBeLessThanOrEqual(1)
  expect(p.errors).toEqual([])
  await p.context().close()

  p = await open(browser, deviceAt(390))
  await p.goto('/chat')
  await settled(p, 'ko')
  await expect.poll(() => labels(p)).toEqual(['홈', ...LABELS.ko])
  m = await bar(p)
  expect(m.narrow).toBe(true)
  expect(Math.round(m.pill.l)).toBe(72)
  expect(Math.round(m.pill.r)).toBe(390 - 72)
  expect(m.pill.scroll, '390: 옆으로 밀리는 알약').toBe(true)
  expect(faults(m)).toEqual([])
  await shot(p, 'hto-06-390-chat')
  await tab(p, 'routine').scrollIntoViewIfNeeded()
  await tab(p, 'routine').tap()
  await expect.poll(() => new URL(p.url()).pathname, { timeout: 15_000 }).toBe('/boards')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HTO-07 밤 테마(가로 800): 겹치지 않음 · 켜진 탭의 글자가 밝은 바탕 위 어두운 글자로 읽힘', async ({ browser }) => {
  const p = await open(browser, deviceAt(800), { theme: 'dark' })
  await p.goto('/routines')
  await settled(p, 'ko')
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await expectClear(p, '800 밤')
  await expect(tab(p, 'routine')).toHaveClass(/\bon\b/)
  await shot(p, 'hto-07-800-dark-process')
  expect(p.errors).toEqual([])
  await p.context().close()
})
