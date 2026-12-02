// 브라우저 작업 카드의 그림은 그 작업이 지금 있는 페이지의 것이거나, 없다 — 다른 페이지의 그림이 그 작업의 화면으로 남지 않는다.
// 2026-12-02 06:08 휴대폰 화면(사용자: 「그리고 브라우저 다른탭에서 작업하는건지 화면에 기존 노트북 엘엠 화면이고 작업은 유튜브에서
// 작업중이라고 나온다. 화면 캡쳐가 다은탭을 보여주는건가?」): 「내 PC」에서 도는 유튜브 스튜디오 작업의 카드가 앞 작업이 남긴 NotebookLM
// 홈을 보였다. 그 탭의 창은 이 PC 에 보였다가 내려가 그리지 않았고, 데스크톱(0.2.12 까지)은 그 탭이 마지막으로 그린 그림을 보냈다.
//   - 서버(lib/browser.js): 새 그림이 오지 않았고 보이던 그림이 지금 페이지가 아니면 그 그림을 내리고 카드에 「화면을 받지 못하고 있어요」(noDraw)
//   - 서버(lib/browserRemote.js): 0.2.13 전 데스크톱에는 카드용 한 장도 엄격한 그림(지금 그린 것 아니면 없음)으로 묻는다 — 2.5초까지, 없으면 같은 주소에서 다시 묻지 않음
//   - 데스크톱 쪽은 desktop/test/browser.test.js(가짜 탭) · test/browserDriver.test.js(진짜 Electron)
// 데이터베이스 · Electron · 모델 없이. Run: node --test test/browserTabShot.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const browser = await import('../lib/browser.js')
const bus = await import('../lib/bus.js')
const BL = await import('../lib/localAgents/browserLink.js')
const D = await import('../lib/localAgents/devices.js')
const { RemoteDriver, OLD_SHOT_MS } = await import('../lib/browserRemote.js')

const NOTEBOOK = 'https://notebooklm.example/'
const STUDIO = 'https://studio.youtube.example/channel/UC1/videos/upload?d=ud'
// the events this person's screens get
function events(userId) {
  const got = []
  const off = bus.subscribe(userId, { writableLength: 0, write(l) { if (l.startsWith('event: browser.frame')) got.push(JSON.parse(l.split('\ndata: ')[1])); return true } })
  return { got, off }
}
// a lane of a made-up person, its task and a driver that is where the test says
function lane({ url = STUDIO, frameShot = async () => null } = {}) {
  const userId = crypto.randomUUID()
  const ln = browser._laneFor(userId)
  const d = { kind: 'local', at: url, url() { return this.at }, frameShot }
  ln.driver = d
  ln.session.driver = d
  ln.task = { id: ln.id, threadId: crypto.randomUUID(), userId }
  return { userId, ln, d }
}

test('같은 페이지: 주소의 스킴 · 호스트 · 경로 · 물음표 뒤가 같으면 — # 뒤만 달라도 같은 페이지. 물음표 뒤로 고르는 페이지(/watch?v= · /search?q=)는 다른 페이지. 모르는 주소는 다른 페이지로 치지 않는다', () => {
  assert.equal(browser.samePage(STUDIO, `${STUDIO}#comments`), true)
  assert.equal(browser.samePage(STUDIO, 'https://studio.youtube.example/channel/UC1/videos/upload?d=other'), false, '물음표 뒤가 바뀌면 다른 화면')
  assert.equal(browser.samePage('https://www.youtube.example/watch?v=aaa', 'https://www.youtube.example/watch?v=bbb'), false)
  assert.equal(browser.samePage('https://search.example/search?q=사과', 'https://search.example/search?q=배'), false)
  assert.equal(browser.samePage('https://wiki.example/index.php?page=1', 'https://wiki.example/index.php?page=2'), false)
  assert.equal(browser.samePage(NOTEBOOK, STUDIO), false)
  assert.equal(browser.samePage('https://studio.youtube.example/channel/UC1', 'https://studio.youtube.example/channel/UC1/videos'), false, '경로가 바뀌면 다른 화면')
  assert.equal(browser.samePage('http://a.example/', 'https://a.example/'), false)
  assert.equal(browser.samePage('', STUDIO), true)
  assert.equal(browser.samePage('about:blank', 'about:blank'), true)
})

