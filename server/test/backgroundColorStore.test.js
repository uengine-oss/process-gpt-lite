// 단색 배경 — 화면의 상태(src/stores/background.js): 고르면 바로 보이고 서버에 저장, 저장에 실패하면 앞의 선택으로, 빨리 여러 번 고르면 마지막 색,
// 고르기 전에 물은 추천의 답이 옛 선택을 되돌려 놓지 않음, 색을 고르는 창이 열린 동안의 색과 닫은 뒤, 사진 · 하늘로 돌아가기,
// 회사가 사진을 꺼도 색은 남음. 검토 반영(12-03): 저장은 한 번에 하나(가장 새 선택만 기다림), 실패하면 서버가 마지막으로 확인한 선택으로,
// 사진 · 하늘의 늦은 답도 새 선택을 덮지 않음, 화면이 열린 채 회사가 사진을 끄면 사진 칸이 사라짐.
// 서버는 손으로 답한다(모듈 대역 — 데이터베이스 · 브라우저 없이).
//   cd server && node --test --experimental-test-module-mocks test/backgroundColorStore.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

// the server, by hand: each request waits until the test lets it answer (or fail)
const pending = []
mock.module('../../src/api.js', {
  namedExports: {
    api: (url, opts = {}) => new Promise((resolve, reject) => {
      pending.push({ url, method: opts.method || 'GET', body: opts.body, signal: opts.signal, ok: (v) => resolve(v), no: (m) => reject(new Error(m)), fail: (e) => reject(e) })
    }),
  },
})
// the signed-in person and the company's switch (GET /api/me features.background)
// (reactive, as the real store's me is: a getter read before the switch turns off follows it)
const { reactive } = await import('vue')
const app = reactive({ me: { user: { id: 'u-1' }, features: { background: true } } })
mock.module('../../src/stores/app.js', { namedExports: { useApp: () => app } })
// the clock the store reads its date from
const sky = { now: new Date('2026-12-03T10:00:00'), sun: { altitude: 25 }, wx: null }
mock.module('../../src/stores/sky.js', { namedExports: { useSky: () => sky } })

const { createPinia, setActivePinia } = await import('pinia')
const { useBackground, activeColor } = await import('../../src/stores/background.js')
const tick = () => new Promise((r) => setTimeout(r, 0))
const take = (method) => { const i = pending.findIndex((p) => p.method === method); assert.ok(i >= 0, `no ${method} waiting`); return pending.splice(i, 1)[0] }
const PHOTO = { id: 'commons:910001', provider: 'commons', title: 'Snowy ridge', src: { 1920: 'https://upload.wikimedia.org/x.jpg' } }
const fresh = (background = null) => {
  setActivePinia(createPinia())
  pending.length = 0
  app.me = { user: { id: 'u-1' }, profile: { background }, features: { background: true } }
  const bg = useBackground()
  bg.init(app.me)
  return bg
}

test('U-BGC-11 색을 누르면 바로 그 색 · 서버에 {color} 로 저장 · 하늘 칸과 사진 칸은 고른 상태가 아니다', { timeout: 5000 }, async () => {
  const bg = fresh()
  assert.equal(bg.color, null)
  const going = bg.pickColor('#3B4A5E')
  assert.equal(bg.color, '#3b4a5e', '누른 순간')
  assert.equal(bg.current, null)
  const put = take('PUT')
  assert.equal(put.url, '/background')
  assert.deepEqual(put.body, { color: '#3b4a5e' })
  put.ok({ pref: { color: '#3b4a5e', at: '2026-12-03T01:00:00.000Z' } })
  await going
  assert.deepEqual(bg.pref, { color: '#3b4a5e', at: '2026-12-03T01:00:00.000Z' })
  assert.equal(bg.color, '#3b4a5e')
  assert.equal(activeColor(bg.pref), '#3b4a5e')
  // not a colour: nothing happens, nothing is sent
  await bg.pickColor('blue')
  assert.equal(pending.length, 0)
  assert.equal(bg.color, '#3b4a5e')
})

