// 영상 초안 — 이 건의 값으로 서버가 그린 설명 화면을 브라우저(화면 없이)로 녹화한다 (change company-process-examples D6). 소리는 없다.
//   줄거리(outline.js) → 장면마다 한 화면인 HTML → Playwright recordVideo(webm) → ffmpeg 이 있으면 mp4, 없으면 webm 그대로 두고 화면과 대화에 그렇게 말한다.
//   앞 단계에 「볼 수 있는 주소」(demo_url)가 있고 브라우저의 주소 규칙(lib/privateNet.js)을 지나면 그 화면을 가운데에 넣는다. 지나지 못하면 넣지 않고 말한다.
// 이 녹화만의 새 브라우저다 — 사람이 로그인해 둔 브라우저 작업의 프로필은 쓰지 않는다(쿠키 · 저장소가 비어 있다). 한 서버에 한 번에 하나.
import { spawn } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { L, isEn } from '../lang.js'
import { ffmpegBin } from '../speechFile.js'
import { allowedPrivate, privateRefusal, privatePatterns, hostRules, proxyHosts } from '../privateNet.js'
import { factsOf, valueOf } from './facts.js'
import { outlineOf } from './outline.js'

export const SIZE = { width: 1280, height: 720 }
// (reading time: a second and a half and a second per line · the whole recording, what a stuck browser may take, the wait for a turn)
const sceneMs = (s) => (1500 + 1100 * s.lines.length) * SPEED()
const SPEED = () => Math.min(1, Math.max(0.05, Number(process.env.PRO_DRAFT_VIDEO_SPEED) || 1))
const LIMIT_MS = 150_000, WAIT_MS = 90_000, DEMO_MS = 7000
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export function pageOf({ title, subtitle, scenes, foot = '' }) {
  const all = [{ cover: true, title, lines: subtitle ? [subtitle] : [] }, ...scenes]
  return `<!doctype html><html lang="${isEn() ? 'en' : 'ko'}"><meta charset="utf-8"><title>${esc(title)}</title><style>
*{box-sizing:border-box;margin:0}html,body{width:${SIZE.width}px;height:${SIZE.height}px;overflow:hidden;background:#fff;color:#1f2937;font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR","NanumGothic","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere}
section{position:absolute;inset:0;padding:92px 104px 80px;opacity:0;transition:opacity .35s}section.on{opacity:1}
h1{font-size:54px;line-height:1.25;font-weight:700;max-width:1000px}h2{font-size:38px;line-height:1.3;font-weight:700;margin-bottom:34px;max-width:1060px}
.cover{display:flex;flex-direction:column;justify-content:center;border-left:18px solid #1f5fbf}.cover p{font-size:26px;line-height:1.5;color:#5b6472;margin-top:22px}
li{list-style:none;font-size:28px;line-height:1.5;padding:9px 0 9px 32px;position:relative;opacity:0;transition:opacity .3s}li.on{opacity:1}li::before{content:"";position:absolute;left:4px;top:27px;width:11px;height:11px;border-radius:50%;background:#1f5fbf}
footer{position:absolute;left:104px;right:104px;bottom:30px;display:flex;justify-content:space-between;font-size:17px;color:#5b6472}i{position:absolute;left:0;bottom:0;height:6px;background:#1f5fbf;width:0;transition:width .4s}
</style><body>${all.map((s, i) => `<section class="${s.cover ? 'cover' : ''}">${s.cover ? `<h1>${esc(s.title)}</h1>${s.lines.map((x) => `<p>${esc(x)}</p>`).join('')}` : `<h2>${esc(s.title)}</h2><ul>${s.lines.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`}${s.cover ? '' : `<footer><span>${esc(foot)}</span><span>${i} / ${scenes.length}</span></footer>`}</section>`).join('')}<i></i>
<script>window.show=(n,step)=>{const all=[...document.querySelectorAll('section')];all.forEach((s,i)=>s.classList.toggle('on',i===n));document.querySelector('i').style.width=(n/(all.length-1||1)*100)+'%';all[n].querySelectorAll('li').forEach((l,i)=>setTimeout(()=>l.classList.add('on'),250+i*step))}</script></body></html>`
}

// one recording at a time on this server: a Chromium and an encoder each take a core
let turn = Promise.resolve()
function inTurn(fn) {
  let given = false, left = false
  const mine = turn.then(() => { if (left) return null; given = true; return fn() }) // (one that stopped waiting is not recorded for nobody)
  turn = mine.catch(() => {})
  let timer
  const late = new Promise((_, no) => { timer = setTimeout(() => { if (given) return; left = true; no(Object.assign(new Error('the recorder is busy'), { say: L('지금 다른 영상을 만드는 중이라 차례가 오지 않았어요. 잠시 뒤 「다시 쓰기」를 눌러 주세요.', 'Another video is being made and the turn did not come. Try again in a moment.') })) }, WAIT_MS) })
  return Promise.race([mine, late]).finally(() => clearTimeout(timer))
}

// what may be opened in the middle of the recording: an address a browser task may open too, over http(s)
export async function demoAddress(url) {
  const s = String(url || '').trim()
  if (!s) return { url: null }
  let u
  try { u = new URL(s) } catch { return { url: null, why: 'address' } }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return { url: null, why: 'address' }
  return await privateRefusal(u.href, { document: true }) ? { url: null, why: 'private' } : { url: u.href }
}

