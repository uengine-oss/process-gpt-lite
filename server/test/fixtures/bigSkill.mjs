// A big skill for the tests of openspec/changes/skill-size-no-limit — 지어낸 「가나정밀-발표-템플릿」: a SKILL.md, a few notes and templates, and
// stand-ins for what makes a real one big (fonts · pictures). The stand-ins are bytes that do not compress (as fonts and PNGs barely do), made
// the same every time from their name (AES-CTR over zeros), with a real header so nothing reads them as text. 사람 · 회사는 지어낸 것이다.
//   bigSkill({name, bytes, files}) → {[path]: Buffer} — `files` files in all, `bytes` bytes in all (as close as the text files allow)
//   fingerprints(tree) → {[path]: sha256} · treeBytes(tree) · writeTree(dir, tree)
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

export const SKILL_NAME = '가나정밀-발표-템플릿'
const skillMd = (name) => `---
name: ${name}
description: 가나정밀 발표 자료를 회사 템플릿(보라 표지 · 가나 산스 글꼴 · 표와 큰 화면 사진)으로 만들어요. 「가나정밀 발표」 · 「회사 템플릿 슬라이드」에 써요.
---
# 가나정밀 발표 템플릿

1. 표지는 templates/cover.html 에 제목 · 날짜 · 발표자를 넣어요. 배경은 assets/cover-bg.png 예요.
2. 본문 글꼴은 fonts/GanaSans-Regular.ttf, 제목은 fonts/GanaSans-Bold.ttf 를 써요.
3. 표는 templates/table.html 의 모양을 따르고, 화면 사진은 assets/ 의 틀에 넣어요.
4. 끝 장에는 「가나정밀 · 2026」 꼬리말을 붙여요.
`
const TEXT = (name) => ({
  'SKILL.md': skillMd(name),
  'references/slide-guide.md': '# 슬라이드 안내\n\n- 한 장에 말 하나\n- 표는 다섯 줄까지\n',
  'references/colors.md': '# 색\n\n- 보라 #5B3FD9\n- 회색 #F4F4F6\n',
  'templates/cover.html': '<section class="cover"><h1>{{제목}}</h1><p>{{날짜}} · {{발표자}}</p></section>\n',
  'templates/table.html': '<table class="gana"><tr><th>항목</th><th>값</th></tr></table>\n',
})
const BINARY = ['fonts/GanaSans-Regular.ttf', 'fonts/GanaSans-Bold.ttf', 'fonts/GanaSans-Light.ttf', 'fonts/GanaSans-Medium.ttf', 'assets/cover-bg.png', 'assets/logo-gana.png']
const HEAD = { ttf: Buffer.from([0, 1, 0, 0, 0, 0x10, 0, 0x80]), png: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]) }

// n bytes that do not compress, the same for the same seed
export function noise(seed, n) {
  const key = crypto.createHash('sha256').update(String(seed)).digest()
  const c = crypto.createCipheriv('aes-256-ctr', key, Buffer.alloc(16))
  return Buffer.concat([c.update(Buffer.alloc(n)), c.final()])
}
function binary(p, n) {
  const head = HEAD[p.split('.').pop()] || HEAD.png
  return Buffer.concat([head, noise(p, Math.max(0, n - head.length))]).subarray(0, Math.max(n, 0))
}

export function bigSkill({ name = SKILL_NAME, bytes = 14 * 1024 * 1024, files = 25 } = {}) {
  const tree = Object.fromEntries(Object.entries(TEXT(name)).map(([p, t]) => [p, Buffer.from(t, 'utf8')]))
  const textBytes = Object.values(tree).reduce((a, b) => a + b.length, 0)
  const names = []
  for (let i = 0; names.length < Math.max(1, files - Object.keys(tree).length); i++) names.push(i < BINARY.length ? BINARY[i] : `assets/sample-${String(i - BINARY.length + 1).padStart(3, '0')}.png`)
  const left = Math.max(names.length * 16, bytes - textBytes)
  const each = Math.floor(left / names.length)
  names.forEach((p, i) => { tree[p] = binary(p, i === names.length - 1 ? left - each * (names.length - 1) : each) })
  return tree
}
export const treeBytes = (tree) => Object.values(tree).reduce((a, b) => a + b.length, 0)
export const fingerprints = (tree) => Object.fromEntries(Object.entries(tree).map(([p, b]) => [p, crypto.createHash('sha256').update(b).digest('hex')]))
export function writeTree(dir, tree) {
  for (const [p, b] of Object.entries(tree)) {
    const to = path.join(dir, ...p.split('/'))
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, b)
  }
  return dir
}
// a folder on the disk → {[path]: sha256} (what a copy or an install holds)
export function fingerprintsOf(dir) {
  const out = {}
  const walk = (d, pre) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === '.git') continue
      const rel = pre ? `${pre}/${e.name}` : e.name
      if (e.isDirectory()) walk(path.join(d, e.name), rel)
      else out[rel] = crypto.createHash('sha256').update(fs.readFileSync(path.join(d, e.name))).digest('hex')
    }
  }
  walk(dir, '')
  return out
}
