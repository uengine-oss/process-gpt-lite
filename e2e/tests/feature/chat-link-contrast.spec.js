// 답 속 링크 글씨는 어느 배경에서도 읽힌다 (변경 openspec/changes/chat-link-contrast-dark, 스펙 markdown-rendering 「링크 글씨는 테마의 링크
// 색으로 — 어느 배경 위에서도 4.5:1」). 2026-12-19 22:58 휴대폰 화면(밤 테마 · 밤하늘 사진 배경 · 프로젝트 채팅) — 사용자: 「링크 글씨가
// 거의안보인다」. 답 표 안의 「RDF 1.1 Primer」 · 「OWL 2 Primer」가 브라우저 기본 링크 색(#0000ee)이라 어두운 유리 위에서 보이지 않았다.
// 이제 링크는 테마의 링크 색(src/styles/base.css --link · --link-visited · --link-hover)이고, 흰 종이(문서 미리 보기)처럼 고정 색 위에서는
// 그 색의 가족(--link-on-light · --link-on-dark)이다.
// 재는 법(실제 화소): 링크의 한 줄 상자를 그대로 한 번, 링크 글자 · 밑줄만 투명하게 한 번 찍는다. 두 사진이 가장 많이 다른 화소(상위 3 %)가
// 글자의 잉크, 투명하게 찍은 사진의 모든 화소가 그 글자의 배경 — 잉크와 가장 나쁜 배경 화소의 대비가 4.5 이상이어야 한다.
//   F-CLC-01 휴대폰 390 · 밤 테마 · 밤하늘 사진 · 프로젝트 방 답의 표 안 링크(사용자 화면 그대로) + 문서 카드의 링크 — 모두 4.5 이상
//   F-CLC-02 PC 1280 · 낮 테마 · 같은 사진, 그리고 PC 1280 · 밤 테마
//   F-CLC-03 배경마다(밤하늘 사진 · 눈 덮인 낮 사진 · 일러스트 능선 · 바다 · 숲 · 도시 · 하늘) × 낮 · 밤 테마, 휴대폰 390 — 모두 4.5 이상
//   F-CLC-04 방문한 링크(다른 색, 4.5 이상) · 마우스 올림(밑줄 2px, 4.5 이상) · 키보드 포커스(링크 색 2px 테두리, 배경과 3:1 이상)
//   F-CLC-05 같은 원인의 다른 곳: 공유 폴더 Markdown 문서 미리 보기(흰 종이)는 밤 테마에서도 종이에 맞는 짙은 링크 — 4.5 이상
// (CLC_BEFORE=1 로 고치기 전 작업 트리에서 돌리면 F-CLC-01 · 02 · 03 이 대비 부족으로 실패 — 수치 · 사진을 clc-00-before-* 로 남긴다)
// 자기 스택(lib/localStack.js — 이 작업 트리의 BFF · Vite, 9341 · 5741 부터 빈 곳). 모델 · 에이전트 · 사진 사이트는 부르지 않는다 — 방 · 답은
// DB 에 바로 넣고, 배경 사진은 시험이 그린 SVG 를 사진 주소(upload.wikimedia.org)에 대신 돌려준다(page.route, 인터넷에 나가지 않음).
// 링크 미리 보기 카드는 404 로 끈다. 사람 · 회사는 지어낸 것(윤가람).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run link-contrast -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-link-contrast.spec.js
import { test, expect, chromium } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const BEFORE = !!process.env.CLC_BEFORE
// (on the code before this change every test runs, each failing where it does — not stopped at the first)
test.describe.configure({ mode: BEFORE ? 'default' : 'serial', timeout: 300_000 })
test.use({ channel: 'chromium', actionTimeout: 30_000, navigationTimeout: 120_000 })

