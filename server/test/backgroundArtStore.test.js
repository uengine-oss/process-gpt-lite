// 일러스트 배경 — 화면의 상태(src/stores/background.js, change theme-ai-illustration-backgrounds): 고르면 바로 보이고 서버에 {illustration} 로
// 저장, 저장에 실패하면 앞의 선택으로, 빨리 여러 번 고르면 마지막 그림, 사진 · 하늘 · 단색으로 바꾸면 일러스트는 사라짐(색 고르는 창이 열린
// 동안에도 숨음), 회사가 사진을 꺼도 일러스트는 남음, 모르는 이름은 아무 일도 없음. 서버는 손으로 답한다(모듈 대역 — 데이터베이스 · 브라우저 없이).
//   cd server && node --test --experimental-test-module-mocks test/backgroundArtStore.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

const pending = []
mock.module('../../src/api.js', {
  namedExports: {
    api: (url, opts = {}) => new Promise((resolve, reject) => {
      pending.push({ url, method: opts.method || 'GET', body: opts.body, ok: (v) => resolve(v), no: (m) => reject(new Error(m)) })
    }),
  },
})
const { reactive } = await import('vue')
const app = reactive({ me: { user: { id: 'u-1' }, features: { background: true } } })
mock.module('../../src/stores/app.js', { namedExports: { useApp: () => app } })
const sky = { now: new Date('2026-12-19T10:00:00'), sun: { altitude: 25 }, wx: null }
mock.module('../../src/stores/sky.js', { namedExports: { useSky: () => sky } })

const { createPinia, setActivePinia } = await import('pinia')
const { useBackground, activeArt } = await import('../../src/stores/background.js')
const take = (method) => { const i = pending.findIndex((p) => p.method === method); assert.ok(i >= 0, `no ${method} waiting`); return pending.splice(i, 1)[0] }
const PHOTO = { id: 'commons:910001', provider: 'commons', title: 'Snowy ridge', src: { 1920: 'https://upload.wikimedia.org/x.jpg' } }
const fresh = (background = null, enabled = true) => {
  setActivePinia(createPinia())
  pending.length = 0
  app.me = { user: { id: 'u-1' }, profile: { background }, features: { background: enabled } }
  const bg = useBackground()
  bg.init(app.me)
  return bg
}

test('U-ART-11 일러스트를 누르면 바로 그 그림 · 서버에 {illustration} 로 저장 · 하늘 칸 · 사진 · 단색은 고른 상태가 아니다', { timeout: 5000 }, async () => {
  const bg = fresh()
  assert.equal(bg.art, null)
  const going = bg.pickArt('ridge')
  assert.equal(bg.art, 'ridge', '누른 순간')
  assert.equal(bg.current, null)
  assert.equal(bg.color, null)
  const put = take('PUT')
  assert.equal(put.url, '/background')
  assert.deepEqual(put.body, { illustration: 'ridge' })
  put.ok({ pref: { illustration: 'ridge', at: '2026-12-19T01:00:00.000Z' } })
  await going
  assert.deepEqual(bg.pref, { illustration: 'ridge', at: '2026-12-19T01:00:00.000Z' })
  assert.equal(activeArt(bg.pref), 'ridge')
  // an id this app does not have: nothing happens, nothing is sent
  await bg.pickArt('aurora')
  assert.equal(pending.length, 0)
  assert.equal(bg.art, 'ridge')
})

test('U-ART-12 저장에 실패하면 앞의 선택(단색)으로 · 빨리 여러 번 고르면 저장은 한 번에 하나, 서버에도 마지막 그림', { timeout: 5000 }, async () => {
  const bg = fresh({ color: '#1c2438' })
  const going = bg.pickArt('coast')
  assert.equal(bg.art, 'coast')
  assert.equal(bg.color, null, '그림을 고르는 동안 색은 아니다')
  take('PUT').no('배경을 바꾸지 못했어요.')
  await going
  assert.equal(bg.art, null)
  assert.equal(bg.color, '#1c2438', '앞의 색으로')
  assert.equal(bg.error, '배경을 바꾸지 못했어요.')
  // quick picks: one save on its way, only the newest waits
  const a = bg.pickArt('ridge')
  const b = bg.pickArt('forest')
  const c = bg.pickArt('city')
  assert.equal(bg.art, 'city')
  assert.equal(pending.length, 1, '한 번에 하나')
  take('PUT').ok({ pref: { illustration: 'ridge' } })
  await a
  assert.deepEqual(await b, undefined)
  const last = take('PUT')
  assert.deepEqual(last.body, { illustration: 'city' }, '기다린 것은 마지막 그림')
  last.ok({ pref: { illustration: 'city' } })
  await c
  assert.equal(bg.art, 'city')
  assert.equal(bg.error, '')
})

test('U-ART-13 일러스트에서 사진 · 하늘 · 단색으로: 고른 순간 일러스트는 사라지고, 색 고르는 창이 열린 동안에도 숨었다가 닫으면 돌아온다', { timeout: 5000 }, async () => {
  const bg = fresh({ illustration: 'forest' })
  assert.equal(bg.art, 'forest', '새로 고쳐도(GET /api/me 의 profile.background)')
  // the native colour picker moving: the colour shows, the illustration hides; closed without a choice — back
  bg.previewPick('#3b4a5e')
  assert.equal(bg.color, '#3b4a5e')
  assert.equal(bg.art, null)
  bg.endPreview()
  assert.equal(bg.art, 'forest')
  // a photo: shown at once (the illustration hidden), saved
  const p = bg.pick(PHOTO)
  assert.equal(bg.art, null)
  assert.equal(bg.current.id, PHOTO.id)
  take('PUT').ok({ pref: { photo: PHOTO, keep: 'today', day: '2026-12-19' } })
  await p
  assert.equal(bg.art, null)
  // back to the illustration, then the sky
  const q = bg.pickArt('forest')
  take('PUT').ok({ pref: { illustration: 'forest' } })
  await q
  assert.equal(bg.current, null, '사진은 고른 상태가 아니다')
  const s = bg.toSky()
  assert.equal(bg.art, null)
  const del = take('DELETE')
  assert.equal(del.url, '/background')
  del.ok({ pref: null })
  await s
  assert.equal(bg.pref, null)
  assert.equal(bg.art, null)
  // and a colour replaces it
  const bg2 = fresh({ illustration: 'city' })
  const k = bg2.pickColor('#ebe5d8')
  assert.equal(bg2.art, null)
  assert.equal(bg2.color, '#ebe5d8')
  take('PUT').ok({ pref: { color: '#ebe5d8' } })
  await k
})

test('U-ART-14 회사가 인터넷 배경 사진을 꺼도 일러스트는 남고 고를 수 있다(인터넷에서 아무것도 가져오지 않음)', { timeout: 5000 }, async () => {
  const bg = fresh({ illustration: 'ridge' }, false)
  assert.equal(bg.enabled, false)
  assert.equal(bg.art, 'ridge')
  const going = bg.pickArt('coast')
  take('PUT').ok({ pref: { illustration: 'coast' } })
  await going
  assert.equal(bg.art, 'coast')
})
