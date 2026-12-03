// 단색 배경 — 화면의 상태(src/stores/background.js): 고르면 바로 보이고 서버에 저장, 저장에 실패하면 앞의 선택으로, 빨리 여러 번 고르면 마지막 색,
// 고르기 전에 물은 추천의 답이 옛 선택을 되돌려 놓지 않음, 색을 고르는 창이 열린 동안의 색과 닫은 뒤, 사진 · 하늘로 돌아가기,
// 회사가 사진을 꺼도 색은 남음. 서버는 손으로 답한다(모듈 대역 — 데이터베이스 · 브라우저 없이).
//   cd server && node --test --experimental-test-module-mocks test/backgroundColorStore.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

// the server, by hand: each request waits until the test lets it answer (or fail)
const pending = []
mock.module('../../src/api.js', {
  namedExports: {
    api: (url, opts = {}) => new Promise((resolve, reject) => {
      pending.push({ url, method: opts.method || 'GET', body: opts.body, ok: (v) => resolve(v), no: (m) => reject(new Error(m)) })
    }),
  },
})
// the signed-in person and the company's switch (GET /api/me features.background)
const app = { me: { user: { id: 'u-1' }, features: { background: true } } }
mock.module('../../src/stores/app.js', { namedExports: { useApp: () => app } })
// the clock the store reads its date from
const sky = { now: new Date('2026-12-03T10:00:00'), sun: { altitude: 25 }, wx: null }
mock.module('../../src/stores/sky.js', { namedExports: { useSky: () => sky } })

const { createPinia, setActivePinia } = await import('pinia')
const { useBackground, activeColor } = await import('../../src/stores/background.js')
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

test('U-BGC-12 저장에 실패하면 앞의 선택(사진)으로 돌아가고 한 줄 · 빨리 여러 번 고르면 마지막 색이 남는다', { timeout: 5000 }, async () => {
  const bg = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  assert.equal(bg.current.id, PHOTO.id)
  const going = bg.pickColor('#1c2438')
  assert.equal(bg.current, null, '색을 고르는 동안 사진은 고른 상태가 아니다')
  take('PUT').no('배경을 바꾸지 못했어요.')
  await going
  assert.equal(bg.color, null)
  assert.equal(bg.current.id, PHOTO.id, '앞의 사진으로')
  assert.equal(bg.error, '배경을 바꾸지 못했어요.')
  // quick picks: the first answer comes back last — the last colour stays
  const a = bg.pickColor('#ebe5d8')
  const b = bg.pickColor('#2f3e36')
  const [pa, pb] = [take('PUT'), take('PUT')]
  pb.ok({ pref: { color: '#2f3e36', at: 'b' } }); await b
  pa.ok({ pref: { color: '#ebe5d8', at: 'a' } }); await a
  assert.equal(bg.color, '#2f3e36')
  // and a late failure of an earlier pick does not put anything back
  const c = bg.pickColor('#dde4ec')
  const d = bg.pickColor('#b7c6b2')
  const [pc, pd] = [take('PUT'), take('PUT')]
  pd.ok({ pref: { color: '#b7c6b2', at: 'd' } }); await d
  pc.no('늦은 실패'); await c
  assert.equal(bg.color, '#b7c6b2')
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

test('U-BGC-16 회사가 인터넷 사진을 꺼도 색은 남는다(사진은 하늘로)', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#3b4a5e', at: 'x' })
  app.me = { ...app.me, features: { background: false } }
  assert.equal(bg.enabled, false)
  assert.equal(bg.color, '#3b4a5e')
  const p = fresh({ photo: PHOTO, keep: 'always', day: '2026-12-01' })
  app.me = { ...app.me, features: { background: false } }
  assert.equal(p.current, null)
  assert.equal(p.photo, null)
  assert.equal(p.color, null)
})