const SHOTS = process.env.CLC_SHOTS || path.join(REPO, 'openspec/specs/markdown-rendering/e2e/results')
const PFX = BEFORE ? 'clc-00-before-' : 'clc-'
const NOWHERE = 'http://127.0.0.1:9'
const run = crypto.randomBytes(3).toString('hex')
const TENANT = `link-contrast-${run}`
const AA = 4.5
const base = { locale: 'ko-KR', timezoneId: 'Asia/Seoul', reducedMotion: 'reduce' }
const PHONE = { ...base, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
const PC = { ...base, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }
const metrics = {}
let S, GARAM, PRJ, FOLDER
const PROFILES = [] // the persistent browsers' profile folders (removed at the end: the browser still writes into one as it closes)

// ---------- the photos (drawn here; served in place of the photo site's address) ----------
// the user's 22:58 screen: a night sky with the Milky Way across it and a granite dome lit on the left
const NIGHT = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1280" viewBox="0 0 1920 1280">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04060e"/><stop offset=".6" stop-color="#101935"/><stop offset="1" stop-color="#1b2540"/></linearGradient>
<linearGradient id="mw" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8f9bc0" stop-opacity="0"/><stop offset=".45" stop-color="#e6e2f0" stop-opacity=".85"/><stop offset=".55" stop-color="#f2e7d6" stop-opacity=".9"/><stop offset="1" stop-color="#8f9bc0" stop-opacity="0"/></linearGradient>
<linearGradient id="rock" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e4d2b0"/><stop offset=".6" stop-color="#b8a07c"/><stop offset="1" stop-color="#4a3c2c"/></linearGradient>
<filter id="b"><feGaussianBlur stdDeviation="40"/></filter></defs>
<rect width="1920" height="1280" fill="url(#s)"/>
<g filter="url(#b)"><path d="M1300 0 L1920 0 L1920 300 L760 1280 L260 1280 Z" fill="url(#mw)"/></g>
${Array.from({ length: 220 }, (_, i) => `<circle cx="${(i * 97) % 1920}" cy="${(i * 53) % 1100}" r="${1 + (i % 3) * 0.7}" fill="#fff" fill-opacity="${0.35 + (i % 5) / 8}"/>`).join('')}
<path d="M0 1280 L0 700 Q300 470 640 640 Q800 720 860 1280 Z" fill="url(#rock)"/>
<path d="M0 1280 L0 1130 L1920 1060 L1920 1280 Z" fill="#05060a"/></svg>`
// the brightest a photo gets: a snow field at noon (the dark theme over it is the hardest case for a light link)
const SNOW = `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1280" viewBox="0 0 1920 1280">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bcd9f5"/><stop offset="1" stop-color="#f6f9fd"/></linearGradient></defs>
<rect width="1920" height="1280" fill="url(#s)"/><circle cx="1400" cy="260" r="90" fill="#ffffff"/>
<path d="M0 760 L420 520 L760 700 L1120 480 L1500 690 L1920 560 L1920 1280 L0 1280 Z" fill="#ffffff"/>
<path d="M0 980 Q480 880 960 960 T1920 940 L1920 1280 L0 1280 Z" fill="#f1f5fa"/></svg>`
const PHOTOS = { night: { n: 990101, title: '밤하늘 아래 바위산', svg: NIGHT }, snow: { n: 990102, title: '한낮의 눈밭', svg: SNOW } }
const photoOf = (key) => {
  const p = PHOTOS[key]
  const at = (w) => `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Clc_${key}.jpg/${w}px-Clc_${key}.jpg`
  return { id: `commons:${p.n}`, provider: 'commons', title: p.title, author: '윤가람', license: 'CC BY-SA 4.0', sourceName: 'Wikimedia Commons',
    sourceUrl: `https://commons.wikimedia.org/wiki/File:Clc_${key}.jpg`, thumb: at(330), src: { 960: at(960), 1280: at(1280), 1920: at(1920) }, width: 6000, height: 4000 }
}

