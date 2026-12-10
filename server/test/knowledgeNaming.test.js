// 「폴더」를 「지식」으로 (openspec/changes/folders-to-knowledge · 스펙 knowledge-naming 「화면과 안내에서 공유 폴더는 「지식」이라고 부른다」).
// 사용자 2026-12-10: 「폴더라는 표현을 일괄 지식으로 바꾸자」 — 다시 물었을 때 직접 적은 답 「지식」.
// KNW-U-01: 웹 화면 · 서버 · 데스크톱 앱의 한국어 글(번역 글 추출기 scripts/i18n-extract.py 와 같은 파서: @babel/parser · @vue/compiler-sfc —
// 문자열 · 템플릿 문자열(${…} 은 {}) · Vue 화면 글 · 속성 값, 주석은 빼고)과 기본 스킬 문서(skills/**/*.md · *.json)의 줄 가운데 「폴더」가 남은 것이
// 고정 목록(fixtures/knowledge-folder-words.json — 글마다 그대로 둔 까닭)과 같다. 새 「폴더」 글이 생기거나 목록의 글이 사라지면 실패하고 차이를
// 보인다. 목록을 고칠 때는 그 글이 진짜 폴더(디렉터리) 뜻인지, 이번에 그대로 두는 이름(템플릿 · 챔피언 · 프로세스 폴더 — 후속 change 「업무 키트」)
// 인지 판단해 까닭과 함께 적는다 — 공유 폴더 뜻이면 「지식」으로 고친다.
//   cd server && node --test test/knowledgeNaming.test.js
//   KNW_WRITE=1 node --test test/knowledgeNaming.test.js    (지금 소스로 목록을 다시 쓴다 — 새 글의 까닭은 「?」: 손으로 채운다)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const FIXTURE = path.join(ROOT, 'server/test/fixtures/knowledge-folder-words.json')
const req = createRequire(path.join(ROOT, 'package.json'))
const has = (m) => { try { req.resolve(m); return true } catch { return false } }
const READY = has('@babel/parser') && has('@vue/compiler-sfc')

const WORD = '폴더'
const SRC = [['src', /\.(vue|js)$/, /^src\/i18n\//], ['server', /\.(js|mjs)$/, /^server\/(node_modules|test|eval|sql|fixtures)\//], ['desktop/src', /\.(js|cjs|mjs|html)$/, null]]
function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`
    if (e.name === 'node_modules' || e.name === 'dist') continue
    if (e.isDirectory()) walk(rel, out)
    else out.push(rel)
  }
  return out
}

function scanJs(babel, code, file, add, plugins = []) {
  let ast
  try { ast = babel.parse(code, { sourceType: 'unambiguous', errorRecovery: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowImportExportEverywhere: true, plugins }) } catch { return }
  const visit = (n) => {
    if (!n || typeof n.type !== 'string') return
    if (n.type === 'StringLiteral') { if (n.value.includes(WORD)) add(n.value, file); return }
    if (n.type === 'TemplateLiteral') {
      const s = n.quasis.map((q) => q.value.cooked ?? q.value.raw).join('{}')
      if (s.includes(WORD)) add(s, file)
    }
    for (const k of Object.keys(n)) {
      if (k === 'loc' || k === 'leadingComments' || k === 'trailingComments' || k === 'innerComments' || k === 'extra') continue
      const v = n[k]
      if (Array.isArray(v)) v.forEach(visit)
      else if (v && typeof v.type === 'string') visit(v)
    }
  }
  visit(ast.program)
}
function scanVue(babel, sfc, src, file, add) {
  const { descriptor } = sfc.parse(src, { filename: file })
  for (const b of [descriptor.script, descriptor.scriptSetup]) if (b) scanJs(babel, b.content, file, add)
  const el = (node) => {
    for (const p of node.props || []) {
      if (p.type === 6 && p.value?.content?.includes(WORD)) add(p.value.content, file)
      if (p.type === 7 && p.exp?.content?.includes(WORD)) scanJs(babel, `(${p.exp.content})`, file, add)
    }
    for (const c of node.children || []) {
      if (c.type === 2 && c.content.includes(WORD)) add(c.content.replace(/\s+/g, ' ').trim(), file)
      else if (c.type === 5 && c.content?.content?.includes(WORD)) scanJs(babel, `(${c.content.content})`, file, add)
      else if (c.type === 1) el(c)
    }
  }
  if (descriptor.template?.ast) el(descriptor.template.ast)
}

// → Map(text → Set(files)): every Korean text with 「폴더」 in the sources and the default skills
export function folderWords() {
  const babel = req('@babel/parser')
  const sfc = req('@vue/compiler-sfc')
  const found = new Map()
  const add = (s, file) => { const t = s.replace(/\r/g, ''); if (!found.has(t)) found.set(t, new Set()); found.get(t).add(file) }
  for (const [dir, ext, skip] of SRC) {
    for (const file of walk(dir)) {
      if (!ext.test(file) || (skip && skip.test(file))) continue
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8')
      if (!src.includes(WORD)) continue
      if (file.endsWith('.vue')) scanVue(babel, sfc, src, file, add)
      else if (file.endsWith('.html')) { for (const m of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) scanJs(babel, m[1], file, add) }
      else scanJs(babel, src, file, add)
    }
  }
  for (const file of walk('skills')) {
    if (!/\.(md|json)$/.test(file)) continue
    for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')) if (line.includes(WORD)) add(line.trim(), file)
  }
  return found
}

test('KNW-U-01 남은 「폴더」는 그대로 두기로 한 것뿐이다(진짜 폴더 · 이번에 그대로 두는 이름 · 예시 데이터 · 안쪽)', { skip: !READY && 'no @babel/parser · @vue/compiler-sfc in the root node_modules (npm install at the repository root)' }, () => {
  const now = folderWords()
  const fixed = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'))
  if (process.env.KNW_WRITE === '1') {
    const old = new Map(fixed.words.map((w) => [w.text, w.why]))
    fixed.words = [...now].sort((a, b) => a[0].localeCompare(b[0])).map(([text, files]) => ({ text, why: old.get(text) || '?', files: [...files].sort() }))
    fs.writeFileSync(FIXTURE, JSON.stringify(fixed, null, 1) + '\n')
  }
  const known = new Set(fixed.words.map((w) => w.text))
  const added = [...now.keys()].filter((t) => !known.has(t))
  const gone = [...known].filter((t) => !now.has(t))
  assert.deepEqual({ added: added.map((t) => `${t.slice(0, 120)} — ${[...now.get(t)].join(', ')}`), gone }, { added: [], gone: [] },
    '새 「폴더」 글이 생겼거나 목록의 글이 사라졌어요 — 공유 폴더 뜻이면 「지식」으로 고치고, 진짜 폴더면 fixtures/knowledge-folder-words.json 에 까닭과 함께 넣으세요(KNW_WRITE=1)')
  // every entry says why it stays
  const why = new Set(fixed.reasons)
  for (const w of fixed.words) assert.ok(why.has(w.why), `까닭이 없어요: ${w.text.slice(0, 80)} (${w.why})`)
})
