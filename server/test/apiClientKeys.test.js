// The screens' API clients (src/api.js · src/foldersApi.js) are object literals: two equal keys do not fail anywhere — the later one
// silently wins. 11-26 to 12-06 `folders.discard` was both the variation's 「버리기」 and the empty champion folder's removal, so every
// 「버리기」 on a variation (VariationView · MergeSheet) called DELETE /folders/:slug instead (change variation-discard-fix).
//   cd server && node --test test/apiClientKeys.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const SRC = fileURLToPath(new URL('../../src/', import.meta.url))
const CLIENTS = ['api.js', 'foldersApi.js']

// the keys of each top-level `export const <name> = {` … `}` block, as written one per line at the block's first indent
export function objectKeys(text) {
  const out = {}
  const lines = text.split('\n')
  for (let i = 0; i < lines.length; i++) {
    const open = lines[i].match(/^export const (\w+) = \{\s*$/)
    if (!open) continue
    const keys = []
    for (let j = i + 1; j < lines.length && !/^\}/.test(lines[j]); j++) {
      const k = lines[j].match(/^ {2}(?:async\s+)?([A-Za-z_$][\w$]*)\s*(?::|\()/)
      if (k) keys.push({ key: k[1], line: j + 1 })
    }
    out[open[1]] = keys
  }
  return out
}

test('AK-U-01 the reader finds a repeated key (the 11-26 shape) and its lines', () => {
  const text = [
    'export const folders = {',
    "  discard: (slug, vid) => call(`/folders/${slug}/variations/${vid}/discard`, { method: 'POST' }),",
    '  // a comment: not a key',
    "  get: (slug) => call(`/folders/${slug}`),",
    "  discard: (slug) => call(`/folders/${slug}`, { method: 'DELETE' }),",
    '}',
  ].join('\n')
  const keys = objectKeys(text).folders.map((k) => k.key)
  assert.deepEqual(keys, ['discard', 'get', 'discard'])
})

test('AK-U-02 no API client object repeats a key — 「버리기」 is the variation\'s, the empty champion folder\'s removal is removeEmpty', () => {
  for (const file of CLIENTS) {
    const blocks = objectKeys(readFileSync(SRC + file, 'utf8'))
    assert.ok(Object.keys(blocks).length, `${file}: no exported object found — the reader no longer fits the file`)
    for (const [name, keys] of Object.entries(blocks)) {
      const seen = new Map()
      for (const { key, line } of keys) {
        assert.ok(!seen.has(key), `${file} ${name}.${key} is written twice (lines ${seen.get(key)} and ${line}) — the later one silently wins`)
        seen.set(key, line)
      }
    }
  }
  const folders = readFileSync(SRC + 'foldersApi.js', 'utf8')
  const line = (k) => folders.split('\n').find((l) => l.startsWith(`  ${k}:`)) || ''
  assert.match(line('discard'), /\/variations\/\$\{vid\}\/discard`, \{ method: 'POST' \}/)
  assert.match(line('removeEmpty'), /`\/folders\/\$\{enc\(slug\)\}`, \{ method: 'DELETE' \}/)
})

test('AK-U-03 the screens call the variation\'s 「버리기」 with a variation, and the champion sheet removes its empty folder by removeEmpty', () => {
  const read = (p) => readFileSync(SRC + p, 'utf8')
  assert.match(read('components/folders/VariationView.vue'), /F\.discard\(props\.slug, props\.vid\)/)
  assert.match(read('components/folders/MergeSheet.vue'), /F\.discard\(props\.folder\.slug, id\)/)
  const sheet = read('components/folders/SourceSheet.vue')
  assert.doesNotMatch(sheet, /F\.discard\(/)
  assert.equal((sheet.match(/F\.removeEmpty\(made\.slug\)/g) || []).length, 2)
})