// {title, subtitle, scenes, foot, demo (an address demoAddress passed)} → {file, dir, seconds, demoShown}
// (past `ms` the browser itself is closed, and only then is the turn passed on: a stuck recording never runs beside the next one)
export async function record({ outline, foot, demo }, dir, ms = LIMIT_MS) {
  const { chromium } = await import('playwright')
  const allow = allowedPrivate()
  const browser = await chromium.launch({ headless: true, timeout: 30_000, args: [`--host-resolver-rules=${hostRules(allow, { proxies: proxyHosts() })}`] })
  let late = false
  const stop = setTimeout(() => { late = true; browser.close().catch(() => {}) }, ms)
  try {
    // (the browser tasks' own guard — browserServer.js guardSignIn: every page load and every request to this server's own network is looked at, a
    // redirect's next address too; it is on before any page opens)
    const cdp = await browser.newBrowserCDPSession()
    cdp.on('Fetch.requestPaused', async (e) => {
      const why = await privateRefusal(e.request?.url || '', { document: e.resourceType === 'Document', allow }).catch(() => 'private')
      if (why) cdp.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'BlockedByClient' }).catch(() => {})
      else cdp.send('Fetch.continueRequest', { requestId: e.requestId }).catch(() => {})
    })
    await cdp.send('Fetch.enable', { patterns: privatePatterns() })
    const ctx = await browser.newContext({ viewport: SIZE, locale: isEn() ? 'en-US' : 'ko-KR', acceptDownloads: false, serviceWorkers: 'block', recordVideo: { dir, size: SIZE } })
    const page = await ctx.newPage(), html = pageOf({ ...outline, foot })
    const wait = (ms) => page.waitForTimeout(ms), play = async (n, ms, step) => { await page.evaluate(([i, s]) => window.show(i, s), [n, step]); await wait(ms) }
    await page.setContent(html)
    await play(0, 3000 * SPEED(), 0)
    const half = demo ? Math.ceil(outline.scenes.length / 2) : outline.scenes.length
    let demoShown = false
    for (let i = 0; i < half; i++) await play(i + 1, sceneMs(outline.scenes[i]), 900 * SPEED())
    if (demo) {
      try {
        const r = await page.goto(demo, { waitUntil: 'load', timeout: 20_000 })
        demoShown = !!r && r.ok()
        if (demoShown) { await wait(DEMO_MS / 2 * SPEED()); await page.mouse.wheel(0, 500); await wait(DEMO_MS / 2 * SPEED()) }
      } catch (e) { console.warn('[drafts] demo page', String(e.message).split('\n')[0]) }
      await page.goto('about:blank').catch(() => {})
      await page.setContent(html)
      for (let i = half; i < outline.scenes.length; i++) await play(i + 1, sceneMs(outline.scenes[i]), 900 * SPEED())
    }
    const video = page.video()
    await ctx.close()
    if (late) throw new Error('closed')
    return { file: await video.path(), demoShown }
  } catch (e) { throw late ? new Error('recording took too long') : e } finally { clearTimeout(stop); await browser.close().catch(() => {}) }
}
const run = (bin, args, ms) => new Promise((ok, no) => {
  const p = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] })
  let err = ''
  const t = setTimeout(() => p.kill('SIGKILL'), ms)
  p.stderr.on('data', (d) => { err = (err + d).slice(-800) })
  p.on('error', (e) => { clearTimeout(t); no(e) })
  p.on('close', (c) => { clearTimeout(t); c === 0 ? ok() : no(new Error(`ffmpeg ${c}: ${err.split('\n').filter(Boolean).at(-1) || ''}`)) })
})
const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)

// 계약 I4 — boards/deliverable.js registerWriter('mp4', writeVideo)
export async function writeVideo({ todo, step, ask = '' }) {
  const facts = await factsOf(todo)
  const bin = await ffmpegBin()
  // (a video's own words cannot be read back: a rewrite starts from the case's values and the feedback)
  const o = await outlineOf({ step: { ...step, text: '' }, facts, kind: 'video', ask, chatJson: step.chatJson })
  const said = await demoAddress(valueOf(facts, 'demo_url'))
  const notes = []
  if (said.why) notes.push(L('앞 단계에 적힌 주소는 열 수 없는 주소라 넣지 않았어요.', 'The address an earlier step gave cannot be opened from here, so it is not in the video.'))
  if (!bin) notes.push(L('이 서버에 영상 변환 도구(ffmpeg)가 없어 MP4 가 아니라 WebM 으로 만들었어요. 일부 프로그램에서는 열리지 않을 수 있어요.', 'This server has no video converter (ffmpeg), so this is a WebM file, not an MP4. Some programs may not open it.'))
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'lite-video-'))
  try {
    const made = await inTurn(() => record({ outline: o, demo: said.url, foot: [facts.name, L('에이전트가 쓴 초안 · 소리 없음', 'Draft by the agent · no sound'), ...(bin ? [] : ['WebM'])].filter(Boolean).join(' · ') }, dir))
    if (said.url && !made.demoShown) notes.push(L('앞 단계에 적힌 주소가 열리지 않아 설명 화면만 넣었어요.', "The address an earlier step gave did not open, so only the explanation is in the video."))
    let file = made.file, ext = 'webm'
    if (bin) { file = path.join(dir, 'out.mp4'); ext = 'mp4'; await run(bin, ['-y', '-loglevel', 'error', '-i', made.file, '-an', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '24', '-pix_fmt', 'yuv420p', '-r', '25', '-movflags', '+faststart', file], 60_000) }
    const name = `${safe(`${step.label || step.name} - ${facts.name || o.title}`)}.${ext}`
    const up = await step.publish(step.owner, name, await fs.readFile(file))
    return { url: up.url, name, summary: [o.summary, L('소리는 없어요.', 'It has no sound.'), ...notes].filter(Boolean).join(' ') }
  } finally { await fs.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}