// ---------- the room: the answer of the screen (a table of links), a list's link, a document card's links ----------
const ANSWER = `W3C 의 입문서(Primer)부터 읽으면 됩니다. 짧은 편인데 개념이 정확해서, 실무에서 표준에 정확한 온톨로지를 만들 때는 이걸 먼저 읽는 게 시간 절약이에요.

| 순서 | 자료 | 내용 |
|---|---|---|
| 1 | [RDF 1.1 Primer](https://www.w3.org/TR/rdf11-primer/) | 트리플 · IRI · 리터럴, Turtle/N-Quads/JSON-LD 문법. 3~5장만 읽어도 기본 |
| 2 | [RDF 1.1 Schema (RDFS) Primer](https://www.w3.org/TR/rdf-schema/) | 클래스 · 상속 · domain/range |
| 3 | [OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) | **가장 잘된 예제 튜토리얼** — 러닝 예제를 처음부터 끝까지 |
| 4 | [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) | 2~8장이 예제 중심이라 사실상의 튜토리얼 |
| 5 | [SHACL](https://www.w3.org/TR/shacl/) | 1.4에 SHACL 예제, 5~6장에 SPARQL 기반 제약 |
| 배경 | [Linked Data — 4 Rules](https://www.w3.org/DesignIssues/LinkedData.html) | URI 설계 철학 |

### 2) 손으로 연습하는 곳 (설치 없이)
- **Wikidata Query Service** — \`query.wikidata.org\` · [예제 모음](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/queries/examples)`
const DOC = `# 읽을 순서
1. [RDF 1.1 Primer](https://www.w3.org/TR/rdf11-primer/) 3~5장
2. [OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) 러닝 예제
3. [SHACL](https://www.w3.org/TR/shacl/) 1.4절`
const FILE_MD = `# 온톨로지 읽을거리

- [RDF 1.1 Primer](https://www.w3.org/TR/rdf11-primer/) — 트리플과 IRI
- [OWL 2 Primer](https://www.w3.org/TR/owl2-primer/) — 클래스 제한 · 프로파일

| 자료 | 메모 |
|---|---|
| [SPARQL 1.1 Query Language](https://www.w3.org/TR/sparql11-query/) | 2~8장 예제 |
`

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 9341, webFrom: Number(process.env.RT_WEB_FROM) || 5741, env: {
    PRO_BG_COMMONS_API: `${NOWHERE}/w/api.php`, PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}${BEFORE ? ' (before this change)' : ''}`)
  GARAM = await S.person(process.env.RT_CLC_EMAIL || `pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GARAM)
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [GARAM.id, '온톨로지 공부'])
  PRJ = id
  const say = (role, kind, content, min) => S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4, now() - ($5 || ' minutes')::interval)`,
    [PRJ, role, kind, content, String(min)])
  await say('user', 'text', { text: '온톨로지 표준 자료 중에 튜토리얼처럼 읽을 만한 것 정리해 줘' }, 30)
  await say('agent', 'text', { text: ANSWER }, 29)
  await say('agent', 'doc', { text: DOC }, 28)
  FOLDER = await S.api(GARAM.token, '/folders', { method: 'POST', body: { name: '온톨로지 자료', description: '읽을거리 모음' } })
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${FOLDER.slug}/files?path=${encodeURIComponent('읽을거리.md')}`,
    { method: 'POST', headers: { Authorization: `Bearer ${GARAM.token}`, 'Content-Type': 'application/octet-stream' }, body: FILE_MD })
  if (!r.ok) throw new Error(`upload: ${r.status} ${await r.text()}`)
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, PC, { theme: 'dark' })
  await w.goto(`/projects/${PRJ}`, { timeout: 300_000 })
  await expect(answer(w)).toBeVisible({ timeout: 300_000 })
  await w.context().close()
})
test.afterAll(async () => {
  for (const d of PROFILES) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 }) } catch { /* the OS's temporary folder */ } }
  if (!S) return
  fs.mkdirSync(SHOTS, { recursive: true })
  // (merged into what is there: a failed test's worker starts again with its own beforeAll · afterAll, and one test may be run again alone)
  const file = path.join(SHOTS, `${PFX}metrics.json`)
  const prev = (() => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return {} } })()
  fs.writeFileSync(file, `${JSON.stringify({ ...prev, ...metrics }, null, 1)}\n`)
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GARAM) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GARAM.id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [GARAM.id]).catch(() => {})
  }
  await S.q('delete from pro_folder_members where folder_id in (select id from pro_folders where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_background_settings where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  if (GARAM) await S.q('delete from auth.users where email=$1', [GARAM.email]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// ---------- the page ----------
const answer = (p) => p.locator('.bubble.agent.md', { hasText: 'RDF 1.1 Primer' }).first()
// persistent: a browser of its own with a profile on disk — the browser shows a link as visited only from a history, and a test's usual
// in-memory context keeps none (tried: neither a new tab nor the same tab made a link :visited there)
async function open(browser, opts, { theme = 'dark', persistent = false } = {}) {
  let ctx
  if (persistent) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'clc-profile-'))
    ctx = await chromium.launchPersistentContext(dir, { channel: 'chromium', ...opts, baseURL: S.web })
    PROFILES.push(dir)
  } else ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgpt-pro-place', JSON.stringify({ lat: 37.5665, lon: 126.978, place: 'Seoul, KR', approx: true }))
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GARAM.session), theme])
  // the photo site's address answers with the photo drawn above; link preview cards are off (nothing leaves this Mac)
  await ctx.route('https://upload.wikimedia.org/**', (r) => {
    const key = /Clc_(\w+)\.jpg/.exec(r.request().url())?.[1]
    return PHOTOS[key] ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PHOTOS[key].svg }) : r.fulfill({ status: 404, body: '' })
  })
  await ctx.route('**/api/link-preview**', (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"off"}' }))
  const p = (persistent && ctx.pages()[0]) || await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
// the person's background: a photo of ours, an illustration, or the sky (null)
async function backdrop(bg) {
  if (!bg) { await S.api(GARAM.token, '/background', { method: 'DELETE' }).catch((e) => { if (!/JSON/.test(String(e))) throw e }); return }
  if (PHOTOS[bg]) await S.api(GARAM.token, '/background', { method: 'PUT', body: { photo: photoOf(bg), keep: 'always', date: new Date().toISOString().slice(0, 10) } })
  else await S.api(GARAM.token, '/background', { method: 'PUT', body: { illustration: bg } })
}
async function backdropShown(p, bg) {
  const b = p.locator('[data-test="photo-backdrop"]')
  if (!bg) { await expect(b).toHaveAttribute('data-photo', ''); await expect(b).toHaveAttribute('data-art', ''); return }
  if (PHOTOS[bg]) await expect(b).toHaveAttribute('data-photo', `commons:${PHOTOS[bg].n}`, { timeout: 20_000 })
  else await expect(b).toHaveAttribute('data-art', new RegExp(`^${bg}:`), { timeout: 20_000 })
  await expect(b).toHaveClass(/\bon\b/)
}
async function room(p, bg) {
  await p.goto(`/projects/${PRJ}`)
  await expect(answer(p)).toBeVisible({ timeout: 60_000 })
  await backdropShown(p, bg)
  await answer(p).locator('table').evaluate((t) => t.scrollIntoView({ block: 'center' }))
  // (a row comes in blurred for half a second)
  await p.waitForTimeout(900)
}

// ---------- the measure: a link's real pixels ----------
// The link's first line as it is on the screen, and again with its glyphs and underline made transparent (its background alone). The
// pixels the two differ most in (the top 3 %) are the glyphs' ink; every pixel of the bare box is a background the glyphs sit on.
// → {ink, lowest (the ink's contrast with the worst background pixel), bg (that pixel), mean (the box's mean background)}
async function measure(p, a, { ring = false, scroll = true } = {}) {
  if (scroll) { await a.evaluate((el) => el.scrollIntoView({ block: 'center' })); await p.waitForTimeout(120) }
  const r = await a.evaluate((el) => { const b = el.getClientRects()[0]; return { x: b.x, y: b.y, w: b.width, h: b.height } })
  const pad = ring ? 6 : 0
  const clip = { x: Math.max(0, Math.floor(r.x) - pad), y: Math.max(0, Math.floor(r.y) - pad), width: Math.ceil(r.w) + 2 * pad, height: Math.ceil(r.h) + 2 * pad }
  const shot = await p.screenshot({ clip })
  await a.evaluate((el) => {
    el.dataset.clcStyle = el.getAttribute('style') ?? ''
    for (const k of ['color', 'text-decoration-color', 'outline-color']) el.style.setProperty(k, 'transparent', 'important')
  })
  const bare = await p.screenshot({ clip })
  await a.evaluate((el) => { el.setAttribute('style', el.dataset.clcStyle); delete el.dataset.clcStyle })
  return p.evaluate(async ([x, y, inner]) => {
    const load = async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const g = c.getContext('2d'); g.drawImage(img, 0, 0)
      return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }
    }
    const A = await load(x), B = await load(y)
    const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
    const L = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2])
    const ratio = (a, b) => { const [m, n] = [L(a), L(b)]; return (Math.max(m, n) + 0.05) / (Math.min(m, n) + 0.05) }
    const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`
    const px = []
    for (let i = 0; i < A.d.length; i += 4) {
      const k = i / 4, cx = k % A.w, cy = Math.floor(k / A.w)
      // a ring: only the pixels outside the link's own box (its outline)
      if (inner && cx >= inner && cx < A.w - inner && cy >= inner && cy < A.h - inner) continue
      px.push([Math.abs(A.d[i] - B.d[i]) + Math.abs(A.d[i + 1] - B.d[i + 1]) + Math.abs(A.d[i + 2] - B.d[i + 2]), i])
    }
    px.sort((m, n) => n[0] - m[0])
    const top = px.slice(0, Math.max(4, Math.round(px.length * 0.03)))
    const ink = [0, 1, 2].map((k) => top.reduce((s, [, i]) => s + A.d[i + k], 0) / top.length)
    let lowest = Infinity, bg = null
    const sum = [0, 0, 0]
    for (let i = 0; i < B.d.length; i += 4) {
      const c = [B.d[i], B.d[i + 1], B.d[i + 2]]
      sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2]
      const k = ratio(ink, c)
      if (k < lowest) { lowest = k; bg = c }
    }
    const n = B.d.length / 4
    return { ink: hex(ink), lowest: Math.round(lowest * 100) / 100, bg: hex(bg), mean: hex(sum.map((v) => v / n)), changed: top[top.length - 1][0] }
  }, [shot.toString('base64'), bare.toString('base64'), ring ? pad * (p.__dpr || 1) : 0])
}
// every link of the answer (the table's six, the list's one) and of the document card → {text: measure}
async function linksOf(p, scope, label) {
  const out = {}
  const as = scope.locator('a')
  const n = await as.count()
  for (let i = 0; i < n; i++) {
    const a = as.nth(i)
    const t = (await a.textContent()).trim()
    out[t] = { ...(await measure(p, a)), declared: await a.evaluate((el) => getComputedStyle(el).color) }
  }
  metrics[label] = out
  return out
}
const worst = (m) => Object.entries(m).reduce((w, [t, v]) => (!w || v.lowest < w[1].lowest ? [t, v] : w), null)
function expectReadable(m, label) {
  const [t, v] = worst(m)
  console.log(`[${label}] worst: 「${t}」 ink ${v.ink} on ${v.bg} → ${v.lowest} (declared ${v.declared})`)
  for (const [text, x] of Object.entries(m)) expect(x.lowest, `${label} 「${text}」 잉크 ${x.ink} · 배경 ${x.bg}`).toBeGreaterThanOrEqual(AA)
}
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `${PFX}${name}.png`) })

test('F-CLC-01 휴대폰 390 · 밤 테마 · 밤하늘 사진 · 프로젝트 방: 답 표 안 링크와 문서 카드의 링크가 4.5:1 이상', async ({ browser }) => {
  await backdrop('night')
  const p = await open(browser, PHONE, { theme: 'dark' })
  await room(p, 'night')
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await expect(answer(p).locator('table a')).toHaveCount(6)
  await shot(p, '01-phone-dark-night-photo')
  const m = await linksOf(p, answer(p), '01 phone · dark · night photo · answer')
  const doc = p.locator('.doc .inner.md', { hasText: 'OWL 2 Primer' })
  await doc.evaluate((el) => el.closest('.doc').querySelector('.more')?.click())
  await expect(p.locator('.doc.open')).toHaveCount(1)
  await p.waitForTimeout(700)
  const d = await linksOf(p, doc, '01 phone · dark · night photo · doc card')
  await answer(p).locator('table').evaluate((t) => t.scrollIntoView({ block: 'center' }))
  expectReadable(m, 'F-CLC-01 answer')
  expectReadable(d, 'F-CLC-01 doc card')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CLC-02 PC 1280 · 낮 테마 · 같은 사진, PC 1280 · 밤 테마: 4.5:1 이상', async ({ browser }) => {
  await backdrop('night')
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PC, { theme })
    await room(p, 'night')
    expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe(theme)
    await shot(p, `02-pc-${theme}-night-photo`)
    expectReadable(await linksOf(p, answer(p), `02 pc · ${theme} · night photo`), `F-CLC-02 ${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CLC-03 배경마다(사진 둘 · 일러스트 넷 · 하늘) × 낮 · 밤, 휴대폰 390: 모두 4.5:1 이상', async ({ browser }) => {
  test.setTimeout(600_000)
  const fails = []
  // (the photos of this matrix kept as pictures: the hardest — the snow under the dark theme — and one of each kind)
  const keep = new Set(['dark:snow', 'light:snow', 'dark:ridge', 'light:coast', 'dark:sky', 'light:sky'])
  for (const bg of ['night', 'snow', 'ridge', 'coast', 'forest', 'city', null]) {
    await backdrop(bg)
    for (const theme of ['dark', 'light']) {
      const p = await open(browser, { ...PHONE, deviceScaleFactor: 2 }, { theme })
      await room(p, bg)
      const key = `${theme}:${bg || 'sky'}`
      if (keep.has(key)) await shot(p, `03-phone-${theme}-${bg || 'sky'}`)
      const m = await linksOf(p, answer(p).locator('table'), `03 phone · ${key}`)
      const [t, v] = worst(m)
      console.log(`[F-CLC-03 ${key}] worst 「${t}」 ${v.ink} on ${v.bg} → ${v.lowest}`)
      for (const [text, x] of Object.entries(m)) if (x.lowest < AA) fails.push(`${key} 「${text}」 ${x.ink} on ${x.bg} → ${x.lowest}`)
      expect(p.errors).toEqual([])
      await p.context().close()
    }
  }
  expect(fails, fails.join('\n')).toEqual([])
})

