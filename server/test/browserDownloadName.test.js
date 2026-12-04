// 이름 없이 온 파일(NotebookLM 오디오 오버뷰는 「download」로 온다)은 그 페이지 제목으로 — 2026-12-01 녹화: 「download.m4a」가 이 노트북 것인지
// 사람이 알 수 없었다(「이건 아마 다른 걸 거야」). 이름이 있는 파일은 그대로. lib/browser.js titledName + lib/fileSniff.js nameByContent — 브라우저 없이.
import test from 'node:test'
import assert from 'node:assert/strict'
import { titledName } from '../lib/browser.js'
import { nameByContent } from '../lib/fileSniff.js'

const M4A = Buffer.concat([Buffer.from([0, 0, 0, 0x20]), Buffer.from('ftypM4A '), Buffer.alloc(24)])

test('BD-U-01 이름 없이 온 파일은 페이지 제목 + 내용이 보여 주는 형식', async () => {
  const name = await nameByContent(titledName('download', 'OKF v0.3 업데이트와 AI 지식 관리 표준 - Gemini Notebook'), M4A, () => false)
  assert.equal(name, 'OKF v0.3 업데이트와 AI 지식 관리 표준 - Gemini Notebook.m4a')
})

test('BD-U-02 사이트가 붙인 이름은 그대로 · 제목이 없으면 그대로 · 파일 이름에 못 쓰는 글자는 빈칸', () => {
  assert.equal(titledName('OKF_v0.3_Knowledge_Architecture.pdf', '아무 제목'), 'OKF_v0.3_Knowledge_Architecture.pdf')
  assert.equal(titledName('download', ''), 'download')
  assert.equal(titledName('download', undefined), 'download')
  assert.equal(titledName('download', 'a/b: c?d*"e"<f>|g'), 'a b c d e f g')
  assert.equal(titledName('download', 'x'.repeat(200)).length, 80)
})
