// The app's one sound · video (src/mediaDock.js — change media-mini-player-across-menus): a player started is the app's; leaving its
// conversation while it plays parks the same element in the mini player (not destroyed, not paused); coming back takes it back; one plays at
// a time (a new one stops the last, a parked one is let go); a sound left paused remembers its place; ✕ stops it; the media session gets the
// title and the controls. Fake elements and hosts stand in for the DOM (what a real browser does with a moved element: e2e
// tests/feature/media-mini-player.spec.js).
//   cd server && node --test test/mediaDock.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { createMediaDock, mediaKey, mediaSessionOf } from '../../src/mediaDock.js'

// a media element as far as the dock uses it
function fakeEl(name = 'a') {
  const on = {}
  const el = {
    name, paused: true, ended: false, currentTime: 0, duration: NaN, src: `https://x/${name}.m4a`, parentNode: null, controls: true, playbackRate: 1, loads: 0,
    addEventListener(ev, fn) { (on[ev] ||= new Set()).add(fn) },
    removeEventListener(ev, fn) { on[ev]?.delete(fn) },
    fire(ev) { for (const fn of on[ev] || []) fn() },
    play() { this.paused = false; this.ended = false; this.fire('play'); return Promise.resolve() },
    pause() { if (!this.paused) { this.paused = true; this.fire('pause') } },
    remove() { if (this.parentNode) { this.parentNode.children.delete(this); this.parentNode = null } },
    getAttribute(k) { return k === 'src' ? this.src : null },
    removeAttribute(k) { if (k === 'src') this.src = '' },
    load() { this.loads++ },
  }
  return el
}
const fakeHost = (name) => ({ name, children: new Set(), appendChild(el) { el.parentNode?.children.delete(el); el.parentNode = this; this.children.add(el) } })
// a player in a conversation: its host, and its element handed to the dock when it starts
function setup() {
  const dock = createMediaDock()
  const mini = { audio: fakeHost('mini-audio'), video: fakeHost('mini-video') }
  dock.setPark((el, kind) => { el.controls = false; mini[kind].appendChild(el) })
  return { dock, mini }
}
const origin = (msgId, extra = {}) => ({ kind: 'chat', msgId, path: '/projects/p1', place: '가나정밀 온톨로지 학습', ...extra })
const start = (dock, el, msgId, kind = 'audio') => { el.play(); dock.claim(el, { key: mediaKey(origin(msgId), el.name), kind, name: el.name, origin: origin(msgId) }) }

test('MD-01 mediaKey: 대화 종류 · 메시지 · 파일 이름 — 메시지가 없으면 빈 열쇠', () => {
  assert.equal(mediaKey({ kind: 'chat', msgId: 'm1' }, '개요.m4a'), 'chat:m1:개요.m4a')
  assert.equal(mediaKey({ kind: 'room', msgId: 'r9' }, 'a.mp4'), 'room:r9:a.mp4')
  assert.equal(mediaKey({ msgId: 'm1' }, 'x'), 'chat:m1:x')
  assert.equal(mediaKey(null, 'x'), '')
  assert.equal(mediaKey({ kind: 'chat' }, 'x'), '')
})

test('MD-02 재생을 시작하면 앱의 하나가 되고, 재생 중에 대화를 떠나면 같은 요소가 미니 플레이어로 옮겨져 계속 재생된다', () => {
  const { dock, mini } = setup()
  const room = fakeHost('room')
  const el = fakeEl('ontology')
  room.appendChild(el)
  start(dock, el, 'm1')
  assert.equal(dock.cur.key, 'chat:m1:ontology')
  assert.equal(dock.cur.inPlace, true)
  assert.equal(dock.cur.playing, true)
  assert.equal(dock.cur.origin.place, '가나정밀 온톨로지 학습')
  el.currentTime = 961
  el.fire('timeupdate')
  assert.equal(dock.cur.time, 961)
  assert.equal(dock.leave(el, 'chat:m1:ontology'), 'parked')
  assert.equal(el.paused, false, 'still playing')
  assert.equal(el.parentNode, mini.audio, 'the same element, in the mini player')
  assert.equal(el.controls, false, 'the mini player has its own controls')
  assert.equal(dock.cur.inPlace, false)
  assert.equal(el.loads, 0, 'not reloaded')
})

test('MD-03 돌아오면 그 자리 플레이어가 같은 요소를 되찾는다 — 위치 그대로, 다른 열쇠는 못 가져감', () => {
  const { dock } = setup()
  const el = fakeEl('ontology')
  start(dock, el, 'm1')
  el.currentTime = 961
  dock.leave(el, 'chat:m1:ontology')
  el.currentTime = 975
  assert.equal(dock.take('chat:m2:ontology'), null, 'another message')
  assert.equal(dock.cur.inPlace, false)
  const back = dock.take('chat:m1:ontology')
  assert.equal(back, el)
  assert.equal(back.currentTime, 975)
  assert.equal(back.paused, false)
  assert.equal(dock.cur.inPlace, true)
})