test('F-CLC-04 방문한 링크 · 마우스 올림 · 키보드 포커스도 읽힌다(밤 휴대폰 · 낮 PC)', async ({ browser }) => {
  await backdrop('night')
  for (const [opt, theme, name] of [[PHONE, 'dark', 'phone-dark'], [PC, 'light', 'pc-light']]) {
    const p = await open(browser, opt, { theme, persistent: true })
    p.__dpr = opt.deviceScaleFactor
    // one link visited: opened from the answer itself (a new tab, answered here — nothing leaves the Mac; the browser keeps a link's visit
    // for the site it was followed from, so it is followed from this page), the tab closed, back on the room
    const visited = 'https://www.w3.org/TR/owl2-primer/'
    await p.context().route(visited, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>OWL 2 Primer</title><p>stand-in</p>' }))
    await room(p, 'night')
    const table = answer(p).locator('table')
    const owl = table.locator('a', { hasText: 'OWL 2 Primer' })
    const rdf = table.locator('a', { hasText: 'RDF 1.1 Primer' })
    await owl.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const [tab] = await Promise.all([p.context().waitForEvent('page'), owl.click()])
    await tab.waitForLoadState()
    await tab.close()
    await p.bringToFront()
    await p.mouse.move(2, 400)
    await p.waitForTimeout(400)
    const plain = await measure(p, rdf)
    const seen = await measure(p, owl)
    metrics[`04 ${name} · unvisited · visited`] = { plain, seen }
    console.log(`[F-CLC-04 ${name}] unvisited ${plain.ink} → ${plain.lowest} · visited ${seen.ink} → ${seen.lowest}`)
    // a visited link: another colour (the ink differs), still 4.5:1
    const dist = Math.hypot(...[1, 3, 5].map((i) => parseInt(plain.ink.slice(i, i + 2), 16) - parseInt(seen.ink.slice(i, i + 2), 16)))
    expect(dist, `visited ${seen.ink} vs ${plain.ink}`).toBeGreaterThan(24)
    expect(seen.lowest).toBeGreaterThanOrEqual(AA)
    await shot(p, `04a-${name}-visited`)
    // the pointer over a link: a 2px underline, the hover colour, still 4.5:1 (a phone has no hover: the PC only)
    if (!opt.hasTouch) {
      await rdf.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      await rdf.hover()
      await p.waitForTimeout(150)
      const hov = await measure(p, rdf, { scroll: false })
      const thick = await rdf.evaluate((el) => getComputedStyle(el).textDecorationThickness)
      metrics[`04 ${name} · hover`] = { ...hov, thick }
      console.log(`[F-CLC-04 ${name}] hover ${hov.ink} → ${hov.lowest} · underline ${thick}`)
      expect(thick).toBe('2px')
      expect(hov.lowest).toBeGreaterThanOrEqual(AA)
      await shot(p, `04b-${name}-hover`)
      await p.mouse.move(2, 400)
    }
    // the keyboard on a link: a 2px ring in the link's colour, 3:1 or more with what is around it (WCAG 1.4.11)
    await p.keyboard.press('Shift')
    await rdf.focus()
    expect(await rdf.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
    const ring = await rdf.evaluate((el) => { const s = getComputedStyle(el); return { style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, link: s.color } })
    const r = await measure(p, rdf, { ring: true })
    metrics[`04 ${name} · focus`] = { ...ring, ...r }
    console.log(`[F-CLC-04 ${name}] focus ring ${ring.style} ${ring.width} ${ring.color} · pixels ${r.ink} on ${r.bg} → ${r.lowest}`)
    expect(ring.style).toBe('solid')
    expect(ring.width).toBe('2px')
    expect(r.lowest).toBeGreaterThanOrEqual(3)
    await shot(p, `04c-${name}-focus`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CLC-05 공유 폴더의 Markdown 문서 미리 보기(흰 종이): 밤 테마에서도 종이에 맞는 짙은 링크 4.5:1 이상 — PC 1280 · 휴대폰 390', async ({ browser }) => {
  await backdrop('night')
  for (const [opt, name] of [[PC, 'pc'], [PHONE, 'phone']]) {
    const p = await open(browser, opt, { theme: 'dark' })
    await p.goto(`/folders/${FOLDER.slug}?file=${encodeURIComponent('읽을거리.md')}`)
    const mdv = p.locator('.mdv')
    await expect(mdv.locator('a')).toHaveCount(3, { timeout: 30_000 })
    await p.waitForTimeout(600)
    const m = await linksOf(p, mdv, `05 ${name} · dark · document preview (white paper)`)
    // (the paper is white in every theme: its links are the light family — the dark theme's pale link would vanish on it)
    expectReadable(m, `F-CLC-05 ${name}`)
    await shot(p, `05-${name}-dark-doc-preview`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