test('작업이 다른 페이지로 갔는데 새 그림이 없으면, 앞 페이지(노트북 엘엠)의 그림은 내려가고 카드는 「화면을 받지 못하고 있어요」', async () => {
  const { userId, ln, d } = lane({ url: NOTEBOOK })
  const ev = events(userId)
  try {
    // the live view's frame from the PC: the page the tab is on when the task begins — the one an earlier task left
    browser._frameHook(userId, d, 'NOTEBOOK-JPEG', NOTEBOOK)
    assert.equal(browser.lastFrame(userId, ln.id).data, 'NOTEBOOK-JPEG', '그때는 그 페이지가 맞다')
    // the task goes to YouTube Studio; the tab draws nothing (its window on the PC is minimized): no picture comes
    d.at = STUDIO
    assert.equal(await browser._pushFrame(userId, ln), null)
    const last = browser.lastFrame(userId, ln.id)
    assert.deepEqual([last.data, last.noDraw, last.url], [null, true, STUDIO])
    assert.equal(browser.taskFrame(ln.id), null, '작업 주소로 보는 그림(마지막 화면)에도 남지 않는다')
    const e = ev.got.at(-1)
    assert.deepEqual([e.taskId, e.data, e.noDraw, e.url], [ln.id, null, true, STUDIO], '카드에 「그림 없음」이 간다')
    // a picture of the page comes: it is shown, and the card's 「no picture」 goes
    d.frameShot = async () => 'STUDIO-JPEG'
    assert.equal(await browser._pushFrame(userId, ln), 'STUDIO-JPEG')
    assert.deepEqual([browser.lastFrame(userId, ln.id).data, browser.lastFrame(userId, ln.id).noDraw], ['STUDIO-JPEG', undefined])
    assert.deepEqual([ev.got.at(-1).data, ev.got.at(-1).noDraw], ['STUDIO-JPEG', undefined])
    assert.equal(browser.taskFrame(ln.id).data, 'STUDIO-JPEG')
  } finally { ev.off(); browser._dropLane(ln) }
})

test('PC 작업에 그림이 한 장도 오지 않으면(0.2.10 의 내려 둔 창) 카드는 「브라우저 여는 중」이 아니라 「화면을 받지 못하고 있어요」 — 한 번만, 빈 페이지 · 서버 브라우저는 아님, 그림이 오면 그 그림', async () => {
  // (2026-12-02 사용자: 「Pc 에 연결된 브라우저 사용시 진행상태가 보이지 않음」 — the card stood on 「브라우저 여는 중」 for the whole task)
  const { userId, ln, d } = lane({ url: 'about:blank' })
  const ev = events(userId)
  try {
    assert.equal(await browser._pushFrame(userId, ln), null)
    assert.equal(ev.got.length, 0, '빈 페이지에서는 아직 말하지 않는다(여는 중)')
    d.at = STUDIO
    assert.equal(await browser._pushFrame(userId, ln), null)
    assert.deepEqual([ev.got.at(-1).data, ev.got.at(-1).noDraw, ev.got.at(-1).url], [null, true, STUDIO], '그림 없음이 카드로 간다')
    const last = browser.lastFrame(userId, ln.id)
    assert.deepEqual([last.data, last.noDraw], [null, true], '나중에 연 카드도 그림 없음을 본다')
    assert.equal(await browser._pushFrame(userId, ln), null)
    assert.equal(ev.got.filter((e) => e.noDraw).length, 1, '같은 말을 거듭 보내지 않는다')
    d.frameShot = async () => 'STUDIO-JPEG'
    assert.equal(await browser._pushFrame(userId, ln), 'STUDIO-JPEG')
    assert.deepEqual([ev.got.at(-1).data, ev.got.at(-1).noDraw], ['STUDIO-JPEG', undefined])
  } finally { ev.off(); browser._dropLane(ln) }
  // this server's own browser: no such line (its picture is the screencast's, and a missing one is a passing hitch)
  const s2 = lane({ url: STUDIO })
  s2.d.kind = 'server'
  const ev2 = events(s2.userId)
  try {
    assert.equal(await browser._pushFrame(s2.userId, s2.ln), null)
    assert.equal(ev2.got.length, 0)
  } finally { ev2.off(); browser._dropLane(s2.ln) }
})