test('MD-04 한 번에 하나: 새 미디어를 재생하면 앞의 것은 멈추고, 미니 플레이어에 있던 것은 놓아 준다', () => {
  const { dock, mini } = setup()
  const a = fakeEl('a')
  start(dock, a, 'm1')
  a.currentTime = 30
  dock.leave(a, 'chat:m1:a')
  assert.equal(a.parentNode, mini.audio)
  const room = fakeHost('room2')
  const b = fakeEl('b')
  room.appendChild(b)
  start(dock, b, 'm2', 'video')
  assert.equal(dock.cur.key, 'chat:m2:b')
  assert.equal(dock.cur.kind, 'video')
  assert.equal(a.paused, true)
  assert.equal(a.parentNode, null, 'the parked one let go')
  assert.equal(a.src, '', 'its download stopped')
  assert.equal(dock.placeOf('chat:m1:a'), 30, 'its place remembered')
  // a third one in place while b plays in place: b stops where it is (its own player still shows it)
  const c = fakeEl('c')
  room.appendChild(c)
  start(dock, c, 'm3')
  assert.equal(b.paused, true)
  assert.equal(b.parentNode, room, 'an in-place one stays in its player')
})

test('MD-05 멈춘 채로 떠나면 미니 플레이어로 가지 않고 자리만 기억 — 다음에 그 자리에서 시작', () => {
  const { dock, mini } = setup()
  const el = fakeEl('a')
  start(dock, el, 'm1')
  el.currentTime = 120
  el.duration = 600
  el.pause()
  assert.equal(dock.leave(el, 'chat:m1:a'), 'stopped')
  assert.equal(dock.cur, null)
  assert.equal(mini.audio.children.size, 0)
  assert.equal(dock.placeOf('chat:m1:a'), 120)
  // (too near the start or the end: not worth remembering)
  const e2 = fakeEl('b')
  start(dock, e2, 'm2')
  e2.currentTime = 1
  e2.pause()
  dock.leave(e2, 'chat:m2:b')
  assert.equal(dock.placeOf('chat:m2:b'), 0)
  // played again from there: claimed, the place is used up
  const e3 = fakeEl('a')
  start(dock, e3, 'm1')
  assert.equal(dock.placeOf('chat:m1:a'), 0)
})

test('MD-06 미니 플레이어의 재생 · 멈춤 · 위치 옮기기 · 닫기', () => {
  const { dock } = setup()
  const el = fakeEl('a')
  start(dock, el, 'm1')
  el.duration = 1767
  el.fire('durationchange')
  assert.equal(dock.cur.duration, 1767)
  dock.leave(el, 'chat:m1:a')
  dock.toggle()
  assert.equal(el.paused, true)
  assert.equal(dock.cur.playing, false)
  assert.notEqual(dock.cur, null, 'paused in the mini player: it stays')
  dock.toggle()
  assert.equal(el.paused, false)
  dock.seek(961)
  assert.equal(el.currentTime, 961)
  assert.equal(dock.cur.time, 961)
  dock.seek(99999)
  assert.equal(el.currentTime, 1767, 'not past the end')
  dock.seek(-5)
  assert.equal(el.currentTime, 0)
  dock.seek(961)
  dock.close()
  assert.equal(dock.cur, null)
  assert.equal(el.paused, true)
  assert.equal(el.parentNode, null)
  assert.equal(dock.placeOf('chat:m1:a'), 961, 'its conversation starts it there next time')
})

test('MD-07 보기 화면의 플레이어가 재생하면 앱의 하나는 그 자리에서 멈춘다 · 실패한 요소는 놓아 준다', () => {
  const { dock, mini } = setup()
  const el = fakeEl('a')
  start(dock, el, 'm1')
  dock.leave(el, 'chat:m1:a')
  const viewer = fakeEl('viewer')
  dock.pauseOthers(viewer)
  assert.equal(el.paused, true)
  assert.equal(el.parentNode, mini.audio, 'still in the mini player, paused')
  dock.drop(el)
  assert.equal(dock.cur, null)
  assert.equal(el.parentNode, null)
})

test('MD-08 떠난 것이 앱의 하나가 아니면(멈춰진 옛 플레이어) 놓아 주고 자리만 기억', () => {
  const { dock } = setup()
  const a = fakeEl('a'), b = fakeEl('b')
  start(dock, a, 'm1')
  a.currentTime = 50
  start(dock, b, 'm2')
  assert.equal(dock.leave(a, 'chat:m1:a'), 'released')
  assert.equal(dock.cur.key, 'chat:m2:b', 'the one playing stays the app’s')
  assert.equal(dock.placeOf('chat:m1:a'), 50)
})