test('U-BGC-12 저장에 실패하면 앞의 선택(사진)으로 돌아가고 한 줄 · 빨리 여러 번 고르면 저장은 한 번에 하나, 가장 새 색만 기다려 서버에도 마지막 색', { timeout: 5000 }, async () => {
  const bg = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  assert.equal(bg.current.id, PHOTO.id)
  const going = bg.pickColor('#1c2438')
  assert.equal(bg.current, null, '색을 고르는 동안 사진은 고른 상태가 아니다')
  take('PUT').no('배경을 바꾸지 못했어요.')
  await going
  assert.equal(bg.color, null)
  assert.equal(bg.current.id, PHOTO.id, '앞의 사진으로')
  assert.equal(bg.error, '배경을 바꾸지 못했어요.')
  // quick picks (Safari's colour panel sends one per step): one save on its way, the newest waiting, the middle one never sent
  const a = bg.pickColor('#ebe5d8')
  const b = bg.pickColor('#2f3e36')
  const c = bg.pickColor('#dde4ec')
  assert.equal(bg.color, '#dde4ec', '화면은 바로 마지막 색')
  assert.equal(pending.length, 1, '한 번에 하나')
  const first = take('PUT')
  assert.deepEqual(first.body, { color: '#ebe5d8' })
  first.ok({ pref: { color: '#ebe5d8', at: 'a' } }); await a
  assert.equal(bg.color, '#dde4ec', '앞 답이 와도 마지막 색')
  await b
  await tick()
  assert.equal(pending.length, 1)
  const last = take('PUT')
  assert.deepEqual(last.body, { color: '#dde4ec' }, '가운데 색은 보내지 않고 가장 새 색')
  last.ok({ pref: { color: '#dde4ec', at: 'c' } }); await c
  assert.equal(bg.color, '#dde4ec')
  assert.equal(bg.confirmed.color, '#dde4ec')
  assert.equal(bg.error, '')
})

test('U-BGC-13 고르기 전에 물은 추천의 답이 와도 옛 선택(사진)으로 돌아가지 않는다', { timeout: 5000 }, async () => {
  const bg = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  const look = bg.load()
  const going = bg.pickColor('#c9a99a')
  take('PUT').ok({ pref: { color: '#c9a99a', at: 'x' } }); await going
  // the server read the photo before the colour was saved
  take('GET').ok({ enabled: true, day: null, candidates: [PHOTO], pref: { photo: PHOTO, keep: 'always', day: '2026-12-01' } }); await look
  assert.equal(bg.color, '#c9a99a')
  assert.equal(bg.current, null)
  // a look after it: the server's choice (here the colour another device kept)
  const again = bg.load({ force: true })
  take('GET').ok({ enabled: true, day: null, candidates: [PHOTO], pref: { color: '#1c2438', at: 'y' } }); await again
  assert.equal(bg.color, '#1c2438')
})

test('U-BGC-14 색을 고르는 창: 움직이는 동안 그 색이 보이고(저장 안 함), 고르면 저장, 고르지 않고 닫으면 저장된 배경으로', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#ebe5d8', at: 'x' })
  bg.previewPick('#123456')
  assert.equal(bg.color, '#123456')
  bg.previewPick('#654321')
  assert.equal(bg.color, '#654321')
  assert.equal(pending.length, 0, '움직이는 동안은 보내지 않는다')
  bg.endPreview()
  assert.equal(bg.color, '#ebe5d8', '고르지 않고 닫으면')
  // with a photo saved: the picker's colour hides the photo while it is open, and the photo is back after
  const p = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  p.previewPick('#336699')
  assert.equal(p.current, null)
  assert.equal(p.color, '#336699')
  p.endPreview()
  assert.equal(p.current.id, PHOTO.id)
  // chosen (the picker's change): saved, the preview ends
  p.previewPick('#336699')
  const going = p.pickColor('#336699')
  assert.equal(p.previewColor, null)
  take('PUT').ok({ pref: { color: '#336699', at: 'z' } }); await going
  assert.equal(p.color, '#336699')
})

