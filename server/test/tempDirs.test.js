// 이 서버가 잠깐 만드는 임시 폴더(브라우저 작업에 넘길 파일 사본 pro-attach-, 저장소에서 가져온 대화 폴더 pro-room-) — 만든 쪽이 다 쓰면
// 지우고, 남은 것은 시작할 때와 30분마다 쓸어 낸다(2026-11-30 사용자: 「그 파드 내에 브라우저 파드 내 파일들이 엄청 쌓일 수가 있는 문제」).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as TD from '../lib/tempDirs.js'

test('TD-01 쓸어 내기: 한 시간 넘은 우리 이름의 폴더만 — 지금 쓰는 것 · 새것 · 남의 이름 · 파일은 두고', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'td-sweep-'))
  const mk = (name, ageMin, file = false) => {
    const p = path.join(dir, name)
    if (file) fs.writeFileSync(p, 'x'); else { fs.mkdirSync(p); fs.writeFileSync(path.join(p, '견적.xlsx'), 'x') }
    const t = new Date(Date.now() - ageMin * 60_000)
    fs.utimesSync(p, t, t)
    return p
  }
  mk('pro-attach-old', 90)
  mk('pro-room-old', 300)
  mk('pro-attach-young', 5)
  const held = mk('pro-attach-held', 600)
  mk('playwright-artifacts-x', 600)
  mk('pro-attach-file', 600, true)
  assert.equal(TD.sweepTemp({ dir, held: new Set([held]) }), 2)
  assert.deepEqual(fs.readdirSync(dir).sort(), ['playwright-artifacts-x', 'pro-attach-file', 'pro-attach-held', 'pro-attach-young'])
  fs.rmSync(dir, { recursive: true, force: true })
})

test('TD-02 만들고 지우기: 만든 동안은 쓸어 내지 않고, 지우면 사라진다', async () => {
  const d = await TD.makeTemp('pro-attach-')
  assert.equal(TD.isLive(d), true)
  const t = new Date(Date.now() - 10 * 60 * 60_000)
  fs.utimesSync(d, t, t)
  TD.sweepTemp({ dir: path.dirname(d), prefixes: [path.basename(d)] })
  assert.equal(fs.existsSync(d), true, '쓰는 중인 폴더는 오래돼도 남는다')
  await TD.dropTemp(d)
  assert.equal(fs.existsSync(d), false)
  assert.equal(TD.isLive(d), false)
})