test('MD-09 미디어 세션: 제목 · 장소, 재생 · 멈춤 · ±10초 · 위치 · 멈춤(닫기), 닫으면 지움', () => {
  const handlers = {}
  const ms = { metadata: null, setActionHandler(a, fn) { handlers[a] = fn }, setPositionState(s) { this.pos = s } }
  class Meta { constructor(o) { Object.assign(this, o) } }
  const session = mediaSessionOf({ mediaSession: ms }, Meta)
  const dock = createMediaDock({ session })
  dock.setPark(() => {})
  const el = fakeEl('개요')
  el.play()
  dock.claim(el, { key: 'chat:m1:개요', kind: 'audio', name: '온톨로지 학습 01.m4a', origin: origin('m1') })
  assert.equal(ms.metadata.title, '온톨로지 학습 01.m4a')
  // 잠금 화면에는 파일 이름만 — 프로젝트 · 대화방 이름이 어느 필드에도 없다
  assert.equal(ms.metadata.artist, 'Process GPT Lite')
  assert.equal(ms.metadata.album, '')
  assert.ok(!JSON.stringify(ms.metadata).includes('가나정밀 온톨로지 학습'))
  assert.equal(dock.cur.origin.place, '가나정밀 온톨로지 학습', '앱 안 미니 플레이어는 맥락을 그대로 보인다')
  for (const a of ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'stop']) assert.equal(typeof handlers[a], 'function', a)
  el.duration = 1767
  el.currentTime = 961
  el.fire('timeupdate')
  assert.deepEqual(ms.pos, { duration: 1767, position: 961, playbackRate: 1 })
  handlers.pause()
  assert.equal(el.paused, true)
  handlers.seekforward({})
  assert.equal(el.currentTime, 971)
  handlers.seekbackward({ seekOffset: 30 })
  assert.equal(el.currentTime, 941)
  handlers.seekto({ seekTime: 100 })
  assert.equal(el.currentTime, 100)
  handlers.stop()
  assert.equal(dock.cur, null)
  assert.equal(ms.metadata, null)
  assert.equal(handlers.play, null)
  // no media session (an old browser): none
  assert.equal(mediaSessionOf({}, Meta), null)
  assert.equal(mediaSessionOf({ mediaSession: ms }, null), null)
})

test('MD-10 미니 플레이어에서 주소가 끊기면 그 자리를 기억하고, 돌아온 플레이어가 한 번만 넘겨 받아 이어 간다', () => {
  const { dock } = setup()
  const el = fakeEl('개요')
  start(dock, el, 'm1')
  el.currentTime = 1000
  assert.equal(dock.leave(el, mediaKey(origin('m1'), '개요')), 'parked')
  // (still in the mini player: its address ran out)
  el.paused = true
  el.fire('error')
  assert.equal(dock.cur.playing, false)
  assert.equal(dock.cur.failedAt, 1000)
  assert.equal(dock.take(mediaKey(origin('m1'), '개요')), el)
  assert.equal(dock.mend(el), 1000)
  assert.equal(dock.mend(el), null)
  assert.equal(dock.cur.failedAt, null)
})

test('MD-11 오류가 나지 않았으면 mend 는 null — 다른 요소도 null', () => {
  const { dock } = setup()
  const el = fakeEl('개요')
  start(dock, el, 'm1')
  assert.equal(dock.mend(el), null)
  assert.equal(dock.mend(fakeEl('다른')), null)
})

test('MD-12 어떤 길로든 한 번에 하나: 다른 요소(보기 화면 · 열쇠 없는 플레이어)가 재생되면 앱의 하나가 멈추고, 앱의 하나가 재생되면 다른 요소가 멈춘다', () => {
  const { dock } = setup()
  const docOn = {}
  const others = []
  const doc = {
    addEventListener(ev, fn) { docOn[ev] = fn }, removeEventListener(ev) { delete docOn[ev] },
    querySelectorAll() { return [...others] },
  }
  const off = dock.exclusive(doc)
  const mine = Object.assign(fakeEl('개요'), { tagName: 'AUDIO' })
  start(dock, mine, 'm1')
  const viewer = Object.assign(fakeEl('보기'), { tagName: 'VIDEO' })
  others.push(viewer, mine)
  viewer.play()
  docOn.play({ target: viewer })
  assert.equal(mine.paused, true)
  // (the mini player's play · a media key on the app's one: the viewer's stops)
  mine.play()
  docOn.play({ target: mine })
  assert.equal(viewer.paused, true)
  assert.equal(mine.paused, false)
  off()
  assert.equal(docOn.play, undefined)
})