test('U-BGC-15 사진이나 하늘을 다시 고르면 색은 없어진다', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#2f3e36', at: 'x' })
  const going = bg.pick(PHOTO)
  assert.equal(bg.color, null, '사진을 누른 순간')
  assert.equal(bg.current.id, PHOTO.id)
  const put = take('PUT')
  assert.equal(put.body.photo.id, PHOTO.id)
  put.ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-03' } }); await going
  assert.equal(bg.color, null)
  assert.equal(bg.current.id, PHOTO.id)
  const c = bg.pickColor('#2f3e36')
  take('PUT').ok({ pref: { color: '#2f3e36', at: 'y' } }); await c
  const sky = bg.toSky()
  assert.equal(bg.color, null)
  assert.equal(bg.current, null)
  const del = take('DELETE')
  assert.equal(del.url, '/background')
  del.ok({ pref: null }); await sky
  assert.equal(bg.pref, null)
})

test('U-BGC-16 회사가 인터넷 사진을 꺼도 색은 남는다(사진은 하늘로) · 화면이 열린 채 꺼지면 사진 칸도 바로 사라진다', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#3b4a5e', at: 'x' })
  bg.list = [PHOTO]
  // read while on, then the switch turns off with the page open (Settings › 시스템 설정 on this page, or a later answer)
  assert.equal(bg.enabled, true)
  assert.deepEqual(bg.tiles.map((p) => p.id), [PHOTO.id])
  assert.equal(bg.color, '#3b4a5e')
  app.me = { ...app.me, features: { background: false } }
  assert.equal(bg.enabled, false)
  assert.deepEqual(bg.tiles, [], '사진 칸이 바로 사라진다')
  assert.equal(bg.color, '#3b4a5e', '색은 그대로')
  const p = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  p.list = [PHOTO]
  assert.equal(p.current.id, PHOTO.id)
  assert.equal(p.photo.id, PHOTO.id)
  app.me = { ...app.me, features: { background: false } }
  assert.equal(p.current, null)
  assert.equal(p.photo, null, '사진은 하늘로')
  assert.equal(p.color, null)
  assert.deepEqual(p.tiles, [])
  // back on: the saved photo again
  app.me = { ...app.me, features: { background: true } }
  assert.equal(p.photo.id, PHOTO.id)
})

test('U-BGC-17 실패하면 서버가 마지막으로 확인한 선택으로 — 저장되지 않은 앞 색이 아니라(앞 색도 실패하면 사진, 앞 색이 저장됐으면 그 색)', { timeout: 5000 }, async () => {
  const bg = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  // offline: A and B both fail — back to the photo the server has, not to A
  const a = bg.pickColor('#ebe5d8')
  const b = bg.pickColor('#2f3e36')
  take('PUT').no('오프라인'); await a
  assert.equal(bg.color, '#2f3e36', '앞 색의 실패는 새 색을 건드리지 않는다')
  assert.equal(bg.error, '')
  await tick()
  take('PUT').no('오프라인'); await b
  assert.equal(bg.color, null, '저장되지 않은 앞 색(A)이 아니라')
  assert.equal(bg.current.id, PHOTO.id, '서버에 있는 사진으로')
  assert.equal(bg.error, '오프라인')
  // A saved, then B fails: back to A (now the server's)
  const c = bg.pickColor('#ebe5d8')
  const d = bg.pickColor('#2f3e36')
  take('PUT').ok({ pref: { color: '#ebe5d8', at: 'a' } }); await c
  await tick()
  take('PUT').no('오프라인'); await d
  assert.equal(bg.color, '#ebe5d8')
})

test('U-BGC-18 사진 · 하늘의 늦은 답(성공이든 실패든)은 그 뒤에 고른 색을 덮지 않는다', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#3b4a5e', at: 'x' })
  // a photo, then a colour before its answer: the photo fails late — the colour stays, no error
  const p1 = bg.pick(PHOTO)
  const c1 = bg.pickColor('#1c2438')
  take('PUT').no('늦은 실패'); await p1
  assert.equal(bg.color, '#1c2438')
  assert.equal(bg.error, '')
  await tick()
  take('PUT').ok({ pref: { color: '#1c2438', at: 'c1' } }); await c1
  // a photo whose answer comes after a newer colour: succeeds late — still the colour
  const p2 = bg.pick(PHOTO)
  const c2 = bg.pickColor('#2f3e36')
  take('PUT').ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-03' } }); await p2
  assert.equal(bg.color, '#2f3e36')
  assert.equal(bg.current, null)
  await tick()
  take('PUT').ok({ pref: { color: '#2f3e36', at: 'c2' } }); await c2
  // the sky, then a colour before its answer: the late DELETE does not put the sky back
  const s1 = bg.toSky()
  const c3 = bg.pickColor('#ebe5d8')
  take('DELETE').ok({ pref: null }); await s1
  assert.equal(bg.color, '#ebe5d8')
  await tick()
  const put = take('PUT')
  assert.deepEqual(put.body, { color: '#ebe5d8' }, '하늘 다음에 보낸다(순서대로)')
  put.ok({ pref: { color: '#ebe5d8', at: 'c3' } }); await c3
  assert.equal(bg.color, '#ebe5d8')
  assert.equal(bg.confirmed.color, '#ebe5d8')
})

