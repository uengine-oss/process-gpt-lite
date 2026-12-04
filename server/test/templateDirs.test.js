// The places of a step's template folders: the server's prompt (lib/localAgents/agents.js templateDirs) and the desktop that puts them there
// (desktop/src/runner/templates.js dirsOf) name each the same — names told apart in any case after NFC (macOS · Windows keep one folder for
// 「Forms」 and 「forms」), Windows' device names (CON · NUL · COM1 …) avoided, trailing dots dropped, names given in the order sent.
// Run: node --test test/templateDirs.test.js  (no database)
import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import * as A from '../lib/localAgents/agents.js'

const desktop = createRequire(import.meta.url)('../../desktop/src/runner/templates.js')
const F = (c) => `${c.repeat(8)}-1111-4111-8111-111111111111`

test('템플릿 폴더 자리 이름: 서버의 프롬프트와 데스크톱이 같은 이름 — 대소문자만 다른 이름은 따로, Windows 의 장치 이름은 피한다', () => {
  const lists = [
    [{ label: 'Forms', folderId: F('a') }, { label: 'forms', folderId: F('b') }, { label: 'FORMS', folderId: F('c') }, { label: 'Forms ', folderId: F('d') }],
    [{ label: '양식', folderId: F('a') }, { label: '양식'.normalize('NFD'), folderId: F('b') }, { label: '양식.', folderId: F('c') }],
    [{ label: 'CON', folderId: F('a') }, { label: 'nul.txt', folderId: F('b') }, { label: 'Com1', folderId: F('c') }, { label: 'console', folderId: F('d') }, { label: 'lpt10', folderId: F('e') }],
    [{ label: '..', folderId: F('a') }, { label: '. ..', folderId: F('a') }, { label: '견적/템플릿: v2', folderId: F('b') }, { label: '', folderId: F('c') }],
  ]
  for (const list of lists) assert.deepEqual(A.templateDirs(list), desktop.dirsOf(list), JSON.stringify(list))
  assert.deepEqual(A.templateDirs(lists[0]), ['Forms', 'forms (2)', 'FORMS (3)', 'Forms (4)'])
  assert.deepEqual(A.templateDirs(lists[1]), ['양식', '양식 (2)', '양식 (3)'])
  assert.deepEqual(A.templateDirs(lists[2]), ['_CON', '_nul.txt', '_Com1', 'console', 'lpt10'])
  assert.deepEqual(A.templateDirs(lists[3]), ['template-aaaaaaaa', 'template-aaaaaaaa (2)', '견적-템플릿- v2', 'template-cccccccc'])
  for (const l of ['CON', 'a/..', '\u0000..', '양식.', '.claude', ' 견적 ']) assert.equal(A.templateDir(l, F('a')), desktop.dirOf(l, F('a')), JSON.stringify(l))
})