test('같은 페이지(# 뒤만 바뀜)에서 새 그림이 오지 않으면 보이던 그림은 그대로 — 물음표 뒤로 고른 다른 영상으로 가면 내린다', async () => {
  const { userId, ln, d } = lane({ url: 'https://www.youtube.example/watch?v=aaa' })
  const ev = events(userId)
  try {
    browser._frameHook(userId, d, 'VIDEO-A', 'https://www.youtube.example/watch?v=aaa')
    d.at = 'https://www.youtube.example/watch?v=aaa#t=30'
    assert.equal(await browser._pushFrame(userId, ln), null)
    assert.equal(browser.lastFrame(userId, ln.id).data, 'VIDEO-A', '같은 페이지')
    assert.ok(!ev.got.some((e) => e.noDraw), '「그림 없음」은 가지 않는다')
    d.at = 'https://www.youtube.example/watch?v=bbb'
    assert.equal(await browser._pushFrame(userId, ln), null)
    assert.deepEqual([browser.lastFrame(userId, ln.id).data, browser.lastFrame(userId, ln.id).noDraw], [null, true], '다른 영상의 주소 밑에 앞 영상의 그림을 두지 않는다')
  } finally { ev.off(); browser._dropLane(ln) }
})

// a desktop link that answers: what each operation asked gets (shot · frameShot: base64 of the picture, or null; 'hang': no answer)
function desk(caps, answers) {
  const asked = []
  const link = { id: crypto.randomUUID(), name: '정하윤의 맥', userId: 'u-tab', tenant: 't', caps,
    send: (m) => {
      asked.push(m.op)
      if (answers[m.op] === 'hang') return true
      setImmediate(() => BL.receive(link, { type: 'browser-reply', id: m.id, ok: true, value: answers[m.op] ?? null, at: { url: drv.cur.url, raw: drv.cur.url, title: '채널 대시보드', tab: 1, vp: { width: 1280, height: 800 } } }))
      return true
    } }
  const drv = new RemoteDriver(link, 'u-tab', {})
  drv.cur.url = STUDIO
  BL.bind(link, drv)
  return { drv, asked, link }
}

test('0.2.13 전 데스크톱에는 카드용 한 장도 엄격한 그림(shot — 지금 그린 것 아니면 없음)으로 묻는다. 0.2.13(caps.freshFrames)에는 frameShot', async () => {
  const pic = Buffer.from('studio-now').toString('base64')
  const old = desk(D.capsOf({ browser: true, browserGuard: true }), { shot: pic, frameShot: Buffer.from('notebook-before').toString('base64') })
  assert.equal(old.link.caps.freshFrames, false)
  assert.equal(await old.drv.frameShot(), pic)
  assert.deepEqual(old.asked, ['shot'], '옛 데스크톱의 frameShot(그리지 않는 탭이면 앞 페이지의 그림)은 묻지 않는다')
  const fresh = desk(D.capsOf({ browser: true, browserGuard: true, freshFrames: true }), { frameShot: pic })
  assert.equal(fresh.link.caps.freshFrames, true)
  assert.equal(await fresh.drv.frameShot(), pic)
  assert.deepEqual(fresh.asked, ['frameShot'])
  for (const x of [old, fresh]) BL.unbind(x.link, x.drv)
})

test('옛 데스크톱의 카드용 한 장: 2.5초까지만 기다리고, 없으면 같은 주소에서는 다시 묻지 않는다 — 실시간 프레임이 오거나(다시 그림) 주소가 바뀌면 다시', async () => {
  const none = desk(D.capsOf({ browser: true, browserGuard: true }), { shot: 'hang' })
  const t0 = Date.now()
  assert.equal(await none.drv.frameShot(), null)
  assert.ok(Date.now() - t0 < OLD_SHOT_MS + 800, `${Date.now() - t0}ms — 옛 데스크톱의 엄격한 그림은 6초까지 걸린다`)
  assert.ok(OLD_SHOT_MS <= 3000)
  assert.equal(await none.drv.frameShot(), null)
  assert.deepEqual(none.asked, ['shot'], '같은 주소에서 다시 묻지 않는다(그 PC 의 줄을 6초씩 붙잡지 않게)')
  none.drv.onFrame('LIVE', STUDIO)
  const again = none.drv.frameShot()
  assert.deepEqual(none.asked, ['shot', 'shot'], '실시간 프레임이 왔다 — 그 탭이 다시 그린다')
  assert.equal(await again, null)
  none.drv.cur.url = `${STUDIO}&step=2`
  assert.equal(await none.drv.frameShot(), null)
  assert.deepEqual(none.asked, ['shot', 'shot', 'shot'], '주소가 바뀌었다')
  BL.unbind(none.link, none.drv)
})