// 확인 검토 반영(12-03): 멈춘 저장이 뒤의 선택을 막지 않음 · 같은 사진을 두 번 눌러도 옛 배경이 잠깐 보이지 않음 · 사진 저장 중 「계속」
test('U-BGC-19 저장 요청은 시간이 지나면 그만둔다 — 멈춘 요청 뒤의 선택도 저장되고, 화면에는 영어가 아닌 한 줄', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#3b4a5e', at: 'x' })
  const c1 = bg.pickColor('#1c2438')
  const first = take('PUT')
  assert.ok(first.signal instanceof AbortSignal, '저장 요청마다 그만둘 신호가 있다')
  const c2 = bg.pickColor('#2f3e36')
  assert.equal(pending.length, 0, '앞 요청이 끝나기 전에는 보내지 않는다')
  // the first one gives up (as AbortSignal.timeout does): the queue goes on with the newest choice
  first.fail(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })); await c1
  await tick()
  const next = take('PUT')
  assert.deepEqual(next.body, { color: '#2f3e36' })
  next.fail(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })); await c2
  assert.equal(bg.error, '배경을 바꾸지 못했어요.', '브라우저의 영어가 아니라 한 줄')
  assert.equal(bg.color, '#3b4a5e', '서버가 확인한 색으로')
  assert.equal(bg.saving, false, '줄이 멈추지 않는다')
})

test('U-BGC-20 같은 사진을 두 번 누르면 첫 답이 와도 미리 보기가 그대로(옛 배경이 잠깐 보이지 않음)', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#3b4a5e', at: 'x' })
  const a = bg.pick(PHOTO)
  const b = bg.pick(PHOTO)
  take('PUT').ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-03' } }); await a
  assert.equal(bg.preview?.id, PHOTO.id, '두 번째 선택이 아직 오는 중')
  assert.equal(bg.color, null, '옛 색이 다시 보이지 않는다')
  await tick()
  take('PUT').ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-03' } }); await b
  assert.equal(bg.preview, null)
  assert.equal(bg.current?.id, PHOTO.id)
})

test('U-BGC-21 사진을 저장하는 동안 「계속」을 누르면 그 새 사진이 계속으로 저장 · 「계속」 저장이 실패하면 단추도 돌아간다', { timeout: 5000 }, async () => {
  const OLD = { ...PHOTO, id: 'commons:910002', title: 'Old' }
  const bg = fresh({ photo: OLD, keep: 'today', day: '2026-12-03' })
  const p = bg.pick(PHOTO)
  const k = bg.setKeep('always')
  const put1 = take('PUT')
  assert.equal(put1.body.photo.id, PHOTO.id)
  put1.ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-03' } }); await p
  await tick()
  const put2 = take('PUT')
  assert.equal(put2.body.photo.id, PHOTO.id, '옛 사진이 아니라 방금 고른 사진')
  assert.equal(put2.body.keep, 'always')
  put2.ok({ pref: { photo: PHOTO, keep: 'always', day: '2026-12-03' } }); await k
  assert.equal(bg.current?.id, PHOTO.id)
  assert.equal(bg.keep, 'always')
  // a keep save that fails: the switch goes back as well
  const k2 = bg.setKeep('today')
  assert.equal(bg.keep, 'today')
  take('PUT').no('실패'); await k2
  assert.equal(bg.keep, 'always', '서버에 있는 값으로')
  assert.equal(bg.current?.id, PHOTO.id)
})
