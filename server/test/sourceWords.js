// Shared extractor for the word guards KNW-U-01 (「폴더」 — knowledgeNaming.test.js) and KT-U-03 (「템플릿」 — knowledgeTemplateWords.test.js).
// Same parsers as the translation extractor scripts/i18n-extract.py: @babel/parser · @vue/compiler-sfc — strings · template strings
// (${…} → {}) · Vue screen text · attribute values, comments left out — over the web screens (src), the server (server, without
// node_modules · test · eval · sql · fixtures) and the desktop app (desktop/src), plus every line of the default skill documents
// (skills/**/*.md · *.json). Not a test file itself (npm test runs test/*.test.js).
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const req = createRequire(path.join(ROOT, 'package.json'))
const has = (m) => { try { req.resolve(m); return true } catch { return false } }
export const READY = has('@babel/parser') && has('@vue/compiler-sfc')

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

function scanJs(babel, word, code, file, add, plugins = []) {
  let ast
  try { ast = babel.parse(code, { sourceType: 'unambiguous', errorRecovery: true, allowReturnOutsideFunction: true, allowAwaitOutsideFunction: true, allowImportExportEverywhere: true, plugins }) } catch { return }
  const visit = (n) => {
    if (!n || typeof n.type !== 'string') return
    if (n.type === 'StringLiteral') { if (n.value.includes(word)) add(n.value, file); return }
    if (n.type === 'TemplateLiteral') {
      const s = n.quasis.map((q) => q.value.cooked ?? q.value.raw).join('{}')
      if (s.includes(word)) add(s, file)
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
function scanVue(babel, sfc, word, src, file, add) {
  const { descriptor } = sfc.parse(src, { filename: file })
  for (const b of [descriptor.script, descriptor.scriptSetup]) if (b) scanJs(babel, word, b.content, file, add)
  const el = (node) => {
    for (const p of node.props || []) {
      if (p.type === 6 && p.value?.content?.includes(word)) add(p.value.content, file)
      if (p.type === 7 && p.exp?.content?.includes(word)) scanJs(babel, word, `(${p.exp.content})`, file, add)
    }
    for (const c of node.children || []) {
      if (c.type === 2 && c.content.includes(word)) add(c.content.replace(/\s+/g, ' ').trim(), file)
      else if (c.type === 5 && c.content?.content?.includes(word)) scanJs(babel, word, `(${c.content.content})`, file, add)
      else if (c.type === 1) el(c)
    }
  }
  if (descriptor.template?.ast) el(descriptor.template.ast)
}

// → Map(text → Set(files)): every Korean text holding `word` in the sources and the default skills
export function sourceWords(word) {
  const babel = req('@babel/parser')
  const sfc = req('@vue/compiler-sfc')
  const found = new Map()
  const add = (s, file) => { const t = s.replace(/\r/g, ''); if (!found.has(t)) found.set(t, new Set()); found.get(t).add(file) }
  for (const [dir, ext, skip] of SRC) {
    for (const file of walk(dir)) {
      if (!ext.test(file) || (skip && skip.test(file))) continue
      const src = fs.readFileSync(path.join(ROOT, file), 'utf8')
      if (!src.includes(word)) continue
      if (file.endsWith('.vue')) scanVue(babel, sfc, word, src, file, add)
      else if (file.endsWith('.html')) { for (const m of src.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) scanJs(babel, word, m[1], file, add) }
      else scanJs(babel, word, src, file, add)
    }
  }
  for (const file of walk('skills')) {
    if (!/\.(md|json)$/.test(file)) continue
    for (const line of fs.readFileSync(path.join(ROOT, file), 'utf8').split('\n')) if (line.includes(word)) add(line.trim(), file)
  }
  return found
}

// The fixture check both guards share: in KNW_WRITE / TPL_WRITE mode rewrite the list from the sources (new texts get 「?」), then
// the found texts must equal the list and every entry must carry one of the fixture's reasons.
export function checkFixture(assert, { word, fixture, write, hint }) {
  const now = sourceWords(word)
  const fixed = JSON.parse(fs.readFileSync(fixture, 'utf8'))
  if (write) {
    const old = new Map(fixed.words.map((w) => [w.text, w.why]))
    fixed.words = [...now].sort((a, b) => a[0].localeCompare(b[0])).map(([text, files]) => ({ text, why: old.get(text) || '?', files: [...files].sort() }))
    fs.writeFileSync(fixture, JSON.stringify(fixed, null, 1) + '\n')
  }
  const known = new Set(fixed.words.map((w) => w.text))
  const added = [...now.keys()].filter((t) => !known.has(t))
  const gone = [...known].filter((t) => !now.has(t))
  assert.deepEqual({ added: added.map((t) => `${t.slice(0, 120)} — ${[...now.get(t)].join(', ')}`), gone }, { added: [], gone: [] }, hint)
  // every entry says why it stays
  const why = new Set(fixed.reasons)
  for (const w of fixed.words) assert.ok(why.has(w.why), `까닭이 없어요: ${w.text.slice(0, 80)} (${w.why})`)
  return fixed
}
